# System Flows

> **Last verified: 2026-12-06**

End-to-end traces of the operations that matter, from the client to the
database and back. The gateway contract is
`docs/server-architecture.md` §5; the schema is `docs/db-schema.md`.

## Request lifecycle (VERIFIED — `server/internal/router/router.go`)

```
client (api-client.ts)
  → Vercel rewrite /api/:path*  (or NEXT_PUBLIC_API_URL)
  → Render chi router  (router.go:56-309)
      Recover → RequestID → Logger → CORS → CSRF → Auth
      → RateLimit → RLS → SecurityHeaders → BodyLimit
      → handler → service → repository → PostgreSQL
  → commit on 2xx/3xx, rollback on 4xx/5xx
  → AfterCommit callbacks publish realtime events
```

- **RLS middleware** (`router.go:111`, `internal/platform/middleware/rls.go`)
  opens one transaction per request and sets `app.current_user_id`,
  `app.current_user_email`, `app.current_user_role` transaction-locally. A
  request that never reaches a repository still commits.
- **Body limit** (`router.go:116-119`): 10 MB global, 12 MB for
  `/api/student/kyc` and `/api/guide/kyc`.
- **Health**: `GET /healthz` (`router.go:123-134`) returns 200 only when the
  dependency probe is `ok`, else 503.

## Flow 1 — Google student sign-in

```
/login (Student view, google-student-auth.tsx)
  → Google Identity Services ID token
  → Vercel  POST /api/auth/google/mint   (verifies RS256 against Google JWKS)
  → Go      POST /auth/google/mint       (HMAC-SHA256 body signature)
  → identity.Service.MintGoogleSession
       → platform.users (google_sub or verified email)
       → platform.sessions + system.audit_log
  → JSON { user, accessToken, refreshToken } + cookies aarvethu_at / aarvethu_rt / aarvethu_csrf
```
- Permission: student only; a Google-verified guide/college/staff email is 403.
- Failure: missing config → 503; invalid token → 401; duplicate link → 409
  (DOCUMENTED, `docs/server-architecture.md` §5.24).

## Flow 2 — Email OTP (web-owned, Go session mint)

```
Browser → Vercel POST /api/auth/email/otp/request
            → platform.email_otps (via fn_email_otp_store) + Gmail SMTP
Browser → Vercel POST /api/auth/email/otp/verify
            → fn_email_otp_consume (Valkey store since 079)
            → Go POST /auth/email/otp/mint (HMAC bridge)
            → identity.Service.MintEmailSession
                 → platform.users (provision when new)
                 → platform.sessions + system.audit_log
                 → CRM claim of landing requests
```
- The Go server no longer sends email; only `POST /auth/email/otp/mint` exists
  for OTP (DOCUMENTED, §5.24).
- Proof-only verification is a separate, session-less route family
  `/api/auth/email/verify/{request,confirm}` that returns a signed
  `verificationToken` enforced by Go (`platform/emailverify`).

## Flow 3 — Admission payment (internal mock gateway)

```
Apply wizard → payment step
  → admissions.PaymentService.Pay
       → row lock on admissions.applications (+ catalog.courses)
       → seat decrement  UPDATE … WHERE seats_remaining > 0 RETURNING
       → duplicate payment pre-check → 409
       → payment row  (MOCK_TXN marker, no money)
       → other offers  → offer_unavailable + refund request
       → audit row
       → AfterCommit events via realtime Publisher
```
- `payment.New()` (router.go:203) is the **internal mock gateway** — every
  successful payment carries a `MOCK_TXN` marker (AGENTS.md, mock gateway
  user-directed 2026-12-06).
- Permission: the authenticated student, RLS-scoped; seat decrement runs inside
  the same transaction (DOCUMENTED, `server-architecture.md` §5.4).
- Risk: this is a mock gateway (see `docs/RISKS.md`, R-02).

## Flow 4 — Guide lead acquisition and sponsored billing

```
Student card click (public/college profile)
  → catalog.fn_record_college_card_click(college, student, course, source)
       → catalog.college_card_clicks (append-only ledger)
  → guide lead event in the same transaction
  → billing.Service (per-click charge, billing tables)
```
- Guide credits top-up uses the same mock gateway (`router.go:215-222`).
- Permission: sponsor console reads are college-scoped (role `college`);
  the click ledger has INSERT granted to the app role (migrations 123).
- Failure: a click without a college/course context is rejected inside the SQL
  function.

## Flow 5 — College profile edit

```
/college/dashboard (profile tab)
  → PATCH /api/college/{section}
  → catalog.PortalHandler.Routes (router.go:164-165)
  → catalog.PortalService + portal repository
  → completion gate: 400 unless every required field is filled
  → system.audit_log row
```
- `registerAdminCollegeRoutes` (router.go:332-335) mounts the portal admin
  routes first, then the admin college routes, so `/admin/colleges/{id}` resolves
  to the admin family (VERIFIED comment in the source).
- Permission: role `college`; official/representative/schema email change
  requires the proof-only email token (DOCUMENTED, §5.24).

## Flow 6 — Realtime WebSocket

```
client → POST /api/ws/ticket  → one-time ticket
       → GET /api/ws?ticket=  → upgrade (RLS middleware bypassed, zero DB conns)
       → realtime.Hub (Valkey pub/sub)
       → per-topic authorization opens its own short RLS transaction
```
- Mounted at `router.go:141`; `rtHandler.Routes(r)`.
- Failure: bad ticket → 401; unauthorized topic → closed/rejected.
  (DOCUMENTED, `server-architecture.md` §5.6a).

## Flow 7 — Incident capture

```
middleware / handler error
  → incident.Recorder (bounded async queue, own pool connection)
  → system.incident_log (RANGE-partitioned, BRIN/partial indexes)
  → cmd/cleanup archives partitions to R2 and prunes
```
- The recorder runs on its own connection because the request transaction
  rolls back on the very failures being recorded (`router.go:67-89`).
- Failure: queue full drops the entry (bounded), never blocks the request.
  (DOCUMENTED, `server-architecture.md` §5.19).

## Flow 8 — Mobile client transport

```
client/mobile (React Native)
  → lib/transports/gatewayTransport.ts
  → request.ts (single fetch pipe)
  → the same /api/* router
```
- The mobile app shares the router, session cookies and role map with the web
  client; the Jest suites under `client/mobile/__tests__/` cover the transport
  and shared helpers (VERIFIED from the file tree; not executed here).

## Error shape (shared)

- JSON error body with a machine code and a human message
  (`internal/platform/http/errors.go`, `internal/platform/http/response.go`).
- 401 = no identity; 403 = identity present but wrong role/scope; 409 =
  conflict; 429 = rate-limited; 503 = dependency missing.
- Every error is logged with the request id propagated by the client
  (`X-Request-ID`).

## What is not verified in this document

- The exact SQL of each function and RLS policy (see `docs/db-schema.md` and
  `cmd/rls_test`, manual).
- Live production behaviour; nothing in this document was executed as a test.

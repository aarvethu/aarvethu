 ---

## 4. Deployment (cloud)

- **Render** hosts the Go API as a Docker image (`server/Dockerfile`, Go 1.22).
  Bind port comes from the injected `PORT` env var (`config.go` reads `PORT`,
  default 8080). Health check `/healthz`. Postgres is **Neon** (`DB_DSN` pooled,
  `DB_MAINT_DSN` direct — the latter is used only by the migrate/seed tool).
- **Valkey** is a hard startup dependency (`os.Exit(1)` on failure) — provision a
  managed Valkey/Key-Value instance and set `VALKEY_ADDR`/`VALKEY_PASSWORD`.
- **Realtime behind the Vercel proxy:** the client opens one WebSocket
  (`GET /api/ws?ticket=…`, §5.6a) per tab, proxied through Vercel's rewrite.
  Vercel's edge caps proxied HTTP requests at ~10s, but WebSockets are an
  upgrade (not a timed request) and ride the rewrite. If a proxy refuses the
  upgrade, the client automatically falls back to short-interval polling
  (§5.6a fallback), or `NEXT_PUBLIC_WS_URL` can point directly at Render —
  one-time-ticket auth makes that work without `SameSite=None` (§6).
- Full topology and env matrix: `docs/DEPLOYMENT.md`.

> **DB keepalive + honest health probe (2026-09-27).** `db.StartKeepalive`
> (`platform/db/keepalive.go`) pings the pool every `DB_KEEPALIVE_INTERVAL`
> (default `60s`, `0` disables) for the process lifetime. pgxpool's built-in
> health check only discards expired connections and never pings idle ones, so
> without this a scale-to-zero Neon compute suspends between visits and the
> first request pays the full cold-wake penalty. `/healthz` additionally reports
> `pool` stats (`max_conns`, `total_conns`, `idle_conns`, `acquired_conns`,
> `acquire_count`, `acquire_duration_ms`) so a slow probe can be attributed to a
> cold dependency vs pool starvation vs a slow query, and `middleware.Logger`
> logs any request over 5s at WARN (`slow request`). Identity login/OTP run
> their RLS-scoped user lookup and their session+audit writes as pipelined
> `tx.SendBatch` batches (one round trip each) — same transaction, same RLS
> semantics, fewer cross-region round trips. Region alignment (Neon
> `ap-south-1` ↔ Render Singapore) is the structural fix; see
> `docs/DEPLOYMENT.md` §5.

> **Rate limiting — fixed window, three budget classes (`platform/middleware/ratelimit.go`).**
> The global limiter keys a Valkey `INCR ratelimit:{class}:{key}:{unix-minute}`
> window per client. Three classes:
>
> - **public** — `GET`/`HEAD /api/colleges*`, `/api/partners`, `/api/legal/*`
>   and the `/api/ws` upgrade. Generous. Keyed by a server-issued, HMAC-signed,
>   HttpOnly `aarvethu_cid` cookie (issued on first anonymous sight) with a
>   coarse per-IP ceiling (`RATE_LIMIT_IP_CEILING_PER_MINUTE`) so a client that
>   deletes its cookie cannot mint unbounded buckets.
> - **strict** — everything else under `/api` (auth bootstrap/OTP/refresh, all
>   mutations, all console reads). Keyed by **authenticated identity (`u:`) →
>   the signed `aarvethu_cid` cookie (`c:`) → the validated `X-Device-Hash`
>   device signal (`d:`, 2026-10-13) → IP (`ip:`)** (2026-09-29). The
>   cookie is minted on credential bootstrap routes only (`login`, `register`,
>   `otp/request`, `otp/verify`, `email/check`) and on the public class, so a
>   cookie-less client cannot obtain unbounded strict buckets from arbitrary
>   strict reads. `d:` is a browser-computed, salted, truncated hash
>   (`lib/device-hash.ts`; `d:` + 12 lowercase hex) sent only on the credential
>   calls — a layered risk signal, never an auth factor (a browser can rotate
>   it). It sits *below* the cookie so deleting the cookie still keys on the
>   device instead of a fresh random bucket. This makes
>   login/refresh/tokenless-`/auth/me` bucket per browser/device, immune to a
>   shared Render-node IP, hop miscounting, CGNAT and topology drift. Coarse
>   ceilings bound abuse without keying by identity:
>   `RATE_LIMIT_CREDENTIAL_IP_CEILING_PER_MINUTE` (default 100/min) on
>   credential routes with no device hash;
>   `RATE_LIMIT_DEVICE_CREDENTIAL_CEILING_PER_MINUTE` (default 30/min, `0`
>   disables) on any credential route carrying a valid `X-Device-Hash` so a
>   shared hostel/college IP does not collapse every student into one bucket; and
>   `RATE_LIMIT_IP_CEILING_PER_MINUTE` on strict `c:`/`ip:` keys (never `u:`, so
>   a CGNAT block of signed-in users cannot false-positive). The limiter runs
>   *after* Auth so `u:` is available.
>   The Vercel-owned email-OTP/Google handlers enforce the same layered triple
>   (per-IP ∧ per-email ∧ per-device) in `lib/otp/rate-limit.ts` and emit
>   PII-free abuse log lines (outcome, role, `ip_class`, `device_hash_prefix`) —
>   never the OTP, the email address, or a raw fingerprint (§5.24).
> - **internal** — `/healthz` and any non-`/api` path: **never** limited. A
>   health probe must never be able to read as an unhealthy service.
>
> The effective ceiling of a class is **limit + burst** (burst extends the
> steady rate; it never replaces it). `RATE_LIMIT_PUBLIC_PER_MINUTE`/`_BURST`
> (defaults 600+600), `RATE_LIMIT_STRICT_PER_MINUTE`/`_BURST` (120+180);
> `RATE_LIMIT_PER_MINUTE`/`_BURST` remain aliases for the public class.
> `config.validate()` refuses a strict ceiling larger than the public one.
> A rejected request has its `INCR` rolled back with `DECR` and receives
> `Retry-After` plus `RateLimit-Limit`/`-Remaining`/`-Reset`; every rejection is
> logged with its class, key, method, path and reason (`rate limited`), and
> `middleware.Logger` records the resolved `ip` and raw `xff`, so a
> shared/spoofed key is diagnosable from logs. Fail-open on Valkey outage
> (availability over strict limiting).
>
> **Trusted-proxy client IP.** `ClientIP(r, cfg)` counts from the **right** of
> the configured forwarded header (`CLIENT_IP_HEADER`, default
> `X-Forwarded-For`; `CF-Connecting-IP`/`X-Real-IP` used verbatim when named),
> skipping `TRUSTED_PROXY_HOPS` entries. The observed production chain is
> browser → Vercel → Cloudflare → Render edge → Render internal LB = **4**
> appends; dev is a direct connection = **1**. When the env var is unset the
> default is environment-derived (`production` = 4, otherwise 1); an explicit
> value always wins. A client-supplied prefix can therefore never move its own
> bucket; a chain shorter than the hop count falls back to `RemoteAddr`
> (untrusted). Two one-time WARNs make a misconfiguration loud rather than
> silent: the resolved key looks private/loopback while a forwarded header is
> present, and the forwarded chain is shorter than the hop count. `identity.Handler`
> uses the same resolver for `sessions.ip_address`, so audit rows record the real
> client, not the LB — with the corrected hop count the pre-fix `10.x` rows are
> replaced by the real client.
>
> **Public aggregate cache.** `GetPlatformStats` / `GetCategoryCounts` are
> memoized in Valkey for 60s (`catalog/service.go`, `platform/cache`), so the hot
> landing-page aggregates cost at most one DB hit per minute regardless of traffic.
> The identity-free public reads additionally send `Cache-Control: public,
> max-age=30, s-maxage=60, stale-while-revalidate=300` (`phttp.PublicCache`) so a
> shared edge can absorb bursts. Together these keep the generous public budget
> safe for Neon.

## 5. API Endpoint Map
 
 All endpoints under `/api`. All mutations return the updated resource. All errors return `{error: "message"}` with appropriate HTTP status.
 
 ### 5.1 Auth (`/api/auth`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why (trace) |
 |---|---|---|---|---|---|---|
 | POST | `/auth/register` | Public | `{email, mobile, role, name, dob?, otp?, ...}` | `{user}` (no session minted — sign-in is email OTP / Google) | `identity.Service.Register` | §14.3 S-1, §2.1 |
  | POST | `/auth/email/check` | Public | `{email}` | `{registered: boolean}` | `identity.Service.CheckEmailRegistered` | `/login` partner email-existence probe — boolean only, no account metadata (three-tab login, client-web-architecture.md §6.1ay/§6.1ba); also records the silent unregistered guide/college `platform.login_attempts` feed |
  | POST | `/auth/email/otp/mint` | Internal (HMAC) | `{email, role}` (`rememberMe` deprecated/ignored) | `{user, access_token, refresh_token}` + `Set-Cookie: aarvethu_at, aarvethu_rt, aarvethu_csrf` | `identity.Service.MintEmailSession` | Session-mint bridge called by the Vercel OTP verify handler after it consumed a valid code. Authenticated by `X-Internal-Signature` (HMAC-SHA256 over the raw body, `OTP_EMAIL_SECRET`) + a fresh `X-Internal-Timestamp`; never browser-callable. Auto-provisions students, stamps `email_verified_at`, claims landing requests, writes the `Login` audit row + `platform.sessions` (server-architecture.md §5.24). Sessions are always-long (user-directed 2026-10-13): every mint uses the full `JWT_REFRESH_TTL` (default 30d) |
  | POST | `/auth/refresh` | Public | (reads `aarvethu_rt` cookie) | `{accessToken, refreshToken}` + rotates `Set-Cookie` | `auth_service.Refresh` | Token rotation |
 | POST | `/auth/logout` | Authenticated | — | `204` + `Set-Cookie: ...; Max-Age=0` (clears cookies) | `auth_service.Logout` | §14.6 X-2 |
 | GET | `/auth/me` | Authenticated | — | `{user}` | `auth_service.Me` | Session restore |

 > **Token delivery — httpOnly cookies, not response-body strings.** The email-OTP/Google mint and refresh responses set two httpOnly, Secure, SameSite=Lax cookies: `aarvethu_at` (access token, 15m) and `aarvethu_rt` (refresh token, 30d). The response body returns only the `user` object — the tokens never appear in JS-readable space. `POST /auth/register` mints no session and sets no cookie. The reference (line 692) kept `session` in `localStorage`; this is the deliberate security upgrade (removes the XSS token-leak vector). See `client-web-architecture.md` §5.5 for the client side and §4.1/§4.4 for the server middleware.
 
  > **Public email OTP now lives in the web client (user-directed 2026-10-11b).** `POST /api/auth/email/otp/{request,verify}` are App Router handlers in `client/web` on Vercel (Nodemailer + `platform.fn_email_otp_*`), not Go routes — they take precedence over the `/api/:path*` rewrite. The Go server keeps only `/auth/email/otp/mint` (§5.24). The retired `/auth/otp/*` mobile+`OTP_DEV_CODE` login is gone; the public `/auth/login` email+password route is **also retired (user-directed 2026-10-12)** — every role signs in through email OTP (student additionally by Google) and registration mints no session, so no password bypass survives. Student *registration* no longer requires an OTP (user-directed 2026-10-29); `OTP_DEV_CODE`/`OTP_MOCK_ENABLED` now govern the student mobile gate instead (AGENTS.md §3.2), and **admin/support are OTP-only** (migration 077 writes them the unusable `!` marker).

  > **CSRF double-submit — exemptions (`platform/middleware/csrf.go`, `isCSRFExempt`).**
  > All POST/PATCH/**PUT**/DELETE require `aarvethu_csrf` cookie == `X-CSRF-Token` header,
  > except the pre-session / session-recovery / internal routes that must not
  > require the pair: **login, register, email/check** (session
  > bootstrap — the response *is* the csrf issuer; email/check is a pre-credential
  > probe with no session yet), **email/otp/mint** (the internal server-to-server
  > bridge — authenticated by an HMAC body signature, no cookie pair can exist),
  > **refresh** (session recovery — already
  > protected by `SameSite=Lax` + one-time rotation; it re-issues the csrf cookie
  > on rotation), and **logout** (logout-CSRF is nuisance-class; it must never be
  > blockable). The csrf cookie is re-issued on every session bootstrap *and* on
  > refresh so it never ages out while `aarvethu_rt` still rolls.

 > **Auth middleware pass-through for self-auth routes (2026-09-21, user-directed
 > deviation §4.1).** The `Auth` middleware parses the `aarvethu_at` cookie on
 > every request and 401s + clears it on any parse/expiry/secret failure. The
 > seven pre-session / session-recovery routes (the same list CSRF exempts,
 > shared via `IsIdentitySelfAuthPath` in `platform/middleware`) self-authenticate
 > by body or their own refresh/OTP cookie and never treat the bearer access
 > cookie as an input — so a stale, expired, or foreign-secret `aarvethu_at`
 > cookie must not veto them. `Auth` passes these paths straight through with no
 > token parse, no context injection, no 401, and no cookie clearing. After the
 > change a correct login succeeds on the first attempt even with a poisoned
 > cookie, and refresh recovers sessions whose `at` is dead but `rt` is alive.
 > The service layer remains the sole credential check (AGENTS.md §3.4) and these
 > routes still run with a zero-user RLS context. Non-listed routes keep the
 > prior behavior (invalid token → 401 + clear).

 > **Role gates: 401 for absent identity, 403 only for a present-but-wrong role
 > (`platform/http/authorize.go`, 2026-09-28).** Every role-gated handler checks
 > identity before role through `phttp.RequireRole`: an empty user id (no/expired
 > `aarvethu_at`) gets `401 {"error":"unauthorized"}` so the client's single-flight
 > `/auth/refresh` can recover it, while a valid-but-wrong role gets
 > `403 {"error":"<role> role required"}` (copy unchanged). An anonymous caller
 > must never receive 403 on a role-gated route — the client only self-heals on
 > 401, so a 403 would surface the raw authorization error with no refresh. An
 > authenticated college caller with no `college_id` gets the distinct
 > `403 "college scope required"`. RLS remains the enforcement layer (AGENTS.md
 > §3.4).

 ### 5.2 Colleges (`/api/colleges`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/colleges` | Public | `?query&state&ownership&institutionType&courseLevel&hostel&openOnly&availOnly&minFee&maxFee&sort&limit` | `{colleges[], count}` | `catalog.Service.SearchColleges` | §14.3 S-4 — verified **and 100% complete** only (`completion_percent = 100`, migration 063); `courseLevel`/`minFee` added in the search redesign (§6.1f) |
| GET | `/colleges/cutoffs` | Public | — | `{cutoffs[], count}` | `catalog.Service.ListCutoffs` (migration 027) | Cutoff Predictor page — real college-published admission text; deterministic, no fabricated history |
| GET | `/colleges/stats` | Public | — | `{stats:{verified_colleges, students, courses, applications}}` | `catalog.Service.GetPlatformStats` (migration 028; 60s Valkey cache) | Home trust-strip aggregates (doc §6.1c) — real counts, supersedes 026's "no landing aggregates" rationale |
| GET | `/colleges/categories` | Public | — | `{categories:[{category,count}]}` | `catalog.Service.GetCategoryCounts` (60s Valkey cache) | Home "Explore by Category" tiles — only categories present in verified data |
| GET | `/colleges/facets` | Public | — | `{facets:{ownership:[{value,count}], course_level:[{value,count}], states:[{value,count}]}}` | `catalog.Service.GetSearchFacets` (migration 030; states via direct GROUP BY) | Search sidebar + landing location options (redesign §6.1f) — real counts over verified colleges; `states` lets the landing selector avoid fetching 100 full cards |
| GET | `/colleges/sitemap` | Public | — | `{colleges:[{seo_slug,updated_at}]}` | `catalog.Service.ListSitemapEntries` | Next.js sitemap source — verified, non-deleted canonical URLs only; no profile or applicant data |
 | GET | `/colleges/:id` | Public | — | `College` (full profile) | `college_service.GetProfile` | §14.3 S-6 — still reachable at any completion % so seeded applications, shared links and support review keep working |
 | PATCH | `/colleges/:id` | College (own) | Partial college fields | `College` | `college_service.Update` | §14.4 C-2 |
 | POST | `/colleges/:id/submit-verification` | College (own) | — | `College` | `college_service.SubmitVerification` | §14.4 C-3, §7.2 — server-enforced: rejected with 400 unless `completion_percent = 100` |
 | GET | `/colleges/:id/courses` | Public | — | `Course[]` | `course_service.List` | §14.3 S-6 courses tab |
 | POST | `/colleges/:id/courses` | College (own) | Course fields | `Course` | `course_service.Create` | §14.4 C-2 |
 | PATCH | `/colleges/:id/courses/:cid` | College (own) | Course fields | `Course` | `course_service.Update` | §14.4 C-2 |
 | DELETE | `/colleges/:id/courses/:cid` | College (own) | — | `204` | `course_service.Archive` | §14.4 C-2 |
 
 ### 5.3 Applications (`/api/applications`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/applications` | Student/College/Admin | `?status&collegeId&page&limit` | `{applications[], total, page}` | `application_service.List` | §14.3 S-8, §14.4 C-2. Paginated (default page=1, limit=20). College sees own apps; student sees own; admin sees all. |
 | GET | `/applications/:id` | Student/College/Admin | — | `Application` (full) | `application_service.Get` | §14.3 S-9 |
 | POST | `/applications` | Student | `{college_id, course_id}` | `Application` | `admissions.Service.CreateApplication` | §14.3 S-7. Migration 039 enforces one non-terminal application with partial unique index `uq_apps_active`; `23505` maps to 409. |
 | PATCH | `/applications/:id/status` | College | `{status, note?}` | `Application` | `admissions.StatusService.ChangeStatus` | §7.1, §14.4 C-2. `correction_required` requires a reason, stored in the append-only timeline and summarized in the student notification. |
 | POST | `/applications/:id/withdraw` | Student | — | `Application` | `application_service.Withdraw` | §14.3 S-9 |
 | POST | `/applications/:id/cancel-admission` | Student | — | `Application` | `application_service.CancelAdmission` | §14.3 S-9 |
 | GET | `/applications/:id/timeline` | Student/College/Admin | — | `TimelineEntry[]` | `application_service.GetTimeline` | §14.3 S-9 |
 | POST | `/applications/draft` | Student | `{collegeId, courseId, step, formData}` | `Draft` | `application_service.SaveDraft` | §14.3 S-7 autosave |
 | GET | `/applications/draft` | Student | `?collegeId&courseId` | `Draft` | `application_service.GetDraft` | §14.3 S-7 resume |
 
 ### 5.4 Payments (`/api/payments`)

 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | POST | `/payments` | Student | `{application_id, type, method, outcome, consent}` | `PayResult` | `admissions.PaymentService.Pay` | §14.3 S-7/S-10. Supports application/admission fee through the internal mock gateway. |
 | GET | `/applications/:id/payments` | Student/College/Admin | — | `{payments[], count}` | `admissions.Repository.ListPayments` | §14.3 S-9 receipts. |
 | GET | `/payments` | Admin | `?page&limit` | `{payments[], total, page}` | `payment_service.List` | §14.5 SA-2 payments tab. Paginated. |
 | GET | `/payments/receipt/:id` | Student/Admin | — | PDF bytes or signed URL | `payment_service.Receipt` | §14.3 S-9 |

> **Gateway is mock-only (user-directed deviation, 2026-09-15, AGENTS.md §3.2).** The real Razorpay gateway is disabled — `payment.New()` returns the internal mock gateway (900ms delay, fake `MOCK_TXN` id, no money). The payment *step* above (application fee → status machine → receipts → admin Payments tab) is fully functional through this mock. The real-gateway path is retained in `integration/payment/service.go` (commented) for re-enable when credentials arrive.

> **Payment idempotency (migration-independent service invariant):** after locking the application
> row, `PaymentService.Pay` checks for an existing paid row of the requested fee type. A repeat or
> concurrently queued request returns 409 **before** gateway processing, receipt insertion, status
> mutation, or seat decrement. The row lock serializes requests for the same application, and the
> post-lock check closes the duplicate-payment race for both fee types.
 
 > **`PayAdmissionFee` is the most critical endpoint.** It enforces trust rule §12.1 and must be **fully atomic** to prevent seat overselling and double-confirmation under concurrent load:
 >
 > 0. **Begin transaction** (the rls.go middleware has already acquired a pgx connection and started the transaction — this runs inside that transaction).
 > 1. **Lock the application row:** `SELECT * FROM admissions.applications WHERE id = $1 FOR UPDATE;` — prevents two concurrent payments for the same application.
 > 2. **Lock the course row:** `SELECT seats_remaining FROM catalog.courses WHERE id = $1 FOR UPDATE;` — prevents two concurrent payments from different students for the same course from racing on seat decrement.
 > 3. **Check no other confirmed admission** for this student: `SELECT 1 FROM admissions.applications WHERE student_id = $1 AND status = 'confirmed' AND id != $2 FOR UPDATE;` — if any row exists, return 409 Conflict. The `FOR UPDATE` locks any confirmed applications to prevent a race with a concurrent confirmation.
 > 4. **Check seats available:** if `seats_remaining <= 0`, return 409 Conflict (course full).
 > 5. **Atomic seat decrement:** `UPDATE catalog.courses SET seats_remaining = seats_remaining - 1 WHERE id = $1 AND seats_remaining > 0 RETURNING seats_remaining;` — the `WHERE seats_remaining > 0` is a belt-and-suspenders check. If 0 rows returned, the seat was taken by a concurrent transaction; rollback and return 409.
 > 6. Record payment (INSERT into `admissions.payments`).
 > 7. Set application status → `confirmed` + generate `admission_number`.
 > 8. Find all other applications with status `offer` for this student → set to `offer_unavailable`.
 > 9. For each `offer_unavailable` app: auto-create 70% application_fee refund request.
 > 10. Audit log: "Admission confirmed".
 > 11. **Commit transaction.** — all 11 steps commit or rollback as one unit.
 > 12. Notify student + affected colleges (after commit — notifications are fire-and-forget; if they fail, the admission is still confirmed).
 >
 > **Transaction isolation:** the transaction uses the default `READ COMMITTED` isolation level. The `FOR UPDATE` row locks make the critical sections serializable without the performance cost of `SERIALIZABLE`. Two concurrent payments for the same course serialize at step 2 (course row lock); the second waits for the first to commit, then sees the updated `seats_remaining`.
 >
 > **Cross-domain seat decrement (transactional integrity):** `catalog.CollegeLookup.DecrementSeats()` is called via the cross-domain interface (§3.5). To maintain atomicity, the interface method accepts a `pgx.Tx` parameter — the caller's transaction. The catalog implementation runs `UPDATE ... SET seats_remaining = seats_remaining - 1 WHERE ... AND seats_remaining > 0` using the passed transaction, not a new one. This ensures the seat decrement and the payment confirmation commit or rollback together. If the admission service transaction rolls back, the seat decrement rolls back too.
 
 ### 5.5 Refunds (`/api/refunds`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/refunds` | Admin | `?page&limit` | `{refunds[], total, page}` | `refund_service.List` | §14.5 SA-2. Paginated. |
 | POST | `/refunds/:id/approve` | Admin | `{note?}` | `RefundRequest` | `refund_service.Approve` | §14.5 SA-2 |
 | POST | `/refunds/:id/reject` | Admin | `{note?}` | `RefundRequest` | `refund_service.Reject` | §14.5 SA-2 |
 
### 5.6 Chats & Notifications (`/api/chats`, `/api/notifications`)

| Method | Path | Role | Body / Params | Returns | Service | Why |
|---|---|---|---|---|---|---|
| GET | `/chats/{id}/messages` | Student/College | — | `{chat_id, messages[], count}` | `chat_service.ChatMessages` | §14.3 S-11 (initial fetch + fallback) |
| POST | `/chats/{id}/messages` | Student/College | `{text}` | `Message` | `chat_service.SendMessage` | §14.3 S-9 |
| GET | `/chats` | Student/College | — | `{chats[], count}` | `chat_service.List` | College questions tab |
| POST | `/chats` | Student | `{college_id, text}` | `Message` | `chat_service.SendStudentMessage` | open thread + first message |
| GET | `/notifications` | Authenticated | — | `{notifications[], count}` | `notification_service.List` | TopBar bell |
| GET | `/notifications/unread` | Authenticated | — | `{unread}` | `notification_service.UnreadCount` | TopBar badge |
| POST | `/notifications/read-all` | Authenticated | — | `{read:true}` | `notification_service.MarkAllRead` | TopBar bell |

> The original §5.6 long-poll endpoints (`?lastSeen&timeout=30`, `chat_service.LongPoll`,
> `notification_service.LongPoll`) were **never implemented** — only the docs described
> them. The realtime WebSocket (§5.6a) is the realized replacement: one channel pushes
> both chat messages and notification changes, and these REST endpoints remain as the
> initial-fetch + mutation + polling-fallback path. The RLS `?timeout=` bypass
> (`rls.go`) is now deprecated compat only.

### 5.6a Realtime (WebSocket)

Read-side push replacing long-polling: one WebSocket per browser tab delivers chat
messages, chat-list changes, and notification changes with **zero DB connections held
while idle**. All writes still go handler → service → repository (AGENTS.md §3.5); the
WebSocket is **read-side push only**.

**Endpoints** (mounted under `/api`):

| Method | Path | Auth | Returns |
|---|---|---|---|
| POST | `/ws/ticket` | Cookie (JWT) + CSRF | `{ticket}` — single-use, `WS_TICKET_TTL` (30s) |
| GET | `/ws?ticket=…` | One-time ticket (upgrade) | WebSocket channel |

Browsers cannot set custom headers on a WebSocket handshake and `SameSite=Lax` cookies
do not ride cross-origin handshakes, so the ticket is the auth boundary: the client
fetches it over the existing cookie-authenticated `api()` (which handles 401-refresh)
and presents it on the handshake. The ticket is stored in Valkey under
`ws:ticket:<rand>` (SET EX NX) and redeemed atomically (GETDEL via a Lua script), so it
is single-use and replay-proof.

**Protocol (JSON text frames):**

- Client → server: `{"type":"subscribe","topic":"chat:<id>"}` / `{"type":"unsubscribe","topic":…}`
- Server → client: `{"type":"ready"}` · `{"type":"hb"}` · `{"type":"event","topic":…,"payload":…}` · protocol pings every `WS_PING_INTERVAL` (25s). Each protocol ping is followed by the `hb` data frame because browser JavaScript cannot observe WebSocket ping/pong frames; the client reconnects if it receives no data frame for 60s (approximately two missed heartbeats).

**Topics:**

| Topic | Meaning | Auth |
|---|---|---|
| `notif:<email>` | notification changes (dirty hint → client refetches over RLS) | implicit from ticket identity |
| `chats:student:<email>` / `chats:college:<collegeID>` | chat-list changes (dirty hint) | implicit from ticket identity |
| `chat:<chatID>` | new message (full `Message` payload — appended to the cache) | **client-requested; RLS-scoped check** |
| `guide:requests:<guideID>` | matched leads and incoming guidance requests | implicit for guide identity |
| `guide:crm:<guideID>` | request decisions and CRM stage/activity changes | implicit for guide identity |

**Topic authorization (§3.4, enforced server-side):** `chat:<id>` subscriptions are
validated with a short RLS-scoped transaction — one combined `set_config` statement then
`SELECT … FROM engagement.chats WHERE id=$1 AND (student_email=$2 OR college_id=$3)` —
otherwise the connection is closed 1008. Implicit topics are derived from identity and
never pass through the authorizer.

**Fan-out & scaling:** the `realtime.Hub` keeps the per-instance registry; each instance
holds one dedicated Valkey pub/sub connection and subscribes/unsubscribes channels as
its local subscriber count changes. `PUBLISH` (after DB commit) is bridged to every
instance, so Render scale-out is zero code change.

**Commit ordering (the race fix):** services register post-commit side effects via
`middleware.AfterCommit(ctx, fn)`. The RLS middleware runs them **after** `tx.Commit`
so a subscriber never refetches before the row is visible (immediately on bypass/no-tx
routes).

**Lifecycle & limits (env-tunable, `WS_*`):** `WS_MAX_CONNS_PER_USER=5`,
`WS_MAX_LIFETIME=30m` (→ close 1012, client reconnects with a fresh ticket — keeps
session revocation meaningful given 15m access tokens), `WS_PING_INTERVAL=25s`,
`WS_MAX_MESSAGE_RATE=10/s` (else close 1008), read limit 4 KB, outbound buffer 16
(backpressure → drop conn, client refetches on reconnect). The handshake enforces a
strict `WS_ORIGINS` allowlist (WS CSRF defense; CORS alone does not block GET upgrades).
Database transactions set `PG_STATEMENT_TIMEOUT=8s` by default in the same
single-roundtrip RLS context statement, keeping server failures inside the client's 10s
request deadline. That statement also sets transaction-local `jit=off`: these are
short OLTP queries, and RLS policy disjunctions can otherwise inflate row estimates
enough to spend seconds compiling JIT code for millisecond work.

**Fallback:** the client hooks use function-form `refetchInterval` — 
`realtimeHealthy() ? false : <old interval>` — so if the socket cannot connect (proxy
refuses the upgrade, Valkey outage), today's short-interval polling resumes
automatically, then reconnects when the socket returns. `NEXT_PUBLIC_WS_URL` overrides
the derived endpoint for proxies that block upgrades. A successful authenticated REST
response prompts a fresh client reconnect attempt, but REST remains the authoritative
read/mutation/auth path; WebSocket never carries login or mutation RPC.

**Why not DB polling (unchanged rationale):** 500 users → 1000 open chats would exhaust
a 25-conn pgxpool with DB polling. Valkey pub/sub holds zero DB connections during the
wait; the WebSocket holds one lightweight TCP connection per tab (~KB RAM, zero DB).

**Traceability:** §14.3 S-11 (chat) and the TopBar bell are served by this channel;
the REST endpoints above remain the fetch/fallback/mutation path.
 
 ### 5.7 Application document feature

 The application document upload, view, and verification feature has been removed. The
 application API accepts only application details and payment information; R2 remains
 available for college profile media. Historical migrations retain the old table and enum
 definitions, while migration `037_drop_application_documents.sql` removes them from the
 current schema.
 
 ### 5.8 Reviews (`/api/reviews`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | POST | `/colleges/:id/reviews` | Student | `{ratings, text}` | `Review` | `review_service.Create` | §14.3 S-6 reviews tab |
 | POST | `/reviews/:id/reply` | College | `{text}` | `Review` | `review_service.Reply` | §14.4 C-2 reviews tab |
 | POST | `/reviews/:id/moderate` | Admin/Support | `{action}` (approve/hide/report) | `Review` | `review_service.Moderate` | §14.5 SA-1/SA-2 |
 
 ### 5.9 Admin & Support (`/api/admin`, `/api/support`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/admin/overview` | Admin | — | `{stats}` | `admin_service.Overview` | §14.5 SA-2 overview |
 | GET | `/admin/students` | Admin | `?page&limit&q` | `{students[], total, page}` | `admin_service.ListStudents` | §14.5 SA-2 students. Paginated + optional search. |
 | POST | `/admin/students/:id/suspend` | Admin | `{reason}` | `User` | `admin_service.SuspendUser` | §14.5 SA-3 |
 | POST | `/admin/students/:id/restore` | Admin | — | `User` | `admin_service.RestoreUser` | §14.5 SA-3 |
 | GET | `/admin/colleges` | Admin | `?page&limit&q` | `{colleges[], total, page}` | `admin_service.ListColleges` | §14.5 SA-2 colleges. Paginated + optional search. |
| POST | `/admin/colleges` | Admin/Support | institutional + representative fields | one-time `{college_id,email,password}` | `admin.Service.CreateCollegeAccount` | Draft college + login, argon2id hash only, audited |
| POST | `/admin/colleges/:id/reset-password` | Admin/Support | — | one-time `{college_id,email,password}` | `admin.Service.ResetCollegePassword` | Replaces linked login hash; audited |
| DELETE | `/admin/colleges/:id` | Admin/Support | `{reason}` | message | `admin.Service.DeleteCollege` | Soft-deletes college + linked user; audited |
| GET/PATCH | `/admin/colleges/:id/profile` | Admin/Support | portal profile / partial fields | portal shape / message | `catalog.PortalService` | Explicit-id wrapper over the single portal mutation path |
| POST/PATCH/PUT/DELETE | `/admin/colleges/:id/{media,scholarships,sections,courses,food-menu}/*` | Admin/Support | Same as college portal | Same as college portal | `catalog.PortalService` | Shared editor routes; support bank writes return 403 |
  | POST | `/admin/colleges/:id/verify` | Admin | — | `College` | `admin_service.VerifyCollege` | §7.2, §14.5 SA-2 |
  | POST | `/admin/colleges/:id/correct` | Admin | `{note}` | `College` | `admin_service.CorrectCollege` | §7.2 |
 | POST | `/admin/colleges/:id/suspend` | Admin | `{reason}` | `College` | `admin_service.SuspendCollege` | §14.5 SA-4 |
 | POST | `/admin/colleges/:id/restore` | Admin | — | `College` | `admin_service.RestoreCollege` | §14.5 SA-4 |
 | POST | `/admin/questions` | Admin | `{toUserEmail?, toCollegeId?, subject, message}` | `Question` | `admin_service.RaiseQuestion` | §14.5 SA-5 |
 | GET | `/admin/questions` | Admin | `?page&limit` | `{questions[], total, page}` | `admin_service.ListQuestions` | Admin questions tab. Paginated. |
 | GET | `/questions/:id` | Student/College/Admin | — | `Question` (with responses) | `question_service.Get` | Target user/college views the question + existing responses |
 | POST | `/questions/:id/responses` | Student/College | `{text}` | `QuestionResponse` | `question_service.Respond` | Target user/college responds to an admin question. Writes to `engagement.question_responses`. |
  | GET | `/admin/audit-log` | Admin | `?limit&offset&q&role&result` | `{audit_log[], total}` | `admin_repo.ListAuditLog` | §14.5 SA-2 auditlogs. Newest first; `limit` clamped 1–500 (default 100); `q` matches action/resource/actor; `role`/`result` are exact enum matches. Audit retention follows V4.0 §13 / migration 096: financial, consent, credit, moderation and authentication rows are retained permanently (DELETE refused); non-sensitive operational rows prune only after `AUDIT_LOG_RETENTION_DAYS` (default 1 year, min 30) via the nightly prune (§5.20). |
 | GET | `/support/tickets` | Support/Admin | `?page&limit` | `{tickets[], total, page}` | `support_service.ListTickets` | §14.5 SA-1. Paginated. |
  | POST | `/support/tickets/:id/resolve` | Support/Admin | — | `Ticket` | `support_service.ResolveTicket` | §14.5 SA-1 |

  > **Route composition: the `/admin/colleges/{id}` family shares the portal
  > editor's chi param node (2026-09-30).** `catalog.PortalHandler.AdminRoutes`
  > mounts `/admin/colleges/{collegeId}` (the explicit-id profile editor) while
  > `admin.Handler.Routes` registers the `/admin/colleges/{id}` family (detail,
  > verify, correct, suspend, reset-password, delete). chi's static+param
  > precedence makes an exact param node win over the `/admin/*` catch-all that
  > feeds the admin subrouter, so the family is registered on the **parent
  > router**, not inside the subrouter. The composition root mounts the portal
  > editor **first**, then the admin routes, because a later registration
  > overwrites the shared node's per-method endpoints; the portal's static
  > children (`/profile`, `/legal`, …) keep routing to the portal.
  > `internal/router/routes_test.go` is the precedence regression test, and the
  > single registration order lives in `registerAdminCollegeRoutes`.
  >
  > The `/admin/overview` data-quality panel reads verified-college completion
  > in **two queries** (`ListVerifiedCollegeSummaries` + the bulk
  > `ListCollegeCompletionDetails` via `CollegeCompletionSummaries`) rather
  > than one full portal graph per college, so it stays well under the client's
  > 10s request timeout.
  >
  > **Super-Admin now owns the full college lifecycle (user-directed
  > 2026-10-19).** `POST /admin/colleges`, `reset-password`, `DELETE` and the
  > `/admin/colleges/{id}` editor were already Admin/Support (`requireAdmin`
  > admits both roles; `catalog.requireCollege` admits `admin`, `support` and
  > `college`), so no server route, table, RLS or migration changed — only the
  > Super-Admin UI stopped hiding them. A created login is usable immediately at
  > `/login → College Partner`: the emailed-OTP mint resolves the account by
  > email and never consults `password_hash`, so the generated password is a
  > fallback only. The institutional-email rule is enforced here
  > (`collegeemail.IsFreeMail` → 400 on create) and again at the mint
  > (unknown free-mail college → `403 INSTITUTIONAL_EMAIL_REQUIRED`; registered
  > free-mail colleges stay grandfathered). Super Admin owns the bank reveal
  > (`bankReadOnly=false`); Support still gets 403 on bank writes.
  >
  > **Full-profile create is a client composition (user-directed 2026-10-20).**
  > `POST /admin/colleges` still provisions the draft + login in one call; the
  > Super-Admin wizard then routes to the existing `/admin/colleges/{id}/*`
  > editor for the remaining 14 profile cards, media, taxonomy courses and food
  > menu. No server route, payload, transaction, audit rule, RLS policy or
  > migration changed. `CreateCollegeAccountRequest` already carried the extra
  > identity/location/representative fields used by the new wizard; login email
  > remains the official email in v1.
  >
  > **UX completion, still no server change (user-directed 2026-10-20b).** The
  > create-mode setup checklist, the View details → Edit full profile bridge and
  > the widened query invalidation are client-only. `POST /admin/colleges` and
  > the `/admin/colleges/{id}/*` routes, payloads, validators, audit rows and
  > completion computation are unchanged.
  >
  > **Single create entry, still no server change (user-directed 2026-10-20d).**
  > Removing the fast identity modal and collapsing the header to one **Add
  > college** CTA keeps the same two-phase client flow. `POST /admin/colleges`
  > still provisions the draft + login from the existing identity payload, and
  > every later field (basic, legal, representative, bank, admission,
  > placement, startup/career, infrastructure, hostel & food, scholarships),
  > media, taxonomy courses and the weekly food menu still ride the existing
  > `/admin/colleges/{id}/*` routes. No server route, request type, transaction,
  > validator, audit row, RLS policy, migration, dependency or env var changed.
  >
  > **One-page create, still no server change (user-directed 2026-10-20e).**
  > This supersedes the two-phase client flow above. The single
  > `CollegeCreateFullForm` collects every section before submit; the client
  > still calls `POST /admin/colleges` first (the profile/media/course rows need
  > a college_id), then flushes the same values through the existing
  > `/admin/colleges/{id}/*` routes. A failed flush keeps the draft for a
  > one-click retry; Cancel uses the existing typed-reason `DELETE` (a soft
  > delete, so auto-rollback would burn the uniquely constrained login email).
  > No server route, request type, transaction, validator, audit row, RLS
  > policy, migration, dependency or env var changed. See
  > `docs/client-web-architecture.md` §6.1bn.

  ### 5.10 Legal (`/api/legal`)
 
 | Method | Path | Role | Body / Params | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/legal/terms` | Public | — | `TermsDoc` (current version) | `legal_service.GetTerms` | §14.6 X-3 |
 | GET | `/legal/refund-policy` | Public | — | `TermsDoc` | `legal_service.GetRefundPolicy` | §14.6 X-3 |
 | POST | `/legal/terms` | Admin | `{content}` | `TermsDoc` (new version) | `legal_service.PublishTerms` | §12.7 |
 | POST | `/legal/refund-policy` | Admin | `{content}` | `TermsDoc` | `legal_service.PublishRefundPolicy` | §12.7 |

> **Implemented shape (2026-10-13).** The table above is the blueprint. In code
> there is **one** public route, `GET /legal/terms?type=<doc_type>`, and the
> blueprint's `/legal/refund-policy` alias is **not** served — the client reads
> `?type=refund_policy`.
>
> `doc_type` was widened by migration `081_legal_document_types.sql` from
> `('terms','refund_policy')` to also carry **`privacy`** (the DPDP Act §5
> notice), **`fee_schedule`** (what a buyer pays and to whom) and
> **`service_levels`** (the committed timelines), each published by
> `082_legal_document_publication.sql` as its own public URL `/privacy`, `/fees`
> and `/support-sla`. The DPDP notice previously existed only as a section inside
> the Terms row and was not independently linkable or indexable. Migration
> `083_site_page_contact_type.sql` adds **`contact`** and
> `084_site_page_contact_publish.sql` publishes `/contact`, so the operator +
> Grievance Officer page is a versioned document instead of code-only JSX.
>
> `internal/domain/system/legal.go` keeps a `legalDocTypes` **allowlist** (not a
> pass-through — the value is a SQL parameter) and normalises the parameter with
> trim + lowercase before checking it; an unknown type is a 400. The route name
> `GetTermsDoc`/`/legal/terms` is retained deliberately so the public read
> contract and its rate-limit class (`/api/legal/*`, AGENTS.md §3.9) are
> unchanged.
>
> **Reads (public, 6 doc types).** `GET /legal/terms?type=<type>` returns the
> current row; an unpublished but allowlisted type is a 404, not a 500. The
> structured operator facts are `GET /legal/company-profile` (the
> `system.app_config('company_profile')` JSON, read through the SECURITY DEFINER
> `fn_get_app_config`; an absent key returns `{}` and the client falls back to
> `lib/company.ts`). Both are under `/api/legal/*`, so both stay in the public
> rate-limit class and send `phttp.PublicCache`.
>
> **Writes (Super-Admin only).** The Site Pages console is served by
> `internal/admin/sitepages.go` (mounted in `admin.Handler.Routes`), all writes
> behind `requireSuperAdmin` and audited:
>
> | Method | Path | Role | Body | Why |
> |---|---|---|---|---|
> | GET | `/admin/site-pages` | admin/support | — | list all six with current version metadata |
> | GET | `/admin/site-pages/{key}` | admin/support | — | current version incl. content |
> | GET | `/admin/site-pages/{key}/history` | admin/support | — | recent versions (republish source) |
> | POST | `/admin/site-pages/publish` | Super Admin | `{key, content_html, version, effective_date}` | versioned publish |
> | GET | `/admin/company-profile` | admin/support | — | structured contact facts |
> | PUT | `/admin/company-profile` | Super Admin | `{profile}` | replace the facts; audited |
>
> `POST /admin/site-pages/publish` sanitizes the body first
> (`internal/platform/htmlsanitize` — allowlist p/h1-h3/ul/ol/li/blockquote/a/
> strong/b/em/i/u/s/strike/br/hr, href http/https/mailto/relative only, all
> active content dropped), then validates it (`internal/domain/system/validate.go`:
> 100–200 000 chars, `major.minor` version, `YYYY-MM-DD` effective date not more
> than 30 days ahead) and rejects a body containing active content with a clear
> 400. Publishing is one transaction — flip the old `is_current` row false, insert
> the new row, append the audit row — so a published version is never edited in
> place and the audit trail can never miss a publication. A duplicate
> `(doc_type, version)` (uk_terms_doc_version) is a friendly 409. Support can read
> the console but `requireSuperAdmin` refuses every write.
>
> `Repository.CurrentVersions` is **unchanged**: the admissions payment consent
> snapshot still records only the terms + refund-policy versions, so republishing
> a notice — or adding contact — can never break an admission. The other four
> document types are deliberately excluded from that snapshot.
 
 ### 5.11 Student Profile (`/api/student`)
 
 | Method | Path | Role | Body | Returns | Service | Why |
 |---|---|---|---|---|---|---|
 | GET | `/student/profile` | Student | — | `StudentProfile` (personal + academic + preferences) | `student_service.GetProfile` | §14.3 S-2 |
 | PATCH | `/student/profile/personal` | Student | Personal fields | `StudentProfile` | `student_service.UpdatePersonal` | §14.3 S-2 |

### 5.12 Student Guide / CRM (`/api/guide`, `/api/student/guide`)

`internal/domain/guide` follows handler → service → repository. The shared
`internal/domain/credits` package owns the AARVETHU Credits ledger and guidance
escrow; the guide domain delegates to it, and the internal mock gateway is used
only for consultant top-ups (never for students). Guidance is a marketplace:
`RequestGuidanceForStudent` creates a guide-agnostic 100-credit request, holds
the fee in escrow, and broadcasts it as an open lead to every consultant.
`crm.fn_acquire_lead` atomically debits the acquiring consultant, records the
acquisition, assigns the request and creates the `crm_students` enrollment, and
returns the student email. Revealing the student phone costs a further 100
credits, enforced idempotently inside `crm.fn_guide_reveal_contact`. Contact
share, profile act-as, application-draft act-as, and payment-driven CRM locking,
escrow settlement, reviews, and real act-as application submission cross role
boundaries only through grant/identity-checking SECURITY DEFINER functions.

The route families cover lead event/list/acquire/contact; guide and student
wallet read (consultant top-up); guide profile; student guidance request,
cancel, access, and review; CRM list/detail/stage/notes; grant-checked
profile/draft/eligibility/application work; and application-bound payment
handback. Request time debits the student into escrow, acquisition assigns the
ownerless hold to the consultant, cancellation refunds it, and guide completion
captures it as a payout. Admissions payment remains student-only; its observer
calls the CRM domain with the paid application id and publishes each affected
guide topic. Realtime dirty hints use `guide:requests:<guideID>`,
`guide:crm:<guideID>`, and the existing `notif:<studentEmail>` topic.

Additional endpoints: `POST /student/guide-requests`,
`GET /student/guide-requests`, `POST /student/guide/requests/{id}/cancel`,
`POST /student/guides/{id}/review`, `POST /guide/crm/{id}/complete`,
`POST /guide/act-as/{studentId}/eligibility`, and
`POST /guide/act-as/{studentId}/applications/submit`. The former public guide
directory (`GET /guides`, `GET /guides/{id}`), guide request decisions
(`GET /guide/requests`, `POST /guide/requests/{id}/accept|reject`) and student
top-up (`POST /student/guide/wallet/topup`) are removed.

(Showing lines 360-519 of 707. Use offset=520 to continue.)

### 5.12a "Ask a Guide" landing capture → lead marketplace (user-directed 2026-10-04)

See §5.22. `crm.guidance_requests.student_id` and `crm.leads`/`crm.lead_events`
`student_id`/`college_id` are nullable (migration 073): an anonymous landing
enquiry is a real, unbound guide-agnostic request (`student_id IS NULL`,
`fee_credits = 0`) announced as an open lead with `source='landing_request'`.
`crm.fn_acquire_lead` branches — a bound lead enrolls the student as before; an
unbound lead records the acquisition and assigns the request only, and the
enrolment is created later by `crm.fn_claim_landing_requests` when the visitor
registers / logs in with that mobile. `crm.fn_guide_reveal_contact` resolves the
mobile from `platform.users` (bound) or the captured `student_mobile` (unbound);
the price stays the flat 100 credits with no branch. Landing requests hold no
escrow, so cancel/complete skip the credits refund/capture when
`fee_credits = 0` (see §5.22).

### 5.13 AARVETHU Score engine, college earnings & trust console
(user-directed deviation, 2026-09-24)

`internal/domain/trustscore` is a bounded, rolling, append-only ledger on top of
the existing reward base:

    Final Score = clamp( ARVBase + SUM(active catalog.college_score_events), 0, 100 )

`Recompute` returns the `Health` breakdown (score, base, zone, active
penalties/bonuses); the score continues to be persisted on
`catalog.colleges.score` (single mutation path — the portal service recomputes
and writes on read). All weights, thresholds, caps and expiries are data-driven
from `system.app_config` (`score_penalty_config`, `score_bonus_config`,
`score_cycle_reset`, `support_contact`, `payout_cycle`, `growth_levels`,
`growth_tiers`) via `system.fn_get_app_config` and an in-memory `store.Store`
cache.

- **Penalties:** seat-update-stale, SLA-breach, paid-application-rejected, and
  admission-cancelled (with a warn → auto-suspend ladder that sets
  `catalog.colleges.partner_status='suspended'`, writes the append-only audit
  log and notifies admins).
- **Earn-back:** seat-update-streak, SLA-fast-response, admission-secured.
- **Scans:** `cmd/cleanup` runs `runTrustScan` hourly under an admin GUC tx —
  stale-seat and SLA scans, the monthly seat-update-streak earn-back
  (`ScanSeatStreaks`, one event per college per calendar month), full recompute,
  and payout-cycle close.
- **Seat-refresh nudge:** `SeatUpdateHealth` compares `catalog.colleges.seats_updated_at`
  to the configured `warn_hours` / `deduct_hours`; the portal payload exposes
  `seat_update_health` so the Seats tab can show the amber (warn) or red
  (deducted) banner before the hourly penalty lands.
- **Earn-back caps are monthly points budgets:** `RecordBonus` sums the last
  month's event weights (`SumWeightsSince`) and refuses to exceed `cap`, so a
  `+1 × 5, cap +5` rule can never over-pay.
- **Fee model (2026-09-24):** application fee = college fee (₹0–750, college-set)
  + flat ₹250 AARVETHU platform fee. `admissions.payments` stores the
  `college_fee` / `platform_fee` split and every paid application fee writes a
  `catalog.college_earnings` row; weekly cycles close into
  `catalog.college_payouts`.
- **Contact reveal:** `catalog.fn_college_app_contact` returns the masked (or
  revealed) applicant phone; `catalog.fn_college_reveal_contact` spends 100
  AARVETHU Credits once per application to reveal it (guidance-lead pattern).
- **Super-Admin console:** `GET/PUT /admin/trust-rules` (validated, audited,
  re-primes the rule cache **and re-scores every college immediately** via the
  wired rescore pass), `GET /admin/payouts`, `POST /admin/payouts/{id}/settle`.
- **Suspension enforcement:** `PortalHandler.requireCollege` rejects college-role
  mutations (non-GET) while `partner_status='suspended'` (403 + support copy);
  GET reads still render the banner. Admin/support callers bypass so a Super
  Admin can repair and restore the profile.

### 5.14 Sponsored college placement (`/api/college/sponsor`)
(user-directed deviation, 2026-09-25)

`internal/domain/sponsor` owns the college-facing sponsor console and the
server-side per-click billing. Credits live in the shared AARVETHU wallet
(`crm.wallets`, keyed by the college owner user); the ledger
`catalog.college_card_clicks` is append-only and written only by the SECURITY
DEFINER `catalog.fn_record_college_card_click` (single mutation path §3.5).

- **Endpoints (college role, RLS-scoped — anonymous → 401 via `phttp.RequireRole`):**
  - `GET /api/college/sponsor` → `{ sponsored, balance, credits_remaining,
    credits_spent_total, organic_clicks_30d, sponsored_clicks_30d, clicks[] }`.
    Every figure is a real SQL aggregate (no fabricated numbers); click rows
    carry no student identity.
- `POST /api/college/sponsor/topup {credits}` → validate 50–10000 →
    `payment.ProcessPayment` (internal mock gateway, `MOCK_TXN`) →
    `billing.Service.RecordCreditsPurchase` (one invoice, same txn) →
    `credits.Service.Grant(userID, n, "sponsor_topup", …, ref_id=invoice_id)`
    → set `catalog.colleges.sponsored = true` →
    `{ balance, txn_id, sponsored, invoice_number }`. Exact shape of
    `guide.Service.TopUp`.
- **Billing inside the existing lead event:** `guide.Service` gains a
  `ClickBiller` interface; `guide.Service.FireLead` calls
  `sponsor.Service.RecordCardClick` in the **same transaction** as the existing
  `crm.lead_events`/`crm.leads` insert. A card click is already the lead trigger,
  so no client change is needed for charging.
- **Click rule:** the first click by a student on a college on a given day is
  the billable/organic unit (`UNIQUE (college_id, student_id, click_date)`,
  mirroring the `crm.leads` per-day dedupe); repeats are no-ops. While
  `sponsored`, the click bills 1 credit (config `sponsor_config.click_price`)
  from the college wallet and writes a `sponsor_click` txn; at zero balance the
  placement **auto-pauses** (`sponsored = false`) and the click is recorded as
  organic. Organic clicks are free and unlimited.
- **RLS:** `clicks_college` (SELECT scoped to `app.current_college_id`),
  `clicks_admin` (admin/support ALL); no INSERT policy — only the SECURITY
  DEFINER function writes (owner pattern of 055). Append-only triggers
  (`fn_prevent_modify`) block UPDATE/DELETE.
- **Config:** `system.app_config.sponsor_config = {click_price, min_topup,
  max_topup}` read through `system.fn_get_app_config` (defaults in code:
  1/50/10000).
- **Migrations:** `056_sponsor_enums.sql` (`crm_wallet_kind` values
  `sponsor_topup`, `sponsor_click`), `057_college_sponsorship.sql` (table,
  RLS, function, config). Both run through the maintenance connection
  (`cmd/migrate/main.go`); `catalog.college_card_clicks` is FORCEd and added to
  `rls_unforce.go`.

Files: `server/internal/domain/sponsor/{model,repository,service,handler}.go`,
`server/internal/domain/guide/service.go`, `server/internal/router/router.go`,
`server/migrations/{056_sponsor_enums,057_college_sponsorship}.sql`,
`server/seed/seed.sql`.

### 5.15 Applicant profile (006/058) — college review dialog
(user-directed, 2026-09-26)

`GET /api/college/applications/{id}/student` (college role) returns one
applicant's full profile for the review popup. It is backed by the SECURITY
DEFINER `catalog.fn_college_applicant_profile(uuid)` (migration 058), guarded
exactly like `catalog.fn_college_app_contact` (055): college role + the
application must belong to the caller's college, otherwise no row. The mobile is
masked/revealed by the same `catalog.contact_reveals` lookup as 055, so the card
and the dialog can never disagree. The response is the student's own profile
shape (personal/academic/preferences) plus `student_code` — never
`platform.users.id`.

`admissions` list DTOs (`ListApplicationsForCollege`, `ListApplications`) select
the display code `COALESCE(u.student_id,'')` into `student_code`; the
`Application` struct's PK FK is `json:"-"`, so no API returns a student PK.

### 5.16 College billing (`/api/college/billing`)
(user-directed, 2026-09-26)

`internal/domain/billing` owns the college Billing & Credits console read path
and the invoice writer.

- **Endpoint (college role, RLS-scoped — anonymous → 401 via `phttp.RequireRole`):**
  `GET /api/college/billing` → one
  payload with `balance`, `credits_purchased_total`, `credits_spent_total`,
  `spent_by_kind{sponsor_click, contact_unlock}`, `ledger[]` (last 100
  `crm.wallet_txns`, left-joined to `catalog.college_invoices` on `ref_id`),
  `invoices[]`, `earnings{holdings, collected_total, platform_fee_total,
  next_payout_amount, next_payout_date}`, `earnings_rows[]`
  (`catalog.college_earnings`), and `payouts[]` (`catalog.college_payouts`).
  The earnings math mirrors `college_portal_repository.PortalEarnings` (same 7-day
  weekly cycle).
- **Invoice contract:** `catalog.college_invoices` is append-only, 1:1 with a
  credits purchase `txn_id`. `billing.Service.RecordCreditsPurchase` runs inside
  the sponsor top-up transaction (single mutation path §3.5), draws
  `ARV-INV-YYYY-NNNNNN` from `catalog.college_invoice_seq`, and uses the
  `sponsor_config.inr_per_credit` rate (default ₹1, Super-Admin tunable). The
  internal mock gateway collects no money, so invoices are `status='paid'`,
  `gateway='internal_mock'`, `tax_amount=0`, and print the sandbox line.
- **RLS:** `invoices_college` (SELECT own), `invoices_college_insert` (INSERT
  own), `invoices_admin` (admin/support ALL); FORCEd and added to
  `rls_unforce.go`. Migrations: `059_college_invoices.sql`.

### 5.17 Startup schema verification (`db.VerifySchema`)
(user-directed, 2026-09-26)

`internal/platform/db/schema.go` holds the boot-time schema contract: the
relations, database functions, migration-added enum labels, and migration-added
columns the server queries. `cmd/server/main.go` runs `db.VerifySchema` after the Postgres pool is
created and before the listener starts. If any object is missing it logs the
full list (with the copy-pasteable remediation command) and **continues
booting** — it does not exit (user-directed deviation, 2026-09-30). A deploy
whose binary is ahead of its migrations therefore boots with a loud warning
instead of returning `42P01` at request time; enforcement belongs to the manual
migration step, never to process startup (DEPLOYMENT.md §5).

- **Read-only and RLS-free:** it runs on the runtime `aarvethu_app` pool so it
  checks the same catalog the request path sees; `to_regclass`, `pg_proc`, and
  `pg_enum` are plain catalog reads that need no `app.current_*` context.
- **Registry:** `requiredRelations`, `requiredFunctions`, `requiredEnumValues`,
  and `requiredColumns` must be kept in sync when a migration adds a
  server-queried object. Migrations that only add enum labels (050, 056, 060)
  are covered by `requiredEnumValues`. `requiredColumns` maps a relation to the
  columns added by `ALTER TABLE` migrations and is checked via `pg_attribute`
  (user-directed, 2026-09-29b): a column-only migration such as 062
  (`admission_fee`) is otherwise invisible to the relation/function/enum
  checks, which is how `GET /college/portal` 500'd with SQLSTATE 42703 in
  production while `--verify` still passed.
- **Data-repair registry (user-directed, 2026-09-30b):** `data_repairs.go` is
  the counterpart for data-only migrations that create no schema object (067
  `067_public_college_profile_backfill.sql` and 070
  `070_repair_sasc_placement.sql`). Each `DataRepair` names its
  migration `File`, an operator `Name`, and an `Applied` SQL predicate;
  `MissingDataRepairs(ctx, pool)` returns the pending files in numeric order and
  `MergePendingMigrations(schema, data)` unions them with the object-mapped
  files. The predicate is scoped to the demo rows the repair writes, so a real
  deployment never false-alarms. `cmd/migrate --verify` exits non-zero on a
  pending data repair and `--apply-pending` applies it alongside the schema
  migrations. Before this, `--verify` passed green on a dark public catalog
  because 067 has no guard-tracked object to be missing. 070 exists because 067
  §6's `INSERT … WHERE NOT EXISTS` skipped SASC's pre-existing all-NULL
  placement row; both entries are tracked so a future replay cannot silently
  leave a partial catalog.
- **Dark-catalog observability:** `cmd/server` derives the "public catalog is
  empty" warning's remediation from `db.MissingDataRepairs`; the catalog service
  emits a throttled WARN (`Service.noteEmptyPublicRead`, atomic-gated once per
  5 minutes) when a public read returns zero rows; and
  `db.ProbeDependencies` adds a non-fatal, 60s-memoized
  `catalog:{verified,public,dark}` block to `/healthz` (`db.VisibilityCounts` +
  `ShouldWarnPublicCatalog`). `status` deliberately stays `ok` so Render never
  pulls the service (AGENTS §3.9); the block is for an external monitor or a
  human reading the health JSON.
- **Dark-catalog release gate (user-directed, 2026-09-30c):**
  `catalog_visibility.go` also provides `HiddenVerifiedColleges(ctx, pool)`
  (the verified, non-deleted colleges below the 100% gate, worst first) and the
  pure `DarkCatalogRemediationHint(verified, public, hidden)` runbook. The
  `--verify` path in `cmd/migrate` calls both and exits non-zero on a dark
  catalog, so the invariant is enforced before a release instead of only
  observed on `/healthz`. Division of responsibility: `data_repairs.go` only
  schedules specific demo-scoped repairs; this is the general catalog
  invariant, and it must not move into the repair registry (a
  `public_colleges > 0` predicate there would false-alarm a legitimate
  deployment).
- **069 recompute (user-directed, 2026-09-30c):**
  `069_recompute_profile_completion.sql` recomputes
  `catalog.colleges.completion_percent` with the correct FORCE-RLS window
  (un-force → UPDATE → re-force), fixing the latent no-op in 067 §9, and is
  routed to the owner pool by `needsSuperuser`. Idempotent; ends with a WARNING
  (never an abort) naming any verified college still below 100%.
- **Self-remediating hints (2026-09-27, corrected 2026-09-29):**
  `requiredObjectMigrations` maps every required object to the migration that
  creates it; `MissingSchemaObjects(ctx, pool)` is the read-only check and
  `PendingMigrations(missing)` turns its output into the ordered, de-duplicated
  remediation files. `VerifySchema` wraps `MissingSchemaObjects` and appends
  `RemediationHint(missing)` to its error. The hint is a pure, unit-tested
  function and now prints an executable runbook: it leads with `cd server`,
  names the target with `--confirm-host=<host-of-the-DSN>` (without it
  `cmd/migrate` always refuses a remote DDL run), prefers the one-command
  `go run ./cmd/migrate/ --apply-pending --confirm-host=…`, gives the equivalent
  per-file `--only=` commands in numeric order, and ends with `--verify`.
  `RequiredObjectMigration(object)` exposes the object→file mapping so
  `--apply-pending` can hard-fail an unmapped object instead of silently
  skipping it. `schema_test.go` proves every required object maps to a real file,
  that ordering/dedup is correct, and (`TestRemediationHintIsExecutable`) that
  the hint contains `cd server`, `--confirm-host=`, each pending file exactly
  once in order, `--apply-pending`, and `--verify`. `data_repairs_test.go`
  mirrors this for `DataRepairRemediationHint` and proves every `DataRepair.File`
  exists under `server/migrations`.

Files: `server/internal/platform/db/schema.go`,
`server/internal/platform/db/data_repairs.go`,
`server/internal/platform/db/catalog_visibility.go`,
`server/internal/platform/db/schema_test.go`,
`server/internal/platform/db/data_repairs_test.go`,
`server/internal/platform/db/catalog_visibility_test.go`,
`server/cmd/server/main.go`.

### 5.17a Migration safety harness (`cmd/migrate`)
(user-directed, 2026-09-27)

`cmd/migrate` gained read-only and target-assertion flags so a release can never
silently run against the wrong database (the failure mode behind the 2026-09-27
incident, DEPLOYMENT.md §5):

- `--verify` — connect to the target and run `db.VerifySchema`, then
  `db.MissingDataRepairs`, then the dark-catalog gate; prints the missing
  objects/pending data repairs and exits non-zero. Read-only pre/post release
  gate; honors `--local`. Since 2026-09-30b it no longer passes green on a dark
  catalog when a data-only repair (067) is pending, and since 2026-09-30c it
  also fails when `db.ShouldWarnPublicCatalog(verified, public)` is true
  (`verified > 0 && public == 0`): it logs the hidden colleges
  (`db.HiddenVerifiedColleges`) and prints `db.DarkCatalogRemediationHint`. This
  is the release gate the 2026-09-30b outage slipped through twice.
- `--plan` — list the migration/seed files that would run, ordered, without
  executing or connecting.
- `--dsn-env=NAME` — source the DDL DSN from an explicit env var, keeping the
  runtime `DB_DSN` at the non-`BYPASSRLS` app role.
- `--confirm-host=<host>` — required for any mutating run against a non-`--local`
  DSN; the run aborts when the DSN host does not match. It logs
  `target_host` / `database` / `role` and reports a per-file
  `applied | skipped` line plus `run complete applied=N skipped=M`.
- `--apply-pending` (2026-09-29; data repairs 2026-09-30b) — the
  self-remediating counterpart to `--verify`: connect, call
  `db.MissingSchemaObjects` and `db.MissingDataRepairs`, union the two file sets
  with `db.MergePendingMigrations` (numeric order), and if anything is pending
  apply exactly the migrations `PendingMigrations`/`RequiredObjectMigration` and
  the `dataRepairs` registry resolve (hard-failing an unmapped object) through
  the same per-file routing as a manual run, then re-run both checks and exit
  non-zero if still behind.
  It is mutating, so the `--confirm-host` gate applies, and it is rejected in
  combination with `--verify`/`--plan`/`--reset`/`--only`/`--demo`. The per-file
  routing (seed RLS `FORCE` toggle + owner-pool selection) lives in the shared
  `runFiles`/`needsSuperuser` helpers so the normal run, `--only`,
  `--migrations-only`, and `--apply-pending` cannot diverge; `needsSuperuser` is
  unit-tested in `cmd/migrate/main_test.go` (which also pins that 067 and 068 are
  merged and routable).
- **No deploy-time migration path (user-directed, 2026-09-30):** `render.yaml`
  has **no** `preDeployCommand` (the former Render pre-deploy added 2026-09-29
  was removed) and migrations never run from server startup. Since 2026-09-30
  the image ships **only** `/bin/server` — it does not build `/bin/migrate` or
  copy `migrations/`, so no Render/dashboard command can run a migration. The
  local tools (`--verify` / `--plan` / `--only` / `--apply-pending`) run from a
  developer machine against `server/.env` or an explicit owner DSN and are
  unchanged; the operator runs them manually per DEPLOYMENT.md §5. The boot
  guard is now log-only — it warns, it does not exit — so a deploy is never
  blocked by schema drift.

`resolveFiles` and `parseDSNHost` are pure helpers so file selection and host
parsing are testable without a database. Files: `server/cmd/migrate/main.go`.

### 5.18 College growth tiers (`/api/college/growth/unlock`)
(user-directed deviation, 2026-09-27)

`internal/domain/catalog` `PortalService` owns the college Growth Portal. The
tier ladder (Basic/Standard/Advanced/Premium) is gated on **confirmed
admissions made**; thresholds, credits and skip prices are data-driven from
`system.app_config.growth_tiers` (parsed into `trustscore.Rules.GrowthTiers`,
Super-Admin tunable via the `growth_tiers` trust-rules key).

- **Earned milestones (write-on-read):** `GET /api/college/portal` auto-completes
  every tier whose admissions threshold is already met and grants its credits
  once — the same write-on-read precedent as `trustscore.Recompute`. The grant is
  idempotent (`PRIMARY KEY (college_id, level)`).
- **Paid skip:** `POST /api/college/growth/unlock` (college role) completes any
  organically earned tiers first, then charges the internal mock gateway the next
  tier's `price_inr` and grants its credits immediately. Credits stay reserved
  for sponsored leads (the price is money, never credits). No invoice is emitted
  (invoices are credits-topup-specific); the mock `txn_id` is stored on the
  unlock row.
- **Single mutation path:** all grants flow through the SECURITY DEFINER
  `catalog.fn_record_growth_unlock(college, level, source, txn)` (migration 061),
  which resolves the college-owner wallet from `platform.users`, reads the
  configured credits, `INSERT … ON CONFLICT DO NOTHING`s
  `catalog.college_growth_unlocks`, and writes a `growth_bonus`
  `crm.wallet_txns` row (`ref_type='college'`) on first unlock.
- **Payload:** `growth` is now `{ tiers[], metrics[], current_tier,
  admissions_total, leads_total, credits_earned, next? }` (metric rows: confirmed
  admissions gate, total leads, AARVETHU Score, profile completion %, admission
  conversion %). Growth tiers **never** affect the AARVETHU Score (§12.2).
- **RLS:** `growth_unlocks_college` (SELECT own), `growth_unlocks_admin`
  (admin/support ALL); append-only (`fn_prevent_modify`); FORCEd and added to
  `rls_unforce.go`. Migrations: `060_growth_tier_enums.sql` (enum value
  `growth_bonus`), `061_college_growth_tiers.sql` (table, function, config).

### 5.x Admin config: growth + profile schema (migration 064, user-directed 2026-09-28)

- **Definition tables:** `system.{growth_levels,growth_metrics,profile_sections,
  profile_fields}`. The portal `growth` payload and the college profile form now
  read them through `internal/domain/configschema`; the old hardcoded tiers,
  bands and field maps are retired. `system.app_config.{growth_levels,
  growth_tiers,admission_fee_pct}` were deleted.
- **Endpoints:** `GET/PUT /admin/growth-levels`, `GET/PUT /admin/growth-metrics`
  (+ `sources[]` registry), `GET/POST/PATCH/DELETE /admin/profile-schema/`
  `{sections,fields}`; public `GET /profile-schema`; `profile_schema` embedded in
  `GET /college/portal`. Writes are super-admin only, validated by
  `configschema.Validate*` and audited.
- **Admission fee:** `payment_service.go` charges the college's listed
  `admission_fee` (schema-bounded), writes a `catalog.college_earnings` row with
  `platform_amount = 0`, and rejects an unset fee. `round(tuition × 0.1)` is
  gone (`GetCourseTuition` removed).
- **Score weights:** `ComputeARV` consumes `score_bonus_config` weights and
  returns `breakdown_max`; `PUT /admin/trust-rules` requires the four weights to
  sum to 100.
- **Level benefits (migration 066, 2026-09-30):** `system.growth_levels.benefits`
  JSONB replaces `unlock_text`. The `growth` payload contract gains
  `tiers[].benefits` and `next.benefits` (nil-safe `[]`); `ValidateGrowthLevels`
  bounds each list (≤8, ≤160 chars, no blanks/duplicates, error names the level).
  No new route — benefits ride the existing `PUT /admin/growth-levels`.
- **Files:** `server/internal/domain/configschema/*`,
  `server/internal/admin/{config,trust}.go`,
  `server/internal/domain/catalog/college_portal_{service,handler}.go`,
  `server/migrations/{064_admin_config_tables,066_growth_level_benefits}.sql`.

Files: `server/internal/domain/catalog/college_portal_{service,repository,handler}.go`,
`server/internal/domain/trustscore/{model,store}.go`, `server/internal/admin/trust.go`,
`server/internal/router/router.go`, `server/migrations/{060_growth_tier_enums,061_college_growth_tiers}.sql`.

### 5.19 Incident pipeline (`system.incident_log`)

An **incident** is an unexpected server or client failure worth investigating
(panic, 5xx, deduplicated browser crash). It is deliberately NOT
`system.audit_log` — the audit log stays the append-only user-action trail
(trust rule §12.8); incidents are a mutable investigation store
(`unresolved → resolved|ignored`) that is pruned by retention.

```
browser ──X-Request-ID──► Next /api rewrite ──► Render Go API
   ▲                                              │
   │ ERR-XXXXXXXX (friendly panel)   Recover ─┐    │
   │ X-Incident-Id header                      ├─ incident.Entry ─► bounded queue
   │                                Logger ────┘   (code now, row later) │ (1s / 50 rows)
   └── POST /api/incidents (keepalive)                              ▼
                                              system.incident_log (partitioned, RLS)
admin ?tab=incidents ◄── GET /api/admin/incidents* ◄──────┘
```

- **Capture is off-transaction.** The RLS middleware rolls the request
  transaction back on any status ≥ 400 (`middleware/rls.go`) — exactly the
  failures we record. `incident.Recorder` therefore batches onto its own pool
  connection. The queue is bounded and drops-on-full with a counter; write
  failures are warned and swallowed. Capture must never block or crash a
  response.
- **Middleware order is fixed** (`Recover → RequestID → Logger → …`). `Recover`
  is outside `Logger`, so panic capture lives in `Recover` (exactly one
  CRITICAL entry); non-panic 5xx capture lives in `Logger`. The
  `statusWriter.WriteHeader` hook mints the stable `ERR-XXXXXXXX` code (derived
  from `sha256(service|source|error_type|normalised message|route|status)`)
  synchronously, sets `X-Incident-Id`, and `Logger`/`Recover` enqueue the row.
- **Sanitisation is authoritative** (`incident.Sanitize`): emails, Indian
  mobiles, JWTs, bearer/basic tokens, `?token=`/`?otp=`, auth cookies, DSNs,
  ANSI escapes and long digit runs are redacted; messages/stacks are capped.
  Request bodies, email and card data are never stored.
- **Endpoints:** `POST /api/incidents` (unauthenticated, `IsIdentitySelfAuthPath`
  exempt from CSRF/Auth, 8KB body cap, strict/IP rate-limited, fingerprint
  dedupe); `GET /api/admin/incidents`, `GET /api/admin/incidents/metrics`
  (admin/support), `GET /api/admin/incidents/{id}` (admin/support),
  `PATCH /api/admin/incidents/{id}` (admin; audited to `system.audit_log`).
- **Schema (`068_incident_log.sql`):** enums `incident_severity` /
  `incident_source` / `incident_status`; `RANGE (logged_at)` partitions (13
  pre-created + DEFAULT); zstd on `stack_trace` guarded by a fallback; partial
  + BRIN indexes; RLS ENABLE (not FORCE, so the SECURITY DEFINER prune owner can
  DELETE); `system.fn_prune_incidents` and `system.fn_split_incident_default`.
- **Operations:** `cmd/server` warns (log-only) when the newest partition is
  < 30 days from its horizon or DEFAULT has rows; `cmd/cleanup` archives whole
  expired partitions to R2 gzip-JSONL
  (`incidents/YYYY/MM/incidents-*.jsonl.gz`), verifies by re-read, then prunes.
  Migrations are manual (§3.10) — a new month partition is an appended file.
- **Correlation:** every log line carries `service`/`env`/`release` (set by
  `platform/observability.Setup`); `RequestID` validates inbound
  `X-Request-ID`; every 5xx log line carries `request_id` + `incident_code`.
- **JSON crosses as a string, never `[]byte` (2026-10-11 fix).** The pool runs
  pgx `QueryExecModeExec` (`platform/db/postgres.go`), which sends parameters
  with no type OIDs and encodes them by Go type — `[]byte` becomes `bytea`
  (\x-hex) and Postgres rejects it with SQLSTATE 22P02 on a json/jsonb target.
  `incident.Store.entryArg("context")` therefore returns `string(json.Marshal(…))`,
  and every other json/jsonb parameter in the codebase goes through
  `platform/pgjson.Marshal` (or an explicit nil-guarded `string(v)`). The rule
  lives in the `pgjson` package doc; `incident/store_test.go`
  (`TestEntryArgNeverBindsRawBytes`, `TestEntryArgContextEncodesAsJSONUnderExecMode`)
  and `pgjson_test.go` are the regression guards. Before the fix, every 5xx and
  client-crash incident with a non-empty `Context` was silently dropped
  (`invalid input syntax for type json`) even though `X-Incident-Id` was minted.

Files: `server/internal/platform/incident/*.go`,
`server/internal/platform/observability/logging.go`,
`server/internal/domain/incidents/*.go`, `server/internal/admin/incidents.go`,
`server/internal/platform/middleware/{request_id,logger,recover}.go`,
`server/internal/platform/db/schema.go`, `server/cmd/cleanup/incident_archive.go`,
`server/migrations/068_incident_log.sql`.

### 5.20 Audit-log retention (user-directed §12.8 narrowing, 2026-10-01)

`system.audit_log` keeps its integrity property — a row is **never UPDATEd**
(`tr_audit_no_update` → `fn_prevent_modify`, untouched). DELETE is narrowed to
one path: rows older than `AUDIT_LOG_RETENTION_DAYS` (default 7) are removed by
a midnight-IST scheduler in the API process.

- **Scheduler** (`platform/db/audit_retention.go`, wired in `cmd/server` beside
  `StartKeepalive`): a pure wall-clock `time.Timer`, **no DB polling** and no
  `_last_run` marker. Boot computes `NextPruneRun(now, at, IST)` and sleeps; on
  fire it prunes, recomputes the next run and sleeps again. The cutoff is
  derived from the **scheduled instant** (`next − RetentionDays`), not
  `time.Now()`, so a process that was down at midnight self-heals on the next
  run (it clears ~8 days and the window re-establishes immediately).
- **Timezone:** `time.FixedZone("IST", +05:30)` — deterministic, no
  `LoadLocation` error path, India has no DST.
- **Env:** `AUDIT_LOG_PRUNE_ENABLED` (default true), `AUDIT_LOG_RETENTION_DAYS`
  (default 7), `AUDIT_LOG_PRUNE_AT` (`"HH:MM"` IST, default `"00:00"`). The last
  exists so the wiring can be verified locally without waiting a day; leave it
  unset in production.
- **Migration `071_audit_log_retention.sql`** (owner-pool via `needsSuperuser`):
  - `system.fn_audit_retention_guard()` replaces `fn_prevent_modify` on **only**
    the `tr_audit_no_delete` trigger; it raises unless
    `app.audit_prune='on'` **and** `OLD.created_at < app.audit_prune_cutoff`.
    `fn_prevent_modify` is left in place for the 12+ other append-only tables.
  - `audit_prune_delete` RLS DELETE policy, GUC-gated: `013_rls_force.sql`
    FORCEs RLS and the runtime role `aarvethu_app` is non-owner, so without a
    policy a raw DELETE would silently affect 0 rows.
  - `system.fn_prune_audit_log(before_ts)` SECURITY DEFINER (OWNER
    `neondb_owner`, EXECUTE to `aarvethu_app`) sets the GUCs with
    `set_config(..., true)` (transaction-local, so they cannot leak to a pooled
    connection's next request) and deletes `< before_ts`.
- **Failure is log-only.** A missing 071 function (a deploy that precedes the
  manual migration, §3.10) or a transient DB error logs a WARN and the loop
  continues — it can never take the API down. A disabled policy or malformed
  schedule logs once and returns a no-op stop.
- **Registry:** `db.requiredFunctions` + `requiredObjectMigrations` list
  `system.fn_prune_audit_log` and `system.fn_audit_retention_guard`, so
  `--verify` sees them and `--apply-pending` schedules 071.

Files: `server/internal/platform/db/audit_retention.go`,
`server/migrations/071_audit_log_retention.sql`,
`server/internal/platform/config/config.go`, `server/cmd/server/main.go`.

### 5.21 Landing hero image (`/api/landing/hero`) (user-directed 2026-10-04)

The home-page hero background is DB-backed, Super-Admin-managed content. It
lives in the existing `internal/domain/partners` package (which already owns the
R2 `ImageStore` interface, the pure-stdlib WEBP header parser, the presign
resolver and the audit-logging helper) rather than a new package.

- **Endpoints:**
  - `GET /api/landing/hero` (public, `phttp.PublicCache`) →
    `{hero:{object_key?,image_url,width?,height?,uploaded,updated_at?}}`. A
    missing slot returns an empty hero (`uploaded:false`, `image_url:""`) so the
    client renders its static fallback — never a 404.
  - `POST /api/admin/landing/hero/image` (admin, multipart `file`) → upsert +
    return the resolved hero.
  - `DELETE /api/admin/landing/hero/image` (admin) → clears the slot and deletes
    the R2 object.
- **Storage:** `system.landing_assets` (migration `072_landing_hero_image.sql`),
  keyed by `slot` (`CHECK (slot IN ('hero'))`). Public SELECT + admin ALL RLS,
  the `049_landing_partners` posture. No seed row: `object_key IS NULL` →
  client fallback, so a fresh database never renders a broken hero.
- **Upload rules:** WEBP only (extension + `image/webp` content-type must agree),
  ≤ 10 MB (`MaxHeroImageSize`). Deliberately **no** dimension/ratio gate — the
  header parser reads the real width/height for metadata only, so portrait 9:16
  is accepted; the client cover-crops any ratio.
- **Object key:** `landing/hero/<ts>.webp`; the replaced key is deleted on
  upload; the presign TTL is 24 h (longer than the partner logos' 1 h) because
  the hero is a public marketing asset and the page is ISR-cached for 60 s.
- **Rate limiter:** `GET /api/landing/hero` is in the public class
  (`isPublicRead`), so the public hero read never consumes the strict budget.
- **Audit:** "Landing hero image uploaded" / "…removed", resource `landing:hero`.

### 5.21a R2 object storage error shape & boot preflight (2026-10-11)

`internal/integration/r2/service.go` owns all R2 S3-compatible operations
(partner logos, college logo/cover/gallery, landing hero, `cmd/cleanup`
incident archiving). A misconfigured credential previously failed with a single
opaque line; it is now self-diagnosing.

- **Error shape.** `opError(op, key, status, body)` parses the S3 XML body
  (`<Code>`/`<Message>`) and returns
  `r2 <op>: <sentinel> (status=… code=… host=… bucket=… key=…): <message>`.
  It carries only non-secret object coordinates — never credentials. `Put`,
  `Delete` and `Get` all route through it.
- **Sentinels.** `ErrAccessDenied` wraps any 401/403/`AccessDenied` (signature
  verified, authorization refused) and `ErrBucketNotFound` wraps a 404. Callers
  match with `errors.Is` without importing the S3 error shape.
- **`HeadBucket(ctx)`** is a non-mutating signed `HEAD` on the bucket root.
  **`ProbeWrite(ctx)`** is the boot probe: it PUTs a 1-byte
  `_preflight/probe.txt` then DELETEs it, proving the credential is authorized
  to **write** the configured bucket. `cmd/server` runs `ProbeWrite` once in a
  background goroutine with a 5 s timeout at boot (log-only — never blocks or
  fails boot, §3.10 spirit) and logs `r2 preflight ok` or `r2 preflight failed`
  with a remediation pointer to `docs/DEPLOYMENT.md` (R2 403 triage). A HEAD
  alone passed a read-only token or a bucket-scope mismatch, so the write probe
  closes that blind spot; this also heals the previously silent 403s in college
  media uploads, hero upload and `cmd/cleanup`.
- **Test:** `internal/integration/r2/service_test.go` drives a `httptest`
  server for the 403/404/OK/mock paths, including `ProbeWrite`.

### 5.22 "Ask a Guide" landing capture (`/api/landing/guide-request`)
(user-directed 2026-10-04)

The landing "confusion band" gains a single anonymous capture control. It reuses
the existing guidance marketplace end to end — one lead marketplace, one
acquisition path, one consultant UI, one credits rule — instead of bolting on a
parallel enquiry store. Migration `073_landing_guidance_request.sql`.

- **Endpoint:** `POST /api/landing/guide-request` (unauthenticated) → `201
  {request_id, created}`. Fields: `name` (1–120), `mobile` (`^[6-9]\d{9}$`),
  `email`, optional `message` (≤1000), optional `college_id`, and a hidden
  `website` honeypot. A non-empty honeypot returns a benign `{created:false}`
  with no write. The body is capped at 4 KB; no PII is ever echoed back.
- **Middleware:** added to `IsIdentitySelfAuthPath` (CSRF/Auth exempt — an
  anonymous visitor has no double-submit pair) and `isCredentialPath` (mints the
  signed `aarvethu_cid` per-browser bucket + the credential per-IP ceiling).
  It is a POST, so it is deliberately **not** in the `public` read class; abuse
  is bounded by the strict limiter.
- **Write path:** the unauthenticated insert cannot pass FORCE RLS, so it runs
  through the SECURITY DEFINER `crm.fn_capture_landing_request` (owner
  `neondb_owner`, revoked from PUBLIC, granted to `aarvethu_app`) — the
  `platform.fn_create_student_profile` (019) pattern. It validates, dedupes on
  `idx_guidance_anonymous_unique` (`(student_mobile, college_id) NULLS NOT
  DISTINCT WHERE student_id IS NULL`; a duplicate submit returns the existing
  row with `created=false`), and inserts the request + an open lead
  (`source='landing_request'`, `price_credits = 100`) + a lead event.
- **No escrow:** a landing request has `fee_credits = 0` and **no**
  `crm.credit_holds` row (nothing was charged). `CancelRequest`/`CompleteRequest`
  read `fee_credits` and skip `fn_refund_hold`/`fn_capture_hold` when it is 0;
  a bound, paid request is unaffected. Acquisition still costs the consultant the
  standard 100 credits and contact reveal the standard 100 credits.
- **Claim:** `crm.fn_claim_landing_requests(p_user, p_mobile)` binds every
  unbound request for that mobile (`student_id` set, `claimed_at` stamped),
  backfills `crm.leads.student_id`, and creates the `crm_students` enrolment if a
  consultant already acquired it. Called best-effort by identity `Register` and
  `VerifyOTP` through the narrow `Claimer` interface (identity never imports
  crm). Login announces nothing before OTP — silent binding preserves the §3.4
  enumeration surface (the `EmailCheckResponse` precedent).
- **Acquisition branch:** `crm.fn_acquire_lead` records the acquisition + assigns
  the request for an unbound lead (no `crm_students` insert — `student_id` is
  NULL); a bound lead keeps the original debit/assign/enroll + escrow-ownership
  path.
- **Reveal:** `crm.fn_guide_reveal_contact` resolves the mobile via
  `COALESCE(platform.users.mobile, guidance_requests.student_mobile)`, so an
  unbound lead's phone reveal works at the same flat 100 credits.
- **Guard:** `requiredColumns["crm.guidance_requests"] += {student_mobile,
  claimed_at}` and both new functions are in `requiredFunctions` /
  `requiredObjectMigrations` (073); a Go test asserts the widened
  `leads_source_check` / `lead_events_source_check` accept `'landing_request'`
  (constraint text is invisible to `VerifySchema` — the 062 lesson, §5.17).

### 5.23 Admin-managed college categories (`074_college_categories.sql`)
(user-directed 2026-10-10)

Classification was a single free-text `catalog.colleges.institution_type` column
and the categories the UI showed were derived by `GROUP BY` over verified
colleges (`lib/india.ts INSTITUTION_TYPES` was the only list). Migration 074 makes
categories a Super-Admin-authored taxonomy with many-to-many membership while
keeping `institution_type` as a **derived mirror** (the `min_tuition` pattern):
the column is written only as the NAME of the college's primary category, so the
063/064 completion gate, `idx_colleges_search`, the config allowlist,
`adapters.go` and the compare picker keep working unchanged.

- **Tables.** `system.college_categories` (`slug` unique + regex CHECK, `name`
  2–60 + case-insensitive unique, `icon`, optional `#RRGGBB` `color`, `active`,
  `sort_order`); `catalog.college_category_links` (`PK(college_id, category_id)`,
  one `is_primary` per college via partial unique index, `category_id` FK
  `ON DELETE RESTRICT`). Index `idx_college_category_links_category (category_id,
  college_id)` serves the category→college hot path.
- **RLS.** `system.college_categories`: SELECT open, admin-only writes. Links:
  SELECT open (rows are bare UUIDs; every public read joins the verified+not-deleted
  filter), college-own and admin/support writes. Both FORCE, seeded with the owner
  NO FORCE window (052/064 pattern).
- **≥1 invariant.** `catalog.fn_guard_category_min_one` is a **deferred** constraint
  trigger (`AFTER INSERT OR DELETE`, `INITIALLY DEFERRED`) so a replace can
  delete-all then insert in one tx; a college that no longer exists is exempt
  (hard-delete cascade). A CHECK cannot express "≥1 child row".
- **`platform.fn_create_college`** now takes `p_category_ids UUID[]` (was
  `p_institution_type TEXT`); it validates 1–8 active ids, inserts `institution_type`
  = the primary category's name, and inserts one link per id (`is_primary` on the
  first) in the same SECURITY DEFINER call. Callers: identity `Register` and admin
  `CreateCollegeAccount` now pass `categoryIds`/`category_ids`.
- **Public read.** `GET /api/colleges/categories` (`catalog.ListCategoryCounts`)
  returns every active category with `id/slug/icon/color` and its verified-college
  count (LEFT JOIN, zero-count rows included). The response is additive to the old
  `{category,count}` shape, so the ISR payload and cache key are unchanged.
- **Search.** `SearchFilters.Category` (`?category=<slug>`) adds
  `EXISTS (SELECT 1 FROM catalog.college_category_links l JOIN system.college_categories cc
  ON cc.id=l.category_id WHERE l.college_id=c.id AND cc.slug=$n)` — the only way a
  college matches a secondary category. The legacy `?institutionType=` path is kept
  (it now means "primary category").
- **College write path.** `PUT /college/categories {category_ids}` (portal
  handler/service/repo) replaces membership in one tx and updates the mirror; the
  portal payload carries `categories:[{id,slug,name,icon}]`. `PUT` is used (not a
  PATCH section) so it never collides with the `PATCH /college/{section}` loop.
- **Admin CRUD.** `GET/POST /api/admin/college-categories`,
  `PATCH/DELETE /api/admin/college-categories/{id}` via `configschema`
  (`CollegeCategory`, icon allowlist, slug/name/color validation). Delete of an
  in-use category → FK 23503 → HTTP 409 ("deactivate instead"). Writes are
  Super-Admin only and audited.
- **Guard.** `requiredRelations` + `requiredObjectMigrations` gain both tables
  (074); `needsSuperuser` routes 074 through the owner pool; the data-repair
  registry tracks 074 (its predicate only proves the relation exists — it must not
  name the table in a subquery before it exists, which would abort `--verify`).
  `seed/seed.sql` rebuilds the link rows after its TRUNCATE CASCADE.

### 5.24 Auth: web-owned email OTP, Google (GIS) students, Go session-mint bridge, OTP-only staff login, mobile-verify gate (user-directed 2026-10-11; restructured 2026-10-11b; Google students 2026-10-12)

The email OTP **lifecycle** (generate → store → mail → verify) lives in the web
client on Vercel, not the Go server (user-directed 2026-10-11b: "Server SMTP
Out, Vercel + Nodemailer In"). The server owns only the trusted **session mint**
at the end of the flow. Migration `075_auth_otp_and_attempts.sql` is **unchanged
and retained** — no retirement migration: `platform.email_otps` +
`platform.fn_email_otp_store`/`fn_email_otp_consume` are now called by the
Vercel handlers instead of Go, so the DB security posture (hashed, single-use,
expiring, attempt-capped, resend-cooldown) is preserved exactly. 077 appends the
staff role widening (below); 078 adds the Google student link (`google_sub`) and
drops the retired Clerk `clerk_id` column.

- **Users columns.** `platform.users.email_verified_at`, `mobile_verified_at`
  (both nullable). `email_verified_at` is set by the mint bridge on the first
  successful OTP; `mobile_verified_at` when the student mobile gate passes.
  `platform.users.google_sub` (nullable + partial unique index, migration 078) is
  the stable Google account id (ID-token `sub`) linked at first Google login.
- **`platform.email_otps`** — short-lived, hashed codes. Called from Vercel
  (`client/web/src/lib/otp/store.ts`, `OTP_STORE_DSN`, `aarvethu_app` role):
  `fn_email_otp_store` enforces the resend cooldown; `fn_email_otp_consume`
  verifies + increments attempts + stamps `consumed_at`. Migration 077 widens the
  role allowlist to `('student','guide','college','admin','support')` and
  re-creates both writers' `SECURITY DEFINER` bodies with the same guard.
- **`platform.login_attempts`** — deduplicated `(email, attempted_role)` feed.
  Still written by Go `identity.CheckEmailRegistered` via
  `fn_record_login_attempt` (best-effort), so `/admin/login-attempts` and the
  support college slice are preserved unchanged.
- **Endpoints.**
  - `POST /api/auth/email/otp/request {email, role}` — **Vercel** App Router
    handler (`client/web/src/app/api/auth/email/otp/request/route.ts`):
    generate + `fn_email_otp_store` + Nodemailer `sendMail` (`SMTP_*`,
    `SMTP_SENDER` = AARVETHU). Takes precedence over the `/api/:path*` rewrite.
  - `POST /api/auth/email/otp/verify {email, role, otp}` — **Vercel**
    handler: `fn_email_otp_consume`, then calls the Go bridge.
  - `POST /auth/email/otp/mint {email, role}` — **Go** bridge
    (`identity.Handler.EmailOTPMint`). Authenticated by `X-Internal-Signature`
    (HMAC-SHA256 over the raw body with `OTP_EMAIL_SECRET`) + a ±5 min
    `X-Internal-Timestamp`; never browser-callable. Auto-creates students (+500
    credits, profile stub, landing claim), sets `email_verified_at`, issues
    cookies and returns `{user, access_token, refresh_token}` (the web consumes
    the cookies; mobile stores the bearer tokens). `role` may also be
    `admin`/`support` for the isolated staff portals: an existing staff row is
    required (never auto-provisioned) and an unknown email is a 404
    `not_registered`. A registered email used from the wrong surface returns a
    403 `{error, code: ROLE_MISMATCH, actualRole}` (user-directed 2026-10-13) —
    the OTP was already consumed, so mailbox ownership is proven and the login
    page can name the role and route to its portal; the pre-credential
    `POST /auth/email/check` stays boolean-only so anonymous probing still learns
    nothing. No one can mint a privileged session from an arbitrary email
    (`077_staff_email_otp.sql`).
  - `POST /api/auth/google/mint {idToken, nonce?}` — **Vercel** App
    Router handler (`client/web/src/app/api/auth/google/mint/route.ts`) for the
    **Student** tab (user-directed 2026-10-12). Verifies the Google ID token
    locally with `jose` (RS256 against Google JWKS
    `https://www.googleapis.com/oauth2/v3/certs`; then `aud ===`
    `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `iss ∈ {accounts.google.com,
    https://accounts.google.com}`, `exp`, `email_verified === true`, `sub`
    present, and the client `nonce` when sent), then calls the Go bridge. 4 KB
    body cap, 401 on a bad token, 503 when the client id is absent; the raw JWT
    is never logged. The browser only ever calls this route.
  - `POST /auth/google/mint {google_sub, email}` — **Go** bridge
    (`identity.Handler.GoogleMint`). Same
    `X-Internal-Signature`/`X-Internal-Timestamp` HMAC proof as
    `/auth/email/otp/mint`. **Student-only**: a Google-verified email that
    resolves to guide/college/staff is rejected `403 {code: ROLE_MISMATCH,
    actualRole}` (user-directed 2026-10-13) so the web Student tab routes the
    user to that role's portal. `MintGoogleSession` resolves by
    `platform.users.google_sub` then the verified email, auto-provisions a
    student (unusable `!` password marker; students start at 0 credits, V4.0 §13), links `google_sub`
    (`078_google_student_identity.sql`), sets `email_verified_at`, claims landing
    requests, writes the `Login` audit row (resource `google`), issues cookies and
    returns `{user, access_token, refresh_token}`. Mobile keeps the email-OTP flow
    (Option A).
  - `POST /auth/student/mobile/request {mobile}` / `POST /auth/student/mobile/verify
    {idToken | mobile+otp}` — authenticated. Request validates the 10-digit Indian
    shape. Verify has two paths: the primary Firebase path proves the ID token
    against Google's public JWKS (`securetoken@system.gserviceaccount.com`,
    `sign_in_provider='phone'`) and normalizes E.164 to 10 digits; the dev-mock
    path accepts a `{mobile, otp}` body when `OTP_MOCK_ENABLED=true` (default
    in non-production; production forces it off — `config.go:351`,
    `mobile_service.go:60`) or when `QA_TEST_ACCOUNTS_ENABLED=true` allows the
    five seeded QA accounts (`config.go:355,444`), and `otp` equals
    `OTP_DEV_CODE` (default `123456`), stamping the shape-valid mobile directly.
    Both paths then call `fn_stamp_mobile_verified` and re-issue tokens with
    `mv=true`. `FIREBASE_PROJECT_ID` is the only credential; empty → 503 (Firebase
    path only), invalid token/wrong dev OTP → 401, duplicate live mobile → 409.
    `resolveVerifiedMobile` isolates the two paths for unit testing.
  - **Mobile proof at student registration** (user-directed 2026-10-25):
    `POST /auth/register` accepts `mobileFirebaseIdToken` for `role=student`. When
    present, `Service.Register` verifies it with the SAME Firebase verifier/JWKS
    path as `/auth/student/mobile/verify`, requires the proven 10-digit number to
    equal the submitted `mobile`, skips the `OTP_DEV_CODE` check, and calls
    `fn_stamp_mobile_verified` on the new row inside the registration
    transaction. The account response already carries
    `mobile_verified_at`/`needs_mobile_verification=false`, so the web `/register`
    student never hits the post-login 428 gate. Without the token the existing
    mock-OTP path is unchanged for the mobile app; duplicate mobile/email unique
    violations map to 409 instead of 500.
  - **Staff (admin/support) are OTP-only** (user-directed 2026-10-12): the
    isolated `/superadmin` | `/supportadmin` portals call the same
    `/api/auth/email/otp/{request,verify}` Vercel routes with `role` = the portal,
    then the same Go bridge. The former `POST /auth/staff/login` password route,
    `StaffLoginRequest`, `Service.StaffLogin`, `SetStaffPassword` and the console
    "reset password" branch were deleted; staff rows carry the unusable `!` marker
    (migration 077) so no password path can ever authenticate them. A new
    superadmin is still created by an existing superadmin via `POST /admin/users`.
- **Mobile gate.** `identity` mints the JWT `mv` claim; middleware exposes
  `pmw.GetMobileVerified(ctx)`; `phttp.RequireMobileVerified` returns **428** from
  gated student handlers (`student`, `admissions`). The web maps 428 to
  `/verify-mobile`; the mobile app routes to `VerifyMobileScreen`.
- **Guide registration.** `Register` accepts `role='guide'` (email + 8-char
  letter+number password + name) and creates `platform.users` plus a profile stub
  via `platform.fn_create_guide_profile` (SECURITY DEFINER; `crm.guide_profiles`
  is FORCE-RLS and the form is unauthenticated).
- **Staff management.** `GET/POST /admin/users`, `PATCH/DELETE /admin/users/{id}`
  (super-admin only; role ∈ admin/support), `GET /admin/login-attempts?role=`
  (admin: both slices; support: college only). Guide CRUD at
  `GET/POST /support/guides`, `PATCH/DELETE /support/guides/{id}` (admin+support via
  the new `guide_profiles_support` RLS policy). Every write is audited.
- **Removed from Go.** `identity.OTPMailer`/`SMTPMailer`/`devLogMailer`,
  `config.EmailConfig`, `RequestEmailOTP`/`VerifyEmailOTP`, the legacy
  `/auth/otp/{request,verify}` mobile login, and the `EMAIL_OTP_*`/`SMTP_*`
  server knobs. The mobile gate is primarily Firebase Phone Auth, with a
  dev-mock branch: `MOBILE_OTP_MOCK`/`mobileOTPMock` remain removed, but
  `OTP_DEV_CODE`/`OTP_MOCK_ENABLED` now govern the mobile-gate dev mock
  (ACCEPTED `{mobile, otp}` on `/auth/student/mobile/verify`, 2026-10-29).
  Student registration no longer requires an OTP.
- **Vercel env.** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`,
  `SMTP_SENDER`, `OTP_EMAIL_SECRET`, `OTP_STORE_DSN`, `API_INTERNAL_URL` (see
  `client/web/.env`). `OTP_EMAIL_SECRET` must match the value on Render.
 - **Guard.** 075 routes through the owner pool (`needsSuperuser`); schema relations/
   columns/functions registered in `db.schema`; `fn_create_guide_profile` added to
   `requiredFunctions`. 077 (staff OTP role widening) also routes through the owner
   pool and is tracked in `db/data_repairs.go` so `--verify`/`--apply-pending` see it.
- **Pre-session `platform.users` writes (migration 088, P0 fix 2026-10-18).**
   Registration and both mint bridges write `platform.users` before a session
   exists. `platform.users` is ENABLE-not-FORCE RLS with SELECT-only
   (`users_auth_lookup`/`users_self`/`users_refresh_lookup`) + admin
   (`users_admin`) policies and no guest policy (013), so as the non-owner runtime
   role (`aarvethu_app`) the direct `INSERT` (CreateUser) was denied 42501 and the
   direct `UPDATE`s (SetEmailVerified/SetGoogleSub/SetMobileVerified) silently
   affected 0 rows. Those writes now run through the narrowly-scoped SECURITY
   DEFINER functions `platform.fn_create_user` / `fn_stamp_email_verified` /
   `fn_stamp_mobile_verified` / `fn_link_google_sub` (owned by `neondb_owner`,
   execute to `aarvethu_app`), the same pattern as 019/020/075; `fn_link_google_sub`
   returns an explicit outcome so a denied update can no longer masquerade as
   `ErrGoogleLinked`. 088 re-asserts `NO FORCE` on the table, routes through the
   owner pool, and registers the four functions in `db.schema`. Service/handler
   contracts (Register, both mints, `ROLE_MISMATCH`, `not_registered`) are
   unchanged; institutional-email policy, grandfathering and anti-enumeration are
   untouched.


#### 5.24a Proof-only email verification + Valkey OTP store (user-directed 2026-10-13)

- **Two OTP families, never conflated.** The login routes
  (`/api/auth/email/otp/*`) still mint a session (keyed by role). The new
  **proof-only** routes `POST /api/auth/email/verify/request` and
  `POST /api/auth/email/verify/confirm` (`client/web/src/app/api/auth/email/verify/*`)
  prove mailbox ownership for a form, mint **no** session, and are keyed by a
  purpose from `client/web/src/lib/otp/purposes.ts`
  (`verify:guide-register|college-login|college-official|college-rep|landing|staff-create|partner-request|college-profile-edit`).
  Confirm returns `{verified:true, verificationToken}`.
- **`verificationToken`.** `<exp>.<hex hmac>` over `email|purpose|exp`
  (SHA-256 HMAC, `OTP_EMAIL_SECRET`), 15-minute TTL, minted by
  `client/web/src/lib/otp/crypto.ts:signVerificationToken`.
- **Go enforcement (`internal/platform/emailverify`).** The handler recomputes
  the HMAC and rejects a missing/tampered/wrong-purpose/expired token:
  `identity.Handler.Register` for `role=guide` (`verify:guide-register`) and
  `role=college` (`verify:college-login` on the login email +
  `verify:college-official` on the official email + `verify:college-rep` on the
  optional representative email when supplied),
  `guide.Handler.CaptureLandingRequest` for `verify:landing` (the honeypot stays
  silent — a trip returns the benign success before any check),
  `partnerreq.Handler.Capture` for `verify:partner-request` (the honeypot stays
  silent the same way), and the college portal
  (`catalog.PortalService.UpdateBasicDetails` + `UpdateSection`) for
  `verify:college-profile-edit` — a changed college-owned email (`official_email`
  / a schema `input_type='email'` field such as the representative email) must
  present a valid token; staff-typed edits skip it (Option A). Enforcement is
  active whenever `OTP_EMAIL_SECRET` is set; the client can never assert "verified"
  on its own (trust rule §3.4).
- **Valkey OTP store.** The web OTP state moved from `platform.email_otps` to
  Valkey (`client/web/src/lib/otp/valkey-store.ts`, `valkey.ts`): atomic Lua
  store/consume, native 10-minute TTL, `otp:*` keys carrying a SHA-256 hash of
  the email, an expiry tombstone preserving the `410 expired` outcome, and
  attempt cap + resend cooldown preserved. Selected by `OTP_STORE_BACKEND=valkey`
  or `OTP_VALKEY_URL`; the DB adapter (`lib/otp/store.ts`) and 075's functions/
  table are **retained unchanged** for rollback and local dev (`OTP_STORE_BACKEND=db`).
  The web rate-limit/strike counters move to the same Valkey with an in-memory
  fallback. Fail-closed: a selected-but-unreachable Valkey returns the friendly
  5xx path and never silently writes to the DB. Migration
  `079_otp_valkey_cutover.sql` is an intentional no-op record (no DDL; the table
  is not dropped). Client surface: `EmailOtpField` +
  `hooks/use-inline-email-otp.ts` (see `docs/client-web-architecture.md` §6.1).

#### 5.24b Institutional-email policy for college / organisation identities (user-directed 2026-10-16)

- **One Go source.** `internal/platform/collegeemail` owns the exact, lower-cased
  host blocklist (`gmail.com`, `googlemail.com`, `yahoo.*`, `outlook.*`,
  `hotmail.com`, `live.*`, `msn.com`, `icloud.com`, `me.com`, `mac.com`,
  `rediffmail.com`, `zoho.com`, `zohomail.com`, `protonmail.com`, `proton.me`,
  `tutanota.*`, `yandex.*`, `aol.com`, `gmx.*`, `mail.com`, `inbox.com`,
  `yeah.net`) plus `Domain`, `IsFreeMail`, `IsInstitutional`, `Message`
  (college) and `OrganisationMessage`. It is a policy, never DNS/MX: a college on
  Google Workspace / Zoho Mail (`user@sasc.edu.in`) stays allowed; only the
  provider's own host is blocked (`user@gmail.com.evil.com` is allowed). Mirrors:
  `client/web/src/lib/college-email.ts`, `client/mobile/src/lib/college-email.ts`.
- **Where enforced.** `identity.Register` rejects a free-mail college login
  email **and** official email with 400 (representative email exempt;
  unconditional — never gated on `OTP_EMAIL_SECRET`).
  `identity.MintEmailSession` refuses an **unknown** free-mail college with
  `403 {code: INSTITUTIONAL_EMAIL_REQUIRED}` (before the generic
  `not_registered`) but **grandfathers a registered one** (slog breadcrumb, no
  lockout) — the login mint is the authoritative gate. `admin.CreateCollegeAccount`
  now calls `collegeemail.IsFreeMail` (the local 6-entry map is deleted).
  `catalog.PortalService.requireEmailProof` rejects a **changed** official /
  schema email that is free-mail (the check runs even when the proof-token secret
  is unset; the representative `email` field is exempt). `partnerreq.Capture`
  rejects a free-mail contact for the learning/career tracks (guide is exempt).
  The web-side pre-send gates are §6.1bi of the client doc.
- **Support visibility.** A blocked/legacy event is logged PII-lightly
  (`otp_request_college_freemail`, `otp_verify_college_freemail`, and the Go
  `legacy freemail college login` warn with the domain only); unregistered
  college probes still land in `platform.login_attempts` via
  `/auth/email/check`. No new table and no migration (policy only).
- **Preserved.** `ROLE_MISMATCH`, session cookies/bearer tokens, rate-limit
  classes, `login_attempts` semantics, `CurrentVersions` payment snapshot, RLS
  and the manual-migration cadence (§3.10) are untouched.

### 5.25 Inbound partner-request intake (`/api/partner-requests`) (user-directed 2026-10-13)

The public `/partner` hub collects interest across four tracks. The **college**
track keeps the real registration flow (`POST /auth/register role=college`); the
three lightweight tracks (guide / learning / career) submit here.

- **Routes.** `POST /api/partner-requests` is public, CSRF-exempt
  (`IsIdentitySelfAuthPath`), strict/IP rate limited (`isCredentialPath` mints a
  signed client cookie so it buckets per browser) and capped at **4KB**. A hidden
  `trap` honeypot returns a benign `{created:false}` without persisting. The
  response is `{id, created}` — **never PII**.
- **Admin.** `GET /api/admin/partner-requests?kind=&status=` and
  `PATCH /api/admin/partner-requests/{id}` are **admin-only** (support is not
  sufficient). Status is one of `pending|contacted|approved|rejected`; each
  decision appends to `system.audit_log`.
- **Domain.** `internal/domain/partnerreq` (model / repository / service /
  handler) — handler → service (validate) → repository → audit (§3.5). The
  service re-validates kind, name (≤120), email shape, optional 10-digit mobile,
  org (≤160), website (≤300) and message (≤1000) before any write. The learning
  and career tracks additionally require the contact email to be on a
  non-free-mail domain (`collegeemail.IsInstitutional`, user-directed
  2026-10-16); the guide track stays free-mail friendly. The handler
  additionally HMAC-verifies `emailVerificationToken` (`verify:partner-request`)
  when the honeypot is empty and `OTP_EMAIL_SECRET` is set — this is the only
  public capture with a real acted-on email, so mailbox proof is mandatory
  (user-directed 2026-10-13).
- **Storage.** `system.partner_requests` (migration `080_partner_requests.sql`),
  RLS ENABLE + FORCE with an admin-only policy and **no public policy**; the
  unauthenticated insert goes through the SECURITY DEFINER
  `system.fn_create_partner_request` (owned by `neondb_owner`), the same
  narrowly-scoped privileged-write pattern as the "Ask a Guide" capture (§5.22)
  and partner registration (§5.1). 080 routes through the owner pool
  (`needsSuperuser`); the relation and function are registered in `db.schema` so
  `--verify`/`--apply-pending` see them.
- **Client.** `hooks/use-partner-request.ts` (public mutation) and the admin
  `PartnerRequestsPanel` (`?tab=requests`). See
  `docs/client-web-architecture.md` §6.1be.

### 5.26 Strict course taxonomy — degree + branch + shortform (user-directed 2026-10-16)

A course identity is **exactly** `degree + branch + shortform`, and it is
**platform-owned**: a college picks a definition, it never designs a course.

**The failure this removes.** The identity used to be college-typed free text
(`name`, `degree`, `department`). Three separate copies of one regex then
classified that text into ug/pg/diploma/phd — the `?courseLevel=` filter
(`catalog.SearchColleges`), the sidebar counts
(`platform.fn_public_search_facets`, 030) and the same CASE inside 063's public
aggregates — so `"btech "` and `"B.Tech"` produced a filter that disagreed with
its own count badge. Consultant lead matching had the same class of bug in
`guide.ListLeads`/`EligibleGuideIDs`, which did
`co.department ILIKE '%'||specialty||'%'`: a college renaming "Computer Science"
to "CSE Dept" silently unmatched every consultant.

**Storage** (`086_course_taxonomy.sql`, owner pool via `needsSuperuser`):

- `catalog.course_definitions` — `UNIQUE(degree, branch, shortform)` **and**
  `UNIQUE(degree, shortform)`; `level` is TEXT + CHECK (`ug|pg|diploma|phd`),
  RLS ENABLE+FORCE with SELECT-open + admin-write policies. Seeded with 66 rows
  across 27 degrees as *data*, not policy.
- `catalog.courses.course_definition_id` — FK ON DELETE **RESTRICT**, so
  deleting a definition a college offers fails loudly instead of orphaning it.
- Backfill is exact-match first, then **mints a definition from the row's own
  free text** for anything unmatched (classified with the legacy regex, so a
  typo'd degree keeps the bucket it had) — and reports any row it still cannot
  map via `RAISE NOTICE` rather than failing.
- The derived mirrors (`name`, `degree`, `duration`) are rewritten from the
  definition, so they can no longer drift from the taxonomy.

**Endpoints**

| Method | Route | Role | Notes |
|---|---|---|---|
| GET | `/api/course-definitions` | public | Active taxonomy + level labels; memoized 60s in Valkey; `PublicCache`; **public rate-limit class** (§3.9 — it is read on nearly every page) |
| GET | `/api/colleges?degree=&branch=&courseLevel=` | public | Exact `EXISTS` on `d.degree`/`d.branch`/`d.level`; an unknown value returns an empty set, never a 500 |
| GET | `/api/colleges/facets` | public | `ownership`, `course_level`, **new** `degree` and `branch` groups |
| GET/POST/PATCH/DELETE | `/api/admin/course-definitions[/{id}]` | admin (writes: **Super Admin**) | The Course Catalog console; every write appends an audit row |

**The count/filter parity fix.** 086 rewrote `fn_public_search_facets(text)`
(same signature) so each level/degree/branch is counted **per college**
(`SELECT DISTINCT college_id, value` then `GROUP BY value`), not one bucket per
college. This matters because the filter is `EXISTS(... d.level = $n)` — "offers
*at least one* course at this level". A college offering both B.Tech and M.Tech
matches **both** the ug and the pg filter but could only be filed under one
bucket, so the badge said 2 while the click returned 3. Counting each value
independently makes the badge equal the length of the result set by
construction. *(Verified on a scratch database: a college with B.Tech + M.Tech
counted under both `ug` and `pg`, each matching its filter exactly.)*

**Write path.** `AddCourseRequest`/`UpdateCourseRequest` no longer carry
identity text. `PortalService.AddCourse` resolves the definition
(`GetActiveCourseDefinition`, so a retired course cannot be added), derives name
/ degree / duration / level, and preserves the reference defaults exactly
(`seat_status='information_only'`, `admission_open=true`,
`seats_remaining=seats_total`, `fees.total=tuition`). `Repository.InsertCourse`
is an `INSERT … SELECT` **from the definition**, so not even a future caller bug
can write a name contradicting the definition it points at. `UpdateCourse`
treats an empty `course_definition_id` as "identity unchanged" and joins on
`d.id = COALESCE($3, co.course_definition_id)` — the naive
`$3 IS NULL OR d.id = $3` form silently updates **zero** rows, because
`UPDATE … FROM` is an inner join.

**Pre-cutover compatibility.** The legacy `name`/`degree`/`department`/
`duration` request fields are still accepted and **ignored**, and an unknown
definition id falls back to an exact taxonomy match on the old free text, so a
cached pre-cutover web bundle keeps working instead of 400ing. This is a
compatibility bridge, not a second way to invent a course — the match is exact.

**Guide matching** is now `specialty = d.shortform OR d.branch OR d.degree`
(exact) instead of `ILIKE '%specialty%'`. It fails **open but narrow**: an
unrecognized specialty matches nothing (that consultant sees fewer leads), never
everything — widening to all colleges would hand a consultant leads for fields
they did not claim.

**Cutover is two-step by design.** 086 is additive and safe to deploy ahead of
the client; **087** (`SET NOT NULL`) waits until no browser runs a pre-cutover
bundle, and it refuses loudly (`RAISE EXCEPTION`) rather than half-applying if a
row is unmapped. Neither migration drops the deprecated columns; that is a third
migration gated on a grep proving no reader references them.

Registered in `db/schema.go` (relation + column), `db/data_repairs.go` (the
backfill is a *data* repair the object guard cannot see — without it a database
could hold the new table with every course unmapped and the filters silently
matching nothing, which is the 2026-09-30b dark-catalog failure in a new
costume), and `cmd/migrate needsSuperuser`. Both files are idempotent.

### 5.26a The count/filter disagreement, precisely (the bug class)

Worth recording because the shape recurs. A sidebar badge is honest only if the
number is computed with **the same semantics as the filter**:

| | Filter | Badge |
|---|---|---|
| Free-text catalog (before 086) | `EXISTS(course WHERE CASE degree ~* '^(m\|p\.?g)' … = $n)` | one CASE bucket per college |
| Taxonomy (after 086) | `EXISTS(course JOIN definition WHERE d.level = $n)` | `COUNT(DISTINCT college)` per level |

The rule this establishes: **when a filter is an `EXISTS`, its count must be a
per-college count over the same predicate — never a mutually-exclusive bucket
assignment.** An institution offering several levels belongs to several buckets;
any schema that insists on one bucket per row will eventually disagree with its
own filter.

### 5.27 External-admission verification workflow (migrations 128/129, decisions A-2, 2026-12-20)

The approved external-admission workflow lives in `internal/domain/v4ops` and
the SQL functions of migration 129. Every write to
`crm.guide_external_admissions` goes through `crm.fn_submit_external_admission`
(guide) or `crm.fn_review_external_admission` (admin/support); the 126/127
per-field triggers are superseded by `crm.fn_guard_external_admission`, which
refuses any direct app-role INSERT/UPDATE unless the workflow function opened
the gate (`app.external_admission_fn = 'on'`).

- **Submit** (`POST /api/guide/external-admissions`, guide role only): requires
  `Idempotency-Key` header or body `idempotency_key` (`^[A-Za-z0-9._:-]{8,128}$`),
  a 10-digit mobile starting 6-9, non-empty college/course (≤200), optional
  http(s) evidence URL ≤500. Debits exactly 500 AARVETHU Credits from the
  submitting guide's wallet (debit-on-reserve, `crm.wallet_txns.kind =
  'admission_reserve'`, `ref_type = 'external_admission'`) after checking both
  the wallet balance ≥ 500 and the sum of unexpired purchased `crm.credit_lots`
  ≥ 500 (signup bonus is not lot-backed and never counts). Holds FIFO lot
  slices in `crm.external_admission_reservations` (state `held`). Links the
  oldest active student with the exact mobile (`student_user_id`, nullable).
  Duplicate idempotency key or an active (pending/verified) row for the same
  guide + mobile + college + course → 409. Insufficient credits → 400.
- **Review** (`POST /api/support/queues/external-admissions/{id}/review`,
  admin/support): body `{verified | approved, reason?}`. Locks the row; a
  non-pending row → 409. Approve sets `status='verified'`, `credit_state=
  'captured'`, reservation `captured` (no money row), inserts one
  `crm.external_admission_memberships` row (status `active`). Reject sets
  `status='rejected'`, `credit_state='released'`, restores each lot slice to its
  original lot and expiry and credits the wallet back (`admission_release`).
  Both notify the guide and the linked student; the review writes one
  `external_admission_review` audit row.
- **Wallet** (`GET /api/guide/wallet`): `balance` is live after the debit;
  `reserved` is the total currently held by `held` reservations.
- **Student read** (`GET /api/student/external-admissions`, student role):
  decided rows (`verified`/`rejected`) linked to the signed-in student, with
  membership status. Pending rows are never exposed; RLS policy
  `guide_external_student_read` enforces the same filter.
- **Web UI**: guide `ExternalAdmissionsTab` sends an `Idempotency-Key` header
  and shows credit state/amount; support queue carries an optional reason; the
  student dashboard shows `ExternalAdmissionsCard` when a decided row exists.
- **Seed** (`seed/seed.sql`, dev-only): demo guide `guide@aarvethu.com` holds a
  2,500-credit purchased top-up lot so the hold can be exercised locally.

# API Contracts — Go API, Vercel routes, web and mobile clients

> **Last verified: 2026-12-06**

This is the cross-client contract surface `docs/README.md` listed as missing
(discrepancy #1). It names the transports, the route families and the rules
that keep them in sync. The full endpoint catalogue is
`docs/server-architecture.md` §5 (the **API Endpoint Map**, line 111); exact
paths in the route families below are in each handler's `Routes` function.

## Surfaces

| Surface | Base | Owns | Source |
|---|---|---|---|
| Go API (chi) | `/api/*` | all business domains | `server/internal/router/router.go` |
| Go health | `/healthz` | dependency probe | `router.go:123-134` |
| Web-only routes (Vercel) | `/api/auth/*` (Next App Router) | email OTP lifecycle, Google GIS mint bridge, OTP diagnostics | `client/web/src/app/api/auth/**/route.ts` |
| Web client fetch layer | `NEXT_PUBLIC_API_URL` | session refresh, CSRF, retries | `client/web/src/lib/api-client.ts` (DOCUMENTED) |
| Mobile transport | `gatewayTransport.ts` | same router, cookie session | `client/mobile/src/lib/transports/gatewayTransport.ts` (DOCUMENTED) |
| Reference prototype | not shipped | — | `client/updatedwebui` (§0) |

## Route families (VERIFIED mounts — `server/internal/router/router.go`)

| Family | Mounted by | Verified line |
|---|---|---|
| `/api/ws`, `/api/ws/ticket` | `realtime.Handler.Routes` | 141 |
| `/api/colleges*` (public catalog) | `catalog.Handler.Routes` | 149 |
| `/api/college/*` (portal) | `catalog.PortalHandler.Routes` | 165 |
| `/api/auth/*` (identity + mint bridges) | `identity.Handler.Routes` | 171 |
| `/api/legal/*` | `system.Handler.Routes` | 176 |
| `/api/partners`, `/api/landing/hero`, `/api/admin/partners*` | `partners.Handler.Routes` | 185 |
| `/api/partner-requests`, `/api/partner-applications*`, `/api/partner-invites/redeem`, `/api/admin/partner-requests*`, `/api/admin/partner-applications*` | `partnerreq.Handler.Routes` | 193 |
| `/api/student/*` | `student.Handler.Routes` | 199 |
| `/api/guide/*` | `guide.Handler.Routes` | 228 |
| admissions routes (applications, payments, lifecycle) | `admissions.Handler.Routes` | 240 |
| `/api/chats`, `/api/notifications` | `engagement.Handler.Routes` | 247 |
| `/api/admin/*` (incl. `/admin/colleges/{id}` family) | `admin.Handler.Routes` | 287, 334 |
| `/api/support/*` | `support.Handler.Routes` | 294 |
| V4 ops queues / compliance / refunds | `v4ops.Handler.Routes` + `RegisterBatch3` | 299-300 |

### Partner onboarding (partnerreq, migration 145, Wave 2)

All bodies are JSON; unknown fields are rejected at the boundary (`400`). Error envelope is the standard `{"error","code","message"}`. Public mutations require a signed `emailVerificationToken` (purpose `verify:partner-request`) and are CSRF-exempt like `/api/partner-requests` (strict/IP rate limited). Flows: PUB-REQ-ACTIVATE, PUB-REQ-CORRECT, PUB-APPLY-LEARNING, PUB-APPLY-CAREER, PUB-APPLY-COLLEGE, PUB-APPLY-GUIDE.

| Endpoint | Role | Notes |
|---|---|---|
| `POST /api/partner-applications` | public | Body `{kind, name, email, phone, org?, website?, payload, declaration_version, declaration_text, declaration_accepted, emailVerificationToken}`; `kind` ∈ `guide|college|learning|career`; declaration text must match canonical v1 text for the version. 201 `{application: {application_id, request_id, revision: 1, ...}, message}`. 400 invalid body/declaration/email proof; 409 from DB function when application cannot be created. |
| `POST /api/partner-applications/resubmit` | public | Body `{application_id, token, email, payload, declaration_version, declaration_text, declaration_accepted, emailVerificationToken}`. 200 `{application: {..., revision: n}, message}`; 403 wrong email or bad proof; 409 expired/used/replaced token or closed application (concurrent double-submit: exactly one 200, other 409). |
| `POST /api/partner-invites/redeem` | public | Body `{token, email, role, emailVerificationToken}`. 200 `{activation: {request_id, role, email}, message}`; 403 role/email mismatch; 409 used/expired/superseded invite (concurrent redeem: one 200, other 409). |
| `GET /api/admin/partner-applications` | admin | Filters `?kind=` and `?status=`; 200 `{applications, count}`. Non-admin 403. |
| `GET /api/admin/partner-applications/{id}` | admin | 200 `{application, revisions}`; 404 unknown id. |
| `POST /api/admin/partner-applications/{id}/request-correction` | admin | Body `{note}`; 200 `{correction: {correction_token, expires_at, ...}, message}` (7-day token, one current token); 409 when already approved/rejected; 404 unknown. |
| `PATCH /api/admin/partner-applications/{id}` | admin | Body `{status: "approved"|"rejected"}`; 200 `{message}`; 409 deciding an already-decided application (concurrent double-decide: one 200, other 409). |

### External-admission workflow (v4ops, migrations 128/129, decisions A-2)

| Endpoint | Role | Notes |
|---|---|---|
| `POST /api/guide/external-admissions` | guide | Requires `Idempotency-Key` header or body `idempotency_key` (`^[A-Za-z0-9._:-]{8,128}$`); mobile `^[6-9][0-9]{9}$`; college/course ≤200; optional http(s) `evidence_url` ≤500. Holds 500 credits: 201 `{id, status:"pending", credit_state:"held", credit_amount:500, ...}`; 400 invalid body/insufficient credits (`insufficient purchased AARVETHU Credits`), 409 `uq_guide_external_idempotency` (replay) or `uq_guide_external_active` (active duplicate). |
| `GET /api/guide/external-admissions` | guide | Own rows, newest first, includes `credit_state` / `credit_amount`. Keyset pagination (migration 130, P1-4): `?limit=1..100` (default 30) and opaque `?cursor=`; response `{admissions, next_cursor}` (`next_cursor: ""` on the last page); bad limit/cursor 400. A suspended guide's submit gets 403 (CR-11). |
| `POST /api/support/queues/external-admissions/{id}/review` | admin, support | Body `{verified: bool, approved?: bool, reason?: string}` (`approved` aliases `verified`); 200 `{status:"ok"}`, 400 invalid id, 404 unknown id, 409 already reviewed. Pending claims stay reviewable while a guide is suspended. |
| `GET /api/student/external-admissions` | student | Own decided rows (`verified`/`rejected`), newest first, same `?limit`/`?cursor` + `next_cursor` pagination: `{admissions: [{id, college_name, course_label, status, reviewed_at, review_reason, membership_status}], next_cursor}`. |
| `GET /api/support/queues/external-admissions` | admin, support | Pending rows, oldest first, `?limit=1..100` (default 30) + `?cursor=`; `{admissions, next_cursor}`. |
| `GET /api/guide/wallet` | guide | `balance` is live after holds; `reserved` is the held total. |
| sponsor / billing | `sponsor.Handler.Routes`, `billing.Handler.Routes` | 214, 217 |
| incidents | `incidents.Handler.Routes` | 263 |

## Contract rules (must hold for every change)

1. **One change, all consumers.** A changed DTO field, status code, enum value
   or route updates the Go handler, the web `api-client.ts` types and
   `client/web/src/features/**/hooks.ts`, and the mobile `client/mobile/src/lib/*`
   transports in the **same commit** (AGENTS.md §3.15).
2. **No silent renames.** An API response shape change or a DB column type
   change updates every consumer, and a column change is a forward migration
   (AGENTS.md §3.10).
3. **Error shape is shared.** 401 = no identity, 403 = wrong role/scope, 409 =
   conflict, 429 = rate limited, 503 = dependency missing
   (`internal/platform/http/errors.go`, `response.go`).
4. **Auth is cookie-first.** `aarvethu_at` / `aarvethu_rt` are httpOnly; the CSRF
   header is double-submitted (`aarvethu_csrf` == `X-CSRF-Token`). The CSRF
   exemption list lives in `internal/platform/middleware/csrf.go` (`isCSRFExempt`).
5. **The mobile app and the web app share one router.** A route rename lands in
   `router.go` and both transports; no second API exists.
6. **No duplicate payload types.** Types are hand-maintained today because
   `make gen-types` has no generator (`Makefile:10-11`); creating a generator
   is a Batch 3 change, not a silent edit here.

## Refresh / drift

| Concern | Today | Planned (Batch 3) |
|---|---|---|
| Drift detection | none — `make gen-types` prints a message while `GEN_TYPES` is empty (`Makefile:26-41`) | a generator filling `GEN_TYPES`/`GENERATED` so `make gen-types` fails on a stale committed type file |
| Client type sources | `client/web/src/lib/api-client.ts`, `client/mobile/src/lib/*`, `client/updatedwebui/src/lib/api-client.ts` | generated from one Go source |
| Verified tests | Go handler/service tests (`server/internal/domain/*/*_test.go`) | plus a contract test that pins route + payload pairs |

## Verified versus intended

- **VERIFIED**: the mount points, middleware order and body limits above were
  read in `server/internal/router/router.go` on 2026-12-06.
- **DOCUMENTED**: individual endpoint semantics and status codes are in
  `docs/server-architecture.md` §5 (and its client counterparts in
  `docs/client-web-architecture.md` §6.1).
- **UNVERIFIED**: live production payloads; no request was executed in this
  session.

# Authentication and Authorization

> **Last verified: 2026-12-06**

How identity, roles and permissions are enforced at each layer. This document
does not change any auth behaviour; it records what exists so a change can be
made without weakening it.

## Roles (VERIFIED — `client/web/src/lib/roles.ts`)

| Role key | Label | Home | Table source |
|---|---|---|---|
| `student` | Student | `/dashboard` | `platform.users.role` (enum `user_role`) |
| `guide` | Student Guide | `/guide/dashboard` | same |
| `college` | College Partner | `/college/dashboard` | same (+ `college_id`) |
| `admin` | Super Admin | `/admin/dashboard` | same |
| `support` | Support / Admin | `/support/dashboard` | same |

The role string is stored in the JWT and set into the PostgreSQL transaction
by `middleware.RLS` (`server/internal/router/router.go:111`).

## The three enforcement layers

1. **Frontend** — `need-login.tsx` role gate, `role-shell.tsx`, `nav-config.ts`
   and `roleHome`; a wrong-role user is redirected to their own console.
   This is **visibility**, not security.
2. **Backend** — `phttp.RequireRole` (`server/internal/platform/http/authorize.go`):
   401 for no identity, 403 for a present-but-wrong role.
3. **Database** — Row Level Security. Every data table has RLS enabled and
   **FORCE**d (migration 013); the runtime role is non-owner and has no
   `BYPASSRLS`. The middleware opens one transaction per request and sets
   `app.current_user_id`, `app.current_user_email`, `app.current_user_role`
   transaction-locally. `cmd/migrate` toggles FORCE off around seeds only
   (`server/cmd/migrate/rls_unforce.go`).

## Sessions and tokens (DOCUMENTED, `docs/server-architecture.md` §5.24)

- HS256 JWT in httpOnly cookies; access 15 min, refresh 30 days.
- `aarvethu_csrf` cookie is double-submitted as `X-CSRF-Token`; the exemption
  list is `csrf.go isCSRFExempt`.
- Logout / refresh revoke via `platform.sessions.token_hash`.
- Google student sign-in: Vercel `POST /api/auth/google/mint` verifies the ID
  token against Google JWKS, then Go `POST /auth/google/mint` (HMAC body
  signature) mints the session.
- Email OTP: Vercel `/api/auth/email/otp/{request,verify}` plus Go mint bridge
  `/auth/email/otp/mint`.
- Proof-only verification: `/api/auth/email/verify/{request,confirm}` returns
  a signed short-lived token enforced by Go (`platform/emailverify`).

## Authorisation facts worth remembering before any change

- **RLS is the real gate.** A handler that "checks the role" but then queries
  without the request `pgx.Tx` loses tenant scoping.
- **The transaction is in the context.** Services take the tx from
  `middleware.GetTx(ctx)`; a repository method that opens its own pool
  connection bypasses RLS.
- **The client cannot influence the RLS role** — it is set from the verified
  JWT in middleware.
- **Institutional email policy** blocks free-mail for college login and the
  learning/career partner tracks; a registered free-mail college is
  grandfathered (`platform/collegeemail`).
- **Cross-domain access goes through SECURITY DEFINER functions**, not through
  a relaxed policy.

## Flagged for security review (not changed here)

| Item | Why flagged | Status |
|---|---|---|
| `OTP_MOCK_ENABLED` / `OTP_DEV_CODE=123456` | production forces `OTP_MOCK_ENABLED` off (`config.go:351`) and `isProduction` guards `mobile_service.go:60`; `QA_TEST_ACCOUNTS_ENABLED` (`config.go:355,444`) allows the dev OTP only for five seeded QA accounts in any environment | reduced (R-01 in `docs/RISKS.md`) |
| Mock payment gateway (`MOCK_TXN`) | checkout, wallet top-up and settlement all use the internal mock gateway (`router.go:203`) | flagged (R-02) |
| Institutional-email grandfathering | deliberate fail-open probe (`college-guard.ts` → fail-open; Go mint authoritative) | accepted, documented |

## What was verified in this document

- VERIFIED: `router.go` middleware order and line numbers, `roles.ts` role map,
  `Makefile` gate contents.
- DOCUMENTED: session/JWT lifetimes, cookie names, bridge flows (from
  `docs/server-architecture.md` §5.24 and `AGENTS.md`).
- NOT VERIFIED here: live RLS policy text per table; run `cmd/rls_test` or
  `go run ./cmd/migrate --verify` on a machine with a database.

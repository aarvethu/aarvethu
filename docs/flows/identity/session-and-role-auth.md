---
flow_id: identity/session-and-role-auth
domain: identity
tier: spine
status: Active
coverage: PARTIAL
mismatch: none
roles: [student, guide, college, support, admin, partner]
sources:
  - server/internal/domain/identity/handler.go
  - server/internal/domain/identity/service.go
  - server/internal/domain/identity/otp_service.go
  - server/internal/domain/identity/mobile_service.go
  - server/internal/domain/identity/qa_accounts.go
  - server/internal/platform/middleware/auth.go
  - server/internal/platform/middleware/csrf.go
  - server/internal/platform/middleware/rls.go
  - server/internal/platform/config/config.go
  - server/internal/router/router.go
tests:
  - server/internal/domain/identity/cookies_test.go
  - server/internal/domain/identity/otp_service_test.go
  - server/internal/domain/identity/mobile_service_test.go
  - server/internal/domain/identity/firebase_test.go
  - server/internal/domain/identity/qa_accounts_test.go
  - server/internal/domain/identity/register_mobile_test.go
  - server/internal/domain/identity/repository_test.go
  - server/internal/platform/middleware/auth_test.go
  - server/internal/platform/middleware/csrf_test.go
  - server/internal/platform/middleware/rls_test.go
  - server/internal/platform/qaaccounts/qaaccounts_test.go
adrs:
  - docs/decisions/ADR-0002-agents-guide-refactor-and-truth-audit.md
last_verified: null
verify: cd server && go test ./internal/domain/identity ./internal/platform/middleware ./internal/platform/qaaccounts
---

# Flow: identity/session-and-role-auth

Covers registration, email OTP and Google session mint bridges, student mobile
verification, cookie/refresh sessions, CSRF and role/RLS authorization across
all roles.

## Trigger

A visitor registers or signs in (email OTP, Google GIS, student mobile OTP),
refreshes or logs out; every authenticated API request then passes through
session, CSRF and role/RLS middleware.

## Actors and permissions

- **Student:** self-registers, verifies mobile, gets 0 credits
  (`server/internal/domain/identity/otp_service.go:225` `autoCreateStudent`).
- **Guide / College / Partner:** registers through the same identity service
  with role checks; partner reuses `PartnerRegistrationForm`.
- **Support / Admin:** authenticate through the same service; role gates
  (`RequireRole`) plus RLS in `server/internal/platform/middleware/rls.go`
  decide access. A spec never weakens either layer.
- Staff-only routes require the staff role on the JWT, not a client flag.

## Preconditions

- Valid JWT from a session mint route (`/auth/register`, `/auth/email/otp/mint`,
  `/auth/google/mint`, `/auth/student/mobile/{request,verify}`, `/auth/refresh`).
- Access token validated by `server/internal/platform/middleware/auth.go`;
  refresh rotation and revocation live in `identity/service.go`.
- Production forces `OTP_MOCK_ENABLED=false`
  (`server/internal/platform/config/config.go:351`). `QA_TEST_ACCOUNTS_ENABLED`
  only allows the dev OTP for the five seeded QA accounts via exact allowlist
  (`server/internal/domain/identity/qa_accounts.go`).

## Main path

1. Register or mint: server validates payload/proof, creates or finds the user,
   issues access + refresh tokens and sets HTTP-only cookies
   (`server/internal/domain/identity/service.go:99,452,488`).
2. Student mobile: request OTP then verify via Firebase or the dev mock only
   outside production (`server/internal/domain/identity/mobile_service.go:28-99`).
3. Each request: `middleware` resolves the JWT, enforces CSRF on mutating
   routes (credential bootstrap/public self-auth paths are the documented
   exemptions), and starts the RLS transaction.
4. Role-gated handlers run with the user's role and RLS context; failures use
   the stable `phttp` error envelope.
5. Refresh rotates tokens (`identity/service.go:382`); logout revokes the
   refresh token (`identity/service.go:443`).

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| expired/absent access token | 401 `UNAUTHORIZED` | `server/internal/platform/middleware/auth.go` |
| missing/invalid CSRF on mutation | 403 | `server/internal/platform/middleware/csrf.go` |
| wrong-role access | 403 / RLS hides row | `RequireRole` + `middleware/rls.go` |
| OTP mock in production | flag forced false | `config.go:351` |
| non-QA account with dev OTP | refused | `domain/identity/mobile_service.go:60` + allowlist |
| replay/refresh after logout | refused | `identity/service.go:382,443` |
| student self-granted credits | impossible; auto-create grants none | `otp_service.go:225-240` |

## Data and side effects

`platform.users`, refresh/session tokens, `engagement.notifications` (landing
request claim on register), `system.audit_log` authentication rows (retained
permanently by migration 096), and `aarvethu_cid` client cookie bootstrapping.

## Verification

- **Acceptance tests (PARTIAL):**
  `server/internal/domain/identity/cookies_test.go`,
  `server/internal/domain/identity/otp_service_test.go`,
  `server/internal/domain/identity/mobile_service_test.go`,
  `server/internal/domain/identity/firebase_test.go`,
  `server/internal/domain/identity/qa_accounts_test.go`,
  `server/internal/domain/identity/register_mobile_test.go`,
  `server/internal/domain/identity/repository_test.go`,
  `server/internal/platform/middleware/auth_test.go`,
  `server/internal/platform/middleware/csrf_test.go`,
  `server/internal/platform/middleware/rls_test.go`,
  `server/internal/platform/qaaccounts/qaaccounts_test.go`.
- **Verify command:** `cd server && go test ./internal/domain/identity ./internal/platform/middleware ./internal/platform/qaaccounts`
- **Not verified:** real Google GIS, Firebase phone auth and live SMS OTP
  require external credentials and are never automated (AGENTS.md §9.5). The
  verify command was not run for this docs change (`last_verified: null`).

## Out of scope / not permission for

Does not permit disabling production OTP gating, widening QA allowlists,
weakening CSRF/RLS/rate limits, or mocking auth in integration tests. Does not
decide mobile native OS-boundary rules (AGENTS.md §3.12).

## Change history

- 2026-12-23 — initial deep-traced spine spec.

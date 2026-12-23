---
flow_id: identity/session-and-role-auth
domain: identity
tier: spine
status: Active
coverage: PARTIAL
mismatch: none
roles: [student, guide, college, support, admin]
entities:
  - platform.users
  - platform.sessions
  - platform.email_otps
  - platform.login_attempts
statuses_events:
  - student
  - guide
  - college
  - admin
  - support
  - OTP_MOCK_ENABLED
  - QA_TEST_ACCOUNTS_ENABLED
source_globs:
  - server/internal/domain/identity/**
  - server/internal/platform/middleware/auth.go
  - server/internal/platform/middleware/csrf.go
  - server/internal/platform/middleware/rls.go
  - server/internal/platform/config/config.go
  - server/internal/router/router.go
  - client/web/src/lib/auth-context.tsx
  - client/web/src/lib/auth-redirect.ts
  - client/web/src/lib/roles.ts
  - client/web/src/lib/session-cookie.ts
  - client/web/src/lib/api-client.ts
  - client/web/src/lib/api-connectivity.ts
  - client/web/src/lib/firebase.ts
  - client/web/src/lib/email.ts
  - client/web/src/lib/college-email.ts
  - client/web/src/lib/device-hash.ts
  - client/web/src/lib/otp-mock.ts
  - client/web/src/lib/otp/**
  - client/web/src/lib/query-provider.tsx
  - client/web/src/lib/query-retry.ts
  - client/web/src/lib/use-section-param.ts
  - client/web/src/lib/use-tab-param.ts
  - client/web/src/hooks/use-inline-email-otp.ts
  - client/web/src/app/login/**
  - client/web/src/app/register/**
  - client/web/src/app/verify/**
  - client/web/src/app/verify-mobile/**
  - client/web/src/app/api/auth/**
  - client/web/src/app/api/diag/otp/route.ts
  - client/web/src/components/app-shell.tsx
  - client/web/src/components/console-route-loading.tsx
  - client/web/src/components/deployment-notice.tsx
  - client/web/src/components/email-otp-field.tsx
  - client/web/src/components/google-student-auth.tsx
  - client/web/src/components/mobile-nav.tsx
  - client/web/src/components/mobile-tab-bar.tsx
  - client/web/src/components/nav-config.ts
  - client/web/src/components/need-login.tsx
  - client/web/src/components/role-shell.tsx
  - client/web/src/components/staff-login.tsx
  - client/web/src/components/top-bar.tsx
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

# Flow: identity/session-and-role-auth (spine)

Covers registration, email OTP and Google session mint bridges, student mobile
verification, cookie/refresh sessions, CSRF and role/RLS authorization across
all roles.

## Trigger

A visitor registers or signs in (email OTP, Google GIS, student mobile OTP),
refreshes or logs out; every authenticated API request then passes through
session, CSRF and role/RLS middleware.

## Actors and permissions

- **Student:** self-registers, verifies mobile, gets 0 credits
  (`server/internal/domain/identity/otp_service.go` `autoCreateStudent`).
- **Guide / College:** registers through the same identity service with role
  checks.
- **Support / Admin:** authenticate through the same service; role gates
  (`RequireRole`) plus RLS in `server/internal/platform/middleware/rls.go`
  decide access. A spec never weakens either layer.
- Partner registration is unauthenticated intake into `system.partner_requests`
  and does not mint a `partner` platform role (`user_role` enum:
  `student, college, support, admin`; migration 040 adds `guide`).

## Preconditions

- Valid JWT from a session mint route (`/auth/register`, `/auth/email/otp/mint`,
  `/auth/google/mint`, `/auth/student/mobile/{request,verify}`, `/auth/refresh`);
  access token validated by `server/internal/platform/middleware/auth.go`.
- Production forces `OTP_MOCK_ENABLED=false`
  (`server/internal/platform/config/config.go`); `QA_TEST_ACCOUNTS_ENABLED`
  only allows the dev OTP for the five seeded QA accounts via exact allowlist
  (`server/internal/domain/identity/qa_accounts.go`).

## Main path

1. Register or mint: server validates payload/proof, creates or finds the user,
   issues access + refresh tokens and sets HTTP-only cookies
   (`server/internal/domain/identity/service.go`).
2. Student mobile: request OTP then verify via Firebase or the dev mock only
   outside production (`server/internal/domain/identity/mobile_service.go`).
3. Each request: middleware resolves the JWT, enforces CSRF on mutating routes
   (documented bootstrap exemptions), applies role gates and RLS context, and
   returns the stable `phttp` error envelope on failure.
4. Role shells (`components/role-shell.tsx`, `app-shell.tsx`,
   `nav-config.ts`) dispatch the console by the logged-in role; login/register/
   verify pages use `/api/auth/email/otp/*` and `/api/auth/google/mint` proxies.

## Edge cases and refusals

- Expired/revoked session, wrong role, CSRF mismatch, wrong OTP or expired
  proof are refused with the documented status; no client-side role flag can
  widen access.

## Data and side effects

`platform.users`, `platform.sessions`, `platform.email_otps`,
`platform.login_attempts`, cookies, audit rows.

## Verification

- Tests on disk:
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
- Verify command: `cd server && go test ./internal/domain/identity ./internal/platform/middleware ./internal/platform/qaaccounts`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for

Does not permit credential sharing, bypassing role/RLS gates, or enabling mock
OTP in production; exceptions are the documented QA allowlist and
non-production settings (`AGENTS.md` §0.0).

## Change history

- 2026-12-23: reconciled roles against the `user_role` enum (migrations 002,
  040): partner requests are unauthenticated intake, not a platform role.
- 2026-12-23: mapped previously unmapped login/register/verify pages, auth
  proxy routes and role-shell components into the identity flow.

---
flow_id: identity/student-mobile-and-qa-accounts
domain: identity
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [student, guide, college]
entities:
  - platform.users
  - platform.sessions
  - platform.email_otps
statuses_events:
  - OTP_MOCK_ENABLED
  - QA_TEST_ACCOUNTS_ENABLED
  - student
source_globs:
  - server/internal/domain/identity/mobile_service.go
  - server/internal/domain/identity/qa_accounts.go
  - server/internal/platform/config/config.go
  - client/web/src/lib/otp/qa-accounts.ts
  - client/mobile/src/lib/auth.tsx
  - client/mobile/src/lib/auth-form.ts
  - client/mobile/src/lib/auth-redirect.ts
  - client/mobile/src/lib/firebase.ts
  - client/mobile/src/features/student/auth-screens.tsx
tests:
  - server/internal/domain/identity/mobile_service_test.go
  - server/internal/domain/identity/qa_accounts_test.go
  - server/internal/platform/qaaccounts/qaaccounts_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: identity/student-mobile-and-qa-accounts (DRAFT leaf)

Student mobile OTP request/verify and the five seeded QA accounts that may use
the dev OTP in any environment.

## Trigger
Student requests/verifies mobile OTP; a seeded QA account uses the dev code.

## Actors and permissions
Student owns the mobile; QA allowlist is exact, server-side and never broadens.

## Preconditions
`OTP_MOCK_ENABLED` forced false in production; QA allowlist loaded from config.

## Main path
Request OTP → verify (Firebase ID token or dev code outside production / QA
allowlist) → mint session through the identity service.

## Edge cases and refusals
Non-QA account with dev OTP in production is refused; replay is refused.

## Data and side effects
`platform.users`, verified mobile flag, refresh tokens, audit auth rows.

## Verification
- Tests on disk: `server/internal/domain/identity/mobile_service_test.go`, `server/internal/domain/identity/qa_accounts_test.go`, `server/internal/platform/qaaccounts/qaaccounts_test.go`.
- Verify command: `make verify`.
- Not verified: real Firebase/SMS delivery is unavailable (`last_verified: null`).

## Out of scope / not permission for
Does not permit adding QA accounts, enabling OTP mock in production, or
automating real SMS/Firebase in tests.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

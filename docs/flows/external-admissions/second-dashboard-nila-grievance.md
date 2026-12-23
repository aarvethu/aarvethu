---
flow_id: external-admissions/second-dashboard-nila-grievance
domain: external-admissions
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [student, guide, college, support, admin]
sources:
  - server/internal/domain/v4ops/seconddash.go
  - server/internal/domain/v4ops/handler.go
  - server/migrations/136_v4_second_dashboard_policies.sql
  - server/migrations/137_v4_second_dashboard_gov_and_digital_id.sql
tests:
  - server/internal/domain/v4ops/seconddash_test.go
  - server/internal/domain/v4ops/handler_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: external-admissions/second-dashboard-nila-grievance (DRAFT leaf)

Second-dashboard modules (Nila AI, grievance, governance, digital ID) across
roles, as delivered with migrations 136/137.

## Trigger
A role opens a second-dashboard panel or submits a grievance/AI request.

## Actors and permissions
Each role sees only its own panel; support/admin moderation is role-gated.

## Preconditions
Authenticated role, RLS-scoped row access; migrations 136/137 applied.

## Main path
Role-specific read/write handlers in `v4ops/seconddash.go`; audit and
notifications follow the shared mutation path.

## Edge cases and refusals
Wrong role or cross-tenant access is refused by role checks + RLS.

## Data and side effects
Second-dashboard policies, grievance records, audit and notifications.

## Verification
- Tests on disk: `server/internal/domain/v4ops/seconddash_test.go`, `server/internal/domain/v4ops/handler_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit weakening RLS or adding unmoderated write paths.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

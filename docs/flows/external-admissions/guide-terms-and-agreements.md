---
flow_id: external-admissions/guide-terms-and-agreements
domain: external-admissions
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [guide, college]
sources:
  - server/internal/domain/v4ops/dec31.go
  - server/migrations/135_v4_dec31_external_admission_workflow.sql
tests:
  - server/internal/e2e/external_admission_e2e_test.go
  - server/internal/domain/v4ops/handler_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: external-admissions/guide-terms-and-agreements (DRAFT leaf)

Guide Terms G01–G13 agreement display, re-consent and acceptance persistence.

## Trigger
Guide opens the terms/agreement gate or submits an external-admission claim.

## Actors and permissions
Guide owns its acceptances; admin publishes the agreement text and version.

## Preconditions
Current agreement version exists and its hash matches the stored text.

## Main path
Presentation is generated from the server agreement registry; acceptance
stores the current version/hash in `system.legal_acceptances`.

## Edge cases and refusals
Stale agreement version is rejected; acceptance is never auto-filled.

## Data and side effects
`system.legal_acceptances`, `crm.guide_external_admissions`, audit rows.

## Verification
- Tests on disk: `server/internal/e2e/external_admission_e2e_test.go`, `server/internal/domain/v4ops/handler_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit editing accepted agreement text or bypassing re-consent.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

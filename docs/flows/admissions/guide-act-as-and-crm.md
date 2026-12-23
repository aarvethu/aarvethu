---
flow_id: admissions/guide-act-as-and-crm
domain: admissions
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [guide, student]
sources:
  - server/internal/domain/guide/handler.go
  - server/internal/domain/guide/crm_service.go
  - server/internal/domain/admissions/service.go
tests:
  - server/internal/domain/guide/service_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: admissions/guide-act-as-and-crm (DRAFT leaf)

Guide-assisted application creation ("act as student") and the guide CRM.

## Trigger
A guide creates/tracks an application on behalf of a consented student.

## Actors and permissions
Guide acts only for its own acquired/consented students; student consent is
required and server-checked. Student retains ownership of the application.

## Preconditions
Guide is verified/active with a valid plan; student consent exists.

## Main path
Guide submits the application via the admissions service using the student's
identity; the resulting application follows the normal admissions lifecycle.

## Edge cases and refusals
Missing consent, wrong role, or cross-guide access is refused; no silent
ownership transfer.

## Data and side effects
`admissions.applications`, `crm.leads`, guide CRM rows, notifications, audit.

## Verification
- Tests on disk: `server/internal/domain/guide/service_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit acting without recorded consent or bypassing ownership/RLS.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

---
flow_id: catalog/course-taxonomy-and-definitions
domain: catalog
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [college, student, admin]
sources:
  - server/internal/domain/catalog/course_definitions.go
  - server/internal/domain/catalog/handler.go
tests:
  - server/internal/domain/catalog/course_definitions_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: catalog/course-taxonomy-and-definitions (DRAFT leaf)

Course taxonomy/definitions and college course listings.

## Trigger
College adds/edits/archives a course; public student browses course catalog.

## Actors and permissions
College edits its own courses; admin owns taxonomy definitions; public reads
published courses only.

## Preconditions
College verified; course values conform to taxonomy definitions.

## Main path
Course CRUD validates against shared definitions; public search groups by
taxonomy. Courses with linked applications archive rather than hard-delete.

## Edge cases and refusals
Unknown taxonomy value rejected; cross-college edit refused by ownership/RLS.

## Data and side effects
`catalog.courses`, taxonomy definition tables, audit rows.

## Verification
- Tests on disk: `server/internal/domain/catalog/course_definitions_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit deleting courses with linked applications or inventing taxonomy
in client code.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

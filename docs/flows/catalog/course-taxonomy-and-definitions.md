---
flow_id: catalog/course-taxonomy-and-definitions
domain: catalog
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [college, student, admin]
entities:
  - catalog.course_definitions
  - catalog.courses
  - catalog.course_fees
statuses_events:
  - published
source_globs:
  - server/internal/domain/catalog/course_definitions.go
  - server/internal/domain/catalog/handler.go
  - server/internal/admin/course_definitions.go
  - client/web/src/lib/course-taxonomy.ts
  - client/web/src/hooks/use-course-definitions.ts
  - client/web/src/features/admin/course-catalog-panel.tsx
  - client/web/src/features/admin/course-definition-identity.ts
tests:
  - server/internal/domain/catalog/course_definitions_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: catalog/course-taxonomy-and-definitions (DRAFT leaf)

Course taxonomy/definitions and college course listings.

## Trigger
College adds/edits/archives a course; admin creates/edits/removes a course
definition; public student browses the course catalog.

## Actors and permissions
- College edits its own courses; admin owns taxonomy definitions
  (`admin/course_definitions.go`).
- Public reads published courses only.

## Preconditions
College verified; course values conform to taxonomy definitions; admin delete
only applies to a definition no college offers.

## Main path
1. College course CRUD validates against shared definitions; public search
   groups by taxonomy. Courses with linked applications archive rather than
   hard-delete.
2. Admin manages definitions via `/api/admin/course-definitions`; `DELETE
   /api/admin/course-definitions/{id}` returns 409 with a "deactivate it
   instead" message when any offering still references the definition (archived
   offerings included), and hard-deletes only when no college offers it
   (`admin/course_definitions.go:123-151`; soft-archives its courses first).

## Edge cases and refusals
Unknown taxonomy value rejected; cross-college edit refused by ownership/RLS;
delete with offerings refused (409); archived courses remain for linked
applications.

## Data and side effects
`catalog.course_definitions`, `catalog.courses`, `catalog.course_fees`, audit
rows.

## Verification
- Tests on disk: `server/internal/domain/catalog/course_definitions_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit deleting courses with linked applications or inventing taxonomy
in client code.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.
- 2026-12-23 — documented the admin delete path and its 409 guard against
  `admin/course_definitions.go`.

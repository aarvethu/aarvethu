---
flow_id: governance/site-pages-legal-versions
domain: governance
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [admin, support, student, guide, college]
sources:
  - server/internal/domain/system/legal.go
  - server/internal/domain/system/legal_repository.go
  - server/migrations/081_legal_document_types.sql
  - server/migrations/082_legal_document_publication.sql
  - server/migrations/083_site_page_contact_type.sql
  - server/migrations/084_site_page_contact_publish.sql
  - server/migrations/085_remove_contact_legal_document.sql
tests:
  - server/internal/domain/system/legal_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: governance/site-pages-legal-versions (DRAFT leaf)

Data-driven legal/contact/help pages, versioned publication and acceptance.

## Trigger
Super Admin edits/publishes a legal or site page; a user views or accepts it.

## Actors and permissions
Super Admin publishes; public reads only published versions; user acceptance
is server-recorded.

## Preconditions
Draft page version exists; publishing requires explicit console action.

## Main path
New version is drafted, published, and rendered on public routes; acceptance
stores the version/hash in `system.legal_acceptances`.

## Edge cases and refusals
Unpublished draft never public; published rows are versioned, not overwritten
in place; unknown slug 404.

## Data and side effects
Legal/site-page tables, `system.legal_acceptances`, audit rows.

## Verification
- Tests on disk: `server/internal/domain/system/legal_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit inventing legal content, editing published versions in place,
or weakening consent/version checks.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

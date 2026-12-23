---
flow_id: catalog/college-profile-publish-trust
domain: catalog
tier: spine
status: Active
coverage: PARTIAL
mismatch: none
roles: [college, student, admin, support]
entities:
  - catalog.colleges
  - catalog.college_photos
  - catalog.courses
  - catalog.course_fees
  - catalog.college_admission
  - catalog.college_legal
  - catalog.college_representative
  - catalog.college_bank_details
  - catalog.college_food
  - catalog.college_hostel
  - catalog.college_infra
  - catalog.college_placement
  - catalog.college_compliance_items
  - catalog.college_compliance_status
  - catalog.reviews
statuses_events:
  - draft
  - published
  - verified
  - rejected
  - pending
source_globs:
  - server/internal/domain/catalog/**
  - server/internal/domain/configschema/model.go
  - server/internal/domain/trustscore/service.go
  - client/web/src/features/college/**
  - client/web/src/app/college/**
  - client/web/src/components/college-profile/**
  - client/web/src/components/college-card.tsx
  - client/web/src/components/college-photo-card.tsx
  - client/web/src/lib/campus-modules.ts
  - client/web/src/lib/campus-photo.ts
  - client/web/src/lib/company.ts
  - client/web/src/lib/india.ts
  - client/web/src/lib/website-url.ts
tests:
  - server/internal/domain/catalog/college_portal_required_test.go
  - server/internal/domain/catalog/college_portal_ownership_test.go
  - server/internal/domain/catalog/college_portal_arrays_test.go
  - server/internal/domain/catalog/college_portal_service_test.go
  - server/internal/domain/catalog/course_definitions_test.go
  - server/internal/platform/db/catalog_visibility_test.go
adrs:
  - docs/decisions/ADR-0002-agents-guide-refactor-and-truth-audit.md
last_verified: null
verify: cd server && go test ./internal/domain/catalog ./internal/platform/db
---

# Flow: catalog/college-profile-publish-trust

How a college builds its profile, satisfies required fields, gains profile
completion and AARVETHU Score visibility, and becomes publicly visible after
verification; and how public students discover the published profile.

## Trigger

A college user edits its profile in the college console (basic/legal/
representative/location/bank/courses), saves, awaits verification, and public
students search/browse the resulting profile card.

## Actors and permissions

- **College user:** edits only its own college (`college_portal_ownership_test.go`,
  schema-driven fields via `configschema`); required blanks block save.
- **Admin/Super Admin:** approves verification and owns the profile schema and
  trust rules (`configschema`, §3.8e); approval is server-side, never a client
  flag.
- **Student (public):** reads only published/verified profiles; visibility is
  enforced server-side and in SQL (`catalog_visibility_test.go`).
- **Support:** can manage shared panels per role shell; no policy bypass.

## Preconditions

- College row exists with its owner account; RLS scopes all reads/writes.
- Profile schema and growth definitions are seeded from migrations 064/066 and
  admin-writable only (`configschema/repository_crud.go`).
- Required fields (basic, legal, representative, location, bank; admission
  fee required=true, completion=false per §3.8e) are valid before save/payment.
- Verification approval and the profile completion/visible state are persisted.

## Main path

1. College loads the portal; the server embeds profile schema and growth
   definitions (`GET /college/portal`, `college_portal_handler.go`).
2. College edits a section; the single card `Save changes` runs registered
   writes in one `Promise.all` over existing hooks/PATCH routes
   (`AGENTS.md` §3.8d; server merge check in `UpdateBasicDetails`).
3. Required blanks show inline `Required` client-side and are re-checked
   server-side (`college_portal_required_test.go`).
4. Completion is computed by the SQL function `catalog.fn_profile_completion_row`
   (migration 063); growth level/metrics follow completion and data sources.
5. Trust/score factors compute the AARVETHU Score (`trustscore`); sponsorship
   never affects the score (§3.8c).
6. Admin verifies the college; the published profile becomes visible in public
   catalog/search, with stable name-only slug and numeric collision suffix.

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| edit another college's profile | refused (ownership/RLS) | `college_portal_ownership_test.go`, RLS policies |
| blank required field on save | 400 / inline `Required` | `college_portal_required_test.go`, server merge check |
| invalid array/composite field | 400 | `college_portal_arrays_test.go` |
| unverified/hidden profile requested publicly | not returned / 404 | `catalog_visibility_test.go` |
| course with linked applications | archive/soft path, never destructive delete | `course_definitions.go` |
| unsupported custom field type | rejected by schema validation | `configschema/model.go` |
| admin schema edit with bad weights | rejected unless weights sum to 100 | `PUT /admin/trust-rules` |

## Data and side effects

`catalog.colleges`, `catalog.college_profiles`/completion, `catalog.courses`,
`catalog.college_media`, `catalog.college_earnings` (fee split), growth/trust
definitions (`system.growth_*`, `system.profile_*`), and `system.audit_log`.
Media keys use stable UUID folders and R2 through the shared media panel.

## Verification

- **Acceptance tests (PARTIAL):**
  - `server/internal/domain/catalog/college_portal_required_test.go`
  - `server/internal/domain/catalog/college_portal_ownership_test.go`
  - `server/internal/domain/catalog/college_portal_arrays_test.go`
  - `server/internal/domain/catalog/college_portal_service_test.go`
  - `server/internal/domain/catalog/course_definitions_test.go`
  - `server/internal/platform/db/catalog_visibility_test.go`
- **Verify command:** `cd server && go test ./internal/domain/catalog ./internal/platform/db`
- **Not verified:** browser rendering at desktop/phone sizes and DB-backed
  RLS checks were not run for this docs change (`last_verified: null`).

## Out of scope / not permission for

Does not permit bypassing verification, inventing trust/score policy in the
client, making sponsorship affect the score, editing applied migrations, or
weakening RLS. Public editorial styling is governed separately (AGENTS.md §0.1).

## Change history

- 2026-12-23 — initial deep-traced spine spec.

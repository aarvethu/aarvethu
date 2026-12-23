---
flow_id: platform/growth-engine-and-profile-form-builder
domain: platform
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [admin, college]
entities:
  - system.growth_levels
  - system.growth_metrics
  - system.profile_sections
  - system.profile_fields
  - catalog.college_growth_unlocks
statuses_events:
  - confirmed_admissions
  - total_leads
  - aarvethu_score
  - profile_completion
  - admission_conversion
source_globs:
  - server/internal/domain/configschema/**
  - server/migrations/064_admin_config_tables.sql
  - server/migrations/066_growth_level_benefits.sql
  - client/web/src/features/admin/growth-panel.tsx
  - client/web/src/features/admin/profile-schema-panel.tsx
  - client/web/src/features/college/tabs/growth.tsx
  - client/web/src/features/college/tabs/profile-sections.tsx
  - client/web/src/features/college/profile/schema-fields.tsx
  - client/web/src/lib/profile-completion.ts
tests:
  - server/internal/domain/configschema/validate_test.go
  - server/internal/domain/catalog/college_portal_required_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: platform/growth-engine-and-profile-form-builder (DRAFT leaf)

Super-Admin-authored growth levels/metrics and profile schema fields/sections.

## Trigger
Admin edits growth levels, metrics or profile schema; college portal renders
the schema.

## Actors and permissions
Super Admin is the only writer; definitions are SELECT-open, admin-write-only.
Admin routes (mounted under `/api/admin`, `admin/config.go`):
`GET/PUT /growth-levels`, `GET/PUT /growth-metrics`,
`GET/POST/PATCH/DELETE /profile-schema/{sections,fields}`,
`GET/POST/PATCH/DELETE /college-categories`; public `GET /api/profile-schema`;
schema is embedded in `GET /api/college/portal`.

## Preconditions
`configschema/validate.go` rules hold: 2–6 active growth levels numbered
contiguously from 1 with ascending thresholds, bounded level benefits (max 8),
valid metric source keys/units/bands (`confirmed_admissions`, `total_leads`,
`aarvethu_score`, `profile_completion`, `admission_conversion`, …), and valid
field types/required flags/section references. Trust-rule weights are validated
by `admin/trust.go` `PutTrustRules` (weights sum to 100), not here.

## Main path
Definitions are stored in four tables (`system.growth_levels`,
`growth_metrics`, `profile_sections`, `profile_fields`) seeded to match
4 tiers/5 metrics/13 completion checks (migrations 064/066); the renderer
(`features/college/profile/schema-fields.tsx`) emits schema fields; completion
is computed by SQL `catalog.fn_profile_completion_row` (063) from the schema.

## Edge cases and refusals
Unknown metric source, non-contiguous/duplicate level, out-of-range benefit,
unknown section or invalid field type is rejected with the offending
level/field named.

## Data and side effects
`system.growth_levels`, `system.growth_metrics`, `system.profile_sections`,
`system.profile_fields`, `catalog.college_growth_unlocks`, audit rows.

## Verification
- Tests on disk: `server/internal/domain/configschema/validate_test.go`, `server/internal/domain/catalog/college_portal_required_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit hardcoding schema in UI or widening write access beyond admin.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.
- 2026-12-23 — reconciled against `configschema/validate.go` and
  `admin/config.go`; corrected validation/route claims and moved trust-rule
  weight validation to `trustscore/aarvethu-score`.

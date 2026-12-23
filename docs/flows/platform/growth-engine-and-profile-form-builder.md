---
flow_id: platform/growth-engine-and-profile-form-builder
domain: platform
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [admin, college]
sources:
  - server/internal/domain/configschema/model.go
  - server/internal/domain/configschema/validate.go
  - server/migrations/064_admin_config_tables.sql
  - server/migrations/066_growth_level_benefits.sql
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

## Preconditions
Schema validation rules (field types, required flags, weight sums) hold.

## Main path
Definitions are stored in four tables and seeded to match 4 tiers/5 metrics/
13 completion checks; the renderer emits schema fields; completion is computed
by SQL from the schema.

## Edge cases and refusals
Invalid field type/reference rejected; trust-rule weights must sum to 100.

## Data and side effects
`system.growth_levels`, `growth_metrics`, `profile_sections`, `profile_fields`.

## Verification
- Tests on disk: `server/internal/domain/configschema/validate_test.go`, `server/internal/domain/catalog/college_portal_required_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit hardcoding schema in UI or widening write access beyond admin.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

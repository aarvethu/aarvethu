---
flow_id: catalog/college-search-and-sponsored-placement
domain: catalog
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [student, college, admin]
entities:
  - catalog.colleges
  - catalog.sponsor_campaigns
  - catalog.sponsor_campaign_clicks
  - catalog.college_card_clicks
  - catalog.college_profile_views
  - student.saved_colleges
  - student.compare_list
statuses_events:
  - Sponsored
  - published
source_globs:
  - server/internal/domain/sponsor/**
  - server/internal/domain/catalog/repository.go
  - server/internal/domain/catalog/handler.go
  - server/internal/domain/catalog/service.go
  - server/migrations/056_sponsor_enums.sql
  - server/migrations/057_college_sponsorship.sql
  - server/migrations/116_sponsor_campaign_enums.sql
  - server/migrations/117_sponsor_campaigns.sql
  - client/web/src/features/catalog/**
  - client/web/src/features/shared/sponsor-campaigns-panel.tsx
  - client/web/src/features/student/search.tsx
  - client/web/src/features/student/search-filters.tsx
  - client/web/src/features/student/compare.tsx
  - client/web/src/features/student/compare-picker.tsx
  - client/web/src/features/student/compare-tray.tsx
  - client/web/src/features/student/hooks.ts
  - client/web/src/app/search/**
  - client/web/src/app/colleges/**
  - client/web/src/app/compare/**
  - client/web/src/app/saved-colleges/**
  - client/web/src/app/cutoff-predictor/**
  - client/web/src/components/filter-sheet.tsx
  - client/web/src/components/header-search.tsx
  - client/web/src/lib/public-catalog.ts
  - client/web/src/lib/search-policy.ts
  - client/web/src/lib/utm.ts
  - client/web/src/hooks/use-colleges.ts
  - client/web/src/hooks/use-college-detail.ts
  - client/web/src/hooks/use-college-categories.ts
  - client/web/src/hooks/use-search-facets.ts
  - client/web/src/hooks/use-platform-stats.ts
tests:
  - server/internal/domain/sponsor/service_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: catalog/college-search-and-sponsored-placement (DRAFT leaf)

Public college search/listing and labeled "Sponsored" placements.

## Trigger
Student searches/browses colleges; a sponsored college is eligible to appear.

## Actors and permissions
Public read class; college owns its sponsorship; admin sets campaign terms.
Sponsorship never affects the AARVETHU Score.

## Preconditions
College is published/verified; sponsorship active with credit balance.

## Main path
Search returns organic results; active sponsors may be placed first and are
always labeled "Sponsored". First student click per college per day bills one
credit in the same transaction as the lead event; zero balance auto-pauses.
The click ledger never exposes student identity.

## Edge cases and refusals
Unpublished college hidden; paused sponsorship shows organically only;
organic clicks are free.

## Data and side effects
`catalog.colleges`, sponsorship campaigns, click ledger, credit ledger.

## Verification
- Tests on disk: `server/internal/domain/sponsor/service_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit unlabeled sponsorship, score manipulation, exposing student
identity in the click ledger, or adding a mock billing path.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

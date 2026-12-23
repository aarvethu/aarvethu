---
flow_id: partners/partner-registration-and-landing-assets
domain: partners
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [partner, admin, student]
sources:
  - server/internal/domain/partnerreq/service.go
  - server/internal/domain/partners/service.go
  - server/migrations/049_landing_partners.sql
  - server/migrations/072_landing_hero_image.sql
  - server/migrations/080_partner_requests.sql
tests:
  - server/internal/domain/partnerreq/service_test.go
  - server/internal/domain/partners/service_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: partners/partner-registration-and-landing-assets (DRAFT leaf)

Partner/Founding 100+ registration, partner requests, landing partner rails
and DB-managed hero image.

## Trigger
Partner submits registration/request; student views landing rails/hero;
Super Admin updates partners/hero.

## Actors and permissions
Public can read published partners/hero; partner owns its request; Super Admin
writes partner/hero configuration (migration 072, 049).

## Preconditions
Registration form follows the single verification/redirect path; hero upload
is WEBP ≤10 MB with fallback when unset.

## Main path
Partner registration/request persisted → admin review → published partner rail
or hero asset served by public API.

## Edge cases and refusals
Duplicate request/idempotency handled; invalid hero format rejected; unpublished
assets not public.

## Data and side effects
`system.landing_partners`, `system.landing_assets`, partner request rows, R2
media, audit rows.

## Verification
- Tests on disk: `server/internal/domain/partnerreq/service_test.go`, `server/internal/domain/partners/service_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit inventing partner content, bypassing verification, or editing
published rows in place.


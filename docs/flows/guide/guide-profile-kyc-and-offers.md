---
flow_id: guide/guide-profile-kyc-and-offers
domain: guide
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [guide, admin, support]
sources:
  - server/internal/domain/guide/kyc_service.go
  - server/internal/domain/guide/offer_service.go
  - server/migrations/098_v4_guide_kyc_and_review.sql
  - server/migrations/101_v4_guide_agreement_doc_type.sql
  - server/migrations/111_v4_guide_offer_languages_savings_order.sql
tests:
  - server/internal/domain/guide/service_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: guide/guide-profile-kyc-and-offers (DRAFT leaf)

Guide profile, KYC/review, agreement and guidance-offer setup (languages,
savings, order).

## Trigger
Guide creates/edits profile, submits KYC, accepts agreement, publishes offers.

## Actors and permissions
Guide edits its own profile/offers; admin/support review KYC; only verified
guides are publicly listed.

## Preconditions
Guide identity/role; required profile fields; agreement version accepted.

## Main path
Profile saved → KYC documents submitted → reviewer approves → offers become
available with language/savings/ordering data.

## Edge cases and refusals
Unverified guide hidden; invalid offer data rejected; cross-guide edits
refused by ownership/RLS.

## Data and side effects
Guide profile/KYC/offer rows, media objects, notifications, audit rows.

## Verification
- Tests on disk: `server/internal/domain/guide/service_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit self-approval of KYC, bypassing agreement consent, or exposing
internal reviewer data.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

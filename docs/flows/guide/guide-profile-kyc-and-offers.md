---
flow_id: guide/guide-profile-kyc-and-offers
domain: guide
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [guide, admin, support]
entities:
  - crm.guide_profiles
  - crm.guide_kyc_documents
  - crm.guide_agreements
  - crm.guide_reviews
  - crm.guide_review_verdicts
  - crm.guide_fee_offers
  - crm.guide_offer_decisions
  - crm.guide_college_mappings
  - crm.guide_routing_rules
statuses_events:
  - pending
  - approved
  - rejected
  - verified
source_globs:
  - server/internal/domain/guide/**
  - server/internal/admin/guides.go
  - server/migrations/098_v4_guide_kyc_and_review.sql
  - server/migrations/101_v4_guide_agreement_doc_type.sql
  - server/migrations/111_v4_guide_offer_languages_savings_order.sql
  - client/web/src/features/guide/**
  - client/web/src/features/admin/guide-verifications-panel.tsx
  - client/web/src/features/college/tabs/guide-offers.tsx
  - client/web/src/features/college/guide-offers-hooks.ts
  - client/web/src/components/guide-registration-form.tsx
  - client/web/src/app/guide/**
  - client/web/src/app/guides/**
tests:
  - server/internal/domain/guide/service_test.go
  - client/web/src/features/guide/dashboard-stats.test.ts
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
- Tests on disk: `server/internal/domain/guide/service_test.go`,
  `client/web/src/features/guide/dashboard-stats.test.ts`.
- Verify command: `cd client/web && node --test src/features/guide/dashboard-stats.test.ts && make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit self-approval of KYC, bypassing agreement consent, or exposing
internal reviewer data.

## Mismatches and open gaps
- Resolved 2026-12-25: the hardcoded "Free leads used" card was removed from
  `client/web/src/features/guide/tabs/dashboard.tsx`; the Credits card shows the
  real wallet balance. No open code-vs-spec mismatch in this flow.
- Follow-up (separate ADR-0003 check): `client/web/src/features/guide/tabs/leads.tsx`
  still renders the Pilot Programme free standard-lead banner; backend
  `crm.fn_acquire_lead` grants free standard platform leads only during the
  pilot window (default 2027-04-01 + 3 months), separate from 500-credit
  external admission activations.

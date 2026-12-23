---
flow_id: billing/guide-lead-tiers-and-wallet
domain: billing
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [guide, admin]
entities:
  - crm.lead_acquisitions
  - crm.lead_events
  - crm.wallets
  - crm.wallet_txns
  - crm.credit_lots
  - system.app_config
statuses_events:
  - standard
  - high_intent
  - exclusive
  - college_authorised
source_globs:
  - server/internal/domain/guide/wallet_service.go
  - server/internal/domain/guide/service.go
  - server/migrations/115_v4_guide_billing_model.sql
  - server/migrations/128_v4_external_admission_credit_kinds.sql
  - server/internal/admin/pricing.go
  - client/web/src/features/college/tabs/guide-requests.tsx
  - client/web/src/features/admin/guide-routing-panel.tsx
  - client/web/src/features/admin/pricing-panel.tsx
tests:
  - server/internal/domain/guide/service_test.go
  - server/internal/simulation/commercial_model_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: billing/guide-lead-tiers-and-wallet (DRAFT leaf)

Guide credit wallet, validity-expiring lots, lead tiers and purchase invoices.

## Trigger
Guide tops up credits, buys a lead, or lots expire.

## Actors and permissions
Guide owns its wallet only; admin configures `pricing_master`. Purchased
credits only (no free guidance credits for students).

## Preconditions
Guide verified; lot balance sufficient and unexpired.

## Main path
Purchase creates lot + invoice atomically; lead purchase debits lots FIFO at
the tier price with pilot free standard leads per month; expiry function
expires dormant lots after validity days.

## Edge cases and refusals
Insufficient credits refused atomically; concurrent spends serialized;
expired lots unspendable.

## Data and side effects
`crm.credit_lots`, credit ledger, guide invoices, `crm.leads`, audit rows.

## Verification
- Tests on disk: `server/internal/domain/guide/service_test.go`, `server/internal/simulation/commercial_model_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit hardcoding prices, adding student wallets, or adding mock
money paths.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

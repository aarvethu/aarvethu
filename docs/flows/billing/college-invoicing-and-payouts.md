---
flow_id: billing/college-invoicing-and-payouts
domain: billing
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [college, admin]
entities:
  - catalog.college_invoices
  - catalog.college_earnings
  - catalog.college_payouts
  - crm.wallet_txns
  - crm.wallets
statuses_events:
  - paid
  - pending
source_globs:
  - server/internal/domain/billing/**
  - server/migrations/059_college_invoices.sql
  - server/migrations/118_v4_college_partner_commercial_model.sql
  - server/migrations/121_v4_college_earnings_insert_grant.sql
  - client/web/src/features/college/tabs/billing.tsx
  - client/web/src/features/college/tabs/invoice-dialog.tsx
tests:
  - server/internal/e2e/commercial_model_e2e_test.go
  - server/internal/simulation/commercial_model_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: billing/college-invoicing-and-payouts (DRAFT leaf)

College credit-purchase invoice ledger, application/admission-fee earnings and
weekly payouts.

## Trigger
College tops up credits, earns fee share from paid applications/admissions, or
the weekly payout cycle runs.

## Actors and permissions
College sees only its own ledger; admin approves payouts. Ledger rows are
server-written.

## Preconditions
Valid fee/pricing configuration; settlement window cleared for the earning.

## Main path
Top-up writes one invoice `ARV-INV-YYYY-NNNNNN` in the same tx as the credit
grant; fee payment writes `catalog.college_earnings` with platform/college
split; cleared earnings roll into the weekly payout.

## Edge cases and refusals
Locked/settling earnings excluded; duplicate invoice never generated;
cross-college access refused by RLS.

## Data and side effects
`catalog.college_invoices`, `catalog.college_earnings`, payouts, credit ledger.

## Verification
- Tests on disk: `server/internal/e2e/commercial_model_e2e_test.go`, `server/internal/simulation/commercial_model_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and DB-backed payout run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit editing ledger history, skipping settlement locks, or adding
another payment path.

## Change history
- 2026-12-23: reconciled against disk — added `entities`, `statuses_events` and
  `source_globs` (previously a `sources` list); behaviour unchanged.

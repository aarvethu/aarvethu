---
flow_id: billing/credit-ledger-and-refund
domain: billing
tier: spine
status: Active
coverage: PARTIAL
mismatch: none
roles: [guide, college, student, admin]
entities:
  - crm.wallet_txns
  - crm.wallets
  - crm.credit_lots
  - crm.credit_holds
  - admissions.refund_requests
  - admissions.credit_disputes
  - catalog.contact_reveals
  - crm.contact_unlocks
statuses_events:
  - MOCK_TXN
  - external_claim.auto_rejected
  - pending
  - approved
source_globs:
  - server/internal/domain/credits/**
  - server/internal/domain/billing/model.go
  - server/internal/domain/billing/repository.go
  - server/internal/integration/payment/service.go
  - server/migrations/051_guidance_lead_marketplace.sql
  - server/migrations/055_college_contact_reveals.sql
  - server/migrations/095_v4_remove_legacy_guidance_escrow.sql
  - server/migrations/115_v4_guide_billing_model.sql
  - server/migrations/135_v4_dec31_external_admission_workflow.sql
  - server/internal/domain/guide/wallet_service.go
  - client/web/src/features/guide/tabs/wallet.tsx
tests:
  - server/internal/simulation/commercial_model_test.go
  - server/internal/e2e/commercial_model_e2e_test.go
  - server/internal/domain/sponsor/service_test.go
  - server/internal/domain/admissions/integrity_test.go
  - server/internal/admin/pricing_test.go
adrs:
  - docs/decisions/ADR-0002-agents-guide-refactor-and-truth-audit.md
  - docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md
last_verified: null
verify: cd server && go test ./internal/simulation ./internal/domain/sponsor ./internal/admin
---

# Flow: billing/credit-ledger-and-refund

AARVETHU Credits are purchased by guides and colleges only; students start at
0 and guidance is free. Covers credit lots/validity, guide lead-tier debits,
external-admission 500-credit holds/refunds, college contact reveals, and the
college settlement ledger (invoices, earnings, payouts).

## Trigger

A guide or college purchases credits; a guide acquires a lead or activates an
external admission; a college unlocks a contact; a paid application/admission
fee settles; the weekly payout cycle closes.

## Actors and permissions

- **Guide/College:** buys credits, spends on their own leads/reveals/claims;
  wallet and invoice rows scoped by RLS to the owning user/college.
- **Student:** never tops up and owns no paid wallet; guidance is free
  (`AGENTS.md` §0.0; migration 095 removed legacy guidance escrow).
- **Admin/Super Admin:** configures `pricing_master` (lead tiers, charges,
  settlement/payout days) and approves payouts; never edits ledger history.
- Payment gateway is `MOCK_TXN` today (dev/QA-only, always marked).

## Preconditions

- A credit lot exists with `remaining > 0` and unexpired (validity from
  `pricing_master.credit_validity_days`, 365 days; lots expire via
  `crm.fn_expire_credit_lots`, migration 115).
- Role/identity matches the payer; consent/declaration accepted where required.
- For fees, the college listed a valid fee; platform charge is read from
  `crm.fn_platform_charge` and capped at the fee.
- Settlement locks follow `pricing_master.settlement_days` (application fee
  5 days, admission fee 3 days; weekly payout days).

## Main path

1. Top-up (or profile/unlock grant): credits are inserted as a lot with
   expiry; the invoice `ARV-INV-YYYY-NNNNNN` is written in the same
   transaction (`billing/repository.go`, migration 059).
2. Guide lead purchase: the tier price (standard ₹500, high_intent ₹1,000,
   exclusive ₹1,500, priority_exclusive ₹2,000 from `pricing_master`; first 10
   standard leads/month free for the 3-month pilot) is debited from lots in
   FIFO order; the lead row records the tier and dedicated guide (migration 115).
3. External-admission claim: 500 purchased credits are held against a lot
   from the payer's (Guide or College Partner) wallet, never the student;
   approval captures, rejection/expiry/dispute restores each original lot
   slice to the original payer with expiry
   `GREATEST(original_expiry, refund_date + interval '30 days')` and records
   the revised expiry in the wallet ledger note (migration 135, ADR-0003
   rule 4). There is no annual or duplicate charge.
4. Paid application/admission fees create `catalog.college_earnings` rows with
   platform/college split; settled amounts accumulate into the weekly payout
   cycle (`billing/model.go`, `billing/repository.go`).
5. College contact unlock per migration 055/056 debits credits atomically;
   sponsored clicks bill first click per student per day in the same tx, never
   exposing student identity, and auto-pause at zero balance.

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| insufficient credits | refusal, tx rolls back, no partial debit | credits service + migration RPC |
| concurrent double spend | row locks (`FOR UPDATE`) ensure one winner | `crm.credit_lots` RPCs |
| expired lot | not spendable; expired by prune function | migration 115 |
| duplicate submit/idempotency | existing claim/payment reused, never second row | migration 135 / payment service |
| payer role/identity mismatch | `42501` refusal | migration 135 |
| refunded slice would expire within 30 days | expiry raised to `max(original_expiry, refund_date + 30 days)` | migration 135 refund path (ADR-0003 rule 4) |
| student trying to buy credits | no student top-up path | AGENTS.md §0.0, billing routes |
| payout before settlement clears | locked amount excluded from next payout | `billing/repository.go` selection |
| zero sponsorship balance | auto-pause, organic clicks stay free | sponsor service |

## Data and side effects

`crm.credit_lots`, `crm.wallet_txns` (credit ledger), `catalog.college_invoices`,
`catalog.college_earnings`, `catalog.college_payouts`, `crm.leads`,
`crm.guide_external_admissions`, `crm.contact_unlocks`, sponsorship
click ledger, and `system.audit_log` (credit/financial rows permanent per
migration 096).

## Verification

- **Acceptance tests (PARTIAL):**
  - `server/internal/simulation/commercial_model_test.go`
  - `server/internal/e2e/commercial_model_e2e_test.go` (tag `e2e`)
  - `server/internal/domain/sponsor/service_test.go`
  - `server/internal/domain/admissions/integrity_test.go`
  - `server/internal/admin/pricing_test.go`
- **Verify command:** `cd server && go test ./internal/simulation ./internal/domain/sponsor ./internal/admin`
- **Not verified:** DB-backed credit mutation/concurrency scenarios in e2e and
  any live payment gateway were not run for this docs change
  (`last_verified: null`).

## Out of scope / not permission for

Does not permit adding student top-ups/escrow, reintroducing paid contact
reveal, adding another mock money path, changing prices without
`pricing_master`, or editing ledger rows directly. Financial policy is
server-owned.

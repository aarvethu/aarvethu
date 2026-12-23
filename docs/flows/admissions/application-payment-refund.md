---
flow_id: admissions/application-payment-refund
domain: admissions
tier: spine
status: Active
coverage: PARTIAL
mismatch: none
roles: [student, college, support, admin]
sources:
  - server/internal/domain/admissions/handler.go
  - server/internal/domain/admissions/service.go
  - server/internal/domain/admissions/payment_service.go
  - server/internal/domain/admissions/status_service.go
  - server/internal/domain/admissions/lifecycle_service.go
  - server/internal/domain/admissions/repository.go
  - server/internal/integration/payment/service.go
  - server/migrations/094_refund_pct_check.sql
tests:
  - server/internal/domain/admissions/integrity_test.go
  - server/internal/e2e/commercial_model_e2e_test.go
  - server/internal/e2e/external_admission_e2e_test.go
adrs:
  - docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md
last_verified: null
verify: cd server && go test ./internal/domain/admissions
---

# Flow: admissions/application-payment-refund

Guides the student application lifecycle: submit, application fee, offer,
admission fee confirmation, status changes, withdrawal/cancellation and refund
requests with the flat 60% application-fee refund.

## Trigger

A student submits an application to a college; pays the application fee; the
college issues an offer; the student accepts and pays the admission fee; or the
student withdraws/cancels or another admission is secured and a refund request
is raised.

## Actors and permissions

- **Student:** owns the application, pays fees, withdraws/cancels, requests a
  refund. Row scope enforced by RLS/ownership in `repository.go`.
- **College:** reviews and changes application/offer status for its own college
  (`status_service.go`); never sees another tenant's applications.
- **Admin/Support:** lists and decides refund requests
  (`handler.go:549-597` `ListAllRefunds` / `DecideRefund`).
- All mutations run in the per-request RLS transaction (single mutation path).

## Preconditions

- Application exists and is in a valid state (`draft`/`submitted`/`offer`/
  `confirmed` plus terminal states) for the requested transition.
- Consent to current terms + refund policy is present before payment
  (`payment_service.go:161`).
- College has published valid listed fees: application fee within schema
  bounds (default ₹0–₹750) and admission fee (default ₹1–₹10,000)
  (`payment_service.go:63-78,180-215`).
- Payment gateway is `MOCK_TXN` in code today, marked as sandbox; live cutover
  is a V4 target, not this spec.

## Main path

1. Application is submitted; status timelines are written in the same tx
   (`service.go`, `status_service.go`).
2. Application fee payment: student pays the college's listed fee; AARVETHU's
   service charge is deducted from it (`platformFee = min(charge, amount)`)
   and the college share is written to `catalog.college_earnings`
   (`payment_service.go:180-215`). A second payment returns 409
   (`payment_service.go:177`).
3. College issues an offer; student accepts. Admission fee requires `offer`
   (`payment_service.go` `admission_fee` case).
4. Admission-fee success confirms the application (`ARV-ADM-…`), decrements
   seats, marks other offers `offer_unavailable`, and creates a 60%
   application-fee refund request for those other apps when eligible
   (`payment_service.go:28-43`).
5. Withdrawal/cancellation or another admission creates a refund row with
   `pct = 60` only when an application-fee payment exists and no refund does
   (`lifecycle_service.go:86-98`).
6. Admin approves or rejects the refund request (`handler.go:567-597`); the
   notification records the decision.

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| duplicate fee payment | 409 "This fee has already been paid." | `payment_service.go:177` |
| admission fee without offer | 400 | `payment_service.go` admission case |
| missing terms/refund consent | 403 | `payment_service.go:161` |
| failed simulated payment | persists nothing | `payment_service.go` `outcome == failure` |
| second confirmed admission | 409 block | `payment_service.go` confirm cascade |
| refund pct outside 0–100 | DB CHECK rejects | `server/migrations/094_refund_pct_check.sql` |
| duplicate refund request | no second row (`HasRefundOfType`) | `lifecycle_service.go:92-98` |
| unset/invalid college fee | offer blocked, API rejects | `payment_service.go:63-78` |

## Data and side effects

`admissions.applications`, `admissions.payments`, `admissions.refund_requests`,
`admissions.timelines`, `catalog.college_earnings`, seat counters, and
`engagement.notifications`. Financial rows in `system.audit_log` are retained
permanently (migration 096).

## Verification

- **Acceptance tests (PARTIAL):**
  - `server/internal/domain/admissions/integrity_test.go`
  - `server/internal/e2e/commercial_model_e2e_test.go` (tag `e2e`; fee split,
    refund and confirmation cascade)
  - `server/internal/e2e/external_admission_e2e_test.go` (tag `e2e`)
- **Verify command:** `cd server && go test ./internal/domain/admissions`
- **Not verified:** the DB-backed e2e file needs throwaway Postgres + Valkey
  and was not run for this docs change (`last_verified: null`). Real payment
  gateway flows are unavailable while `MOCK_TXN` is the only gateway.

## Out of scope / not permission for

Does not authorise adding another mock payment path, changing fee/refund
policy without an ADR, bypassing consent, editing migration 094, or weakening
college/student ownership isolation. Does not cover external-admission
activation credits (see `external-admissions/activation-and-refund`).

## Change history

- 2026-12-23 — initial deep-traced spine spec.

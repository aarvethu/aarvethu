---
flow_id: admissions/application-payment-refund
domain: admissions
tier: spine
status: Active
coverage: PARTIAL
mismatch: none
roles: [student, college, support, admin]
entities:
  - admissions.applications
  - admissions.application_timeline
  - admissions.payments
  - admissions.refund_requests
  - admissions.application_documents
  - admissions.application_drafts
  - crm.guidance_requests
statuses_events:
  - submitted
  - under_review
  - approved
  - rejected
  - paid
  - withdrawn
  - confirmed
source_globs:
  - server/internal/domain/admissions/**
  - server/internal/integration/payment/service.go
  - server/migrations/094_refund_pct_check.sql
  - client/web/src/features/admissions/**
  - client/web/src/features/student/application-card.tsx
  - client/web/src/features/student/applications.tsx
  - client/web/src/app/applications/**
  - client/web/src/app/apply/**
  - client/web/src/components/apply-wizard.tsx
  - client/web/src/components/payment-modal.tsx
  - client/web/src/lib/admissions-constants.ts
  - client/web/src/lib/pdf.ts
  - client/web/src/features/college/tabs/applications.tsx
  - client/web/src/features/college/tabs/admission.tsx
  - client/web/src/features/college/tabs/admissions-trends.tsx
  - client/web/src/features/college/tabs/analytics.tsx
  - client/web/src/features/college/tabs/seats.tsx
  - client/web/src/features/college/student-details-dialog.tsx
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
  (`handler.go` `ListAllRefunds` / `DecideRefund`).
- All mutations run in the per-request RLS transaction (single mutation path).

## Preconditions

- Application exists and is in a valid state (`draft`/`submitted`/`offer`/
  `confirmed` plus terminal states) for the requested transition.
- Consent to current terms + refund policy is present before payment
  (`payment_service.go`).
- College has published valid listed fees: application fee within schema
  bounds (default ₹0–₹750) and admission fee (default ₹1–₹10,000)
  (`payment_service.go`).
- Payment gateway is `MOCK_TXN` in code today, marked as sandbox; live cutover
  is a V4 target, not this spec.

## Main path

1. Application is submitted; status timelines are written in the same tx
   (`service.go`, `status_service.go`).
2. Application fee payment: student pays the college's listed fee; AARVETHU's
   service charge is deducted from it (`platformFee = min(charge, amount)`)
   and the college share is written to `catalog.college_earnings`
   (`payment_service.go`). A second payment returns 409
   (`payment_service.go`).
3. College issues an offer; student accepts. Admission fee requires `offer`
   (`payment_service.go` `admission_fee` case).
4. Admission-fee success confirms the application (`ARV-ADM-…`), decrements
   seats, marks other offers `offer_unavailable`, and creates a 60%
   application-fee refund request for those other apps when eligible
   (`payment_service.go`).
   - **Direct AARVETHU admission (ADR-0003 rule 1):** on `confirmed` for a
     direct application (not external), the student receives free membership
     automatically — ₹0, 0 credits, 0 wallet debits — deduplicated on
     `(student_user_id, college_id, academic_year,
     verified_admission_record)`. No activation charge, proof upload or
     declaration applies to this path.
5. Withdrawal/cancellation or another admission creates a refund row with
   `pct = 60` only when an application-fee payment exists and no refund does
   (`lifecycle_service.go`).
6. Admin approves or rejects the refund request (`handler.go`); the
   notification records the decision.

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| duplicate fee payment | 409 "This fee has already been paid." | `payment_service.go` |
| admission fee without offer | 400 | `payment_service.go` admission case |
| missing terms/refund consent | 403 | `payment_service.go` |
| failed simulated payment | persists nothing | `payment_service.go` `outcome == failure` |
| second confirmed admission | 409 block | `payment_service.go` confirm cascade |
| refund pct outside 0–100 | DB CHECK rejects | `server/migrations/094_refund_pct_check.sql` |
| duplicate refund request | no second row (`HasRefundOfType`) | `lifecycle_service.go` |
| unset/invalid college fee | offer blocked, API rejects | `payment_service.go` |

## Data and side effects

`admissions.applications`, `admissions.payments`, `admissions.refund_requests`,
`admissions.application_timeline`, `catalog.college_earnings`, seat counters, and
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
activation credits (see `external-admissions/activation-and-refund`), which
never route direct admissions through the paid external flow.

---
flow_id: external-admissions/activation-and-refund
domain: external-admissions
tier: spine
status: Active
coverage: PARTIAL
mismatch: MISMATCH_FOUND
roles: [guide, college, student, support, admin]
entities:
  - crm.external_admission_memberships
  - crm.external_admission_events
  - crm.external_admission_reservations
  - crm.guide_external_admissions
  - engagement.notifications
  - system.audit_log
statuses_events:
  - external_claim.submitted
  - external_claim.support_verified
  - external_claim.proof_uploaded
  - external_claim.approved
  - external_claim.rejected
  - external_claim.auto_rejected
  - external_claim.disputed
  - external_claim.dispute_upheld
  - external_claim.dispute_dismissed
  - external_claim.link_confirmed
source_globs:
  - server/migrations/135_v4_dec31_external_admission_workflow.sql
  - server/migrations/134_v4_launch_audit_membership_notifications.sql
  - server/internal/domain/v4ops/dec31.go
  - server/internal/domain/v4ops/repository.go
  - server/internal/domain/v4ops/handler.go
  - server/internal/domain/v4ops/pagination.go
  - client/web/src/features/engagement/hooks.ts
  - client/web/src/features/support/ops-queues.tsx
  - client/web/src/features/support/batch3-queues.tsx
  - client/web/src/features/support/seconddash-queues.tsx
tests:
  - server/internal/e2e/external_admission_e2e_test.go
  - server/internal/e2e/external_admission_guards_e2e_test.go
  - server/internal/e2e/external_admission_pagination_e2e_test.go
  - server/internal/domain/v4ops/handler_test.go
  - server/internal/domain/v4ops/seconddash_test.go
  - server/internal/domain/v4ops/pagination_test.go
  - server/internal/domain/admissions/integrity_test.go
adrs:
  - docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md
last_verified: null
verify: cd server && go test ./internal/domain/v4ops
---

# Flow: external-admissions/activation-and-refund

Bounded by ADR-0003 (Dec 31 external-admission workflow, rules G01–G13).
This spec describes the guide/college-paid external admission claim, student
pre-link consent, support proof verification, super-admin decision, wrong-link
dispute and 500-credit refund path.

## Trigger

A guide or college partner submits an existing external admission for a
student who has not yet joined AARVETHU; the student later registers, consents
and links; Support verifies proof; Super Admin approves or rejects; either side
may raise a wrong-link dispute.

## Actors and permissions

- **Payer (Guide / College Partner):** creates the claim, attaches proof,
  raises a wrong-link dispute. Requires the payer role and its own claim only.
- **Student:** pre-link authorization/consent, or auto-reject + refund when
  consent is unanswered for 7 days (ADR-0003 rule 3).
- **Support Admin:** verifies or rejects proof (`support_verified`), never
  makes the final approve/reject decision.
- **Super Admin:** approves or rejects after proof verification (ADR-0003 r3).
- Isolation is enforced by RLS on `crm.guide_external_admissions` and related
  events (`server/internal/integration/colleges/admission_rls_test.go`).

## Preconditions

- Authenticated role with a `platform.users` row; 500 purchased AARVETHU
  credits available in lots (`crm.credit_lots`), held when the claim is made.
- Declaration v1 accepted and stored (`declaration_version`,
  `declaration_accepted_at`, unchecked by default); legal acceptance is
  server-owned.
- Mandatory admission proof: PDF, JPG or PNG, maximum 5 MB, uploaded only via
  the controlled path to private R2 under `external-admissions/{claim_id}/…`;
  7-day `needs_proof` deadline. No approval without both verified proof and the
  accepted declaration (ADR-0003 rule 5).
- Proof is retained 3 years from the final decision (`proof_purge_after`) and
  securely deleted afterwards (ADR-0003 rule 5).
- Direct AARVETHU admissions (confirmed direct application, ₹0, 0 credits) are
  handled by `admissions/application-payment-refund.md` and are never routed
  through this paid external claim.

## Main path

1. Payer submits the external claim; the RPC holds 500 credits and creates a
   `pending` (proof present) or `needs_proof` claim with a 7-day deadline
   (migration 135 submit RPC).
2. An external event row and typed notifications are written (migration 135).
3. Payer attaches/replaces proof while `pending` or `needs_proof`; support is
   notified (migration 135 proof RPC).
4. **Two-step review:** Support Admin verifies proof → `support_verified`; the
   event and notification are written (migration 135 verify RPC). Support never
   makes the final approve/reject decision.
5. Super Admin approves (`verified`, credits captured, membership linked) or
   rejects (500 credits refunded). Approval is blocked unless proof is
   `support_verified` and declaration v1 is accepted (ADR-0003 rules 3, 5).
6. A wrong-link dispute revokes only the disputed membership and restores the
   500 credits to the original payer; the audit trail is preserved and
   auto-relink is forbidden (ADR-0003 rule 3).

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| duplicate submission / retry | idempotency key returns the existing claim, never a second row | `.../135_v4_dec31_external_admission_workflow.sql` submit RPC |
| insufficient credits | stored-procedure rejection, transaction rolls back | `.../135_v4_dec31_external_admission_workflow.sql` (`55000`) |
| payer role/identity mismatch | `42501` refusal | `.../135_v4_dec31_external_admission_workflow.sql` |
| proof past 7-day deadline | reminders on Day 3 and Day 6, then `needs_proof` auto-reject + refund on Day 7 (measured from the `needs_proof` deadline start; a retry never resets it) | scheduled sweep in migration 135 (`fn_external_admission_sweep`) |
| student never consents in 7 days | reminders on Day 3 and Day 6, then auto-reject + refund on Day 7 (measured from submission) | scheduled sweep in migration 135 (`fn_external_admission_sweep`) |
| rejected / expired refund | each original lot slice restored with expiry `GREATEST(original_expiry, refund_date + interval '30 days')`; revised expiry recorded in the wallet ledger note | migration 135 refund path |
| proof missing or declaration unchecked | approval blocked; claim stays `needs_proof` / unverified | migration 135 approve RPC |
| disputed / wrong link | membership revoked, 500 credits restored to the original payer after verification, audit retained, auto-relink forbidden | migration 135 dispute RPC |
| non-owner payer reads | RLS hides the row | `server/internal/integration/colleges/admission_rls_test.go` |

## Data and side effects

`crm.guide_external_admissions`, `crm.external_admission_events`,
`crm.credit_lots`, `engagement.notifications`, `system.audit_log`, membership
rows, R2 proof object keys, and legal acceptance rows. Credits are server-owned;
this spec never authorises another mock money path.

## Verification

- **Acceptance tests (COVERED / PARTIAL):**
  - `server/internal/e2e/external_admission_e2e_test.go` (tag `e2e`)
  - `server/internal/e2e/external_admission_guards_e2e_test.go`
  - `server/internal/e2e/external_admission_pagination_e2e_test.go`
  - `server/internal/domain/v4ops/handler_test.go`
  - `server/internal/domain/v4ops/seconddash_test.go`
  - `server/internal/domain/v4ops/pagination_test.go`
  - `server/internal/domain/admissions/integrity_test.go`
- **Verify command:** `cd server && go test ./internal/domain/v4ops`
  (runnable unit set; the e2e file above needs throwaway Postgres + Valkey:
  `cd server && go test -tags=e2e ./internal/e2e -run TestExternalAdmission`).
- **Not verified:** the e2e command needs throwaway Postgres + Valkey; it was
  not executed for this docs change (`last_verified: null`). Targeted unit
  packages passed in the session baseline on 2026-12-23.

## Mismatches and open gaps

**MISMATCH_FOUND — five-role typed notifications are incomplete.**
ADR-0003 rule 10 (`docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md:19`)
requires `event_code`-typed notifications to Guide, College Partner, Student,
Support Admin and Super Admin for submit, reminders, `needs_proof`,
`support_verified`, dispute, approve and reject. Today:
- `submitted` notifies only the student and support users
  (`server/migrations/135_v4_dec31_external_admission_workflow.sql:568-578`).
- `proof_uploaded` notifies only support
  (`server/migrations/135_v4_dec31_external_admission_workflow.sql:637-640`).
- `support_verified` notifies only Super Admins
  (`server/migrations/135_v4_dec31_external_admission_workflow.sql:693-697`).
- The web event-code union types only four external-claim codes
  (`client/web/src/features/engagement/hooks.ts:10-14`), with a `| string` fallback.

Fix in a forward migration (never edit 135), extend the web union, and add a
test asserting recipient roles per transition.

## Out of scope / not permission for

Does not permit weakening RLS, role gates, consent, credit ownership or the
500-credit hold/refund rules. Does not authorise `MOCK_TXN` or dev OTP in
production, and does not decide the V4 live payment-gateway cutover.

---
flow_id: student/kyc-and-digital-id
domain: student
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [student, support, admin]
sources:
  - server/internal/domain/student/kyc_service.go
  - server/migrations/091_student_kyc_documents.sql
  - server/migrations/092_student_kyc_documents_simplified.sql
  - server/migrations/093_student_kyc_documents_expanded.sql
  - server/migrations/137_v4_second_dashboard_gov_and_digital_id.sql
tests:
  - server/internal/domain/student/kyc_service_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: student/kyc-and-digital-id (DRAFT leaf)

Student KYC/vault document upload, verification and digital ID status.

## Trigger
Student uploads/replaces identity documents; support/admin reviews them.

## Actors and permissions
Student owns its documents (RLS); reviewer role decides verification;
student never sets its own verified state.

## Preconditions
Authenticated student; controlled media upload path; enabled
`document_verification` feature.

## Main path
Upload to stable student folder → pending row → reviewer verifies/rejects →
status reflected in student digital ID/vault view.

## Edge cases and refusals
Other student's documents hidden; rejected upload cannot self-approve;
oversize/invalid MIME refused by shared media rules.

## Data and side effects
Student KYC document rows, R2 objects, notifications, audit rows.

## Verification
- Tests on disk: `server/internal/domain/student/kyc_service_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit client-owned verification, mocking media uploads, or leaking
document URLs.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.

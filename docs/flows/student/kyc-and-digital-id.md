---
flow_id: student/kyc-and-digital-id
domain: student
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: MISMATCH_FOUND
roles: [student, support, admin]
entities:
  - student.student_kyc_documents
  - student.student_profiles
  - student.student_personal
  - student.student_academic
  - student.student_preferences
  - student.saved_colleges
  - student.compare_list
  - engagement.student_id_tokens
  - engagement.government_connect_links
  - crm.external_admission_memberships
statuses_events: [pending, verified, rejected, approved, active, not_member]
source_globs:
  - server/internal/domain/student/**
  - server/migrations/091_student_kyc_documents.sql
  - server/migrations/092_student_kyc_documents_simplified.sql
  - server/migrations/093_student_kyc_documents_expanded.sql
  - server/migrations/137_v4_second_dashboard_gov_and_digital_id.sql
  - client/web/src/features/student/**
  - client/web/src/app/profile/**
  - client/web/src/app/dashboard/**
  - client/web/src/app/student-id/**
  - client/web/src/app/passport/**
tests:
  - server/internal/domain/student/kyc_service_test.go
adrs: []
last_verified: null
verify: cd server && go test ./internal/domain/student
---

# Flow: student/kyc-and-digital-id (DRAFT leaf)

Student KYC vault upload, support review queue, and digital ID / government
connect surfaces.

## Trigger
Student uploads or replaces an identity document, opens their digital ID or
government links; support works the queue.

## Actors and permissions
Student owns its rows (RLS); only admin/support reach the queue and verify
endpoint (`v4ops/handler.go` `VerifyKYC`); the student never sets
`is_verified`.

## Preconditions
Authenticated student; document storage configured (else 400); `/student/kyc`
under the 12 MB cap in `router.go`.

## Main path
- `GET /student/kyc` (`student/handler.go` `GetKYC`): history, current first,
  presigned URL per row, `has_current`.
- `POST /student/kyc` (`kyc_service.go` `UploadKYC`): type `aadhaar`,
  `passport`, `tenth_marksheet`, `twelfth_marksheet`; extension
  `.pdf/.jpg/.jpeg/.png/.webp` matching content type; ≤10 MB, non-empty; key
  `kyc/{user_id}/{unix_millis}-{type}{ext}` in R2. Insert plus previous-row
  deactivation in one tx (`ReplaceCurrentKYC`); old rows stay `is_current =
  false`.
- `GET /support/queues/kyc` (`ListKYCQueue`): union of student and
  `crm.guide_kyc_documents` (`kind: guide`) where `is_current AND NOT
  is_verified`, newest first, limit 200.
- `POST /support/queues/kyc/{id}/verify {verified, notes}` → `VerifyGuideKYC`
  (see Mismatches).
- `GET /student/digital-id` (`seconddash.go` `GetDigitalStudentID`): name,
  `student_code`, college, course, academic year, membership (`active` with an
  active `crm.external_admission_memberships` row else `not_member`),
  `verify_token`, `qr_payload`.
- `GET /student/digilocker/issuer`; `GET /student/government-connect`
  (verified `.gov.in` links from `engagement.government_connect_links`).

## Edge cases and refusals
Bad type, extension/content-type mismatch, empty or >10 MB → 400; `23505`
race → 409 and the new object is deleted; other students' rows hidden by RLS.

## Data and side effects
`student.student_kyc_documents` rows, R2 objects, presigned URLs.

## Verification
- Tests on disk: `server/internal/domain/student/kyc_service_test.go`.
- Verify command: `cd server && go test ./internal/domain/student`.
- Not verified: deep trace/run pending (`last_verified: null`).

## Mismatches and open gaps
**MISMATCH_FOUND — student KYC documents cannot be verified.** `ListKYCQueue`
lists student rows (`kind: student`), but `VerifyKYC` calls `VerifyGuideKYC`,
which updates only `crm.guide_kyc_documents`; a student document id returns
"document not found" and nothing writes `is_verified = true`.

## Out of scope / not permission for
No client-owned verification, mocked media uploads, or leaking document URLs.

## Change history
- 2026-12-23 — registered as DRAFT leaf; expanded from code; recorded mismatch.

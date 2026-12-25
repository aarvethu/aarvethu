---
flow_id: student/kyc-and-digital-id
domain: student
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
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
  - server/migrations/138_v4_kyc_review_update_policies.sql
  - server/internal/domain/v4ops/handler.go
  - server/internal/domain/v4ops/repository.go
  - client/web/src/features/support/ops-queues.tsx
  - client/web/src/features/student/**
  - client/web/src/app/profile/**
  - client/web/src/app/dashboard/**
  - client/web/src/app/student-id/**
  - client/web/src/app/passport/**
tests:
  - server/internal/domain/student/kyc_service_test.go
  - server/internal/integration/v4ops/kyc_verify_test.go
adrs: []
last_verified: 2026-12-25
verify: cd server && go test ./internal/domain/student ./internal/domain/v4ops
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
- `GET /support/queues/kyc` (`ListKYCQueue`): union of student and `crm.guide_kyc_documents` (`kind: guide`) where `is_current AND NOT is_verified`, newest first, limit 200.
- `POST /support/queues/kyc/{id}/verify {kind, verified, notes}` → `VerifyKYC`: `kind` `student` → `VerifyStudentKYC` on `student.student_kyc_documents` (`is_verified`, `verified_at` now on verify / NULL on reject, `verified_by`, `updated_at`); `kind` `guide` → `VerifyGuideKYC` on `crm.guide_kyc_documents` preserving `review_notes`. Missing/unknown `kind` → 400; non-existent or cross-kind id → 404 "document not found"; update policies in `138_v4_kyc_review_update_policies.sql` let admin/support UPDATE under RLS. Repeat verify is idempotent (200, same row, no duplicate).
- `GET /student/digital-id` (`seconddash.go` `GetDigitalStudentID`): name, `student_code`, college, course, academic year, membership (`active` with an active `crm.external_admission_memberships` row else `not_member`), `verify_token`, `qr_payload`.
- `GET /student/digilocker/issuer`; `GET /student/government-connect` (verified `.gov.in` links from `engagement.government_connect_links`).

## Edge cases and refusals
Bad type, extension/content-type mismatch, empty or >10 MB → 400; `23505`
race → 409 and the new object is deleted; other students' rows hidden by RLS.

## Data and side effects
`student.student_kyc_documents` rows, R2 objects, presigned URLs.

## Verification
Tests: `server/internal/domain/student/kyc_service_test.go`, `server/internal/integration/v4ops/kyc_verify_test.go`.
Commands: `cd server && go test ./internal/domain/student ./internal/domain/v4ops`; DB-backed (after `make db-verify`, migration 138 in the snapshot source, `INTEGRATION_DB_DSN`/`INTEGRATION_DB_OWNER_DSN` on `aarvethu_verify`, `INTEGRATION_VALKEY_ADDR=127.0.0.1:6379`): `go test -tags=integration -count=1 ./internal/integration/v4ops -run TestVerifyKYCStudentAndGuide`.
Verified 2026-12-25: student verify/reject persists, guide verify keeps notes, concurrent double-submit, idempotent retry, student/guide role denial, missing/invalid `kind`, bad UUID, unknown id, cross-kind id.
Not verified in this slice: digital ID / DigiLocker / government-connect reads (unchanged), so `coverage` stays `PARTIAL`.

## Mismatches and open gaps
- None open for verification. `VerifyStudentKYC` updates
  `student.student_kyc_documents` (`is_verified`, `verified_at`,
  `verified_by`, `updated_at`) behind migration 138's admin/support update
  policies.
- Notification gap: student verify/reject does not yet emit a typed
  `student.kyc_verified` / `student.kyc_rejected` row (tracked in
  `docs/flows/engagement/notifications-and-chats.md`).

## Out of scope / not permission for
No client-owned verification, mocked media uploads, or leaking document URLs.

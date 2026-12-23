---
flow_id: external-admissions/second-dashboard-nila-grievance
domain: external-admissions
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [student, guide, college, support, admin]
entities:
  - engagement.nila_kb
  - engagement.nila_unanswered_queries
  - engagement.academic_grievances
  - engagement.government_connect_links
  - engagement.student_id_tokens
  - crm.external_admission_memberships
statuses_events: [open, under_review, escalated, resolved, closed]
source_globs:
  - server/internal/domain/v4ops/seconddash.go
  - server/internal/domain/v4ops/handler.go
  - server/migrations/136_v4_second_dashboard_policies.sql
  - server/migrations/137_v4_second_dashboard_gov_and_digital_id.sql
  - client/web/src/features/student/nila.tsx
  - client/web/src/features/student/grievances.tsx
  - client/web/src/features/student/government-connect.tsx
  - client/web/src/features/support/seconddash-queues.tsx
  - client/web/src/app/nila/**
  - client/web/src/app/academic-grievance/**
  - client/web/src/app/government-connect/**
tests:
  - server/internal/domain/v4ops/seconddash_test.go
  - server/internal/domain/v4ops/handler_test.go
adrs: []
last_verified: null
verify: cd server && go test ./internal/domain/v4ops
---

# Flow: external-admissions/second-dashboard-nila-grievance (DRAFT leaf)

Second-dashboard modules mounted by `RegisterSecondDashboard`
(`v4ops/seconddash.go`): NILA, academic grievances, government connect and
digital ID (migrations 136/137).

## Trigger
A student opens NILA/grievance/gov-connect/digital-id; support works the
grievance and NILA queues; admin edits the NILA knowledge base.

## Actors and permissions
Handlers role-gate every route: student routes require `student`; support
routes (`/support/academic-grievances*`, `/support/nila/unanswered*`) require
support/admin; `/admin/nila/kb` requires admin. Rows are RLS-scoped; migration
136 lets a student attach/replace a proof only on their own grievance in
`open` or `under_review`.

## Preconditions
Authenticated role, migrations 135–137 applied, body within handler caps.

## Main path
- **Grievances** — `GET/POST /student/academic-grievances`, `POST
  /student/academic-grievances/{id}/attachment`, `GET
  /student/academic-grievances/{id}/attachment-url`; staff `GET
  /support/academic-grievances`, `PATCH /support/academic-grievances/{id}`.
  `allowedGrievanceTransitions`: `open → under_review|resolved|closed`,
  `under_review → escalated|resolved|closed`, `escalated →
  under_review|resolved|closed`, `resolved → closed`.
- **NILA** — `POST /student/nila/ask`: identity markers scrubbed
  (`ScrubNILAQuestion`), language resolved (`nilaResolveLanguage`: English,
  Tamil, Tanglish), safety check (`nilaIsEmergency`: self-harm, ragging,
  abuse, threats) before KB search, always answering 112 / Tele-MANAS even if
  the KB fails; else search `engagement.nila_kb` (`searchNILA`), no match
  queues in `engagement.nila_unanswered_queries`. `GET
  /student/nila/unanswered` lists own pending questions.
- **NILA moderation** — `GET /support/nila/unanswered`, `POST
  /support/nila/unanswered/{id}/approve` (promotes into `nila_kb`), `POST
  /support/nila/unanswered/{id}/reject`; admin `GET/POST /admin/nila/kb`.
- **Government connect** — `GET /student/government-connect` (verified
  `.gov.in` links); **digital ID** — `GET /student/digital-id` (see
  `student/kyc-and-digital-id`).

## Edge cases and refusals
Wrong role refused before any query; cross-student access blocked by
owner-scoped predicates + RLS; emergency questions never reach the unanswered
queue.

## Data and side effects
Grievance rows/transitions, attachments, `nila_kb` entries,
`nila_unanswered_queries` rows, audit rows on staff transitions.

## Verification
- Tests on disk: `server/internal/domain/v4ops/seconddash_test.go`,
  `server/internal/domain/v4ops/handler_test.go`.
- Verify command: `cd server && go test ./internal/domain/v4ops`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
No weakening of RLS; no unmoderated write paths; NILA gives no legal/medical
advice beyond the emergency override and KB answers.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub; expanded from
  `v4ops/seconddash.go` (routes, status machine, NILA scrub/safety/language).

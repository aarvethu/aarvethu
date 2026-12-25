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
  - system.module_releases
statuses_events: [open, under_review, escalated, resolved, closed]
source_globs:
  - server/internal/domain/v4ops/seconddash.go
  - server/internal/domain/v4ops/handler.go
  - server/migrations/136_v4_second_dashboard_policies.sql
  - server/migrations/137_v4_second_dashboard_gov_and_digital_id.sql
  - server/migrations/140_v4_module_releases.sql
  - server/internal/domain/v4ops/releases.go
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
  - server/internal/integration/v4ops/module_releases_test.go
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

## Second Dashboard research module (13 modules)

`client/web/src/lib/campus-modules.ts` is the single source of truth for all
13 Second Dashboard modules (ADR-0003 rules 6–7). Live modules: My Admission
(`/applications`), My Campus (`/passport`), Digital Student ID (`/student-id`),
Certificates (`/passport`), NILA AI (`/nila`), Academic Grievance
(`/academic-grievance`), Government Connect (`/government-connect`), AARVETHU
Support (`/support`), Notifications (bell on `/dashboard`) and Profile &
Settings (`/profile`). Coming-soon modules — Learning Hub, Career Hub and
Student Benefits — show a disabled badge, never link to a route and never
present sample data as live. The earlier "Services & Benefits" idea is resolved
into these 13 modules — no separate module page exists.

## Preconditions
Authenticated role, migrations 135–137 and 142 applied, body within handler caps.

## Main path
- **Grievances** — `GET/POST /student/academic-grievances`, `POST
  /student/academic-grievances/{id}/attachment`, `GET
  /student/academic-grievances/{id}/attachment-url`; staff `GET
  /support/academic-grievances`, `PATCH /support/academic-grievances/{id}`.
  Grievances use their own tables (`engagement.academic_grievances`, migration
  136) and evidence column and never `engagement.support_tickets`.
  `allowedGrievanceTransitions`: `open → under_review|resolved|closed`,
  `under_review → escalated|resolved|closed`, `escalated →
  under_review|resolved|closed`, `resolved → closed`.
- **NILA** — `POST /student/nila/ask`: identity markers scrubbed
  (`ScrubNILAQuestion`), language resolved (`nilaResolveLanguage`: English,
  Tamil, Tanglish), safety check (`nilaIsEmergency`: self-harm, ragging,
  abuse, threats) before KB search, always answering `112` and
  `1800-180-5522` even if the KB fails; else search `engagement.nila_kb`
  (`searchNILA`, zero-ML Postgres `pg_trgm` + `tsvector` + Tanglish aliases),
  no match queues in `engagement.nila_unanswered_queries`. `GET
  /student/nila/unanswered` lists own pending questions. KB seeding from
  `NILA_500.xlsx` rejects blank answers, duplicates and non-student rows.
- **NILA moderation** — `GET /support/nila/unanswered`, `POST
  /support/nila/unanswered/{id}/approve` (promotes into `nila_kb`), `POST
  /support/nila/unanswered/{id}/reject`; admin `GET/POST /admin/nila/kb`.
  Slice 6: `POST /student/nila/unanswered/{id}/request-human` (requires
  `consent: true`, stores the scrubbed question in
  `engagement.nila_human_requests`, idempotent pending row, reference
  `NILA-HR-<id>`, typed `support.nila_human_requested`) and `GET
  /support/nila/human-requests` (support/admin queue, scrubbed question only).
- **Government connect** — `GET /student/government-connect` (the 11 verified
  `.gov.in` links seeded from the Sources sheet of `NILA_500.xlsx`, migration
  137); **digital ID** — `GET /student/digital-id` (see
  `student/kyc-and-digital-id`).

## Edge cases and refusals
Wrong role refused before any query; cross-student access blocked by
owner-scoped predicates + RLS; emergency questions never reach the unanswered
queue.

## Data and side effects
Grievance rows/transitions, attachments, `nila_kb` entries,
`nila_unanswered_queries` rows, audit rows on staff transitions.
Every v4ops Second Dashboard handler is wrapped by the release gate
(`system.module_releases`, migration 140, seeded live ON); a disabled module
returns `403 FORBIDDEN` server-side (fail closed) and the dashboard reads
enabled flags from `GET /api/modules`.

## Verification
- Tests on disk: `server/internal/domain/v4ops/seconddash_test.go`,
  `server/internal/domain/v4ops/handler_test.go`,
  `server/internal/integration/v4ops/module_releases_test.go`,
  `server/internal/integration/v4ops/grievance_triage_test.go`,
  `client/web/src/lib/grievance-flow.test.ts`.
- UI routes: `client/web/src/app/academic-grievance/page.tsx` →
  `features/student/grievances.tsx`; `client/web/src/app/nila/page.tsx` →
  `features/student/nila.tsx`; support panels in
  `features/support/seconddash-queues.tsx`.
- Verify command: `cd server && go test ./internal/domain/v4ops`; module
  gating DB-backed: `cd server && go test -tags=integration -count=1 ./internal/integration/v4ops -run TestModuleReleasesToggle`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
No weakening of RLS; no unmoderated write paths; NILA gives no legal/medical
advice beyond the emergency override and KB answers; no unverified or
third-party links in NILA/Government Connect; no sample data shown as live.

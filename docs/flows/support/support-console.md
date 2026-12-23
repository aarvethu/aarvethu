---
flow_id: support/support-console
domain: support
tier: leaf
status: Draft
coverage: MISSING_TEST
mismatch: none
roles: [support, admin]
entities:
  - engagement.support_tickets
  - crm.guide_profiles
  - catalog.colleges
  - platform.users
statuses_events:
  - open
  - closed
  - approved
source_globs:
  - server/internal/support/**
  - server/internal/domain/v4ops/handler.go
  - server/internal/domain/v4ops/seconddash.go
  - client/web/src/features/support/**
  - client/web/src/app/support/dashboard/**
  - client/web/src/app/supportadmin/**
tests: []
adrs: []
last_verified: null
verify: make verify
---

# Support console operations

> Compact `DRAFT` leaf stub. Deep-trace before changing behaviour.

## Trigger
A Support or Admin agent opens `/support/dashboard` and works one of the 14
queue tabs (`colleges`, `guides`, `sponsor-campaigns`, `questions`, `reviews`,
`kyc`, `sla`, `refunds`, `creatives`, `disputes`, `external`,
`external-disputes`, `grievances`, `nila` — `TABS` in
`client/web/src/features/support/support-area.tsx`).

## Actors and permissions
- `support`: guide CRUD, college management, ticket and review queues.
- `admin`: shares the same panels (`features/shared/shared-panels.tsx`).
- Reads of admin endpoints require admin/support; every write requires the
  role gate/ownership checks in the handler.

## Preconditions
- Authenticated staff session with support or admin role.
- RLS context set by the auth middleware.

## Main path
1. Core support endpoints (`server/internal/support`):
   `GET /api/support/tickets`, `POST /api/support/tickets/{id}/resolve`,
   `GET/POST/PATCH/DELETE /api/support/guides`; students create/list their own
   tickets under `/api/student/support/tickets`.
2. Batch-2 queue endpoints (`server/internal/domain/v4ops/handler.go`):
   `GET /api/support/queues/kyc`, `POST /api/support/queues/kyc/{id}/verify`,
   `GET /api/support/queues/sla`, `GET /api/support/queues/refunds`,
   `POST /api/support/queues/refunds/{id}/recommend`,
   `GET/POST /api/support/queues/creatives[/{id}/review]`,
   `GET/POST /api/support/queues/disputes[/{id}/resolve]`,
   `GET/POST /api/support/queues/external-admissions[/{id}/review]`.
3. Second-dashboard endpoints (`v4ops/seconddash.go`):
   `GET/PATCH /api/support/academic-grievances[/{id}]`,
   `GET /api/support/nila/unanswered`,
   `POST /api/support/nila/unanswered/{id}/{approve,reject}`;
   admin NILA KB under `/api/admin/nila/kb`.
4. Shared queue panels read tickets and reviews; mutations write audit rows
   through the single service/repository path.

## Edge cases and refusals
- Non-staff role: `403` from the role gate.
- Guide account creation reuses the single registration path; duplicate
  identifiers are rejected by the service.
- Grievance/nila status transitions are server-checked
  (`allowedGrievanceTransitions` in `seconddash.go`).

## Data and side effects
- Tables: `engagement.support_tickets`, `crm.guide_profiles`,
  `catalog.colleges`, `platform.users`, plus v4ops queue tables
  (`engagement.academic_grievances`, `engagement.nila_unanswered_queries`,
  `engagement.support_tickets` etc.).
- External-admission and second-dashboard flows are also documented in
  `external-admissions/second-dashboard-nila-grievance`.

## Verification
- Tests: none in `server/internal/support` yet (coverage `MISSING_TEST`);
  `server/internal/domain/v4ops/handler_test.go` and `seconddash_test.go`
  cover parts of the shared queue endpoints but are not mapped as flow tests.
- Verify command: `make verify`.

## Out of scope / not permission for
Does not permit reading credentials, resetting another user's password without
the documented support flow, or editing audit rows.

## Change history
- 2026-12-23: created to map previously unmapped support console files.
- 2026-12-23: reconciled endpoint and tab lists against `server/internal/support`,
  `server/internal/domain/v4ops` and `client/web/src/features/support/support-area.tsx`.

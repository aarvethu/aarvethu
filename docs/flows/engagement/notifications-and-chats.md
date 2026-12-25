---
flow_id: engagement/notifications-and-chats
domain: engagement
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [student, guide, college, support, admin]
entities:
  - engagement.notifications
  - engagement.chats
  - engagement.chat_messages
  - engagement.questions
  - engagement.question_responses
  - engagement.support_tickets
  - engagement.academic_grievances
statuses_events:
  - open
  - closed
  - resolved
  - admin.question
  - guide.contact_shared
  - guide.payment_requested
  - admissions.application_confirmed
  - admissions.status_changed
  - admissions.refund_decided
  - trustscore.college_warning
  - trustscore.college_auto_suspended
  - student.kyc_verified
  - student.kyc_rejected
  - external_claim.needs_proof
source_globs:
  - server/internal/domain/engagement/**
  - client/web/src/features/engagement/**
  - server/migrations/134_v4_launch_audit_membership_notifications.sql
  - server/migrations/139_v4_typed_notification_fanout.sql
  - server/internal/platform/notify/notify.go
  - client/web/src/components/notification-bell.tsx
  - client/web/src/lib/realtime.ts
  - client/web/src/lib/realtime-bridge.tsx
  - client/web/src/features/admin/sent-questions-panel.tsx
  - client/web/src/features/student/support-tickets.tsx
  - client/web/src/features/student/guides.tsx
  - client/web/src/features/student/guides-public.tsx
  - client/web/src/features/student/grievances.tsx
  - client/web/src/app/support/page.tsx
tests:
  - server/internal/integration/v4ops/notifications_fanout_test.go
adrs: []
last_verified: 2026-12-25
verify: make verify
---

# Flow: engagement/notifications-and-chats (DRAFT leaf)

Typed notifications, chat threads and realtime delivery across role portals
and mobile.

## Trigger
A business action emits a typed `event_code` notification; a user opens chats
or receives a realtime `notif:*` message.

## Actors and permissions
Each user reads only own notifications/chats; WS authorizer enforces RLS;
mobile raises best-effort local notification from `notif:*`.

## Preconditions
Authenticated session; notification/chats migrations applied.

## Main path
Business transaction writes notification rows → realtime publish → web/mobile
query/refresh; chat messages persist through the single mutation path.

## Edge cases and refusals
Cross-user conversation access refused; unknown event codes fall back safely;
WS reconnect fails fast offline.

## Data and side effects
Notification and chat tables, WS pub/sub, `engagement.hooks.ts` typed union.

## Verification
- **Tests on disk:** `server/internal/integration/v4ops/notifications_fanout_test.go`
  (tag `integration`) covers the external-admission 5-role fan-out per
  transition and the student KYC verify/reject `event_code` rows.
- Verify command:
  `cd server && go test -tags=integration -count=1 ./internal/integration/v4ops -run 'TestExternalAdmissionFiveRoleFanout|TestStudentKYCNotificationsOnStateChangeOnly'`
  (DB-backed; passed 2026-12-25 on throwaway `aarvethu_slice2_verify` with 139 applied).
- `make verify` covers the Go unit packages and web type check.

## Mismatches and open gaps

No open `MISMATCH_FOUND`. All notification writers now go through
`server/internal/platform/notify/notify.go`, which always writes a non-null
`event_code`:
- `admin.question` — `server/internal/admin/repository.go`
- `guide.contact_shared`, `guide.payment_requested` — `server/internal/domain/guide/repository.go`
- `admissions.application_confirmed`, `admissions.status_changed`, `admissions.refund_decided` — `server/internal/domain/admissions/{repository,payment_service,status_service,lifecycle_service}.go`
- `trustscore.college_warning`, `trustscore.college_auto_suspended` — `server/internal/domain/trustscore/{repository,service}.go`
- `student.kyc_verified`, `student.kyc_rejected` — `server/internal/domain/v4ops/repository.go`
  (emitted only when the verify state actually changes, so retries/concurrent
  calls do not duplicate).
- External-claim transitions — `server/migrations/139_v4_typed_notification_fanout.sql`
  (`crm.fn_notify_external_claim`).

Remaining gap: only the external-admission fan-out and student KYC writers are
asserted by a DB-backed test; the admin/guide/admissions/trustscore writers
share the same helper but are not individually integration-tested.

## Out of scope / not permission for
Does not permit bypassing RLS, sending fabricated notifications, or weakening
the Typed hook contract (`client/web/src/features/engagement/hooks.ts`).

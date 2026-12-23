---
flow_id: engagement/notifications-and-chats
domain: engagement
tier: leaf
status: Draft
coverage: MISSING_TEST
mismatch: MISMATCH_FOUND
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
source_globs:
  - server/internal/domain/engagement/**
  - client/web/src/features/engagement/**
  - server/migrations/134_v4_launch_audit_membership_notifications.sql
  - client/web/src/components/notification-bell.tsx
  - client/web/src/lib/realtime.ts
  - client/web/src/lib/realtime-bridge.tsx
  - client/web/src/features/admin/sent-questions-panel.tsx
  - client/web/src/features/student/support-tickets.tsx
  - client/web/src/features/student/guides.tsx
  - client/web/src/features/student/guides-public.tsx
  - client/web/src/features/student/grievances.tsx
  - client/web/src/app/support/page.tsx
tests: []
adrs: []
last_verified: null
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
- **Tests on disk:** none mapped for this domain (coverage `MISSING_TEST`);
  external-admission recipient tests in
  `server/internal/e2e/external_admission_e2e_test.go` cover part of the
  notification path.
- Verify command: `make verify`.
- Not verified: no dedicated engagement test file mapped (`last_verified: null`).

## Mismatches and open gaps

**MISMATCH_FOUND — most notification writers omit the typed `event_code`.**
Migration `134_v4_launch_audit_membership_notifications.sql:164` adds
`engagement.notifications.event_code`, but only
`server/internal/domain/v4ops/repository.go:719,727,755` write it. Five other
writers insert `(user_email, text)` only, so those notifications carry
`event_code = NULL` and cannot be matched by `idx_notif_event_code` or the
typed web hook union:
- `server/internal/admin/repository.go:591`
- `server/internal/domain/guide/repository.go:305` and `:608`
- `server/internal/domain/admissions/repository.go:680`
- `server/internal/domain/trustscore/repository.go:138`

Fix by routing these writers through one typed notification helper (or adding
`event_code` in each insert) and adding a test that every notification row has
a non-null code.

## Out of scope / not permission for
Does not permit bypassing RLS, sending fabricated notifications, or weakening
the Typed hook contract (`client/web/src/features/engagement/hooks.ts`).

## Change history
- 2026-12-23 — registered as DRAFT leaf stub (`MISSING_TEST`); recorded
  `event_code` writer mismatch.

---
flow_id: engagement/notifications-and-chats
domain: engagement
tier: leaf
status: Draft
coverage: MISSING_TEST
mismatch: none
roles: [student, guide, college, support, admin]
sources:
  - server/internal/domain/engagement/handler.go
  - client/web/src/features/engagement/hooks.ts
  - server/migrations/134_v4_launch_audit_membership_notifications.sql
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

## Out of scope / not permission for
Does not permit bypassing RLS, sending fabricated notifications, or weakening
the Typed hook contract (`client/web/src/features/engagement/hooks.ts`).

## Change history
- 2026-12-23 — registered as DRAFT leaf stub (`MISSING_TEST`).

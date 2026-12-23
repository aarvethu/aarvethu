---
flow_id: trustscore/aarvethu-score
domain: trustscore
tier: leaf
status: Draft
coverage: MISSING_TEST
mismatch: none
roles: [student, college, admin]
entities:
  - catalog.colleges
  - catalog.college_score_events
  - catalog.college_admission
  - catalog.courses
  - catalog.reviews
statuses_events:
  - seat_update_stale
  - sla_breach
  - paid_application_rejected
  - admission_cancelled
  - seat_update_streak
  - sla_fast_response
  - admission_secured
  - protected
  - stable
  - needs_attention
  - at_risk
source_globs:
  - server/internal/domain/trustscore/**
  - server/migrations/122_v4_college_fee_readers.sql
  - server/migrations/123_v4_college_score_events_grants.sql
  - server/internal/admin/trust.go
  - client/web/src/features/admin/trust-panel.tsx
  - client/web/src/features/college/score-badge.tsx
  - client/web/src/lib/progress-status.ts
tests: []
adrs: []
last_verified: null
verify: make verify
---

# Flow: trustscore/aarvethu-score (DRAFT leaf)

Server-owned AARVETHU Score computation and score-factor presentation data.

## Trigger
College profile/application/review data changes or admin rescoring runs.

## Actors and permissions
Server computes the score; admin can read/update trust rules and trigger a
rescore; colleges read their own score/factors; students only see published
scores. Sponsored placement never changes the score.

## Preconditions
Trust rules stored in app config have four `score_bonus_config` weights summing
to 100 (validated by `admin/trust.go` `PutTrustRules`, not by growth schema).
Score events are append-only rows in `catalog.college_score_events`: seven
types (`paid_application_rejected`, `admission_cancelled`,
`seat_update_stale`, `sla_breach`, `admission_secured`,
`seat_update_streak`, `sla_fast_response`) and four zones (`protected` ≥90,
`stable` 70–89, `needs_attention` 50–69, `at_risk` <50) from
`trustscore/model.go`.

## Main path
The engine recomputes the score from the reward base plus active penalty and
earn-back events (bounded 0–100), appends rescores to the score-event ledger,
and exposes score/factors through the college portal and admin trust API. The
client renders `ScoreFactors` in horizontal `preview` mode (first 4 chips plus
`+N more`).

## Edge cases and refusals
Sparse data yields a defined score, never a client-derived value; rescore is
server-side; rule edits apply immediately through the trust store and trigger
a rescore pass (`admin/trust.go` `SetTrustStore`/`SetRescoreAll`).

## Data and side effects
`catalog.college_score_events`, `catalog.colleges` score fields, `system.app_config`
trust rules, audit rows.

## Verification
- **Tests on disk:** none found in `server/internal/domain/trustscore/`
  (coverage `MISSING_TEST`); nearest coverage is
  `server/internal/domain/catalog/college_portal_service_test.go` and
  `server/internal/admin/pricing_test.go`.
- Verify command: `make verify`.
- Not verified: no dedicated trustscore test file exists; add one before any
  behaviour change (`last_verified: null`).

## Out of scope / not permission for
Does not permit client-side scoring, sponsorship influence, or approving score
changes without an ADR.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub (`MISSING_TEST`).
- 2026-12-23 — reconciled against `trustscore/model.go` and `admin/trust.go`:
  corrected event/zone literals and moved the weight-sum validation out of the
  growth flow into this flow.

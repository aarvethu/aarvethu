---
flow_id: trustscore/aarvethu-score
domain: trustscore
tier: leaf
status: Draft
coverage: MISSING_TEST
mismatch: none
roles: [student, college, admin]
sources:
  - server/internal/domain/trustscore/service.go
  - server/internal/domain/trustscore/repository.go
  - server/migrations/122_v4_college_fee_readers.sql
  - server/migrations/123_v4_college_score_events_grants.sql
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
Server computes the score; admin can trigger rescore; colleges read their own
score/factors; students only see published scores. Sponsored placement never
changes the score.

## Preconditions
Trust rules/weights sum to 100; score events exist for the college.

## Main path
Score events feed the score; the score and factors are returned through the
profile/trust API and rendered by `ScoreFactors` in preview mode.

## Edge cases and refusals
Sparse data yields a defined score, never a client-derived value; rescore is
server-side.

## Data and side effects
Score/event tables, audit rows, score-factor read model.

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

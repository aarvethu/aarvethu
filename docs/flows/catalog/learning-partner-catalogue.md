---
flow_id: catalog/learning-partner-catalogue
domain: catalog
tier: leaf
status: Draft
coverage: MISSING_TEST
mismatch: MISMATCH_FOUND
roles: [student]
entities: []
statuses_events: []
source_globs:
  - client/web/src/app/learning/**
  - client/web/src/features/partners/use-catalogue.ts
  - client/web/src/lib/partner-catalogue.ts
tests: []
adrs: []
last_verified: null
verify: make verify
---

# Learning-partner catalogue (V18–V19)

> Compact `DRAFT` leaf stub. Deep-trace before changing behaviour.

## Trigger
A student opens `/learning` to browse learning programmes and submit a lead.

## Actors and permissions
- `student` (public read); no admin console surface ships yet.

## Preconditions
- None for browsing; the current implementation reads an in-memory sample.

## Main path
1. `/learning` reads `useLearningProgrammes()`.
2. Results render in the shared partner catalogue UI with filters and a detail
   dialog.
3. The lead form is expected to persist a learning-enquiry lead server-side.

## Edge cases and refusals
- Error state is exercised with `NEXT_PUBLIC_MOCK_CATALOGUE_FAIL=1`.
- Empty results render the shared empty state.

## Data and side effects
- Intended: learning partners and their programmes are server-owned data and a
  submitted lead persists and notifies the partner.
- Today: no table or API backs this page.

## Verification
- Tests: none on disk yet (coverage `MISSING_TEST`).
- Verify command: `make verify`.

## Out of scope / not permission for
Does not permit treating sample catalogue rows or sandbox lead submissions as
real persisted data.

## Mismatches and open gaps
Actual Code Today vs. Contract:
- Contract: the learning catalogue and lead submission are server-owned.
- Actual: `client/web/src/features/partners/use-catalogue.ts:46-48` returns the
  in-memory `LEARNING_PROGRAMMES` sample; `client/web/src/lib/partner-catalogue.ts`
  holds that sample; `client/web/src/app/learning/page.tsx:4-6` states the lead
  form is a sandbox that stores nothing (no API call, no table in
  `server/migrations/`).

## Change history
- 2026-12-23: created; records the sample-catalogue / sandbox-lead mismatch.

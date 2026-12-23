---
flow_id: <domain>/<flow-id>
domain: <domain>
tier: spine | leaf
status: Draft | Active | Superseded
coverage: COVERED | PARTIAL | MISSING_TEST
mismatch: none | MISMATCH_FOUND
roles: [student, guide, college, support, admin]
sources:
  - server/internal/domain/<domain>/<file>.go
tests:
  - server/internal/<path>/<file>_test.go
adrs:
  - docs/decisions/ADR-NNNN-<slug>.md
last_verified: null
verify: <exact command that proves the flow>
---

# Flow: <domain>/<flow-id>

One short paragraph stating the flow's purpose and the ADR that bounds it.

## Trigger

What user/system event starts the flow.

## Actors and permissions

Each role's allowed action and the enforcing layer (role gate, RLS, ownership,
server-side policy). Never describe client-only enforcement as permission.

## Preconditions

Required state, consent, credits, configuration or migrations.

## Main path

Numbered business path (not a call graph); cite the files/tables that own each
step. Keep internal function names out unless they are the stable contract.

## Edge cases and refusals

Table of duplicate/retry, concurrent submit, stale replay, permission refusal
and the documented status/error code.

## Data and side effects

Tables/entities, audit rows, notifications, storage objects and money/credit
movement. Use `domain.table` names so `--impact` can list shared state.

## Verification

- **Acceptance tests (`COVERAGE`):** every path listed under `tests`.
- **Verify command:** the exact `verify` value above.
- **Not verified:** name anything not run, and keep `last_verified: null`.

## Mismatches and open gaps

Required only when `mismatch: MISMATCH_FOUND`; otherwise omit or state none.
Cite ADR/rule, the expected behaviour, current writer/reader evidence and the
forward fix (never edit an applied migration).

## Out of scope / not permission for

What this spec must not be cited to allow (RLS, role gates, consent, CSRF,
rate limits, mocks, pricing/policy changes).

## Change history

- YYYY-MM-DD — initial spec.

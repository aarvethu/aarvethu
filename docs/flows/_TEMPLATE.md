---
flow_id: <domain>/<flow-id>
domain: <domain>
tier: spine | leaf
status: Draft | Active | Superseded | VERIFIED
coverage: COVERED | PARTIAL | MISSING_TEST
mismatch: none | MISMATCH_FOUND
roles: [student, guide, college, support, admin]
entities:
  - <schema>.<table>
statuses_events:
  - <status-or-event-literal>
source_globs:
  - server/internal/domain/<domain>/<file>.go
contracts:
  - shared/contracts/<file>
tests:
  - server/internal/<path>/<file>_test.go
adrs:
  - docs/decisions/ADR-NNNN-<slug>.md
last_verified: null
verify: <exact command that proves the flow>
---

Frontmatter rules enforced by `node scripts/check-flows.mjs`:
- `flow_id` must equal `<domain>/<file-name-without-.md>`; `domain` matches the folder.
- `entities` are `schema.table` identifiers that must exist as a `CREATE TABLE/VIEW`
  in `server/migrations/*.sql`; prose is rejected. `statuses_events` must appear
  literally in repo source or migrations. Both drive transitive `--impact` linking.
- `source_globs` (globs or file paths) must each match at least one real file.
- `contracts` is optional; every listed path must exist. Every `tests` path must
  exist and be named in `## Verification` together with the `verify` command.
- `status: VERIFIED` or `coverage: COVERED` needs at least one real test file;
  `MISMATCH_FOUND` needs a non-empty `## Mismatches and open gaps` section.
- Line budget: spine ≤150, leaf ≤100 (warn >180, fail >300).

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

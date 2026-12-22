# Spec Delta: <short title>

**Date.** YYYY-MM-DD
**Status.** Proposed | Approved | Rejected | Archived
**Requested by.** <person / request reference>
**Affected flows.** `docs/flows/<flow-slug>.md`
**Affected ADRs.** new `ADR-NNNN` or existing (never edit an old ADR)

## What changes

Expected behaviour after the change, in plain terms.

## Why

Problem or requirement, with `file:line` evidence of current behaviour.

## Spec edits (before → after)

- `<flow-slug>` §`<section>`: BEFORE → AFTER.
- Keep every resulting spec <= 150 lines.

## Acceptance tests

Tests to add or update (real paths only):

- `path/to/test.go` — scenario.

## Impact

- **Migration:** new forward file `NNN_...sql` (never edit an applied file) or none.
- **API contract + client types:** updated together when response shapes change (AGENTS.md §3.15).
- **AuthZ / RLS / consent:** what stays enforced; never weakened.
- **Roles affected:** student / guide / college / support / admin.

## Rollback

How to revert safely without rewriting applied migrations or pushed history.

## Approval

- [ ] Human approved spec + test plan
- [ ] Implementation merged and verify command exited 0
- [ ] Archived to `docs/flows/changes/archive/YYYY-MM-DD-<slug>.md`

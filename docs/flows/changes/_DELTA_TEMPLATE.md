# Spec Delta: <short title>

**Date.** YYYY-MM-DD
**Status.** Proposed | Approved | Rejected | Archived
**Requested by.** <person / request reference>
**Affected flows.** `docs/flows/<domain>/<flow-id>.md` (list every touched spec)

## What changes

Business-visible behaviour before → after, including permissions and error
codes. No internal call-graph detail.

## Why

User request, incident, ADR or compliance reason. Link the ADR that bounds it.

## Spec edits

Exact section(s) of each affected flow spec that will change, and any
`INDEX.md` / `TRACEABILITY.md` / ADR updates needed.

## Acceptance tests

New or updated test files (real paths) and the verify command(s) that must
exit 0 before `last_verified` is set.

## Impact

Affected roles, shared tables/policies, client surfaces (web/mobile) and
breaking contract changes. Run `node scripts/check-flows.mjs --impact <path>`.

## Rollback

How to revert safely (forward migration vs code revert; never rewrite history).

## Approval

Approver, date, and decision. Move to `docs/flows/changes/archive/YYYY-MM-DD-<slug>.md`
after the spec edit lands.

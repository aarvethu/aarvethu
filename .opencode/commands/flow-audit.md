---
description: Audit all flow specs for schema, coverage and code/ADR drift (read-only)
agent: plan
---
Config (repo-relative paths):
- `FLOW_SPECS_DIR = docs/flows`
- `FLOW_INDEX = docs/flows/INDEX.md`
- `FLOW_TRACEABILITY = docs/flows/TRACEABILITY.md`
- `ACTIVE_ADR_DIR = docs/decisions`

Steps (read-only):
1. Run `node scripts/check-flows.mjs`; capture the exact errors/warnings and
   flow count.
2. List every flow from `FLOW_INDEX.md` grouped by tier/status/coverage and
   flag `DRAFT` leaves touched recently (use `node scripts/check-flows.mjs --git-diff`
   if a diff scope is given).
3. For each `mismatch: MISMATCH_FOUND` flow, read its `## Mismatches and open
   gaps` section, confirm the cited ADR rule and current writer/reader
   `file:line` evidence with Read/Grep, and confirm the gap has not been fixed
   silently (if fixed, propose closing it in place in the canonical spec).
4. For each `Active` spine, confirm every `source_globs` pattern matches real
   files and every `tests` / `contracts` path exists, and spot-check the main
   rule against the current code. Report `--unmapped` coverage when asked.
   Report honestly what was not re-run (DB-backed/e2e/real external services).
5. Output a short audit report: totals, failing checks, mismatches, missing
   tests, stale `last_verified`, and the next smallest flow slice to fix. Do
   not edit code, migrations, tests or ADRs here.

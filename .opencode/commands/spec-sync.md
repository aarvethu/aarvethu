---
description: Report drift between flow specs, ADRs, code references and acceptance tests (read-only)
agent: plan
---
Config (repo-relative paths):
- `FLOW_SPECS_DIR = docs/flows`
- `FLOW_INDEX = docs/flows/INDEX.md`
- `FLOW_TRACEABILITY = docs/flows/TRACEABILITY.md`
- `ACTIVE_ADR_DIR = docs/decisions`

Steps (read-only; report only):
1. Run `node scripts/check-flows.mjs` and report its errors/warnings
   (frontmatter, required sections, line budget, real source/test/ADR paths,
   registry/traceability links, `.feature` action inventory, mismatch gaps).
2. For the requested flow id (or all `Active` spines when omitted), verify each
   `source_globs` pattern matches real files that still implement the documented
   business rule; check each ADR in `adrs` is still `Accepted`/not superseded and that
   the spec does not contradict it.
3. Cross-check `TRACEABILITY.md`: tests on disk exist, coverage label matches
   (`COVERED` needs a real test + recorded run; `MISSING_TEST` has none), and
   `last_verified` is `null` unless the exact `verify` command exited `0` in
   that session.
4. Report a compact table: flow, drift type (`MISMATCH_FOUND`, stale path,
   missing test, stale `last_verified`, ADR supersession), evidence
   `file:line`, and recommended fix (in-place canonical spec edit + forward
   migration; never edit applied migrations or old ADRs). Do not edit files in
   this command.

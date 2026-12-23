---
description: Propose a small flow-spec delta before changing behaviour (read-only, approval required)
agent: plan
---
Config (repo-relative paths):
- `FLOW_SPECS_DIR = docs/flows`
- `FLOW_INDEX = docs/flows/INDEX.md`
- `FLOW_TRACEABILITY = docs/flows/TRACEABILITY.md`
- `ACTIVE_ADR_DIR = docs/decisions`
- `DELTA_TEMPLATE = docs/flows/changes/_DELTA_TEMPLATE.md`
- `DELTA_ARCHIVE = docs/flows/changes/archive`

Steps:
1. Read `AGENTS.md`, `docs/decisions/` ADRs and `FLOW_INDEX`. Run
   `node scripts/check-flows.mjs --impact <paths>` (or `--git-diff`) to find
   affected specs under `<domain>/<flow-id>.md`; read each spec and its
   `TRACEABILITY.md` row. For a `DRAFT` leaf, note that it needs deepening.
2. If behaviour changes, draft a delta from `DELTA_TEMPLATE` at
   `docs/flows/changes/<date>-<slug>.md` with Status `Proposed`, naming every
   affected spec path, shared tables/policies, roles, client surfaces and the
   exact acceptance tests + verify command. Do not edit production code, tests,
   migrations or accepted ADRs in this step.
3. Present the proposed spec edits and wait for explicit approval. After
   approval, update the affected `<domain>/<flow-id>.md` (≤150 lines) plus
   `INDEX.md`/`TRACEABILITY.md` in the same change, archive the delta under
   `DELTA_ARCHIVE`, and run `node scripts/check-flows.mjs`.
4. Never weaken RLS, role gates, consent, CSRF, rate limits, credit/payment or
   audit-retention rules. Changed decisions get a new ADR via
   `docs/decisions/ADR-TEMPLATE.md` with `Supersedes`; never edit old ADRs.

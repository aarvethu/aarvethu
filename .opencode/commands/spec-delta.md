---
description: Propose a small flow-spec delta before changing behaviour (read-only, approval required)
agent: plan
---
Config (repo-relative paths):
- `FLOW_SPECS_DIR = docs/flows`
- `ACTIVE_ADR_DIR = docs/decisions`
- `VERIFY_ENV_WRAPPER = scripts/verify-local.sh`

Existing specs and in-review deltas:
!`ls docs/flows/*.md docs/flows/changes/*.md 2>/dev/null | head -30 || echo "none yet"`

Git context:
!`git branch --show-current && git status -s | head -20`

Request: $ARGUMENTS

Instructions:
1. Read this repo's existing specs in `docs/flows/` and ADRs in `docs/decisions/`; verify linked `file:line` refs with Read/Grep. Do NOT edit app source, migrations, tests, config or `.planning/STATE.md`.
2. Identify the affected flow spec(s) and ADR(s). If no spec exists, name the matching proposed flow in `docs/flows/README.md` or say a new `docs/flows/<slug>.md` is needed.
3. Draft the delta using `docs/flows/changes/_DELTA_TEMPLATE.md`:
   - what changes and why (with `file:line` evidence)
   - exact before → after spec edits (every spec stays <= 150 lines)
   - acceptance tests to add/update with real paths (Go `server/internal/**`, mobile `client/mobile/__tests__/**`); wrap runtime/DB/E2E checks with `scripts/verify-local.sh` and name exact verify commands
   - migration impact (new forward file only, never edit an applied migration), API contract + client type impact (AGENTS.md §3.15)
   - authZ/RLS/consent impact — never weaken role gates, RLS, CSRF or rate limits
   - rollback
4. If the decision itself changes, propose a new ADR from `docs/decisions/ADR-TEMPLATE.md` with a `Supersedes` value and an index row for `docs/decisions/README.md`; never edit an old ADR.
5. Output ONLY the proposed delta Markdown and open human decisions. Do NOT write files or edit specs until I explicitly approve.
6. After approval: write the delta to `docs/flows/changes/YYYY-MM-DD-<slug>.md`, apply the spec edit, and move the delta to `docs/flows/changes/archive/` once the verify command exits 0.

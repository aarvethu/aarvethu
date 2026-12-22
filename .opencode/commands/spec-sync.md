---
description: Report drift between flow specs, ADRs, code references and acceptance tests (read-only)
agent: plan
---
Config (repo-relative paths):
- `FLOW_SPECS_DIR = docs/flows`
- `ACTIVE_ADR_DIR = docs/decisions`
- `VERIFY_ENV_WRAPPER = scripts/verify-local.sh`

Specs on disk:
!`ls docs/flows/*.md docs/flows/changes/*.md 2>/dev/null | head -50 || echo "no specs yet"`

Recent changes:
!`git diff --name-only HEAD 2>/dev/null | head -40; echo '---'; git log --oneline -5`

Scope override (optional): $ARGUMENTS

Instructions (read-only — never edit files, never run migrations or `--apply-pending`):
1. List every `docs/flows/*.md` (excluding `_TEMPLATE.md`) and check it is <= 150 lines.
2. For each spec, extract the acceptance-test paths and verify each exists on disk; cross-check `docs/flows/TRACEABILITY.md` for missing or stale rows.
3. Verify `file:line` references inside specs still point at plausible code with Grep/Read; flag stale line numbers.
4. Map recently changed source/test files (`git diff --name-only`, `$ARGUMENTS`) to the specs that mention them; flag specs whose behaviour likely changed without a delta in `docs/flows/changes/`.
5. Check ADR index rows in `docs/decisions/README.md` match files in `docs/decisions/` and every ADR has a `Supersedes` value.
6. Output ONLY a compact table: `Flow | Spec | Issue | Suggested action` plus any unverified items. Never claim a test passed; report executed commands only if I ask you to run them.

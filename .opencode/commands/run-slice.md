---
description: Execute exactly one slice (or one wave's ready rows) from the locked audit ledgers with fresh context and binary exit gates.
---

# /run-slice $ARGUMENTS

`$ARGUMENTS` is either `wave-N` (e.g. `wave-0`, `wave-1`) or `content:<ledger-id>` / `tx:<action>` / `infra:<id>`.

1. Read ONLY: `AGENTS.md` (Mock-to-Prod Harness Rules), `docs/CONTENT_REGISTRY_BLUEPRINT.md`,
   `audit-out/content-ledger.json`, `audit-out/wiring-ledger.json`, `audit-out/infra-ledger.json`.
2. Select the slice:
   - `content:<id>` → the single content row; require `human_approved: true` or stop.
   - `tx:<action>` → the matching `wiring-ledger.json` tx action group + route + tables.
   - `infra:<id>` → the matching infra row.
   - `wave-N` → the first not-done row for that wave (one row only; never start a second).
3. If content work: follow `.opencode/skills/add-editable-content/SKILL.md` step by step.
   If wiring/infra work: implement the minimal change in the row's files; stay inside the row's scope.
4. Binary gates (all must exit 0):
   - `node scripts/audit/validate-ledgers.mjs`
   - `cd server && go vet ./... && go test -race ./...` (if server touched)
   - `cd client/web && npx tsc --noEmit && npm run build` (if web touched)
   - `curl -s -o /dev/null -w '%{http_code}'` smoke for touched routes (must not be 5xx)
5. Mark the ledger row `status: "IMPLEMENTED"` / infra `status: "DONE"`; NEVER set `VERIFIED` / `verified_by_evaluator: true` — that is the `content-verifier` agent's job.
6. Stop after the one row. Report: row id, files changed, gate outputs (or NOT_RUN with reason), next ready row for `$ARGUMENTS`.

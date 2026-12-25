---
description: Show flow specs and shared state impacted by changed paths (read-only)
agent: plan
---
Config (repo-relative paths):
- `FLOW_SPECS_DIR = docs/flows`
- `FLOW_INDEX = docs/flows/INDEX.md`
- `FLOW_TRACEABILITY = docs/flows/TRACEABILITY.md`

Input: the operator's changed path(s) (e.g. `server/internal/domain/v4ops/dec31.go`)
or `--git-diff` to use the current working-tree changes.

Steps (read-only):
1. Run `node scripts/check-flows.mjs --impact <paths>` (or `--git-diff`).
2. Present the direct impacts and the transitive sibling flows (sharing an
   `entities` or `statuses_events` literal) with tier/status/coverage/mismatch,
   roles, verify command and shared `domain.table` state touched.
3. For each impacted flow, name whether it is a deep spine or a `DRAFT` leaf
   (a touched leaf should be deepened), cite its spec path, and state the
   requirement to update the canonical spec in place in the same change before
   behaviour changes (no delta folder; Git history records it).
4. Remind which verification applies: `make verify` for the local gate; the
   spec's exact verify command; DB-backed/e2e only when Postgres + Valkey are
   available. Do not claim a run that did not happen.
5. Do not edit files in this command.

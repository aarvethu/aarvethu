# Flow Specs (Spec-Anchored Development)

Small, living product-behaviour specs backed by executable acceptance tests.
This folder is the behaviour layer — separate from `AGENTS.md` (guardrails),
`docs/decisions/` (append-only ADRs: why rules changed) and `.planning/STATE.md`
(disposable task queue). `docs/flows/INDEX.md` is the machine-checked registry.

## Layout

- `INDEX.md` — every flow (`spine` deep-traced, `leaf` compact `DRAFT`).
- `TRACEABILITY.md` — real test files per flow + coverage + verify command.
- `_TEMPLATE.md` — frontmatter + required sections for new specs.
- `<domain>/<flow-id>.md` — one spec per flow, ≤150 lines, never a task list.
- `changes/` — in-review spec deltas (template `_DELTA_TEMPLATE.md`);
  approved/archived deltas live in `changes/archive/`.

## Edit loop

1. Find affected flows:
   `node scripts/check-flows.mjs --impact <changed-path>` or `--git-diff`.
2. Read the flow spec(s) and `docs/decisions/` ADRs before changing behaviour.
3. For behaviour changes, draft a delta from `changes/_DELTA_TEMPLATE.md`
   (`/spec-delta`) → approval → edit the spec + archive the delta.
4. Deepen a `DRAFT` leaf when its behaviour is touched; keep the index,
   traceability rows and spec frontmatter in sync.
5. Run `node scripts/check-flows.mjs`; it checks frontmatter, sections, real
   paths, registry/traceability links, line budget, mismatch gaps and deltas.
6. Set `last_verified: YYYY-MM-DD` only after the spec's exact `verify` command
   exited `0` in that session; otherwise keep `null`.

## Rules

- Business rules, invariants, permissions and cross-role handoffs live here;
  fragile internal call names belong in code comments, not the spec.
- `mismatch: MISMATCH_FOUND` requires a non-empty `## Mismatches and open gaps`
  section and names the evidence; never silently mark a gap closed.
- Specs never authorise bypasses of payments, credits, consent, permissions,
  RLS/role gates, CSRF or rate limits.
- CI snippet (not wired yet): `- name: Validate flow specs` / `run: node scripts/check-flows.mjs`.

# Flow Specs (Spec-Anchored Development)

Small, living product-behaviour specs backed by executable acceptance tests.
This folder is the behaviour layer — separate from `AGENTS.md` (guardrails),
`docs/decisions/` (append-only ADRs: why rules changed) and `.planning/STATE.md`
(disposable task queue). `docs/flows/INDEX.md` is the machine-checked registry.

## One-action-per-file Gherkin flows

Alongside the behaviour specs below, `docs/flows/<role>/<area>/<single-action>.feature`
holds plain-English Gherkin flow files written for non-technical stakeholders.

- **One user action = one `.feature` file.** Never bundle a whole role, console or
  dashboard (`*-console`, `*-dashboard`, `*-portal`, `*-operations`, `*-overview`
  are banned). Folder shape: `<role>/<area>/<single-action>.feature`.
- **Quotes come from the real screen.** Button names, tab names, field labels,
  validation text and success/error messages must be copied verbatim from
  `client/web/src` and confirmed against the Go handlers in `server/internal`.
- **No engineering jargon in the body.** No table or column names, endpoints,
  HTTP methods/status codes, file paths or framework terms. Only clean Gherkin
  tags at the top (`@flow:... @role:... @ui-verified`, or `@missing-ui`).
  Paths, endpoints, tables and test links live only in
  `docs/flows/TRACEABILITY.md`.
- **Depth per file:** `Feature:` + who/what/where, `Background:` with the exact
  role and click path, happy path, validation/refusal cases, wrong-role or
  signed-out case, and side effects (audit entry, status badge, notification).
- **Inventory:** the `## Action Inventory (.feature)` table in `docs/flows/INDEX.md`
  lists every `.feature` file on disk (Flow ID, role, status tag, one-line
  summary) and is validated against the folder by `scripts/check-flows.mjs`.
  Update canonical files directly in place; Git history records the change.
- **Missing screen or mismatch:** a backend ability with no screen gets a
  `@missing-ui` scenario; a screen that contradicts the server rule is recorded
  in the affected `.md` spec's `## Mismatches and open gaps` section with
  `mismatch: MISMATCH_FOUND`.
- These `.feature` files are standalone Gherkin today and can later be run with a
  BDD runner such as `playwright-bdd` without rewriting them.

Status (2026-12-25): `INDEX.md` lists all 325 `.feature` files (269
`@ui-verified`, 56 `@missing-ui`); `ADM-EXTERNAL-SWEEP` is `MISSING-UI` and its
file states that no Admin button exists and the sweep runs automatically every
15 minutes.

## Layout

- `INDEX.md` — single registry: every flow spec (`spine` deep-traced, `leaf`
  compact `DRAFT`) plus the Action Inventory of every `.feature` file.
- `TRACEABILITY.md` — real test files per flow + coverage + verify command.
- `_TEMPLATE.md` — frontmatter + required sections for new specs.
- `<domain>/<flow-id>.md` — one spec per flow, ≤150 lines, never a task list.
- `<role>/<area>/<single-action>.feature` — one plain-English action per file.

## Edit loop

1. Find affected flows:
   `node scripts/check-flows.mjs --impact <changed-path>` or `--git-diff`.
2. Read the flow spec(s) and `docs/decisions/` ADRs before changing behaviour.
3. For behaviour changes, edit the canonical spec in place; Git history records
   the change.
4. Deepen a `DRAFT` leaf when its behaviour is touched; keep the index,
   traceability rows and spec frontmatter in sync.
5. Run `node scripts/check-flows.mjs`; it checks frontmatter, sections, real
   paths and `source_globs`, entity/status literals against code + migrations,
   registry/traceability links, line budget and mismatch gaps.
   `--unmapped` lists domain source files not covered by any `source_globs`;
   `--impact` reports direct flows plus transitive siblings sharing entities
   or status/event literals.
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

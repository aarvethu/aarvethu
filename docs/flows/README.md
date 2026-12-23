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
  tags at the top (`@flow:... @role:... @ui-verified`, or `@missing-ui` /
  `@conflict`). Paths, endpoints, tables and test links live only in
  `docs/flows/TRACEABILITY.md`.
- **Depth per file:** `Feature:` + who/what/where, `Background:` with the exact
  role and click path, happy path, validation/refusal cases, wrong-role or
  signed-out case, and side effects (audit entry, status badge, notification).
- **Inventory:** `docs/flows/INVENTORY.md` lists every row (Flow ID, role, area,
  screen path, single action, planned file, UI status, done). Pick batches from
  unchecked rows, cap each run with `MAX_FILES_RUN`, and flip `Done` to `[x]` only
  after the file and its traceability row exist.
- **Missing screen or mismatch:** a backend ability with no screen gets a
  `@missing-ui` scenario; a screen that contradicts the server rule gets
  `@conflict` and a plain note in `TRACEABILITY.md`.
- These `.feature` files are standalone Gherkin today and can later be run with a
  BDD runner such as `playwright-bdd` without rewriting them.

Status (2026-12-23): `INVENTORY.md` is complete — 268 single-action rows across
public (57), student (40), guide (24), college (33), support (29) and admin (85),
all 268 written (every row ticked in `INVENTORY.md`); `ADM-EXTERNAL-SWEEP` is
`MISSING-UI` and its file states that no Admin button exists and the sweep runs
automatically every 15 minutes.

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
   paths and `source_globs`, entity/status literals against code + migrations,
   registry/traceability links, line budget, mismatch gaps and deltas.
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

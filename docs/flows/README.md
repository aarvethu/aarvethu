# Flow Specs (Spec-Anchored Development)

Small, living product-behaviour specs, each backed by executable acceptance
tests. This folder is the behaviour layer; it is deliberately separate from:

- `AGENTS.md` — always-on guardrails and pointers.
- `docs/decisions/` — immutable ADRs (`why` a rule changed, what it supersedes).
- `.planning/STATE.md` — disposable task queue (execution state, never policy).

## Layout

- `docs/flows/<flow-slug>.md` — one flow spec, **max 150 lines**, copy `_TEMPLATE.md`.
- `docs/flows/changes/YYYY-MM-DD-<slug>.md` — in-review delta proposals (`_DELTA_TEMPLATE.md`).
- `docs/flows/changes/archive/` — approved + verified deltas, kept as change history.
- `docs/flows/TRACEABILITY.md` — flow → acceptance-test map with honest coverage labels.

## Rules

1. **One flow = one user-visible behaviour or business rule.** Not an
   architecture essay, not a task list, not a copy of a legacy master doc.
2. **Read the spec before changing behaviour; update it in the same change.**
   Use `/spec-delta` to propose the change and wait for approval before editing.
3. **Every spec names real test files** and the verify command that proves it.
   No test on disk → mark `PARTIAL`, never claim coverage; no `PASS` without a
   run that exited `0` in that session.
4. **ADRs stay append-only.** A changed decision gets a new `ADR-NNNN` from
   `docs/decisions/ADR-TEMPLATE.md`, indexed with a `Supersedes` value.
5. **Specs never authorise bypasses.** Payments, credits, permissions, consent,
   masked identity and scores stay server-owned; a spec edit never weakens RLS,
   role gates, consent, CSRF or rate limits.
6. **Legacy master docs are historical only** (`AARVETHU_USER_FLOW_GUIDE.md`).
   The V4 target guide is `aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md`
   (AGENTS.md §0.0). Do not load the legacy doc into context unless asked.

## Commands

- `/spec-delta <request>` — read-only: draft the delta, spec edits and test plan;
  writes nothing until approved.
- `/spec-sync` — read-only: report drift between specs, ADRs, code refs and tests.

## Proposed seed flows (not yet written)

`SEED_FLOWS = auto` — these are proposals only; create a spec with `_TEMPLATE.md`
after approval.

| Slug | Scope | Primary sources |
|---|---|---|
| `external-admission-activation` | 500-credit activation, consent, proof, dispute/refund, role gates | ADR-0003, `server/internal/e2e/external_admission_*_test.go` |
| `college-profile-completion` | Profile completion, required fields, ownership, courses | AGENTS.md §3.8e, `server/internal/domain/catalog/college_portal_*_test.go` |
| `auth-session-otp` | Session cookies, CSRF, OTP/mobile gating, QA accounts | AGENTS.md §0.0/§3.2/§5.24, `server/internal/domain/identity/*_test.go` |
| `commercial-model-billing` | Partner fee split, campaigns, payouts | migrations 118/119, `server/internal/e2e/commercial_model_e2e_test.go` |
| `audit-log-retention` | Permanent protected classes, prune window | migration 096, `server/internal/platform/db/audit_retention_test.go` |
| `incident-capture` | Sanitisation, fingerprint dedupe, rate limiting | AGENTS.md §3.11, `server/internal/platform/incident/*_test.go` |

## Verify wrapper

All local runtime/API/DB/E2E checks run through `scripts/verify-local.sh`
(AGENTS.md Execution Loop Guardrails). The repo gate remains `make verify`.

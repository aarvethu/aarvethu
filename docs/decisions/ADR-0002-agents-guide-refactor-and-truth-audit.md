# ADR-0002 — Agents guide refactor and code-truth audit

**Date.** 2026-12-21
**Status.** Accepted

## Context

`AGENTS.md` had grown to 1,284 lines. It mixed active engineering rules with
historical incident write-ups and long architecture essays, and it contradicted
the shipped code in five places verified on 2026-12-21:

1. **Student welcome credits.** `AGENTS.md` said OTP/Google mint granted 500
   credits, while the code grants none:
   `server/internal/domain/identity/otp_service.go:225-240` (`autoCreateStudent`)
   says "V4.0: no opening credit grant — students start at 0" (stale comments at
   lines 53 and 222-224 still say 500). The 500-credit grants in
   `server/migrations/051_guidance_lead_marketplace.sql:98-112` (guide profile)
   and `server/migrations/055_college_contact_reveals.sql:112-113` (college
   contact unlock) are separate and belong to guides/colleges, not students.
2. **Audit-log retention.** `AGENTS.md` still described a 7-day prune, while
   `server/migrations/096_v4_audit_log_retention.sql:2,7-8,21-69` makes
   financial, consent, credit, moderation and authentication rows permanent and
   refuses their deletion. `server/internal/platform/config/config.go:434`
   rejects `AUDIT_LOG_RETENTION_DAYS < 30`; 096 documents a one-year default.
3. **OTP mock and `MOCK_TXN`.** `AGENTS.md` described `OTP_MOCK_ENABLED` as active
   in all environments; `server/internal/platform/config/config.go:351` sets
   `OTPMockEnabled: getEnvBool("OTP_MOCK_ENABLED", true) && env != "production"`
   and `server/internal/domain/identity/mobile_service.go:60` also requires
   `!isProduction`. The dev OTP is otherwise unavailable except when
   `QA_TEST_ACCOUNTS_ENABLED` (`config.go:355`, boot warning at
   `config.go:444`) admits only the five seeded QA accounts/mobiles
   (`mobile_service.go:49-58`). `MOCK_TXN` is the only payment gateway
   (`server/internal/integration/payment/service.go:60-89`, wired at
   `server/internal/router/router.go:203`) and is permitted for
   checkout/top-up/settlement until a live cutover; V4 target is a real gateway.
4. **`gen-types` vs `contracts-check`.** `Makefile:20` runs
   `gen-types contracts-check test-backend test-frontend`; `Makefile:28-39`
   `contracts-check` regenerates and diffs `shared/contracts/gateway-contracts.ts`
   via `server/cmd/contractgen/main.go` (imported by
   `client/web/src/lib/api-client.ts:12`), while `Makefile:61-80` `gen-types` is
   a no-op unless `GEN_TYPES`/`GENERATED` are set.
5. **Playwright `e2e/`.** There is no `e2e/` directory and no `make verify-e2e`
   target in the `Makefile`; the real e2e is Go (`server/internal/e2e/*.go`,
   `//go:build e2e`, run by `.github/workflows/model-e2e.yml:230`). UI checks use
   temporary scripts under `/tmp/browser/`.

The same stale facts had propagated into `docs/server-architecture.md`,
`docs/db-schema.md`, `docs/client-web-architecture.md`,
`docs/AUTH_AND_AUTHORIZATION.md` and `docs/RISKS.md`.

## Decision

- Rewrite `AGENTS.md` to ≤200 lines (~190) containing only active, deduplicated
  rules, preserving the section anchors relied on across the repository (§0.0,
  §0.1, §0.2, §3.2–§3.15, §4, §5, §6, §7, §8, §9).
- Replace verbose architecture essays with Progressive Disclosure pointers to
  `docs/server-architecture.md` and `docs/client-web-architecture.md` (and the
  schema/flow docs where appropriate).
- Archive the 2026-09-29/30 migration incident write-ups to
  `docs/incidents/migration-history.md`, linking the canonical detail in
  `docs/DEPLOYMENT.md` §5 and `docs/server-architecture.md` §5.17/§5.17a.
- Record the audited code truth in §0.0 and fix the enumerated stale lines in
  the five docs listed above. Application code is untouched, including
  `otp_service.go`.
- Tier §8: Tier 1 trivial edits (docs, typos, comments, non-behavioural tweaks)
  still run the probe/verify proof; Tier 2 feature, flow, API, schema,
  permission or UI-behaviour changes follow all six phases in order.
- State Git rules explicitly: branches `ai/<task-name>`/`feat/*`/`fix/*`,
  Conventional Commits `<type>(<scope>): <imperative summary>` (≤72 chars), and
  Squash & Merge of a green PR to one logical commit on `main`.

## Consequences

- Agents read a compact guide first and follow pointers for detail; no project
  knowledge is deleted, only relocated.
- Docs now state the code's real production OTP gating, 0-credit student
  onboarding, permanent audit classes and contract-drift gate.
- Historical incident detail remains discoverable under `docs/incidents/`.
- Writes stay docs-only: existing uncommitted `client/web/**` and `CHANGELOG.md`
  changes are not touched, staged or reverted.

## Superseded

The prior 1,284-line monolithic `AGENTS.md` layout, including the stale
paragraphs described above. The rules themselves are preserved or corrected per
the audit; nothing in `client/updatedwebui` or `server/` is changed.

## Not permission for

- Not permission to add mocks to production paths or test seams, to bypass RLS,
  or to edit applied migrations.
- Not permission to auto-apply migrations or add deploy-time migration hooks.
- Not a fix to the stale comments in `server/internal/domain/identity/otp_service.go`
  (left untouched so this change stays documentation-only).

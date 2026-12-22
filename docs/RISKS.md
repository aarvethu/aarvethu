# Engineering Risks and Known Limitations

> **Last verified: 2026-12-06**

Living register. Severity is **Critical** / **High** / **Medium** / **Low**.
Nothing here was changed as part of the foundation work; each item is flagged
for review. Evidence is `file:line` where read this session, otherwise the
dated doc that records it.

## Critical

| ID | Risk | Evidence | Impact | Status |
|---|---|---|---|---|
| R-01 | `OTP_MOCK_ENABLED` / `OTP_DEV_CODE=123456` accepted by the student mobile gate; production forces the mock off, except the explicit `QA_TEST_ACCOUNTS_ENABLED` allowlist for five seeded QA accounts | `server/internal/platform/config/config.go:351,355,444`; `server/internal/domain/identity/mobile_service.go:49-60`; `AGENTS.md` §0.0 | dev OTP only in non-production, or for five QA accounts when `QA_TEST_ACCOUNTS_ENABLED=true`; keep the QA flag off after visual QA | mitigated in code; flagged for QA-flag review |
| R-02 | Checkout, wallet top-up and settlement all run the internal mock gateway (`MOCK_TXN`, no money) | `server/internal/router/router.go:203` `payment.New()` | no real payment; mock data must not be mistaken for real revenue | flagged for production readiness |
| R-03 | No generated API contract — payload types hand-maintained in all clients; `gen-types` only prints | `Makefile:10-11`, `Makefile:26-41` | a silent DTO rename breaks a client at runtime | Batch 3 |
| R-04 | Migrations are manual; boot guard is log-only | `Makefile` target note, `docs/DEPLOYMENT.md` §5 (DOCUMENTED) | schema drift reaches production and 500s | documented process, not enforced |

## High

| ID | Risk | Evidence | Impact | Status |
|---|---|---|---|---|
| R-05 | `client/web` unit tests have no runner | `client/web/package.json` (no test script), `Makefile:95` | 10 test files never run; coverage is an illusion | Batch 3 |
| R-06 | Migrations not replayable from zero | documented (`docs/README.md` discrepancy / DEPLOYMENT §5) | fresh environments need manual placeholders | documented |
| R-07 | Three clients duplicate shared logic (`api-client`, `auth-context`, OTP, UI kit) | `graphify-out/GRAPH_REPORT.md` (`duplicates` edges) | every contract change lands in three places | known |
| R-08 | OTP flow implemented multiple times (web Vercel, web OTP lib, mobile, Go mint bridge, Go otp_service) | `server/internal/domain/identity/otp_service.go`, `client/web/src/lib/otp/*`, `client/mobile/src/lib/*` (DOCUMENTED) | one contract, many drift surfaces | known |
| R-09 | RLS policy verification is manual (`cmd/rls_test`, not in the gate) | `server/cmd/rls_test/main.go`, `Makefile` (no rls target) | an over-permissive policy ships silently | flagged |
| R-10 | Knowledge concentrated in one large rulebook (`AGENTS.md`) | `AGENTS.md` (1,144 lines) | agents must read the whole file | being addressed by `docs/` + ADRs |

## Medium

| ID | Risk | Evidence | Impact | Status |
|---|---|---|---|---|
| R-11 | Visibility gates depend on data completeness (`completion_percent = 100`) | `docs/README.md` (DOCUMENTED) | verified colleges can hide behind empty listings | documented |
| R-12 | Single-instance realtime hub and incident recorder in-process | `server/internal/router/router.go:64,71` | Render scaling and crash restarts lose state | documented |
| R-13 | Seed/demo coupling (`seed.sql` TRUNCATE-first) | `server/seed/seed.sql` | demo fixtures required for e2e placeholders | known |
| R-14 | Duplicate media assets across clients | `client/web/public`, `client/updatedwebui/public`, `client/mobile/src/assets` | repo weight; mobile budget only guards mobile JS | known |
| R-15 | Reference prototype `client/updatedwebui` is outside the gate and Lovable-managed | `AGENTS.md` §0, `verify.yml` | sync drift there is not caught by CI | documented |

## Low

| ID | Risk | Evidence | Impact | Status |
|---|---|---|---|---|
| R-16 | Graph cache `graphify-out/` is gitignored locally, committed via CI force-add | `.gitignore`, `.github/workflows/graphify.yml:53-55` | fresh clone has no graph until CI publishes one | accepted; CI now rebuilds on push to `main` |

## What is unknown (cannot be verified here)

- Actual production RLS policy text per table (only the dated
  `docs/db-schema.md` record and `cmd/rls_test`).
- Whether `OTP_MOCK_ENABLED` is set in the production Render/Vercel dashboards.
- Live schema migration state in production.
- Whether `client/web` tests have ever passed (no runner).

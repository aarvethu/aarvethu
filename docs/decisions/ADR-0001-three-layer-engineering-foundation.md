# ADR-0001 — Three-layer engineering foundation (knowledge base, graph, verification)

**Date.** 2026-12-06
**Status.** Accepted

## Context

The architecture audit (2026-12-06) found the code is documented deeply but
not falsifiably:

- `docs/server-architecture.md` §5 is the `/api/*` endpoint map and
  `docs/db-schema.md` is the schema record, yet there is no single doc that
  maps a role journey to its component, endpoint, service and tables
  (`docs/README.md` discrepancy #1: no contracts doc).
- `graphify-out/` was built by grep, not the CLI
  (`graphify-out/GRAPH_REPORT.md` "How this graph was built").
- `Makefile:19` runs `gen-types test-backend test-frontend`, but
  `client/web/package.json` has no test script, so the 10
  `client/web/src/**/*.test.ts` files run in no gate.
  `make verify-db` (`Makefile:107-113`) is optional and prints `SKIPPED`
  without `DB_DSN`. `gen-types` (`Makefile:26-41`) prints a message while
  `GEN_TYPES` is empty.

## Decision

Add three additive, backward-compatible layers; no application behaviour
changes:

1. **Knowledge base (`docs/`)** — `USER_FLOWS.md` (role journeys),
   `SYSTEM_FLOWS.md` (operation traces), `API_CONTRACTS.md`, `AUTH_AND_AUTHORIZATION.md`,
   `RISKS.md` and these ADRs. Every flow row carries a status label:
   VERIFIED (`file:line` read), DOCUMENTED (repo docs, dated) or UNVERIFIED.
2. **Structural intelligence** — the committed `graphify-out/` published by
   `.github/workflows/graphify.yml` (`graphify extract . --code-only` →
   `graphify cluster-only .` → `graphify . --wiki`, pushed to `main`), read
   first by shell-less agents (AGENTS.md §6).
3. **Automated verification** — activate the existing web tests, add RLS
   regression tests and contract drift detection, expand the HTTP e2e suite
   (`model-e2e.yml`), all reached through `make verify` (AGENTS.md §3.15).

## Consequences

- Every change must update the affected doc and add a regression test
  (AGENTS.md §8).
- Existing tests, the gate and the three clients stay as they are.
- Nothing in this ADR changes payment, OTP, auth or business rules.

## Superseded

Nothing. It extends the §8 change protocol added 2026-12-06.

## Not permission for

Replacing the payment gateway, changing OTP providers, rewriting auth, editing
applied migrations or refactoring unrelated modules. The mock OTP
(`OTP_MOCK_ENABLED` / `OTP_DEV_CODE`) and mock payment gateway risks are
flagged in `docs/RISKS.md` for separate review, not changed here.

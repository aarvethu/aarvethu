 # AARVETHU Architecture Documentation

> **Last verified: 2026-12-06**

This folder contains the architecture documentation for the AARVETHU college
admissions platform. Every fact in these files was verified by reading the
actual source code, not from memory or design docs.

> **Single source of truth.** All architecture documentation lives in this
> `docs/` folder (consolidated 2026-09-16). The three canonical living docs —
> `client-web-architecture.md`, `server-architecture.md`, `db-schema.md` — are
> updated in the same session as each code change (AGENTS.md §3.6 traceability),
> alongside the supporting index, deployment, and tree plans.

---

## File index

| File | Scope | When to read it |
|---|---|---|
| [`client-web-architecture.md`](./client-web-architecture.md) | Next.js client — App Router structure, role shells, feature folder layout, design tokens, login page + all §6.1x user-directed deviations | You are working on the client: adding a page, hook, or component, or need the provider nesting, routing, or design-token rules |
| [`server-architecture.md`](./server-architecture.md) | Go server — chi domain modules, middleware chain, RLS transaction model, config, integrations, the `/api/*` endpoint catalog | You are working on the server: adding a domain, writing a handler/service/repository, or need the request lifecycle or RLS enforcement |
| [`db-schema.md`](./db-schema.md) | Full database schema — every table, column, constraint, RLS policy, and SECURITY DEFINER function | You are adding or changing a table, migration, or RLS policy |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Deployment topology — local (docker-compose) vs cloud (Vercel/Render/Neon/R2/Valkey), ports, env-var matrix, startup sequences, Neon migration/seed | You are setting up local dev, deploying, or need to know which services run where and on which ports |
| [`TREE.md`](./TREE.md) | Complete file map of the entire monorepo — every source file, config, migration, and script with its purpose | You need to find where something lives, or want a bird's-eye view of the repository layout |
| [`USER_FLOWS.md`](./USER_FLOWS.md) | Role-by-role user journeys: entry, frontend, API, service, tables, permission, status (VERIFIED/DOCUMENTED/UNVERIFIED) | You are changing a feature and need to know which journeys and roles it touches |
| [`SYSTEM_FLOWS.md`](./SYSTEM_FLOWS.md) | End-to-end operation traces across client → API → database, with failure scenarios | You are tracing an operation across layers or need the request/rollback path |
| [`API_CONTRACTS.md`](./API_CONTRACTS.md) | Cross-client contract surface: Go `/api/*`, Vercel `/api/auth/*`, web and mobile clients, contract rules | You are changing a route, DTO, status code or client type |
| [`AUTH_AND_AUTHORIZATION.md`](./AUTH_AND_AUTHORIZATION.md) | Roles, session/cookie model, the three enforcement layers, flagged auth risks | You are touching login, roles, RLS or permissions |
| [`RISKS.md`](./RISKS.md) | Engineering risk register (Critical → Low) with evidence and review status | You need to know what is known to be fragile before changing it |
| [`decisions/`](./decisions/README.md) | Architecture Decision Records (ADR-0001 and later) | You are recording or checking a decision that supersedes an earlier rule |
| [`AARVETHU_REQUIREMENTS_AND_FLOW_ANALYSIS.md`](./AARVETHU_REQUIREMENTS_AND_FLOW_ANALYSIS.md) | Consolidated requirements and flow analysis: V4.0 target requirements, as-built flows, contracts, traceability, gap analysis and risks | You need the single overview of what the platform must do and how it currently flows; follow its citations into the per-area docs above |
| [`audit/`](./audit/) | Internal engineering audit documents for the guide-recorded external-admission module: requirements-to-codebase mapping, external-admission impact analysis, unresolved business decisions, implementation and test plan, the validation report (`AARVETHU_AUDIT_DOCUMENTATION_VALIDATION.md`) and the final pre-implementation readiness report (`AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md`). Repository-only internal documents — not served by the deployed web app and not shown in any user-facing UI | You need the requirement classifications, boundary analysis, open decisions (D-1…D-16), the planned work packages, or the verified baseline/roadmap before starting implementation of that module |

---

## Honest scope notes

These facts were verified by reading actual files on **2026-09-21**.

### Verified facts

| Fact | Evidence | Date |
|---|---|---|
| Frontend framework: Next.js 14.2.x (App Router), React 18.3.1, TypeScript 5.6.2 | `client/web/package.json` (`next ^14.2.15`, `react ^18.3.1`, `typescript ^5.6.2`), `client/web/next.config.js` uses `rewrites()` (App Router) | 2026-09-16 |
| Client state: TanStack Query v5.59.0 (QueryClientProvider in root layout) | `client/web/package.json`, `client/web/src/lib/query-provider.tsx` | 2026-09-16 |
| Backend language: Go 1.22 on the **chi router** (`github.com/go-chi/chi/v5 v5.0.12`) | `server/go.mod`, `server/internal/router/router.go` (`chi.NewRouter()`, `r.Route("/api", …)`) | 2026-09-16 |
| Router mounts **all** active domains: catalog, college-portal, identity (`/auth/*`), student, guide/CRM, admissions, engagement, admin, system, and realtime/WS | `server/internal/router/router.go` | 2026-09-21 |
| Middleware chain (chi): Recover → RequestID → Logger → CORS → CSRF → Auth → RateLimit → RLS → SecurityHeaders → BodyLimit(10MB); plus dependency-latency `/healthz` | `server/internal/router/router.go` `r.Use(...)` block | 2026-09-29 |
| DB driver: `pgx/v5` v5.7.1 (pool + a transaction per request via the RLS middleware) | `server/go.mod`, `server/internal/platform/db/postgres.go` | 2026-09-16 |
| Database: PostgreSQL 16 (Docker `postgres:16-alpine`) | `docker-compose.yml` | 2026-09-16 |
| Cache: Valkey 8 via `valkey-io/valkey-go` v1.0.48 (rate limit + CSRF + realtime pub/sub) | `docker-compose.yml`, `server/go.mod` | 2026-09-16 |
| JWT: `golang-jwt/jwt/v5` v5.2.1, HS256, access 15 min + refresh 720 h (30 d when "remember me") | `server/go.mod`, `server/internal/domain/identity/service.go` | 2026-09-16 |
| Password hashing: argon2id via `golang.org/x/crypto` (3 iterations, 64 MB, 4 lanes, 32-byte key) | `server/internal/domain/identity/service.go` (`hashPassword`) | 2026-09-16 |
| Cloud host: Neon managed Postgres (no superuser, owner role has no `BYPASSRLS`); migrate tool toggles RLS `FORCE` off around each seed so the table-owning role can seed | `docs/DEPLOYMENT.md`, `server/cmd/migrate/rls_unforce.go` | 2026-09-15 |
| Cloud host: Render (Go API, region Singapore, health `/healthz`) + Vercel (client, root `client/web`, same-origin rewrite proxy) + Aiven managed Valkey (TLS, hard startup dep) | `server/Dockerfile`, `render.yaml`, `docs/DEPLOYMENT.md` | 2026-09-15 |
| Object storage: real Cloudflare R2 (`R2_ENDPOINT` empty → default endpoint); `next.config.js` whitelists `**.r2.cloudflarestorage.com` for presigned URLs | `server/internal/integration/r2/service.go`, `client/web/next.config.js` | 2026-09-15 |
| Dev-mock identity and payment: student mobile+OTP is active in all environments; Razorpay is disabled; admissions and guide Credits top-up use the internal `MOCK_TXN` gateway and collect no money | `AGENTS.md`, `server/internal/integration/payment`, `server/internal/domain/guide/wallet_service.go` | 2026-09-21 |
| Single-surface `/login` (user-directed deviation 2026-09-16): student OTP default + partner email-check flow; new `POST /auth/email/check` probe | `docs/client-web-architecture.md` §6.1p, `server/internal/domain/identity/{dto,service,handler}.go`, `client/web/src/app/login/page.tsx` | 2026-09-16 |
| `migrate --local` (user-directed safety deviation 2026-09-21): force-overrides `DB_DSN`/`DB_MAINT_DSN` to the Docker endpoints and remaps the SECURITY DEFINER owner (`neondb_owner` → local maint role), so a local schema/seed run can never target Neon; `--reset` runs through the owner pool | `server/cmd/migrate/main.go`, `CONTRIBUTING.md` §Getting started, `docs/DEPLOYMENT.md` §5 | 2026-09-21 |
| Migration safety harness + self-remediating schema guard (2026-09-27): `cmd/migrate --verify/--plan/--dsn-env/--confirm-host`; `db.VerifySchema` reports pending migration files via `PendingMigrations`/`requiredObjectMigrations` | `server/cmd/migrate/main.go`, `server/internal/platform/db/schema.go`, `schema_test.go`, `docs/DEPLOYMENT.md` §5, `docs/server-architecture.md` §5.17/§5.17a | 2026-09-27 |
| Migrations ship with the binary in Render's pre-deploy — never from server startup (2026-09-29) — **superseded 2026-09-30/30c: pre-deploy removed and `/bin/migrate` + `migrations/` no longer ship**: `render.yaml` `preDeployCommand` runs `/bin/migrate --apply-pending --dsn-env=DB_MAINT_DSN --confirm-host=…` (full `--migrations-only` replay is non-idempotent: 037 drops a table 010/013/015/016 reference); executable `RemediationHint` | `render.yaml`, `server/Dockerfile`, `server/cmd/migrate/main.go`, `server/internal/platform/db/{schema.go,schema_test.go}`, `AGENTS.md` §3.10, `docs/DEPLOYMENT.md` §5, `docs/server-architecture.md` §5.17/§5.17a | 2026-09-29 |
| Column-aware schema guard + index repair (2026-09-29b): `requiredColumns`/`pg_attribute` check closes the column-only-migration blind spot that let 062 (`admission_fee`) reach production unapplied; 062 routed through the owner pool (`needsSuperuser`); `065_recreate_missing_indexes.sql` recreates the 14 indexes lost to in-place edits of applied files; "never edit an applied migration" rule | `server/internal/platform/db/{schema.go,schema_test.go}`, `server/cmd/migrate/{main.go,main_test.go}`, `server/migrations/065_recreate_missing_indexes.sql`, `server/internal/domain/configschema/validate.go`, `docs/DEPLOYMENT.md` §5, `docs/server-architecture.md` §5.17 | 2026-09-29b |
| Migrations are manual; never run at deploy time (user-directed 2026-09-30): removed `render.yaml`'s `preDeployCommand` and demoted the boot guard to log-only (`cmd/server/main.go` warns, never exits); 062+065 applied manually (`applied=1 skipped=0`); corrects the false "production was at 062" claim; manual checklist is the primary path | `render.yaml`, `server/cmd/server/main.go`, `AGENTS.md` §3.10, `docs/DEPLOYMENT.md` §5, `docs/server-architecture.md` §5.17/§5.17a | 2026-09-30 |
| Dark-catalog `--verify` gate + follow-on data repairs (2026-09-30c): `--verify` fails on `verified > 0 && public == 0` (`db.ShouldWarnPublicCatalog` + `HiddenVerifiedColleges` + `DarkCatalogRemediationHint`); `069_recompute_profile_completion.sql` fixes 067 §9's FORCE-RLS no-op; `070_repair_sasc_placement.sql` heals SASC's placeholder placement row (067 §6 insert-only blind spot), tracked in `data_repairs.go` | `server/internal/platform/db/{catalog_visibility.go,catalog_visibility_test.go,data_repairs.go}`, `server/cmd/migrate/{main.go,main_test.go}`, `server/migrations/{069_recompute_profile_completion.sql,070_repair_sasc_placement.sql}`, `AGENTS.md` §3.10, `docs/DEPLOYMENT.md` §5, `docs/server-architecture.md` §5.17/§5.17a | 2026-09-30c |
| Image ships only the API (user-directed 2026-09-30c): `server/Dockerfile` builds/copies only `/bin/server` — no `/bin/migrate`, no `migrations/` — so no Render/dashboard command can run a migration; migrations run locally from `server/.env` or an explicit owner DSN | `server/Dockerfile`, `AGENTS.md` §3.10, `docs/DEPLOYMENT.md` §5, `docs/server-architecture.md` §5.17a | 2026-09-30c |
| Repo is a git repository, pushed to `origin/main` | `git rev-parse --is-inside-work-tree` | 2026-09-16 |

### Known discrepancies / smells

These are real problems found in the code, not speculation. This section is a
living list — items are removed once resolved.

1. **Resolved 2026-12-06 — the cross-app contract surface now has a doc:
   [`API_CONTRACTS.md`](./API_CONTRACTS.md)** (route families, contract rules
   and drift plan; the endpoint detail stays inline in DTOs in
   `server/internal/domain/*/dto.go`, `client/web/src/lib/api-client.ts`,
   `client/web/src/lib/auth-context.tsx`).

2. **`docs/frontend/ARCHITECTURE.md` does not exist.** Client architecture is
   fully covered by `./client-web-architecture.md`; the separate frontend
   doc referenced by the old index was never migrated. No action needed unless
   a split is desired.

3. **`admissions` and `engagement` domains had empty handler/service/repository
   subdirectories** in an earlier snapshot. As of the chi migration they are
   mounted with real handlers (`admissionsHandler.Routes`, `engagementHandler.Routes`
   in `router.go`); verify their implementation depth before relying on them.

4. **The former document-verification integration has been removed**. The
   historical status enum value remains only for append-only timeline rows.
   **Razorpay is disabled** (mock-only `MOCK_TXN` payments) per AGENTS.md §3.2.

---

## How this doc stays correct

These documents are only as good as their last verification. To keep them accurate:

1. **Same-session updates.** If you change the architecture during a work session, update the relevant doc file in the same session before the session ends. Do not defer doc updates to "later."
2. **Re-verify before citing.** Before relying on a fact in these docs, if the doc's `Last verified:` date is older than your latest change, re-read the actual file and update the doc.
3. **Cite file paths.** Every claim in these docs cites the file path it was verified from. If you add a new file, update the docs with the same citation discipline.
4. **Flag discrepancies, don't hide them.** If you find a code-vs-doc mismatch, add it to the "Known discrepancies" section above rather than silently "fixing" the doc to match code or vice versa — unless you are also changing the code in the same session.
5. **Update the date.** When you edit any doc file, update its `Last verified:` line to the current date.

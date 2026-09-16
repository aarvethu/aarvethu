# AARVETHU Architecture Documentation

> **Last verified: 2026-09-16**

This folder contains the architecture documentation for the AARVETHU college
admissions platform. Every fact in these files was verified by reading the
actual source code, not from memory or design docs.

> **Where the canonical architecture docs live.** The primary architecture
> references are the four files in the repo-root `doc/` folder
> (`client-web-architecture.md`, `server-architecture.md`, `db-schema.md`,
> `implementation-plan.md`) — they are the living documents updated in the
> same session as each code change (AGENTS.md §3.6 traceability). The files in
> this `docs/` folder are a supporting index plus deployment/tree/migration
> plans.

---

## File index

| File | Scope | When to read it |
|---|---|---|
| [`../doc/client-web-architecture.md`](../doc/client-web-architecture.md) | Next.js client — App Router structure, role shells, feature folder layout, design tokens, login page + all §6.1x user-directed deviations | You are working on the client: adding a page, hook, or component, or need the provider nesting, routing, or design-token rules |
| [`../doc/server-architecture.md`](../doc/server-architecture.md) | Go server — chi domain modules, middleware chain, RLS transaction model, config, integrations, the `/api/*` endpoint catalog | You are working on the server: adding a domain, writing a handler/service/repository, or need the request lifecycle or RLS enforcement |
| [`../doc/db-schema.md`](../doc/db-schema.md) | Full database schema — every table, column, constraint, RLS policy, and SECURITY DEFINER function | You are adding or changing a table, migration, or RLS policy |
| [`../doc/implementation-plan.md`](../doc/implementation-plan.md) | Traceability map — every file ↔ the requirement/deviation it implements | You need "why does this exist" or want the source-of-truth file-to-requirement trace |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Deployment topology — local (docker-compose) vs cloud (Vercel/Render/Neon/R2/Valkey), ports, env-var matrix, startup sequences, Neon migration/seed | You are setting up local dev, deploying, or need to know which services run where and on which ports |
| [`TREE.md`](./TREE.md) | Complete file map of the entire monorepo — every source file, config, migration, and script with its purpose | You need to find where something lives, or want a bird's-eye view of the repository layout |
| [`CHI-MIGRATION-PLAN.md`](./CHI-MIGRATION-PLAN.md) | Historical record of the migration to the chi router | You want the rationale/history behind the `net/http` → chi change |
| [`REMEDIATION-PLAN.md`](./REMEDIATION-PLAN.md) | Historical backlog of remediation items (largely resolved) | You are auditing old open items or want the remediation history |
| [`backend/ARCHITECTURE.md`](./backend/ARCHITECTURE.md) | Mermaid topology diagram of the client ↔ server ↔ infra request flow | You want a quick visual of how a request flows end-to-end |

---

## Honest scope notes

These facts were verified by reading actual files on **2026-09-16**.

### Verified facts

| Fact | Evidence | Date |
|---|---|---|
| Frontend framework: Next.js 14.2.x (App Router), React 18.3.1, TypeScript 5.6.2 | `client/web/package.json` (`next ^14.2.15`, `react ^18.3.1`, `typescript ^5.6.2`), `client/web/next.config.js` uses `rewrites()` (App Router) | 2026-09-16 |
| Client state: TanStack Query v5.59.0 (QueryClientProvider in root layout) | `client/web/package.json`, `client/web/src/lib/query-provider.tsx` | 2026-09-16 |
| Backend language: Go 1.22 on the **chi router** (`github.com/go-chi/chi/v5 v5.0.12`) | `server/go.mod`, `server/internal/router/router.go` (`chi.NewRouter()`, `r.Route("/api", …)`) | 2026-09-16 |
| Router mounts **all** domains: catalog, college-portal, identity (`/auth/*`), student, admissions, engagement, admin, system, realtime/WS, and documents; DigiLocker is intentionally not mounted | `server/internal/router/router.go` (`catalogHandler.Routes`, `identityHandler.Routes`, `admissionsHandler.Routes`, …, with `dlHandler` commented out) | 2026-09-16 |
| Middleware chain (chi): Recover → Logger → CORS → RateLimit → CSRF → Auth → RLS → SecurityHeaders → RequestID → BodyLimit(10MB); plus `/healthz` | `server/internal/router/router.go` `r.Use(...)` block | 2026-09-16 |
| DB driver: `pgx/v5` v5.7.1 (pool + a transaction per request via the RLS middleware) | `server/go.mod`, `server/internal/platform/db/postgres.go` | 2026-09-16 |
| Database: PostgreSQL 16 (Docker `postgres:16-alpine`) | `docker-compose.yml` | 2026-09-16 |
| Cache: Valkey 8 via `valkey-io/valkey-go` v1.0.48 (rate limit + CSRF + realtime pub/sub) | `docker-compose.yml`, `server/go.mod` | 2026-09-16 |
| JWT: `golang-jwt/jwt/v5` v5.2.1, HS256, access 15 min + refresh 720 h (30 d when "remember me") | `server/go.mod`, `server/internal/domain/identity/service.go` | 2026-09-16 |
| Password hashing: argon2id via `golang.org/x/crypto` (3 iterations, 64 MB, 4 lanes, 32-byte key) | `server/internal/domain/identity/service.go` (`hashPassword`) | 2026-09-16 |
| Cloud host: Neon managed Postgres (no superuser, owner role has no `BYPASSRLS`); migrate tool toggles RLS `FORCE` off around each seed so the table-owning role can seed | `docs/DEPLOYMENT.md`, `server/cmd/migrate/rls_unforce.go` | 2026-09-15 |
| Cloud host: Render (Go API, region Singapore, health `/healthz`) + Vercel (client, root `client/web`, same-origin rewrite proxy) + Aiven managed Valkey (TLS, hard startup dep) | `server/Dockerfile`, `render.yaml`, `docs/DEPLOYMENT.md` | 2026-09-15 |
| Object storage: real Cloudflare R2 (`R2_ENDPOINT` empty → default endpoint); `next.config.js` whitelists `**.r2.cloudflarestorage.com` for presigned URLs | `server/internal/integration/r2/service.go`, `client/web/next.config.js` | 2026-09-15 |
| Dev-mock identity (user-directed deviation 2026-09-15): student mobile+OTP register **and** login via `/auth/otp/*` (`OTP_DEV_CODE` `123456`), active in **all** environments incl. production via `OTP_MOCK_ENABLED` (default true); DigiLocker disabled end-to-end; Razorpay disabled (internal mock gateway, `MOCK_TXN`) | `server/internal/domain/identity/{service,handler,repository}.go`, `server/internal/platform/config/config.go`, `server/migrations/033_student_mobile_otp_login.sql`, `client/web/src/{app/login,components/auth-modals}.tsx` | 2026-09-16 |
| Single-surface `/login` (user-directed deviation 2026-09-16): student OTP default + partner email-check flow; new `POST /auth/email/check` probe | `doc/client-web-architecture.md` §6.1p, `server/internal/domain/identity/{dto,service,handler}.go`, `client/web/src/app/login/page.tsx` | 2026-09-16 |
| Repo is a git repository, pushed to `origin/main` | `git rev-parse --is-inside-work-tree` | 2026-09-16 |

### Known discrepancies / smells

These are real problems found in the code, not speculation. This section is a
living list — items are removed once resolved.

1. **`docs/backend/ARCHITECTURE.md` is only a mermaid stub.** It holds the
   request-flow topology diagram but no prose. The substantive server
   architecture lives in `../doc/server-architecture.md`. Either expand the
   stub or treat it as diagram-only.

2. **`docs/CONTRACTS.md` does not exist**, and the cross-app contract surface
   it was meant to capture is currently documented inline (DTOs in
   `server/internal/domain/*/dto.go`, `client/web/src/lib/api-client.ts`,
   `client/web/src/lib/auth-context.tsx`) rather than in one place. If a
   standalone contracts doc is wanted, it needs to be created.

3. **`docs/frontend/ARCHITECTURE.md` does not exist.** Client architecture is
   fully covered by `../doc/client-web-architecture.md`; the separate frontend
   doc referenced by the old index was never migrated. No action needed unless
   a split is desired.

4. **`admissions` and `engagement` domains had empty handler/service/repository
   subdirectories** in an earlier snapshot. As of the chi migration they are
   mounted with real handlers (`admissionsHandler.Routes`, `engagementHandler.Routes`
   in `router.go`); verify their implementation depth before relying on them.

5. **DigiLocker integration is disabled end-to-end** (routes not mounted,
   `dlHandler` commented out in `router.go`, client UI/hooks commented out) and
   **Razorpay is disabled** (mock-only `MOCK_TXN` payments) — both are
   intentional time-boxed dev-mock surfaces pending real credentials
   (AGENTS.md §3.2). Keep them reversible.

---

## How this doc stays correct

These documents are only as good as their last verification. To keep them accurate:

1. **Same-session updates.** If you change the architecture during a work session, update the relevant doc file in the same session before the session ends. Do not defer doc updates to "later."
2. **Re-verify before citing.** Before relying on a fact in these docs, if the doc's `Last verified:` date is older than your latest change, re-read the actual file and update the doc.
3. **Cite file paths.** Every claim in these docs cites the file path it was verified from. If you add a new file, update the docs with the same citation discipline.
4. **Flag discrepancies, don't hide them.** If you find a code-vs-doc mismatch, add it to the "Known discrepancies" section above rather than silently "fixing" the doc to match code or vice versa — unless you are also changing the code in the same session.
5. **Update the date.** When you edit any doc file, update its `Last verified:` line to the current date.

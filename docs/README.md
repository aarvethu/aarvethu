  # AARVETHU Architecture Documentation
 
 > **Last verified: 2026-08-26**
 
 This folder contains the architecture documentation for the AARVETHU college
 admissions platform, split by frontend and backend. Every fact in these files
 was verified by reading the actual source code, not from memory or design docs.
 
 ---
 
 ## File index
 
 | File | Scope | When to read it |
 |---|---|---|
 | [`frontend/ARCHITECTURE.md`](./frontend/ARCHITECTURE.md) | Next.js client — App Router structure, component tree, state management, API client, design tokens | You are working on the client, adding a page, a hook, or a component, or need to understand the provider nesting or routing |
 | [`backend/ARCHITECTURE.md`](./backend/ARCHITECTURE.md) | Go server — domain modules, middleware chain, RLS transaction model, config, integrations | You are working on the server, adding a domain, writing a handler/service/repository, or need to understand the request lifecycle or RLS enforcement |
 | [`TREE.md`](./TREE.md) | Complete file map of the entire monorepo — every source file, config, migration, and script with its purpose | You need to find where something lives, or want a bird's-eye view of the repository layout |
 | [`CONTRACTS.md`](./CONTRACTS.md) | Cross-app contracts — the API surface between client and server, shared DTOs, cookie names, env vars, and the dev proxy | You are adding or changing an API endpoint, a TanStack Query hook, or a request/response shape that crosses the client-server boundary |
 | [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Deployment topology — local (docker-compose) vs cloud (Vercel/Render/Neon/R2), ports, env-var matrix, startup sequences, Neon migration/seed | You are setting up local dev, deploying to the cloud, or need to know which services run where and on which ports |
 
 ---
 
 ## Honest scope notes
 
 These facts were verified by reading actual files on **2026-08-26**.
 
 ### Verified facts
 
 | Fact | Evidence | Date |
 |---|---|---|
 | Frontend framework: Next.js 14.2.35 (App Router), React 18.3.1, TypeScript 5.6.2 | `client/web/package.json` lines 14–17, `client/web/next.config.js` uses `rewrites()` (App Router) | 2026-08-26 |
 | Build tool: `next build` (SWC, no Babel config present) | `client/web/package.json` line 7 | 2026-08-26 |
 | Package manager: npm (lockfile is `package-lock.json`, no `yarn.lock` or `pnpm-lock.yaml`) | `client/web/package.json` + `client/web/package-lock.json` exists | 2026-08-26 |
 | Styling: Tailwind CSS v3.4.13 with v2-matching config (custom `aarvethu` palette, system-ui font) | `client/web/tailwind.config.ts`, `client/web/postcss.config.js` | 2026-08-26 |
 | Client state: TanStack Query v5.59.0 (QueryClientProvider in root layout) | `client/web/package.json` line 13, `client/web/src/lib/query-provider.tsx` | 2026-08-26 |
 | Backend language: Go 1.22, standard `net/http` ServeMux (not chi router despite AGENTS.md claim) | `server/go.mod` line 3, `server/internal/router/router.go` line 19 (`http.NewServeMux`) | 2026-08-26 |
 | Database: PostgreSQL 16 (Docker `postgres:16-alpine`) | `docker-compose.yml` line 7 | 2026-08-26 |
 | Cache: Valkey 8 (Docker `valkey/valkey:8-alpine`), accessed via `valkey-go` v1.0.48 | `docker-compose.yml` line 28, `server/go.mod` line 9 | 2026-08-26 |
 | DB driver: `pgx/v5` v5.7.1 (connection pool + transaction per request via RLS middleware) | `server/go.mod` line 8, `server/internal/platform/db/postgres.go` | 2026-08-26 |
 | Object storage: Cloudflare R2 (integration package exists, only key-builder implemented) | `server/internal/integration/r2/service.go` — `KeyForDocument` only | 2026-08-26 |
 | JWT: `golang-jwt/jwt/v5` v5.2.1, HS256, access 15 min + refresh 720 h | `server/go.mod` line 6, `server/internal/domain/identity/service.go` | 2026-08-26 |
 | Password hashing: argon2id via `golang.org/x/crypto` (3 iterations, 64 MB, 4 lanes, 32-byte key) | `server/internal/domain/identity/service.go` lines 298–305 | 2026-08-26 |
  | Monorepo structure: root contains `client/web/`, `server/`, `doc/`, `reference/`, `docker/` | `list_files` on root | 2026-08-26 |
  | No git repository initialized | `git log` returns "not a git repository" | 2026-08-26 |
  | Cloud host: Neon managed Postgres (no superuser, owner role has no `BYPASSRLS`); migrate tool toggles RLS `FORCE` off around each seed file so the table-owning role can seed | `docs/DEPLOYMENT.md §5`, `server/cmd/migrate/rls_unforce.go` | 2026-09-15 |
  | Cloud host: Render (Go API via `server/Dockerfile`, region Singapore, health `/healthz`) + Vercel (client, root `client/web`, same-origin rewrite proxy) + Aiven managed Valkey (TLS, hard startup dep) | `server/Dockerfile`, `render.yaml`, `docs/DEPLOYMENT.md` | 2026-09-15 |
  | Cloud object storage: real Cloudflare R2 (`R2_ENDPOINT` empty → default endpoint); `next.config.js` whitelists `**.r2.cloudflarestorage.com` for presigned URLs | `server/internal/integration/r2/service.go`, `client/web/next.config.js` | 2026-09-15 |
  | Dev-mock identity: student mobile+OTP (register AND login via `/auth/otp/*`, `OTP_DEV_CODE` `123456`, active in all envs incl. production via `OTP_MOCK_ENABLED` — user-directed deviation 2026-09-15); DigiLocker disabled; Razorpay disabled (mock-only payments) | `server/internal/domain/identity/{service,handler,repository}.go`, `server/internal/platform/config/config.go`, `server/migrations/033_student_mobile_otp_login.sql`, `client/web/src/{app/login,components/auth-modals}.tsx` | 2026-09-15 |
 
 ### Known discrepancies / smells
 
 These are real problems found in the code, not speculation.
 
 1. **`identity/handler.go` does not compile — `http` package name collision.**
    The file imports both `"net/http"` (line 6) and `phttp "github.com/aarvethu/server/internal/platform/http"` (line 9), but the import alias is `http` in the second import, not `phttp`. Both imports resolve to the identifier `http`, causing `http redeclared in this block`. Every call like `http.Decode`, `http.JSON`, `http.WriteError` resolves to `net/http` (which has no such functions) instead of the platform helper. The catalog handler avoids this by aliasing the platform import as `phttp`. **This means the identity domain is non-functional and `go build ./...` fails.** Evidence: `go build ./...` exit code 1, `internal/domain/identity/handler.go:9:2: http redeclared in this block`.
 
 2. **`cmd/rls_test/main.go` does not compile — `nil` passed to `conn.BeginTx`.**
    Lines 28 and 37 call `conn.BeginTx(ctx, nil)`. The pgx v5 signature is `BeginTx(ctx, pgx.TxOptions)`, and `nil` is not a valid `pgx.TxOptions` value. This binary was never compiled successfully. Evidence: `go build ./...` exit code 1, `cmd/rls_test/main.go:28:29: cannot use nil as pgx.TxOptions value`.
 
 3. **AGENTS.md claims chi router, but the server uses `net/http.ServeMux`.**
    `AGENTS.md` §4 "Tech Stack" lists "Go + chi router", and `doc/server-architecture.md` describes chi throughout. The actual `server/internal/router/router.go` (line 19) creates `http.NewServeMux()` — there is no chi dependency in `go.mod`. The router comment even says "chi router" but the code uses the standard library. This is a documentation-vs-code discrepancy: the code is the source of truth.
 
 4. **R2 integration is a stub — only `KeyForDocument` exists.**
    `server/internal/integration/r2/service.go` has a `Service` struct and a `KeyForDocument` function but no `Put`, `Get`, `Presign`, or any actual S3-compatible API call. The struct's fields are set in `New()` but never used in any method. AGENTS.md §3.2 says "Every document must store to real Cloudflare R2" — this is not yet implemented.
 
 5. **Identity, admissions, engagement, student, and system domains are not mounted in the router.**
    Only the `catalog` domain is wired in `router.go` (lines 33–36). The identity domain has full handler/service/repository code but `router.New` does not call `identity.NewHandler` or mount `/auth`. The router has a TODO comment (lines 38–50) listing all unmounted domains. This means login/register endpoints are unreachable at runtime.
 
 6. **RLS middleware commits the transaction after the handler returns, but uses `tx.Commit` unconditionally.**
    `server/internal/platform/middleware/rls.go` lines 84–87 call `tx.Commit(ctx)` after `next.ServeHTTP` returns, with a comment admitting "This is a simplified version — production should capture the writer." There is no mechanism to roll back on a handler error (the response status code is not captured). This means failed handler writes still commit their transaction.
 
 7. **`admissions` and `engagement` domains have empty handler/service/repository subdirectories.**
    `server/internal/domain/admissions/handler/`, `service/`, `repository/` and the same under `engagement/` are all empty directories. Only `model.go` exists in each. These domains are designed but not implemented.
 
 8. **`server/migrate` is a compiled binary committed to the repo.**
    `server/migrate` and `server/server` are binary files in the `server/` directory. These appear to be build artifacts that should be gitignored (though there is no git repo yet).
 
 9. **No tests exist anywhere in the codebase.**
    There are no `_test.go` files in `server/` and no `*.test.ts`/`*.spec.ts` files in `client/web/`. The `rls_test` command is a manual CLI tool, not a Go test file.
 
 ---
 
 ## How this doc stays correct
 
 These documents are only as good as their last verification. To keep them accurate:
 
 1. **Same-session updates.** If you change the architecture during a work session, update the relevant doc file in the same session before the session ends. Do not defer doc updates to "later."
 2. **Re-verify before citing.** Before relying on a fact in these docs, if the doc's `Last verified:` date is older than your latest change, re-read the actual file and update the doc.
 3. **Cite file paths.** Every claim in these docs cites the file path it was verified from. If you add a new file, update the docs with the same citation discipline.
 4. **Flag discrepancies, don't hide them.** If you find a code-vs-doc mismatch, add it to the "Known discrepancies" section above rather than silently "fixing" the doc to match code or vice versa — unless you are also changing the code in the same session.
 5. **Update the date.** When you edit any doc file, update its `Last verified:` line to the current date.

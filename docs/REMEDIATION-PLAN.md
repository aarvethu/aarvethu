 # Remediation Plan — Resolve Codebase Issues
 
 > **Created: 2026-08-26**
 > **Scope:** Fix the 9 issues identified in `docs/README.md` "Known discrepancies / smells"
 > **Constraint:** Follow the project phase order (AGENTS.md §6.1). Do not skip ahead.
 
 ---
 
 ## Overview
 
 The architecture documentation process surfaced 9 issues ranging from
 compile-breaking bugs to dead code and documentation drift. This plan resolves
 them in priority order: compile errors first, then wiring, then cleanup.
 
 Issues are grouped into 4 work streams. Each issue has a unique ID (ISS-#)
 that traces back to the discrepancy number in `docs/README.md`.
 
 | Stream | Issues | Goal |
 |---|---|---|
 | A — Compile | ISS-1, ISS-2 | `go build ./...` succeeds with zero errors |
 | B — Wire | ISS-5 | Identity domain mounted and reachable at runtime |
 | C — Clean | ISS-3, ISS-6, ISS-7, ISS-8 | Dead code removed, RLS rollback fixed, artifacts gitignored |
 | D — Document | ISS-4, ISS-9 | Docs and design notes updated to reflect reality |
 
 ---
 
 ## Stream A — Fix compile errors
 
 These must be fixed first. Nothing else can be verified until the code compiles.
 
 ### ISS-1: identity/handler.go — `http` import alias collision
 
 **Problem:** The file imports both `"net/http"` and the platform helper
 `"github.com/aarvethu/server/internal/platform/http"`. The platform import has
 no alias (line 9), so it resolves to the identifier `http` — colliding with
 `net/http` on line 6. Every call like `http.Decode`, `http.JSON`,
 `http.WriteError` is ambiguous.
 
 The calls also have swapped arguments relative to `net/http.Error`. The
 platform `Error()` signature is `Error(w, status int, message string)` but the
 identity handler calls `http.Error(w, http.StatusInternalServerError, "no transaction")`
 which matches the platform signature (status before message) — except the
 intended target is the platform helper, not `net/http.Error` whose signature is
 `Error(w, error string, code int)` (message before code).
 
 **Fix:** Add the alias `phttp` to the platform import and prefix all platform
 helper calls with `phttp.`. Keep `net/http` unaliased (it provides
 `http.ResponseWriter`, `http.Request`, `http.MethodPost`, etc.).
 
 **Exact changes in `server/internal/domain/identity/handler.go`:**
 
 1. Line 9: change `"github.com/aarvethu/server/internal/platform/http"` to
    `phttp "github.com/aarvethu/server/internal/platform/http"`
 2. Replace every platform-helper call to use the `phttp.` prefix:
    - `http.Error(w, <status>, "msg")` → `phttp.Error(w, <status>, "msg")`
      (lines 27, 33, 59, 65, 91, 98, 121, 138, 144, 180)
    - `http.Decode(r, &req)` → `phttp.Decode(r, &req)` (lines 32, 64)
    - `http.WriteError(w, err)` → `phttp.WriteError(w, err)` (lines 42, 74, 107, 150)
    - `http.JSON(w, <status>, ...)` → `phttp.JSON(w, <status>, ...)` (lines 52, 84, 114, 154)
    - `http.NoContent(w)` → `phttp.NoContent(w)` (line 131)
 3. Keep all `net/http` references unchanged: `http.ResponseWriter`,
    `http.Request`, `http.ServeMux`, `http.MethodPost`, `http.MethodGet`,
    `http.Status*` constants, `http.Error` in the `handleAuth` default case
    (line 180 — this is the `net/http` plain-text error for 405).
 
 **Pattern to follow:** `server/internal/domain/catalog/handler.go` lines 10–11
 already uses `phttp` alias correctly. Match that exactly.
 
 **Verify:**
 ```bash
 cd server && go build ./internal/domain/identity/
 ```
 Expected: exit code 0, no output.
 
 ---
 
 ### ISS-2: cmd/rls_test/main.go — `nil` passed to `conn.BeginTx`
 
 **Problem:** Lines 28 and 37 call `conn.BeginTx(ctx, nil)`. The pgx v5
 signature is `BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error)`.
 `nil` is not a valid `pgx.TxOptions` value — it is a struct, not a pointer.
 
 **Fix:** Replace `nil` with `pgx.TxOptions{}` (zero-value struct, equivalent to
 default transaction options).
 
 **Exact changes in `server/cmd/rls_test/main.go`:**
 
 1. Add `"github.com/jackc/pgx/v5"` to the import block (after the `pgxpool`
    import).
 2. Line 28: `conn.BeginTx(ctx, nil)` → `conn.BeginTx(ctx, pgx.TxOptions{})`
 3. Line 37: `conn.BeginTx(ctx, nil)` → `conn.BeginTx(ctx, pgx.TxOptions{})`
 
 **Verify:**
 ```bash
 cd server && go build ./cmd/rls_test/
 ```
 Expected: exit code 0, no output.
 
 ---
 
 ### Stream A gate
 
 ```bash
 cd server && go build ./...
 ```
 Expected: exit code 0, no output. This unblocks all subsequent verification.
 
 ---
 
 ## Stream B — Wire the identity domain
 
 ### ISS-5: Identity domain not mounted in router
 
 **Problem:** `server/internal/router/router.go` mounts only the `catalog`
 domain (lines 33–36). The `identity` domain has complete handler/service/
 repository code (after ISS-1 fix) but `router.New` never constructs
 `identity.NewHandler` or calls its `Routes()` method. Auth endpoints are
 unreachable at runtime.
 
 **Fix:** Add identity domain wiring to `router.New`, following the same pattern
 as the catalog mount.
 
 **Exact changes in `server/internal/router/router.go`:**
 
 1. Add import `"github.com/aarvethu/server/internal/domain/identity"`.
 2. After the catalog mount block (after line 36), add:
    ```go
    // Identity domain — auth endpoints (implementation-plan.md §4.1)
    identityRepo := identity.NewRepository()
    identitySvc := identity.NewService(identityRepo, cfg.JWT)
    identityHandler := identity.NewHandler(identitySvc, cfg.IsProduction())
    identityHandler.Routes(apiMux)
    ```
 3. Remove the `var _ = db.NewPostgres` line (line 70) — it was suppressing an
    unused import that is now... still unused. The `db` package import should be
    removed instead if it is truly unused, OR kept if future handlers will need
    it. Check: `router.go` currently imports `db` but only uses it for the
    `var _` hack. Since `pool` is passed to `RLS(pool)` and `pool` comes from
    `db.NewPostgres` in `main.go`, the `db` import in `router.go` is genuinely
    unused. Remove the import and the `var _` line.
 
    **Revised:** Remove line 69–70 (`// db import is used...` + `var _ = db.NewPostgres`).
    Remove `"github.com/aarvethu/server/internal/platform/db"` from the import
    block (line 10).
 
 **Verify:**
 ```bash
 cd server && go build ./cmd/server/
 cd server && go run ./cmd/server/ &
 sleep 2
 curl -sf http://localhost:8080/healthz          # expect: {"status":"ok"}
 curl -sf -X POST http://localhost:8080/api/auth/login \
   -H 'Content-Type: application/json' \
   -d '{"email":"x","password":"x"}'             # expect: 401 (bad creds, not 404)
 kill %1
 ```
 The key signal: `/api/auth/login` returns 401 (invalid email or password) not
 404 (route not found). This proves the identity handler is mounted and
 receiving requests.
 
 **Prerequisite:** Docker (PostgreSQL + Valkey) must be running and migrations
 applied. Run `docker compose up -d` then `cd server && go run ./cmd/migrate/`
 first.
 
 ---
 
 ## Stream C — Clean up dead code and fix correctness
 
 ### ISS-6: RLS middleware commits unconditionally — no rollback on error
 
 **Problem:** `server/internal/platform/middleware/rls.go` lines 84–87 call
 `tx.Commit(ctx)` after `next.ServeHTTP` returns, regardless of whether the
 handler wrote an error status. A handler that returns 500 still commits its
 transaction. The code comment admits: "This is a simplified version —
 production should capture the writer."
 
 **Fix:** Use the existing `statusWriter` (defined in `middleware/logger.go`
 lines 10–18) to capture the response status code. Rollback on 4xx/5xx, commit
 on 2xx/3xx.
 
 **Exact changes in `server/internal/platform/middleware/rls.go`:**
 
 1. The RLS middleware currently wraps `next.ServeHTTP(w, r)` with the raw
    `http.ResponseWriter`. Wrap it with a `statusWriter` instead to capture the
    status code. The `statusWriter` type is already in the same package
    (`logger.go`), so no import is needed.
 
    Replace the handler call + commit block (lines 79–87) with:
    ```go
    // Inject transaction into context for handlers
    ctx = context.WithValue(ctx, txKey{}, tx)
 
    // Capture the status code so we can rollback on error responses.
    sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
    next.ServeHTTP(sw, r.WithContext(ctx))
 
    // Commit on success, rollback on error
    if sw.status >= 400 {
        _ = tx.Rollback(ctx)
    } else {
        if err := tx.Commit(ctx); err != nil {
            _ = tx.Rollback(ctx)
        }
    }
    ```
 
 2. Add `"net/http"` to imports if not already present (it is — the file uses
    `http.HandlerFunc`, `http.ResponseWriter`, etc.).
 
 **Verify:**
 ```bash
 cd server && go build ./...
 cd server && go run ./cmd/server/ &
 sleep 2
 # A successful read should commit (200):
 curl -sf http://localhost:8080/api/colleges | head -c 80
 # A bad route should not crash:
 curl -sf http://localhost:8080/api/nonexistent || true
 kill %1
 ```
 Confirm via server logs that no "failed to commit" errors appear for 200
 responses, and that 404/405 responses trigger a rollback (no commit log).
 
 **Risk note:** This changes transaction behavior for all handlers. If any
 handler writes headers/body before failing, the rollback is correct (the
 response was already sent with an error status). If a handler returns 200 but
 the commit fails, the client sees a 200 but the data isn't persisted — this is
 an edge case that should be addressed by writing the response after commit in
 a future refactor. For now, rollback-on-error is strictly more correct than
 commit-always.
 
 ---
 
 ### ISS-7: admissions/engagement empty handler/service/repository dirs
 
 **Problem:** `server/internal/domain/admissions/handler/`, `service/`,
 `repository/` and the same under `engagement/` are empty directories. The
 actual code for these domains is planned for P4 (admissions) and P7
 (engagement). Empty directories serve no purpose in a Go project — Go does not
 package empty directories.
 
 **Fix:** Delete the 6 empty subdirectories. They will be recreated when the
 domains are implemented in their respective phases.
 
 ```
 server/internal/domain/admissions/handler/
 server/internal/domain/admissions/service/
 server/internal/domain/admissions/repository/
 server/internal/domain/engagement/handler/
 server/internal/domain/engagement/service/
 server/internal/domain/engagement/repository/
 ```
 
 Also delete the empty `server/internal/domain/catalog/handler/`,
 `server/internal/domain/catalog/service/`, `server/internal/domain/catalog/repository/`
 directories (they are also empty — the catalog code lives in the flat files,
 not the subdirs).
 
 **Verify:**
 ```bash
 cd server && go build ./...
 ```
 Expected: still compiles (these directories contain no Go files, so removing
 them changes nothing in the build).
 
 ---
 
 ### ISS-8: Compiled binaries committed to repo
 
 **Problem:** `server/server` and `server/migrate` are ELF binaries in the
 `server/` directory — build artifacts that should not be tracked.
 
 **Fix:**
 1. Delete the two binaries: `server/server`, `server/migrate`.
 2. Add a `.gitignore` in `server/` (or at the repo root) with:
    ```
    # Go build artifacts
    /server
    /migrate
    /cmd/*/server
    /cmd/*/migrate
    /cmd/*/cleanup
    /cmd/*/rls_test
    ```
    Since there is no git repo yet (verified: `git log` returns "not a git
    repository"), the `.gitignore` is preparatory — it will take effect when
    the repo is initialized.
 
 **Verify:**
 ```bash
 ls server/server server/migrate 2>&1  # expect: No such file or directory
 cd server && go build ./cmd/server && go build ./cmd/migrate  # rebuilds OK
 ls server server_migrate  # expect: No such file (built to cmd/ dirs, not server/)
 ```
 Note: `go build ./cmd/server/` outputs the binary to the current directory as
 `server`. The `.gitignore` entry `/server` covers this. If the user prefers
 explicit output paths, use `go build -o bin/server ./cmd/server`.
 
 ---
 
 ### ISS-3: AGENTS.md and docs claim chi router, code uses net/http.ServeMux
 
 **Status: RESOLVED (Option B — code migrated to chi).**
 
 **Problem:** `AGENTS.md` §4 "Tech Stack" lists "Go + chi router".
 `docs/server-architecture.md` describes chi throughout. The actual code used
 `net/http.ServeMux` — there was no chi dependency in `go.mod`.
 
 **Resolution:** Switched the code to chi/v5 (v5.0.12). This aligns the
 implementation with the design docs. See `docs/CHI-MIGRATION-PLAN.md` for
 the step-by-step execution record. Changes:
 - Added `github.com/go-chi/chi/v5 v5.0.12` to `server/go.mod`.
 - Rewrote `server/internal/router/router.go` to use `chi.NewRouter()`,
   `r.Use()` for middleware, and `r.Route("/api", ...)` for the API group.
 - Updated `catalog/handler.go` and `identity/handler.go` `Routes()` methods
   to accept `chi.Router` and use declarative `r.Get`/`r.Post` registration.
 - Removed the manual method-dispatch functions (`handleColleges`,
   `handleAuth`) — chi handles method routing and returns 405 automatically.
 
 ---
 
 ## Stream D — Update documentation
 
 ### ISS-4: R2 integration is a stub
 
 **Problem:** `server/internal/integration/r2/service.go` has only
 `KeyForDocument` — no Put/Get/Presign. AGENTS.md §3.2 says "Every document must
 store to real Cloudflare R2."
 
 **Fix:** This is not a bug — it is incomplete implementation scheduled for P7
 (implementation-plan.md phase map: "P7: Realtime, R2, DigiLocker, cache").
 No code change needed now. The documentation already correctly flags this in
 `docs/backend/ARCHITECTURE.md` §9 and `docs/README.md` discrepancy #4.
 
 **Action:** No code change. Confirm `docs/backend/ARCHITECTURE.md` §12 "What
 is NOT here" lists R2 as not implemented (it does). Close this issue.
 
 ---
 
 ### ISS-9: No tests exist
 
**Problem:** No `_test.go` files in `server/` and no automated client test
suites in `client/web/`. The `cmd/rls_test` is a manual CLI tool, not a Go test.

**Fix:** This is a P8 task (implementation-plan.md phase map: "P8: verification
+ fidelity audit"). Writing tests now would be premature — the
test strategy should be designed as part of P8, not bolted on during a bug-fix
pass.
 
 **Action:** No code change. Confirm `docs/README.md` discrepancy #9 documents
 this. Close this issue.
 
 ---
 
 ## Execution order
 
 The streams have dependencies. Execute in this order:
 
 ```
 Step 1: ISS-1 (identity handler alias fix)     ← unblocks compile
 Step 2: ISS-2 (rls_test TxOptions fix)        ← unblocks compile
   → Gate: go build ./... passes
 Step 3: ISS-5 (mount identity in router)       ← depends on ISS-1
 Step 4: ISS-6 (RLS rollback on error)         ← independent, but verify after ISS-5
   → Gate: go build ./... passes + runtime smoke test
 Step 5: ISS-7 (delete empty dirs)             ← independent
 Step 6: ISS-8 (delete binaries + .gitignore)  ← independent
   → Gate: go build ./... passes
 Step 7: ISS-3 (docs chi→ServeMux note)         ← independent, docs only
 Step 8: ISS-4, ISS-9 (close as deferred)      ← no code change
   → Final gate: go build ./... passes, all docs updated
 ```
 
 ---
 
 ## Verification gates
 
 ### Gate 1 — Compile (after Steps 1–2)
 ```bash
 cd server && go build ./...
 ```
 Expected: exit code 0, no output.
 
 ### Gate 2 — Runtime (after Steps 3–4)
 ```bash
 docker compose up -d && sleep 3
 cd server && go run ./cmd/migrate/ --reset
 cd server && go run ./cmd/server/ &
 sleep 2
 curl -sf http://localhost:8080/healthz
 curl -sf http://localhost:8080/api/colleges?limit=1
 curl -sf -X POST http://localhost:8080/api/auth/login \
   -H 'Content-Type: application/json' \
   -d '{"email":"student@demo.aarvethu.com","password":"wrong"}'
 kill %1
 ```
 Expected:
 - `/healthz` → 200 `{"status":"ok"}`
 - `/api/colleges?limit=1` → 200 with colleges array
 - `/api/auth/login` with wrong password → 401 `{"error":"invalid email or password"}`
 
 ### Gate 3 — Full build (after Steps 5–6)
 ```bash
 cd server && go build ./...
 ls server/server server/migrate 2>&1  # expect: No such file
 ```
 Expected: build succeeds, no stray binaries in `server/`.
 
 ### Gate 4 — Docs (after Step 7)
 Read `AGENTS.md` §4 and `docs/server-architecture.md` §3 — confirm no chi
 claims remain without a clarifying note.
 
 ---
 
 ## Files changed
 
 | File | Change | Issue |
 |---|---|---|
 | `server/internal/domain/identity/handler.go` | Add `phttp` alias, prefix all platform calls | ISS-1 |
 | `server/internal/router/router.go` | Mount identity, remove unused db import | ISS-5 |
 | `server/internal/platform/middleware/rls.go` | statusWriter + rollback on 4xx/5xx | ISS-6 |
 | `server/cmd/rls_test/main.go` | `nil` → `pgx.TxOptions{}`, add pgx import | ISS-2 |
 | `server/.gitignore` (new) | Ignore build artifacts | ISS-8 |
 | `server/server` (delete) | Remove binary | ISS-8 |
 | `server/migrate` (delete) | Remove binary | ISS-8 |
 | 9 empty directories (delete) | Remove empty handler/service/repo dirs | ISS-7 |
 | `AGENTS.md` | chi → ServeMux note | ISS-3 |
 | `docs/server-architecture.md` | chi → ServeMux note | ISS-3 |
 
 No changes for ISS-4 (R2 stub — deferred to P7) or ISS-9 (tests — deferred to P8).
 
 ---
 
 ## Decision needed
 
 ISS-3 has two options. **Decision made: Option B** (switch code to chi).
 
 All steps have been executed. ISS-1, ISS-2, ISS-3, ISS-5, ISS-6, ISS-7, ISS-8
 are resolved. ISS-4 (R2 stub — deferred to P7) and ISS-9 (tests — deferred to
 P8) remain as documented deferrals.

---

## Cloud-migration addendum (2026-09-15)

### ISS-10: `next.config.js` R2 image host is wrong — `cloudflaredomain.com` → `cloudflarestorage.com`

**Problem (found during cloud migration):** `client/web/next.config.js`
`images.remotePatterns` whitelisted `**.r2.cloudflaredomain.com` as the
production Cloudflare R2 host. Real R2 presigned GET URLs resolve to
`**.r2.cloudflarestorage.com` (the S3 endpoint the Go client signs against,
`r2/service.go` `baseURL()`). Every uploaded college building image would have
failed `next/image` with a 400 on Vercel.

**Fix (resolved by this migration):** changed the hostname to
`**.r2.cloudflarestorage.com` (`client/web/next.config.js`).

| File | Change | Issue |
|---|---|---|
| `client/web/next.config.js` | R2 presigned hostname fix | ISS-10 |

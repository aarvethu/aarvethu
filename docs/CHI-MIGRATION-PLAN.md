 # Chi Migration Plan — Option B: Switch Code to chi Router
 
 > **Created:** 2026-08-26
 > **Parent plan:** `docs/REMEDIATION-PLAN.md` (ISS-3, Option B)
 > **Goal:** Replace `net/http.ServeMux` with `github.com/go-chi/chi/v5` to align
 > the implementation with `doc/server-architecture.md`, which describes chi
 > throughout (§1 title, §3.2 router, §5 route tables with `:id` URL params).
 
 ---
 
 ## Why
 
 The design docs (`doc/server-architecture.md`) specify chi as the router for:
 middleware composition, route groups, and URL params (`:id`, `:cid`,
 `:collegeId`). The current code uses `net/http.ServeMux` with manual path/method
 routing inside each handler's `handleAuth`/`handleColleges` switch statements.
 As the API grows (P4 adds 40+ routes), chi's declarative routing will prevent
 the method-dispatch boilerplate from multiplying. This migration is scoped to
 routing infrastructure only — no business logic changes.
 
 ---
 
 ## Scope boundary
 
 **Changed:** router, handler route-registration methods, URL param access.
 **Not changed:** service layer, repository layer, models, DTOs, middleware
 logic (only their wrapping signatures, which are already chi-compatible).
 
 The existing middleware already uses the `func(http.Handler) http.Handler`
 signature — this is exactly what chi's `r.Use()` expects. No middleware
 rewrites needed.
 
 ---
 
 ## Step-by-step
 
 ### Step 0: Commit checkpoint
 Start from a clean tree. The initial commit (`11984c0`) is already in place.
 After each step that compiles, we commit so we can always roll back.
 
 ```bash
 git status --short    # expect: clean (or only this plan file)
 ```
 
 ---
 
 ### Step 1: Add chi dependency
 
 ```bash
 cd server && go get github.com/go-chi/chi/v5@latest && go mod tidy
 ```
 
 **Verify:**
 ```bash
 grep 'go-chi/chi' server/go.mod    # expect: github.com/go-chi/chi/v5 v5.x.x
 cd server && go build ./...        # expect: exit 0 (chi added, not used yet)
 ```
 
 **Commit:** `feat: add chi/v5 dependency`
 
 ---
 
 ### Step 2: Fix ISS-1 — identity handler import alias collision
 
 This must be done before wiring identity into the new chi router.
 
 **File:** `server/internal/domain/identity/handler.go`
 
 1. Line 9: change the bare platform import to aliased:
    ```go
    phttp "github.com/aarvethu/server/internal/platform/http"
    ```
 2. Replace all platform helper calls with `phttp.` prefix:
    - `http.Error(w, <status>, "msg")` → `phttp.Error(w, <status>, "msg")`
      (lines 27, 33, 59, 65, 91, 98, 121, 138, 144, 180)
    - `http.Decode(r, &req)` → `phttp.Decode(r, &req)` (lines 32, 64)
    - `http.WriteError(w, err)` → `phttp.WriteError(w, err)` (lines 42, 74, 107, 150)
    - `http.JSON(w, <status>, ...)` → `phttp.JSON(w, <status>, ...)` (lines 52, 84, 114, 154)
    - `http.NoContent(w)` → `phttp.NoContent(w)` (line 131)
 3. Keep all `net/http` references unchanged (ResponseWriter, Request, constants,
    ServeMux — for now).
 
 **Verify:**
 ```bash
 cd server && go build ./internal/domain/identity/
 ```
 
 **Commit:** `fix: alias platform/http as phttp in identity handler (ISS-1)`
 
 ---
 
 ### Step 3: Fix ISS-2 — rls_test nil TxOptions
 
 **File:** `server/cmd/rls_test/main.go`
 
 1. Add `"github.com/jackc/pgx/v5"` to imports (alongside `pgxpool`).
 2. Line 28: `conn.BeginTx(ctx, nil)` → `conn.BeginTx(ctx, pgx.TxOptions{})`
 3. Line 37: `conn.BeginTx(ctx, nil)` → `conn.BeginTx(ctx, pgx.TxOptions{})`
 
 **Verify:**
 ```bash
 cd server && go build ./cmd/rls_test/
 ```
 
 **Commit:** `fix: use pgx.TxOptions{} instead of nil in rls_test (ISS-2)`
 
 **Gate:** `go build ./...` passes with zero errors.
 
 ---
 
 ### Step 4: Migrate router.go to chi
 
 **File:** `server/internal/router/router.go` — full rewrite.
 
 Replace `http.NewServeMux()` with `chi.NewRouter()`. The middleware chain
 already returns `func(http.Handler) http.Handler` so it maps directly to
 `r.Use()`. Route registration moves from `ServeMux.HandleFunc` to chi's
 declarative `r.Get`, `r.Post`, etc.
 
 Key changes:
 - `chi.NewRouter()` instead of `http.NewServeMux()`
 - `r.Use(middleware.Recover)` instead of manual chaining
 - Route groups: `r.Route("/api", func(r chi.Router) { ... })`
 - `r.Get("/healthz", ...)` instead of `mux.HandleFunc`
 - Domain handlers register on `chi.Router` instead of `*http.ServeMux`
 - Remove `var _ = db.NewPostgres` (line 69) and the `db` import (line 10)
 - Mount the identity domain (ISS-5) — construct `identity.NewHandler` and
   call its route registration on the chi router
 
 **New router.go structure:**
 ```go
 package router
 
 import (
     "net/http"
 
     "github.com/go-chi/chi/v5"
 
     "github.com/aarvethu/server/internal/domain/catalog"
     "github.com/aarvethu/server/internal/domain/identity"
     "github.com/aarvethu/server/internal/platform/config"
     "github.com/aarvethu/server/internal/platform/middleware"
     "github.com/jackc/pgx/v5/pgxpool"
     "github.com/valkey-io/valkey-go"
 )
 
 func New(cfg *config.Config, pool *pgxpool.Pool, vclient valkey.Client) http.Handler {
     r := chi.NewRouter()
 
     // Middleware chain (server-architecture.md §4):
     // Request → recover → logger → cors → ratelimit → csrf → auth → rls → handler
     r.Use(middleware.Recover)
     r.Use(middleware.Logger)
     r.Use(middleware.CORS(cfg.CORS))
     r.Use(middleware.RateLimit(vclient, 100, 200))
     r.Use(middleware.CSRF(vclient))
     r.Use(middleware.Auth(cfg.JWT))
     r.Use(middleware.RLS(pool))
     r.Use(middleware.SecurityHeaders)
     r.Use(middleware.RequestID)
     r.Use(middleware.BodyLimit(10 << 20))
 
     // Health check (goes through middleware but needs no auth/RLS — middleware
     // already passes through for unauthenticated requests)
     r.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
         w.Header().Set("Content-Type", "application/json")
         w.WriteHeader(http.StatusOK)
         _, _ = w.Write([]byte(`{"status":"ok"}`))
     })
 
     // API route group
     r.Route("/api", func(r chi.Router) {
         // Catalog domain — GET /api/colleges
         catalogRepo := catalog.NewRepository()
         catalogSvc := catalog.NewService(catalogRepo)
         catalogHandler := catalog.NewHandler(catalogSvc)
         catalogHandler.Routes(r)
 
         // Identity domain — POST /api/auth/{register,login,refresh,logout}, GET /api/auth/me
         identityRepo := identity.NewRepository()
         identitySvc := identity.NewService(identityRepo, cfg.JWT)
         identityHandler := identity.NewHandler(identitySvc, cfg.IsProduction())
         identityHandler.Routes(r)
     })
 
     return r
 }
 ```
 
 **Note on healthz:** the original code mounted `/healthz` outside the `/api/`
 strip-prefix mux, so it bypassed the API middleware. With chi, the middleware
 chain applies to all routes. This is fine — auth middleware passes through
 without a token (public routes), and RLS middleware acquires a connection but
 sets no RLS variables (no user context → no `SET LOCAL`). The healthz handler
 doesn't use `GetTx` so the transaction is committed empty. If this is a concern,
 healthz can be mounted before middleware in a future refactor. For now, it
 works correctly.
 
 **Verify:**
 ```bash
 cd server && go build ./cmd/server/
 ```
 
 **Commit:** `feat: migrate router to chi/v5 + mount identity domain (ISS-3, ISS-5)`
 
 ---
 
 ### Step 5: Migrate catalog handler to chi routes
 
 **File:** `server/internal/domain/catalog/handler.go`
 
 Replace the `Routes(mux *http.ServeMux)` method with `Routes(r chi.Router)`:
 
 ```go
 import (
     "net/http"
     "strconv"
 
     "github.com/go-chi/chi/v5"
     pmw "github.com/aarvethu/server/internal/platform/middleware"
     phttp "github.com/aarvethu/server/internal/platform/http"
 )
 
 // Routes registers catalog routes on the chi router.
 func (h *Handler) Routes(r chi.Router) {
     r.Get("/colleges", h.SearchColleges)
 }
 ```
 
 Remove the `handleColleges` method (lines 28–35) — chi's `r.Get` handles
 method routing. `r.Get` automatically returns 405 for non-GET requests.
 
 **Verify:**
 ```bash
 cd server && go build ./...
 ```
 
 **Commit:** `refactor: catalog handler routes via chi`
 
 ---
 
 ### Step 6: Migrate identity handler to chi routes
 
 **File:** `server/internal/domain/identity/handler.go`
 
 Replace the `Routes(mux *http.ServeMux)` + `handleAuth` dispatch with chi
 declarative routes:
 
 ```go
 import (
     "net/http"
 
     "github.com/go-chi/chi/v5"
     pmw "github.com/aarvethu/server/internal/platform/middleware"
     phttp "github.com/aarvethu/server/internal/platform/http"
     "github.com/jackc/pgx/v5"
 )
 
 // Routes registers identity routes on the chi router.
 func (h *Handler) Routes(r chi.Router) {
     r.Route("/auth", func(r chi.Router) {
         r.Post("/register", h.Register)
         r.Post("/login", h.Login)
         r.Post("/refresh", h.Refresh)
         r.Post("/logout", h.Logout)
         r.Get("/me", h.Me)
     })
 }
 ```
 
 Remove the `handleAuth` method (lines 167–182) — chi handles method routing.
 Remove the `Routes(mux *http.ServeMux)` method (lines 158–164).
 
 **Verify:**
 ```bash
 cd server && go build ./...
 ```
 
 **Commit:** `refactor: identity handler routes via chi`
 
 ---
 
 ### Step 7: Fix ISS-6 — RLS middleware rollback on error
 
 **File:** `server/internal/platform/middleware/rls.go`
 
 Replace the unconditional commit (lines 78–87) with status-aware commit/rollback
 using the existing `statusWriter` type from `logger.go`:
 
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
 
 **Verify:**
 ```bash
 cd server && go build ./...
 ```
 
 **Commit:** `fix: RLS middleware rollback on 4xx/5xx (ISS-6)`
 
 ---
 
 ### Step 8: Clean up — delete empty dirs and stray binaries (ISS-7, ISS-8)
 
 Delete 9 empty subdirectories:
 ```bash
 rmdir server/internal/domain/admissions/{handler,service,repository}
 rmdir server/internal/domain/engagement/{handler,service,repository}
 rmdir server/internal/domain/catalog/{handler,service,repository}
 ```
 
 Delete stray binaries (if rebuilt):
 ```bash
 rm -f server/server server/migrate
 ```
 
 **Verify:**
 ```bash
 cd server && go build ./...     # still compiles
 git status --short               # shows deletions
 ```
 
 **Commit:** `chore: remove empty dirs and stray binaries (ISS-7, ISS-8)`
 
 ---
 
 ### Step 9: Update docs — remove chi discrepancy note
 
 Since we're now using chi, the docs are already correct. But update
 `docs/REMEDIATION-PLAN.md` to mark ISS-3 as resolved via Option B.
 
 **Commit:** `docs: mark ISS-3 resolved (chi migration complete)`
 
 ---
 
 ## Verification gates
 
 ### Gate 1 — Compile (after Steps 1–3)
 ```bash
 cd server && go build ./...
 ```
 Expected: exit code 0, no output.
 
 ### Gate 2 — Build + runtime (after Steps 4–7)
 ```bash
 cd server && go build ./...
 cd server && go vet ./...
 ```
 Expected: both pass with no output.
 
 Runtime smoke test (requires Docker running):
 ```bash
 docker compose up -d && sleep 3
 cd server && go run ./cmd/migrate/
 cd server && go run ./cmd/server/ &
 sleep 2
 
 # Health check
 curl -sf http://localhost:8080/healthz
 # → {"status":"ok"}
 
 # Catalog (public read)
 curl -sf 'http://localhost:8080/api/colleges?limit=2' | head -c 200
 # → {"colleges":[...],"count":2}
 
 # Auth — wrong password should return 401, not 404
 curl -sf -X POST http://localhost:8080/api/auth/login \
   -H 'Content-Type: application/json' \
   -d '{"email":"student@demo.aarvethu.com","password":"wrong"}'
 # → {"error":"invalid email or password"} (401)
 
 # Auth — wrong method should return 405
 curl -sf -X DELETE http://localhost:8080/api/auth/login
 # → 405 Method Not Allowed
 
 kill %1
 ```
 
 ### Gate 3 — Full (after Step 8)
 ```bash
 cd server && go build ./...
 git log --oneline | head -12
 ```
 
 ---
 
 ## Files changed
 
 | File | Change | Step | Issue |
 |---|---|---|---|
 | `server/go.mod` | Add chi/v5 dependency | 1 | ISS-3 |
 | `server/internal/domain/identity/handler.go` | phttp alias + chi routes | 2, 6 | ISS-1, ISS-3 |
 | `server/cmd/rls_test/main.go` | pgx.TxOptions{} fix | 3 | ISS-2 |
 | `server/internal/router/router.go` | Full rewrite to chi | 4 | ISS-3, ISS-5 |
 | `server/internal/domain/catalog/handler.go` | chi Routes method | 5 | ISS-3 |
 | `server/internal/platform/middleware/rls.go` | statusWriter + rollback | 7 | ISS-6 |
 | 9 empty directories | Deleted | 8 | ISS-7 |
 | `server/server`, `server/migrate` | Deleted | 8 | ISS-8 |
 | `docs/REMEDIATION-PLAN.md` | Mark ISS-3 resolved | 9 | ISS-3 |
 
 No changes for ISS-4 (R2 stub — deferred to P7) or ISS-9 (tests — deferred to P8).
 
 ---
 
 ## Rollback
 
 If any step fails and can't be quickly fixed:
 ```bash
 git log --oneline        # find the last good commit
 git reset --hard <hash>  # roll back to it
 ```
 
 Each step is a separate commit, so we can roll back to any point.
 
 ---
 
 ## Commit sequence
 
 1. `feat: add chi/v5 dependency`
 2. `fix: alias platform/http as phttp in identity handler (ISS-1)`
 3. `fix: use pgx.TxOptions{} instead of nil in rls_test (ISS-2)`
 4. `feat: migrate router to chi/v5 + mount identity domain (ISS-3, ISS-5)`
 5. `refactor: catalog handler routes via chi`
 6. `refactor: identity handler routes via chi`
 7. `fix: RLS middleware rollback on 4xx/5xx (ISS-6)`
 8. `chore: remove empty dirs and stray binaries (ISS-7, ISS-8)`
 9. `docs: mark ISS-3 resolved (chi migration complete)`

(End of file - total 441 lines)
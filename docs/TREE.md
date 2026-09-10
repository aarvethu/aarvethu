# File Map

> **Last verified: 2026-09-01**

Complete map of every source file, config, migration, and script in the
repository. Each entry is verified to exist by direct read / `find`.

---

## Root

```
aarvethu-workspace/
├── AGENTS.md                      # Agent operating rules — phase, stack, fidelity, trust rules
├── docker-compose.yml             # PostgreSQL 16 + Valkey 8 for local dev
├── start-dev.sh                   # Orchestrates Docker + Go backend + Next.js frontend
├── doc/                           # Design docs (the mesh) — not this docs/ folder
├── docs/                          # This architecture documentation
├── reference/                      # Source of truth HTML prototype (do not modify)
├── client/                        # Next.js frontend
└── server/                        # Go backend
```

### doc/ (design documents)

```
doc/
├── ARCHITECTURE.md                # Requirements + behavior spec + trust rules + workflows
├── db-schema.md                   # Database design (38 tables, 6 schemas, RLS policies)
├── server-architecture.md         # Go backend structure (chi/v5 router)
├── client-architecture.md        # Next.js frontend structure
└── implementation-plan.md         # Execution plan (phases P0–P8)
```

> **Note:** `doc/` (design docs) and `docs/` (this architecture documentation)
> are separate directories. `doc/` is the original design mesh; `docs/` is the
> verified code-as-built documentation.

---

## client/ (Next.js frontend)

```
client/
├── .env                           # Client env: NEXT_PUBLIC_API_URL, APP_NAME, APP_ENV
├── .gitignore
├── next-env.d.ts                  # Next.js TypeScript declarations
├── next.config.js                 # App Router + API rewrite proxy to :8080
├── package.json                   # next 14.2, react 18.3, tanstack-query 5.59, jspdf 2.5, tailwind 3.4
├── package-lock.json              # npm lockfile
├── postcss.config.js              # PostCSS config (Tailwind + autoprefixer)
├── tailwind.config.ts             # v2-matching config, aarvethu palette, system-ui font
├── tsconfig.json                  # TS strict, @/* path alias → ./src/*
├── tsconfig.tsbuildinfo           # Incremental build cache
├── public/                        # Static assets
│   └── login-brand.png            # /login right-panel brand image (CSS background, dark overlay)
└── src/
    ├── app/
    │   ├── layout.tsx             # Root layout: QueryProvider + AppShell + children
    │   ├── page.tsx               # / landing — hero + popular colleges (useColleges)
    │   ├── search/
    │   │   └── page.tsx           # /search — filter bar + results grid (useColleges x2)
    │   ├── colleges/
    │   │   └── [id]/
    │   │       └── page.tsx       # /colleges/:id — read-only profile (useCollegeDetail)
    │   ├── about/page.tsx         # /about — static About page
    │   ├── login/page.tsx         # /login — password-only login page (bare shell, remember-me, demo autofill buttons, pending redirect)
    │   ├── terms/page.tsx         # /terms — GET /api/legal/terms
    │   ├── refund-policy/page.tsx # /refund-policy — GET /api/legal/refund_policy
    ├── components/
    │   ├── app-shell.tsx          # AppShell wrapper (renders TopBar + children)
    │   ├── top-bar.tsx            # Sticky header — logo, nav, notification bell, login
    │   ├── auth-modals.tsx        # RegisterModal (student registration, on /login)
    │   ├── college-card.tsx       # CollegeCardRow — search result card
    │   └── ui/
    │       ├── index.tsx          # Barrel: Card, Btn, Pill, Modal, Field, TInput, TSelect, DemoTag
    │       └── icons.tsx           # Inline SVG icon components (I.Search, I.Bell, ...)
    ├── features/                  # Domain-aligned feature folders (all currently empty)
    │   ├── admissions/            # (empty — planned P6)
    │   ├── auth/                   # (empty)
    │   ├── catalog/                # (empty)
    │   ├── engagement/             # (empty)
    │   ├── student/                # (empty)
    │   └── system/                 # (empty)
    ├── hooks/
    │   ├── use-colleges.ts         # useColleges(filters?) — GET /api/colleges
    │   ├── use-college-detail.ts   # useCollegeDetail(id) — GET /api/colleges/:id + DTO types
    │   └── use-legal-doc.ts        # useLegalDoc(type) — GET /api/legal/:type
    ├── lib/
    │   ├── api-client.ts          # api() fetch wrapper + ApiError + CSRF + silent refresh
    │   ├── auth-context.tsx       # AuthProvider + useAuth() (login/logout/me)
    │   ├── query-provider.tsx     # QueryClientProvider, staleTime 60s
    │   └── tokens.ts              # T (5 core colors) + C (derived colors)
    └── styles/
        └── globals.css            # Tailwind base/components/utilities + body + scrollbar
```

### Files by purpose

| File | Purpose | Key detail |
|---|---|---|
| `layout.tsx` | Root layout | QueryProvider + AuthProvider + AppShell |
| `page.tsx` | Landing page | Hero search box → /search, popular colleges carousel |
| `search/page.tsx` | Search page | Two useColleges calls: all (dropdowns) + filtered |
| `colleges/[id]/page.tsx` | College profile | 16 read-only tabs via useCollegeDetail (no mutations yet) |
| `about/page.tsx` | About page | Static, featureGroups verbatim |
| `terms` / `refund-policy` | Legal pages | Read-only via useLegalDoc |
| `app-shell.tsx` | Shell | TopBar + children |
| `top-bar.tsx` | Header | Logo, nav, bell, login/register |
| `auth-modals.tsx` | Auth modal | Register wired to real /auth/register, honors pending redirect |
| `auth-redirect.ts` | Redirect intent | sessionStorage pending-redirect store, same-origin sanitized |
| `college-card.tsx` | Search result card | Building icon, name, location, pills, rating, score, tuition |
| `ui/index.tsx` | UI barrel | Card, Btn, Pill, Modal, Field, TInput, TSelect, DemoTag |
| `ui/icons.tsx` | SVG icons | Inline SVG, 2px stroke |
| `use-colleges.ts` | Data hook | TanStack Query, queryKey includes filters |
| `use-college-detail.ts` | Data hook | Full college profile DTO + query |
| `use-legal-doc.ts` | Data hook | Legal doc by type |
| `api-client.ts` | Fetch wrapper | credentials: include, CSRF on mutations, 401 auto-refresh |
| `auth-context.tsx` | Auth state | useAuth() context provider |
| `query-provider.tsx` | Query client | staleTime 60s, refetchOnWindowFocus false |
| `tokens.ts` | Design tokens | T.midnight=#0A1F44, T.copper, T.jade, T.sand=#FFFFFF, T.charcoal |

---

## server/ (Go backend)

```
server/
├── .env                           # Server env: DB_DSN, DB_MAINT_DSN, JWT, Valkey, R2, DigiLocker, Razorpay
├── .gitignore
├── go.mod                          # module github.com/aarvethu/server, go 1.22
├── go.sum                          # Dependency checksums
├── cmd/
│   ├── server/
│   │   └── main.go                 # API server entry: config → pool → router → listen :8080
│   ├── migrate/
│   │   └── main.go                 # SQL migration + seed runner, --reset flag (migrate=app role, seed=superuser)
│   ├── cleanup/
│   │   └── main.go                 # Daily cleanup: expired sessions, old drafts, old notifications
│   └── rls_test/
│       └── main.go                 # Manual RLS test tool (compiles; connect via pool)
├── internal/
│   ├── router/
│   │   └── router.go               # chi/v5 router + middleware chain + 5 domain mounts
│   ├── platform/
│   │   ├── config/
│   │   │   ├── config.go           # Config struct + Load() + validate()
│   │   │   └── envfile.go          # Minimal .env parser
│   │   ├── db/
│   │   │   └── postgres.go         # NewPostgres (pgxpool) + NewValkey (valkey-go)
│   │   ├── http/
│   │   │   ├── response.go         # JSON(), NoContent(), Error(), ValidationError(), Decode()
│   │   │   └── errors.go           # APIError + WriteError() error mapping
│   │   └── middleware/
│   │       ├── auth.go             # JWT extraction + validation, context injection
│   │       ├── rls.go              # Per-request pgx.Tx + SET LOCAL app.* vars + commit/rollback
│   │       ├── csrf.go            # Double-submit token + IssueCSRFToken + CtxKey
│   │       ├── cors.go            # Origin allowlist, never wildcard
│   │       ├── ratelimit.go       # Valkey INCR per IP per minute
│   │       ├── logger.go          # statusWriter + slog request logging
│   │       ├── recover.go         # Panic → 500
│   │       ├── security_headers.go # HSTS, CSP, nosniff, DENY
│   │       ├── request_id.go      # X-Request-ID generation/propagation
│   │       └── body_limit.go      # 10MB MaxBytesReader
│   ├── domain/
│   │   ├── catalog/
│   │   │   ├── handler.go          # GET /colleges (search), GET /colleges/{id}
│   │   │   ├── service.go         # SearchColleges, GetCollege
│   │   │   ├── repository.go      # SQL: verified filter, dynamic WHERE, joins
│   │   │   └── model.go           # College, Course, Review structs
│   │   ├── identity/
│   │   │   ├── handler.go          # /auth register|login|refresh|logout|me
│   │   │   ├── service.go         # argon2id, JWT, sessions, audit (sets app.auth_email on login)
│   │   │   ├── repository.go      # SQL for platform.users + sessions + audit_log
│   │   │   ├── model.go           # User, Session structs
│   │   │   └── dto.go            # RegisterRequest, LoginRequest, AuthResponse
│   │   ├── admissions/
│   │   │   ├── handler.go          # /applications list/create + /draft + /{id}/timeline
│   │   │   ├── service.go         # Application lifecycle (partial — status machine P4)
│   │   │   ├── repository.go      # SQL for applications, drafts, timeline
│   │   │   └── model.go           # Application, Payment, RefundRequest structs
│   │   ├── engagement/
│   │   │   └── model.go           # Chat, Message, Notification structs (handler/service P7)
│   │   ├── student/
│   │   │   ├── handler.go          # /student/profile, personal/academic/preferences, saved, compare
│   │   │   ├── service.go         # profile upserts, saved/compare (max-5)
│   │   │   ├── repository.go      # SQL for student.* tables
│   │   │   └── model.go           # StudentProfile, PersonalInfo, AcademicInfo, PreferenceInfo
│   │   └── system/
│   │       ├── legal.go           # GET /legal/terms (handler)
│   │       ├── legal_repository.go# GetCurrentTermsDoc
│   │       └── model.go           # AuditEntry, TermsDoc structs
│   ├── integration/
│   │   ├── digilocker/
│   │   │   └── service.go          # Mock mode: simulated 10th/12th certificates (real API TODO P4)
│   │   ├── payment/
│   │   │   └── service.go          # Mock mode: 900ms delay, TXN-DEMO-XXXXXX (real API TODO P4)
│   │   └── r2/
│   │       └── service.go          # Real SigV4: Put + PresignGet (endpoint override for MinIO/R2)
│   └── admin/
│       └── (empty directory — P7)
├── migrations/
│   ├── 001_extensions.sql          # citext, pgcrypto
│   ├── 002_enums.sql              # enum types
│   ├── 003_schemas.sql            # 6 schemas
│   ├── 004_platform.sql           # platform.users, platform.sessions
│   ├── 005_catalog.sql            # catalog colleges, courses, fees, reviews, extensions
│   ├── 006_student.sql           # student profiles, personal, academic, preferences
│   ├── 007_admissions.sql        # applications, documents, timeline, payments, refunds
│   ├── 008_engagement.sql        # chats, messages, notifications, tickets, questions
│   ├── 009_system.sql            # audit_log, terms, reference data, app_config
│   ├── 010_indexes.sql           # indexes
│   ├── 011_rls_policies.sql      # RLS policies for all tables
│   ├── 012_triggers.sql          # triggers (min_tuition, updated_at, append-only, compare max-5)
│   ├── 013_rls_force.sql         # FORCE ROW LEVEL SECURITY on 34 data tables
│   └── 014_fix_bank_rls.sql      # bank_details INSERT policy fix
└── seed/
    └── seed.sql                   # Demo/sandbox data (mirrors reference seed())
```

### Files by purpose

| File | Purpose | Key detail |
|---|---|---|
| `cmd/server/main.go` | API server entry | config → pgxpool (aarvethu_app) → Valkey → router → graceful shutdown |
| `cmd/migrate/main.go` | Migration runner | Migrations as app role (own tables), seed as superuser (MaintDSN); --reset |
| `cmd/cleanup/main.go` | Cleanup job | Deletes expired sessions, >30d drafts, >90d read notifications |
| `cmd/rls_test/main.go` | RLS test tool | Compiles; manual RLS context verification |
| `router/router.go` | Router setup | chi/v5; mounts catalog, identity, system, student, admissions; full middleware |
| `config/config.go` | Config loading | DB_DSN + DB_MAINT_DSN, all env vars, dev vs prod validation |
| `middleware/rls.go` | RLS enforcement | Per-request tx, SET LOCAL vars, commit on 2xx/3xx, rollback on 4xx/5xx |
| `domain/catalog/*` | Catalog domain | GET /colleges (search), GET /colleges/{id} |
| `domain/identity/*` | Identity domain | Full auth, mounted, sets app.auth_email on login |
| `domain/student/*` | Student domain | Profile + saved/compare (max-5), mounted |
| `domain/admissions/*` | Admissions domain | Application create/draft/timeline, mounted (payments/refunds P4) |
| `domain/system/*` | System domain | Legal terms read |
| `integration/r2/service.go` | R2 storage | Real SigV4 Put + PresignGet, endpoint override |
| `integration/payment/service.go` | Payment | Mock only (TXN-DEMO-XXXXXX), real TODO P4 |
| `integration/digilocker/service.go` | DigiLocker | Mock only, real TODO P4 |

---

## docker/

```
docker/
└── postgres/
    └── init.sql                   # On first creation: citext + pgcrypto + aarvethu_app role
```

---

## docs/

```
docs/
├── README.md                      # This folder index, verified facts, known discrepancies
├── frontend/
│   └── ARCHITECTURE.md            # Frontend architecture with mermaid diagrams
├── backend/
│   └── ARCHITECTURE.md            # Backend architecture with mermaid diagrams
├── TREE.md                        # This file — complete file map
├── CONTRACTS.md                   # Cross-app API contracts
└── DEPLOYMENT.md                  # Deployment topology and dev setup
```

---

## Runtime / database notes (as-built, 2026-09-01)

- Docker runs `aarvethu-postgres` (postgres:16) + `aarvethu-valkey` (valkey:8). No local object store yet.
- Two DB roles: `aarvethu` (superuser, bootstrap/admin) and `aarvethu_app` (non-superuser runtime, owns all 38 tables).
- Server connects as `aarvethu_app`; RLS is FORCED on the 34 data tables so policies genuinely bind.
- `platform.users`/`sessions` are ENABLE-not-FORCE (auth trust boundary; owner-bypass keeps login/register working).
- Seed is applied by the migrate tool over a superuser connection (`DB_MAINT_DSN`).

*Last verified: 2026-09-01*

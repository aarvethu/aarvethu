# File Map

> **Last verified: 2026-09-21**

Complete map of every source file, config, migration, and script in the
repository. Each entry is verified to exist by direct read / `find` / `ls`.

The Consultant Platform additions are `src/app/guide/`, `src/app/guides/`,
`src/features/guide/`, `src/features/student/guides.tsx`,
`server/internal/domain/guide/`, and migrations `040`–`043` (guide role, CRM
schema, FORCE-RLS/security-definer boundary).

> **Note on doc layout (2026-09-16):** the old `doc/` directory was consolidated
> into `docs/`. All architecture documentation now lives in `docs/` (see the
> `docs/` section below and `docs/README.md`).

---

## Root

```
aarvethu-recovered/
├── AGENTS.md                      # Agent operating rules — fidelity, trust rules, role shells, mock surfaces
├── .gitignore
├── docker-compose.yml             # PostgreSQL 16 + Valkey 8 + MinIO for LOCAL dev only
├── render.yaml                    # Render IaC: Go API web service (Docker), region singapore (Valkey via Aiven)
├── start-dev.sh                   # Orchestrates Docker + Go backend + Next.js frontend
├── client/                        # Next.js frontend (Vercel root directory = client/web)
├── server/                        # Go backend
├── docs/                          # All architecture documentation (single source of truth)
└── reference/                     # Source-of-truth HTML prototype (aarvethu-app-v8.html — do not modify)
```

---

## docs/ (all architecture documentation)

```
docs/
├── README.md                      # Index — verified facts, known discrepancies, "how this doc stays correct"
├── client-web-architecture.md     # Next.js client — App Router, role shells, features layout, tokens, §6.1x deviations
├── server-architecture.md         # Go backend — chi domains, middleware chain, RLS model, /api/* catalog
├── db-schema.md                   # Database design — tables, schemas, RLS policies, SECURITY DEFINER functions
├── DEPLOYMENT.md                  # Local vs cloud topology, ports, env-var matrix, Neon migration/seed
└── TREE.md                        # This file — complete file map
```

---

## client/web/ (Next.js frontend)

```
client/web/
├── .env                           # Client env: NEXT_PUBLIC_API_URL, NEXT_PUBLIC_WS_URL, APP_NAME, APP_ENV
├── .gitignore
├── next-env.d.ts                  # Next.js TypeScript declarations
├── next.config.js                 # App Router + API rewrite proxy to :8080 + next/image remotePatterns (Unsplash/MinIO/R2)
├── package.json                   # next 14.2, react 18.3, tanstack-query 5.59, jspdf, tailwind 3.4
├── package-lock.json              # npm lockfile
├── postcss.config.js              # PostCSS config (Tailwind + autoprefixer)
├── tailwind.config.ts             # v2-matching config, aarvethu palette, system-ui font
├── tsconfig.json                  # TS strict, @/* path alias → ./src/*
├── tsconfig.tsbuildinfo           # Incremental build cache
├── scripts/                       # Build/utility scripts
├── public/
│   └── images/
│       ├── .gitkeep
│       ├── hero-campus.webp            # Landing hero band (navy-gradient fallback if missing)
│       ├── future-starts.webp          # Landing "Your Future Starts" promo card
│       ├── landingpage-confused.webp   # Landing Confusion band illustration 2045×769 (§6.1ao)
│       ├── dashboard-hero.webp         # Student dashboard hero band
│       ├── college-profile-hero.webp   # College portal profile hero (wide 2170×353)
│       ├── founding-career-01..05.webp # Founding 100+ campaign career imagery (§6.1m)
│       └── founding-learning-01..02.webp # Founding 100+ campaign learning imagery (§6.1m)
└── src/
    ├── assets/
    │   ├── logo.webp              # Top-left AARVETHU brand logo
    │   ├── logo_square.webp       # Square logo (footer / avatar contexts)
    │   └── login_image.webp       # /login right-panel brand image
    ├── app/                       # App Router — thin orchestrators, dispatch to features/
    │   ├── layout.tsx             # Root layout: QueryProvider + AuthProvider + RealtimeBridge + AppShell
    │   ├── not-found.tsx          # 404 — Lumina page (PageHero + orange home CTA) (§6.1ar)
    │   ├── page.tsx               # / landing — ISR server component (§6.1ah)
    │   ├── landing-view.tsx       # / landing client view (unchanged pixel markup, initialData)
    │   ├── about/page.tsx         # /about — assembled from components/marketing (§6.1ar)
    │   ├── terms/page.tsx         # /terms — GET /api/legal/terms
    │   ├── refund-policy/page.tsx # /refund-policy — GET /api/legal/refund_policy
    │   ├── guidelines/page.tsx    # /guidelines — admissions guidelines
    │   ├── login/page.tsx         # /login — single-surface: student OTP + partner email-check (§6.1p)
    │   ├── login/layout.tsx       # /login metadata (bare shell, §6.1ar)
    │   ├── search/page.tsx        # /search — thin orchestrator → features/student/search.tsx (§6.1f)
    │   ├── compare/page.tsx       # /compare — thin orchestrator → comparison builder (§6.1s)
    │   ├── cutoff-predictor/page.tsx # /cutoff-predictor — cutoff predictor (§6.1e)
    │   ├── saved-colleges/page.tsx   # /saved-colleges — student saved list
    │   ├── dashboard/page.tsx     # /dashboard — student console → features/student/dashboard.tsx (§6.1e)
    │   ├── applications/page.tsx  # /applications — student tracker → features/student/applications.tsx (§6.1i)
    │   ├── profile/page.tsx       # /profile — student profile → features/student/profile.tsx (§6.1h)
    │   ├── apply/page.tsx         # /apply — admission application flow (admissions feature)
    │   ├── colleges/[id]/page.tsx # /colleges/:id — public college profile (useCollegeDetail)
    │   ├── partner/page.tsx       # /partner — college-partner registration + benefits strip (§6.1ar)
    │   ├── partner/founding100/page.tsx # /partner/founding100 — Founding 100+ campaign (§6.1m)
    │   ├── partner/founding100/layout.tsx # Founding 100+ metadata (own canonical, §6.1ar)
    │   ├── college/dashboard/page.tsx   # /college/dashboard — college console → features/college (§6.1l)
    │   ├── college/onboarding/page.tsx  # /college/onboarding — college onboarding (same overview view)
    │   ├── admin/dashboard/page.tsx     # /admin/dashboard — admin console → features/admin
    │   └── support/dashboard/page.tsx   # /support/dashboard — support console → features/support
    ├── components/                # Shared / domain-agnostic components + UI primitives
    │   ├── app-shell.tsx          # AppShell — route+role dispatch → RoleShell or TopBar (§6.1a)
    │   ├── role-shell.tsx         # RoleShell — ONE themable shell for all 4 roles (§6.1a)
    │   ├── nav-config.ts          # Per-role shell configs (theme, nav, roleLabel, homePath) (§6.1a)
    │   ├── top-bar.tsx            # Sticky public header — logo, nav, notification bell, login
    │   ├── mobile-nav.tsx         # Mobile navigation drawer
    │   ├── mobile-tab-bar.tsx     # Bottom tab bar for student mobile (BOTTOM_NAV, §6.1o)
    │   ├── site-footer.tsx        # Public footer
    │   ├── notification-bell.tsx  # Real-time notification bell (realtime WS)
    │   ├── auth-modals.tsx        # RegisterModal (retained) + PartnerRegisterModal (wraps partner form)
    │   ├── partner-registration-form.tsx # Reusable 19-field college-partner form (T&C consent, §3.5)
    │   ├── need-login.tsx         # RoleGate — captures pending-redirect intent (§6.1)
    │   ├── college-card.tsx       # CollegeCardRow — search result card
    │   ├── college-photo-card.tsx # College photo card (hero/upload contexts, §6.1k)
    │   ├── marketing/             # Public page block library (§6.1ar)
    │   │   ├── page-hero.tsx      # PageHero — the ONE flat-canvas public header (§6.1ar)
    │   │   ├── section.tsx        # MarketingSection — PAGE_CONTAINER + shared section rhythm
    │   │   ├── feature-grid.tsx   # FeatureGrid — icon-chip content grid
    │   │   ├── stat-row.tsx       # StatRow — real platform counts via usePlatformStats()
    │   │   ├── cta-band.tsx       # CtaBand — 32px neutral closing band + one orange Btn
    │   │   └── trust-panel.tsx    # TrustPanel — structural-trust proof panel
    │   ├── legal-doc-page.tsx     # LegalDocPage — shared Terms/Refund layout (§6.1ar)
    │   ├── payment-modal.tsx      # Payment step modal (mock gateway)
    │   ├── filter-sheet.tsx       # Mobile search filter sheet (§6.1f/o)
    │   ├── ImageMarquee.tsx       # Landing hero image marquee (landing work)
    │   ├── how-it-works.tsx       # Landing 6-step journey band (vertical mobile / horizontal desktop), royal blue, framer-motion, 2-line type-h1 header (§6.1am, §6.1ax)
    │   ├── why-aarvethu.tsx       # Landing "Why AARVETHU?" four-card solid-royal-blue value grid (no hover/click), left icon tiles (§6.1aq, §6.1ax)
    │   ├── landing-confusion-band.tsx # Landing orange-tint reassurance band, full-bleed uncropped illustration (§6.1ao)
    │   ├── landing/               # Landing-only blocks
    │   │   └── hero-stat-band.tsx # Six-tile hero trust band: real aggregates + fixed claims (§6.1bo)
    │   └── ui/
    │       ├── index.tsx          # Barrel: Card, Btn, Pill, Modal, Field, TInput, TSelect, SelectMenu, SearchSelect, SectionHeader…
    │       ├── dual-range.tsx     # DualRange — accessible min/max slider (search Fee, §6.1f)
    │       ├── student-page-shell.tsx # LuminaPageShell + StudentPageShell alias (§6.1r)
    │       ├── student-card.tsx   # 32px borderless Lumina content-card primitives
    │       ├── student-feedback.tsx # Lumina badges, green-led progress, and loading skeleton
    │       ├── student-stats.tsx  # Green-led stat tiles/progress + SUBJECT_VISUALS
    │       ├── score-gauge.tsx    # AARVETHU Score shield/battery/gauge (§6.1aa/§6.1ac)
    │       ├── score-factors.tsx  # Always-visible score factors + horizontal preview (§6.1ac)
    │       └── icons.tsx          # Inline SVG icon components (I.Search, I.Bell, …)
    ├── features/                  # Domain/role-aligned feature folders (AGENTS.md §5, §6.4)
    │   ├── shared/
    │   │   ├── shared-panels.tsx  # TicketsPanel / ReviewModerationPanel (admin + support) (§6.3a)
    │   │   └── colleges-table.tsx # Shared admin/support college list
    │   ├── catalog/
    │   │   └── hooks.ts           # Public college hooks
    │   ├── admissions/
    │   │   └── hooks.ts           # useApplications, useDraft(s), application status machine
    │   ├── engagement/
    │   │   └── hooks.ts           # Chat/message/notification hooks
    │   ├── student/
    │   │   ├── hooks.ts           # useStudentProfile, useImportantDates…
    │   │   ├── dashboard.tsx      # Student console (§6.1e)
    │   │   ├── search.tsx         # Student search page (§6.1f)
    │   │   ├── search-filters.tsx # Search sidebar filters (§6.1f)
    │   │   ├── compare.tsx        # Comparison builder + §6.1g table (§6.1s)
    │   │   ├── compare-picker.tsx # Verified-college picker (§6.1s)
    │   │   ├── compare-tray.tsx   # Selection tray + mobile action bar (§6.1s)
    │   │   ├── profile.tsx        # Profile page (§6.1h)
    │   │   ├── applications.tsx   # Applications tracker (§6.1i)
    │   │   └── application-card.tsx # Application card (§6.1i)
    │   ├── college/
    │   │   ├── hooks.ts           # useUpdateProfile, useUploadCollegeImage, … (college portal)
    │   │   ├── college-area.tsx   # College console — unified profile + operational ?tab= sections (§6.1j-a)
     │   │   ├── profile/
     │   │   │   ├── profile-editor-page.tsx # Stacked read/edit public-profile composition
     │   │   │   ├── section-save.tsx # One save-per-card mechanism (§6.1ai)
     │   │   │   └── editable-images.tsx # Real logo/cover/gallery mutations
    │   │   └── tabs/              # Preserved editors: admission, analytics, applications, career, courses, food,
    │   │                          #   hostel, infrastructure, overview, placement, profile, profile-basic,
    │   │                          #   profile-sections, questions, reviews, seats, startup (§6.1j/k/l)
    │   ├── admin/
    │   │   ├── admin-area.tsx     # Admin console (§6.1a)
    │   │   ├── audit-log-panel.tsx, audit-detail-dialog.tsx # Audit console (§6.1aj)
    │   │   └── hooks.ts
    │   └── support/
    │       ├── support-area.tsx   # Support console (§6.1a)
    │       ├── college-management.tsx # Account CRUD + scoped editor
    │       └── hooks.ts
    ├── hooks/
    │   ├── use-colleges.ts        # useColleges(filters?) — GET /api/colleges
    │   ├── use-college-detail.ts  # useCollegeDetail(id) — GET /api/colleges/:id
    │   ├── use-platform-stats.ts  # usePlatformStats() — GET /api/colleges/stats
    │   ├── use-college-categories.ts # useCollegeCategories() — GET /api/colleges/categories
    │   ├── use-search-facets.ts   # useSearchFacets() — GET /api/colleges/facets (§6.1f)
    │   └── use-legal-doc.ts       # useLegalDoc(type) — GET /api/legal/:type
    ├── lib/
    │   ├── api-client.ts          # api() fetch wrapper + ApiError + CSRF + single-flight silent refresh
    │   ├── auth-context.tsx       # AuthProvider + useAuth() — login / loginWithOtp / register / checkEmailRegistered / logout
    │   ├── auth-redirect.ts       # Pending post-login redirect store (sessionStorage, sanitized) (§6.1)
    │   ├── query-provider.tsx     # QueryClientProvider, staleTime 60s
    │   ├── realtime.ts            # Singleton WS manager + realtimeHealthy() (server-architecture §5.6a)
    │   ├── realtime-bridge.tsx    # Maps WS events → QueryClient invalidations
    │   ├── campus-photo.ts        # Deterministic stock campus photo pool + campusPhoto(id) (§6.1c/e)
    │   ├── category-icons.tsx     # Institution-type category icons
    │   ├── india.ts               # INDIA_STATES, INDIA_STATES_AND_UTS, DISTRICTS_BY_STATE, ownership types
    │   ├── admissions-constants.ts# Admissions status/config constants
    │   ├── profile-completion.ts  # Profile completion scoring
    │   ├── pdf.ts                 # PDF generation (jspdf) — application / offer letters
    │   ├── toast-context.tsx      # useToast() notification provider
    │   ├── ui-context.tsx         # UI state provider
    │   ├── use-tab-param.ts       # useTabParam — console ?tab= state (§6.1a)
    │   ├── use-section-param.ts   # Unified college profile ?s= + ?edit= state (§6.1j-a)
    │   └── tokens.ts              # T (5 core colors) + C (derived colors) + SHELL_THEMES
    └── styles/
        └── globals.css            # Tailwind base/components/utilities + body + scrollbar + responsive utils
```

### Client — files by purpose

| File | Purpose | Key detail |
|---|---|---|
| `app/layout.tsx` | Root layout | QueryProvider + AuthProvider + RealtimeBridge + AppShell |
| `components/app-shell.tsx` | Shell dispatch | Route+role → RoleShell (consoles) or TopBar (public) (§6.1a) |
| `components/role-shell.tsx` | Role shell | ONE themable shell for all 4 roles (§6.1a) |
| `components/auth-modals.tsx` | Auth dialogs | RegisterModal + PartnerRegisterModal |
| `components/partner-registration-form.tsx` | Partner form | 19-field, T&C consent, single mutation path (§3.5) |
| `lib/auth-context.tsx` | Auth state | login / loginWithOtp / register / checkEmailRegistered / logout / refresh |
| `lib/api-client.ts` | Fetch wrapper | credentials: include, CSRF on mutations, single-flight 401 auto-refresh |
| `lib/use-tab-param.ts` | Tab state | `?tab=` deep links for console areas (§6.1a) |
| `lib/use-section-param.ts` | Profile section state | `?s=`/`?edit=` deep links (§6.1j-a) |
| `features/student/dashboard.tsx` | Student console | Hero + stats + applications/recommended/journey/important-dates (§6.1e) |
| `features/student/applications.tsx` | Student tracker | Tabs + search/sort + redesigned cards (§6.1i) |
| `features/college/college-area.tsx` | College console | Unified profile plus operational `?tab=` sections (§6.1j-a/k/l) |
| `features/college/tabs/sponsor.tsx` | Sponsorship console | Status + shared credits balance + click ledger (no student identity) + sandbox top-up + View invoices/Billing links (§6.1ae) |
| `features/college/tabs/billing.tsx` | Billing console | Credits ledger + invoices + earnings + payouts; one `GET /college/billing`; top-up issues an invoice (§6.1af) |
| `features/college/tabs/invoice-dialog.tsx` | Invoice document | Printable sandbox invoice (rate-labelled, tax ₹0.00, `lib/pdf.ts`) (§6.1af) |
| `features/college/student-details-dialog.tsx` | Applicant detail popup | Lazy `GET /college/applications/{id}/student` profile + full status pipeline; 3/4-up application & admission grids (§6.1af) |
| `features/admin/admin-area.tsx` / `features/support/support-area.tsx` | Consoles | Shared panels via features/shared (§6.3a) |
| `hooks/use-partners.ts` | Landing partner rails | Public `GET /api/partners`, 10-min staleTime (§6.1y) |
| `features/admin/partners-panel.tsx` | Admin partner manager | Add/edit/delete/↑↓ reorder + logo upload dialog (§6.1y) |
| `features/admin/partners-upload-dialog.tsx` | Partner logo upload | WEBP-only, `createImageBitmap` preview, XHR progress (§6.1y) |
| `hooks/use-landing-hero.ts` | Landing hero image | Public `GET /api/landing/hero`, 5-min staleTime (§6.1b) |
| `features/admin/landing-hero-panel.tsx` | Admin hero manager | Preview + upload/remove the DB-backed hero (§6.1b) |
| `features/admin/landing-hero-upload-dialog.tsx` | Hero upload | WEBP-only, ≤10 MB, no dimension gate, XHR progress (§6.1b) |

---

## server/ (Go backend)

```
server/
├── .env                           # Server env: DB_DSN, DB_MAINT_DSN, JWT, Valkey, R2, OTP_DEV_CODE, OTP_MOCK_ENABLED…
├── .gitignore
├── Dockerfile                     # Multi-stage Go 1.22 build for Render/Docker; ships /bin/server + /bin/migrate + migrations/ (manual migration, no deploy-time step)
├── go.mod                          # module github.com/aarvethu/server, go 1.22, chi/v5
├── go.sum                          # Dependency checksums
├── cmd/
│   ├── server/
│   │   └── main.go                 # API server entry: config → pool → valkey → router → listen :8080
│   ├── migrate/
│   │   ├── main.go                 # SQL migration + seed runner, --reset flag
│   │   └── rls_unforce.go          # Neon-safe seed: toggles RLS FORCE off around seeds, re-applies
│   ├── cleanup/
│   │   └── main.go                 # Daily cleanup: expired sessions, old drafts, old notifications
│   ├── diag/
│   │   └── main.go                 # Diagnostics tool
│   ├── dbfetch/
│   │   └── main.go                 # Read-only live schema/RLS sampling
│   └── rls_test/
│       └── main.go                 # Manual RLS test tool (connect via pool)
├── internal/
│   ├── router/
│   │   └── router.go               # chi/v5 router + middleware chain + all domain mounts + /healthz
│   ├── platform/
│   │   ├── config/
│   │   │   ├── config.go           # Config struct + Load() + validate()
│   │   │   └── envfile.go          # Minimal .env parser
│   │   ├── cache/
│   │   │   └── cache.go            # Valkey-backed Cache interface (Get/Set + TTL); nil = no-op
│   │   ├── db/
│   │   │   ├── postgres.go         # NewPostgres (pgxpool) + NewValkey (valkey-go)
│   │   │   └── schema.go           # VerifySchema/MissingSchemaObjects/RemediationHint: boot-time schema guard (relations/functions/enums/columns)
│   │   ├── http/
│   │   │   ├── response.go         # JSON(), NoContent(), Error(), ValidationError(), Decode()
│   │   │   └── errors.go           # APIError + WriteError() error mapping
│   │   ├── middleware/
│   │   │   ├── auth.go             # JWT extraction + validation, context injection
│   │   │   ├── rls.go              # Per-request pgx.Tx + SET LOCAL app.* vars + commit/rollback
│   │   │   ├── csrf.go             # Double-submit token + IssueCSRFToken + CtxKey
│   │   │   ├── csrf_test.go        # CSRF exempt-path tests
│   │   │   ├── cors.go             # Origin allowlist, never wildcard
│   │   │   ├── ratelimit.go        # Valkey fixed window per IP; catalog vs strict budgets; DECR+Retry-After on 429
│   │   │   ├── ratelimit_test.go   # clientIP port-strip, budget classification, Retry-After tests
│   │   │   ├── logger.go           # statusWriter + slog request logging
│   │   │   ├── recover.go          # Panic → 500
│   │   │   ├── security_headers.go # HSTS, CSP, nosniff, DENY
│   │   │   ├── request_id.go       # X-Request-ID generation/propagation
│   │   │   └── body_limit.go       # 10MB MaxBytesReader
│   │   └── realtime/
│   │       ├── realtime.go         # Valkey pub/sub publisher
│   │       ├── hub.go              # WebSocket hub (connection state)
│   │       ├── handler.go          # WS handshake + ticket auth
│   │       ├── authorizer.go       # RLS-aware chat authorizer
│   │       ├── bridge.go           # Server↔client event bridge
│   │       └── realtime_test.go    # Realtime tests
│   ├── domain/
│   │   ├── catalog/
│   │   │   ├── handler.go          # GET /colleges (search), GET /colleges/{id}, categories, stats, facets, cutoffs
│   │   │   ├── college_portal_handler.go   # College portal routes (own college)
│   │   │   ├── college_portal_service.go   # Portal service (profile/media/sections)
│   │   │   ├── college_portal_repository.go# Portal SQL
│   │   │   ├── cutoff_repository.go        # College-published admission text (migration 027)
│   │   │   ├── service.go          # SearchColleges, GetCollege, facets…
│   │   │   ├── repository.go       # SQL: verified filter, dynamic WHERE, joins
│   │   │   └── model.go            # College, Course, Review structs
│   │   ├── identity/
│   │   │   ├── handler.go          # /auth register | login | email/check | otp/* | refresh | logout | me
│   │   │   ├── service.go          # argon2id, JWT, sessions, audit, CheckEmailRegistered
│   │   │   ├── repository.go       # SQL for platform.users + sessions + audit_log
│   │   │   ├── model.go            # User, Session structs
│   │   │   └── dto.go              # RegisterRequest, LoginRequest, OTP*, EmailCheck*, AuthResponse
│   │   ├── admissions/
│   │   │   ├── handler.go          # /applications list/create/draft/timeline
│   │   │   ├── lifecycle_service.go# Application lifecycle
│   │   │   ├── status_service.go   # M2 status machine
│   │   │   ├── payment_service.go  # Payment step (mock gateway)
│   │   │   ├── service.go          # Application logic
│   │   │   ├── repository.go       # SQL for applications, drafts, timeline
│   │   │   └── model.go            # Application, Payment, RefundRequest structs
│   │   ├── engagement/
│   │   │   ├── handler.go          # Chat/message/notification/tickets routes
│   │   │   ├── service.go
│   │   │   ├── repository.go
│   │   │   └── model.go            # Chat, Message, Notification, Ticket structs
│   │   ├── student/
│   │   │   ├── handler.go          # /student/profile, personal/academic/preferences, saved, compare
│   │   │   ├── service.go          # profile upserts, saved/compare (max-5)
│   │   │   ├── repository.go       # SQL for student.* tables
│   │   │   └── model.go            # StudentProfile, PersonalInfo, AcademicInfo, PreferenceInfo
│   │   ├── system/
│   │   │   ├── legal.go            # GET /legal/terms (handler)
│   │   │   ├── legal_repository.go # GetCurrentTermsDoc
│   │   │   └── model.go            # AuditEntry, TermsDoc structs
│   │   ├── sponsor/
│   │   │   ├── handler.go          # GET /college/sponsor + POST /college/sponsor/topup
│   │   │   ├── service.go          # mock-gateway top-up + click billing + invoice hook
│   │   │   ├── repository.go       # click ledger + wallet SQL
│   │   │   └── model.go            # SponsorSummary, Click, TopUp DTOs
│   │   ├── billing/
│   │   │   ├── handler.go          # GET /college/billing
│   │   │   ├── service.go          # summary + RecordCreditsPurchase (same tx as grant)
│   │   │   ├── repository.go       # wallet ledger, invoices, earnings, payouts SQL
│   │   │   └── model.go            # Summary, LedgerEntry, Invoice, Earnings, Payout DTOs
│   │   └── partners/
│   │       ├── handler.go          # GET /partners (public) + /admin/partners mutations
│   │       ├── service.go          # validation + R2 logo pipeline + audit
│   │       ├── repository.go       # system.landing_partners SQL
│   │       ├── model.go            # Partner struct + request DTOs
│   │       ├── webp.go             # pure-stdlib WEBP dimension parser (VP8/VP8L/VP8X)
│   │       └── webp_test.go / service_test.go  # parser + validation tests
│   ├── admin/
│   │   ├── console.go              # Admin console queries
│   │   ├── handler.go              # Admin routes
│   │   ├── service.go
│   │   └── repository.go
│   ├── support/
│   │   ├── handler.go              # Support routes
│   │   └── repository.go
│   └── integration/
│       ├── payment/
│       │   └── service.go          # Mock-only: 900ms delay, MOCK_TXN (Razorpay disabled, AGENTS.md §3.2)
│       └── r2/
│           └── service.go          # Real SigV4: Put + PresignGet (endpoint override for MinIO/R2)
├── migrations/                     # SQL migrations (001–057, no 024)
│   ├── 001–014                     # Foundation: extensions, enums, schemas, core tables, RLS, triggers
│   ├── 015–016                     # RLS fixes + write policies
│   ├── 017–023                     # SECURITY DEFINER functions (seat, student profile, college, views, metrics)
│   ├── 025–026                     # Platform weekly stats + drop stats
│   ├── 027–028                     # Public college cutoffs + landing stats (SECURITY DEFINER)
│   ├── 029–030                     # Important dates + search facets
│   ├── 031–032                     # College profile content + media (image_url)
│   ├── 033–048                     # OTP identity, SEO slugs, guide role + CRM, escrow/reviews, colleges.created_at
│   ├── 049_landing_partners.sql    # Landing partner rails (DB-backed, admin-managed)
│   ├── 050–057                     # Guidance lead enums/marketplace, score engine, earnings, contact reveals, sponsorship
│   ├── 058_college_applicant_profile.sql  # fn_college_applicant_profile (college review popup)
│   └── 059_college_invoices.sql   # college_invoices + invoice seq + sponsor_config rate
└── seed/
    └── seed.sql                   # Demo/sandbox data (mirrors reference seed())
```

### Server — files by purpose

| File | Purpose | Key detail |
|---|---|---|
| `cmd/server/main.go` | API server entry | config → pgxpool (aarvethu_app) → Valkey → router → graceful shutdown |
| `cmd/migrate/main.go` | Migration runner | Migrations as app role, seed as superuser (MaintDSN); --reset; --verify/--plan/--dsn-env/--confirm-host; --apply-pending |
| `cmd/cleanup/main.go` | Cleanup job | Expired sessions, >30d drafts, >90d read notifications |
| `cmd/dbfetch/main.go` | DB context utility | Read-only live columns, constraints, policies, and college-account samples |
| `router/router.go` | Router setup | chi/v5; mounts realtime, catalog, college-portal, identity, system, partners, student, admissions, engagement, admin, support |
| `middleware/rls.go` | RLS enforcement | Per-request tx, SET LOCAL vars, commit on 2xx/3xx, rollback on 4xx/5xx |
| `middleware/csrf.go` | CSRF | Double-submit token; exempts login/register/email/check/otp/refresh/logout |
| `middleware/ratelimit.go` | Rate limiting | Fixed window per IP; catalog reads vs strict budgets; 429 rolls back quota + Retry-After |
| `platform/cache/cache.go` | Valkey cache | Read-through Get/Set + TTL for hot public aggregates; nil = no-op |
| `domain/identity/*` | Identity domain | Full auth incl. `/auth/email/check` + mobile+OTP dev-mock login |
| `domain/catalog/*` | Catalog domain | GET /colleges (search/facets/categories/stats/cutoffs), GET /colleges/{id} |
| `domain/admissions/*` | Admissions domain | Application lifecycle, payment (mock) |
| `domain/student/*` | Student domain | Profile + saved/compare (max-5) |
| `domain/system/*` | System domain | Legal terms read |
| `domain/partners/*` | Partners domain | Public landing rails + Super-Admin CRUD + WEBP logo upload |
| `domain/sponsor/*` | Sponsor domain | Sponsored placement console + per-click billing (056–057, §5.14) |
| `domain/billing/*` | Billing domain | Credits ledger + purchase invoices + earnings/payouts; invoice writer for the top-up (059, §5.16) |
| `integration/r2/service.go` | R2 storage | Real SigV4 Put + PresignGet, endpoint override |
| `integration/payment/service.go` | Payment | Mock-only (MOCK_TXN), Razorpay disabled — AGENTS.md §3.2 |

---

## reference/

```
reference/
└── aarvethu-app-v8.html           # Source-of-truth HTML prototype (do not modify)
```

---

## Runtime / database notes (as-built, 2026-09-16)

- Docker runs `aarvethu-postgres` (postgres:16) + `aarvethu-valkey` (valkey:8). MinIO serves presigned building images in local dev.
- Two DB roles: `aarvethu` (superuser, bootstrap/admin) and `aarvethu_app` (non-superuser runtime, owns the tables).
- Server connects as `aarvethu_app`; RLS is FORCED on the data tables so policies genuinely bind.
- `platform.users`/`sessions` are ENABLE-not-FORCE (auth trust boundary; owner-bypass keeps login/register working).
- Seed is applied by the migrate tool over a superuser connection (`DB_MAINT_DSN`), with RLS `FORCE` toggled off around each seed (Neon has no `BYPASSRLS`).

*Last verified: 2026-09-16*

---

## Incident pipeline (added 2026-09-30)

```
server/internal/platform/observability/logging.go   # JSON slog setup (service/env/release/level)
server/internal/platform/incident/                  # model, fingerprint, sanitize, store, recorder
server/internal/domain/incidents/                   # repository, service, public report handler
server/internal/admin/incidents.go                  # /admin/incidents console endpoints
server/internal/platform/db/incident_partitions.go  # boot partition-health warning
server/cmd/cleanup/incident_archive.go              # R2 archive + partition prune
server/migrations/068_incident_log.sql              # partitioned incident table + functions
client/web/src/lib/incident.ts                      # browser reporter (deduped, keepalive)
client/web/src/lib/incident-bridge.tsx              # window onerror/unhandledrejection
client/web/src/app/error.tsx, global-error.tsx      # error boundaries
client/web/src/components/ui/friendly-error.tsx     # shared failure panel
client/web/src/features/admin/incidents-panel.tsx   # admin console tab
client/web/src/features/admin/incident-trend-chart.tsx, incident-detail-dialog.tsx
```

## Audit-log retention (added 2026-10-01)

```
server/internal/platform/db/audit_retention.go       # midnight-IST scheduler + pure NextPruneRun
server/internal/platform/db/audit_retention_test.go  # timezone/rollover unit tests
server/migrations/071_audit_log_retention.sql        # guard trigger + GUC policy + SECURITY DEFINER prune
client/web/src/features/admin/audit-log-panel.tsx    # admin console tab (filter + feed)
client/web/src/features/admin/audit-detail-dialog.tsx # full stored record dialog
```

```
server/migrations/072_landing_hero_image.sql           # system.landing_assets (hero slot, RLS)
```

## Mobile native capability bridge (added 2026-10-02)

```
client/mobile/src/native/specs/Native{SecureStore,Integrity,Notifications,Location,Permissions,Network,Device}.ts  # codegen contracts
client/mobile/src/native/capability.ts               # capability flag + module resolution, mock fallback
client/mobile/src/native/{notifications,location,permissions,network,device}.ts  # logic-free facades
client/mobile/scripts/configure.js                    # writes transport + capability flag matrix
client/mobile/scripts/bundle-budget.js                # Release JS bundle size report/enforcement
client/mobile/android/app/src/main/java/com/aarvethu/student/AarvethuCapabilitiesPackage.kt
client/mobile/android/app/src/main/java/com/aarvethu/student/{Notifications,Location,Permissions,Network,Device}Module.kt
client/mobile/ios/AarvethuMobile/{SecureStore,DeviceIntegrity,Notifications,Location,Permissions,Network,Device}.swift
client/mobile/ios/AarvethuMobile/AarvethuNativeModules.m        # RCT_EXTERN_MODULE shim for the Swift modules
client/mobile/ios/AarvethuMobile/AarvethuMobile-Bridging-Header.h
client/mobile/ios/AarvethuMobile/AarvethuMobile.entitlements    # App Attest environment

client/mobile/android/app/src/debug/res/xml/network_security_config.xml  # debug-only cleartext to Metro (release keeps src/main deny-all/pin)
.github/workflows/mobile-ci.yml                       # android-debug (assembleDebug→debug APK) + android (assembleRelease→release APK) + iOS
```

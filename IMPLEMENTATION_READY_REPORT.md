# IMPLEMENTATION_READY_REPORT — Mock-to-Prod Readiness Audit

Date: 2026-12-27 · Branch `main` @ `62816d1` ("Update README.md"). The earlier self-hosted CI setup was later removed
by request (`docker-compose.test.yml`, `.github/workflows/ci.yml`, Makefile CI targets); `AGENTS.md` is back to its
original content plus only the Mock-to-Prod Harness Rules section appended below.

> Honest execution note: this session ran on a phone (no shell). All discovery was done by deterministic source
> inspection with the file/search/git tools. The Node extractors and the Playwright sweep are written and committed
> to `scripts/audit/`, but were **NOT EXECUTED** here; `go run ./cmd/migrate --verify`, `psql` checks, `tsc`,
> `next build` and the screenshot sweep are marked **NOT_RUN** wherever they appear. No DB writes, no migrations,
> no `.env` edits, no app business logic modified.

## 1. Verified counts vs prior audit drift

| Metric | Baseline | Verified at HEAD | Drift / note |
|---|---|---|---|
| `page.tsx` routes | 39 (32 site, 7 portals), 38 in-scope | **39** (32 `(site)` + 7 `(portals)`) | Confirmed. `/college` is coming-soon and excluded from scope. |
| Portal tabs | 83 (17/11/35/20) | **83** (`portal-student` 17, `portal-guide` 11, `portal-admin` 35, `portal-support` 20) | Confirmed from `SECTIONS` maps in `screens/portal-*.tsx`. |
| Handler attributes | 792 (458/7/327) | **744 total matches** of `onClick=|onSubmit=|onChange=` in 93 files | **DRIFT** (measurement/commit difference; exact breakdown done by `scan-wiring.mjs`). |
| `tx()` call sites / literals | 121 sites / 103 literals | **129 `tx(` lines in 20 files; 197 distinct action names** (incl. ternary/template/helper literals) | **DRIFT**; ledger covers all 197. |
| `services/index.ts` exports | "12 direct exports (11 `pending()` throwing NOT_SUPPORTED)" | **2 re-export-all + 4 named/symbol exports** (`CATEGORIES`, `PAGE_KEYS`, `ApiError`, `dataSource`) | **DRIFT**: `services/http/http-store.ts` and `role-slices.ts` do not exist at HEAD; the baseline's HTTP seam was removed. Local store `aarvethu-prototype-v4` + `data/seed` power `/student`, `/guide`, `/support`, `/admin`, `/apply` portals. |
| Native `<select>` | 0 | **0 real `<select>` elements**; 33 matches are comments/strings (`"Replaces every native <select>"`) + `TSelect` docs | Confirmed (scan-wiring counts `<select\b`, so expect comment false positives). |
| `NEXT_PUBLIC_DATA_SOURCE` | defaults `"local"` | **Confirmed** `services/config.ts:3` (`=== "http" ? "http" : "local"`); no `.env` exists in checkout | Confirmed. |
| `NEXT_PUBLIC_OTP_MOCK_ENABLED` | default `true` | **Confirmed** `lib/otp-mock.ts:9-10` (`?? 'true'`), `dev-mode.ts:14-23` | Confirmed. |
| QA allowlist | 5 emails + OTP in client bundle | **Confirmed** `lib/otp/qa-accounts.ts:9-19`, referenced by `login/page.tsx:412-443` | Confirmed. |
| `assembleDb` / `role-slices` swallows | blank for non-student/guide, `.catch(() => empty)` | **Not present at HEAD** — zero `.catch(() => empty)` (12 empty catches total, all benign) | **DRIFT**; the 55-empty-admin sections problem belongs to the removed layer. Remaining issue: prototypes read local seed, shipped HTTP admin has its own hooks. |
| Migrations max prefix | 139–154+ | **152 max** (`139,140,142,144–152` present; **153/154 absent**) | **DRIFT**: `154_v4_districts_cities_backfill.sql` is not in repo. |
| Payload `gateway_refunds` | CHECK `>= 0` | **Confirmed** `migrations/151:90` `CHECK (amount_paise >= 0)` | Confirmed; tighten to `>= 1` in Wave 1. |
| Wave6 ignored Exec errors | lines 382,441,509,572,822 | **Confirmed at 382, 439, 441, 508, 509, 571, 572** (`_, _ = tx.Exec`) | Line numbers shifted; same bug. |
| Middleware suspended check | absent | **Confirmed** zero `suspended` matches in `server/internal/platform/middleware` | Confirmed. |
| `/ready` endpoint | missing | **Only `/healthz`** at `router.go:124-135` | Confirmed. |
| Next.js headers | no CSP/HSTS/XFO; no X-Robots for /student,/guide,/prototype-map | **Confirmed** `next.config.mjs:44-62` (no CSP/HSTS/XFO; headers list lacks `/student`, `/guide`, `/prototype-map`) | Confirmed. |
| Leaf metadata | 27/32 (site) lack own metadata | **Confirmed**: only `page.tsx` (home), `colleges/page.tsx`, `colleges/[id]/page.tsx`, `partner/career`, `partner/learning` define metadata/generateMetadata → 5 of 32 have it, 27 lack | Confirmed. |
| `sitemap.ts` | missing | **Absent** in `client/web/src/app` | Confirmed. |
| Content extractor output | n/a | scripts written; content-inventory JSON **NOT GENERATED** here (no node_modules/typescript on device) | Script resolves `client/web/node_modules/typescript` and exits with instructions if missing. |
| SQL-seed/table audit | n/a | scripts written; inventory **NOT GENERATED** here | Script read-only; counts tables seeded-no-UI dynamically. |
| DB readiness (`--verify`, psql) | 106 missing objects, 139/140/142/144–151 hint | **NOT_RUN** (no shell/DB session) | Baseline preserved as hint list; all DB rows marked `BLOCKED`/`NOT_RUN` honestly in `db-readiness.json`. |
| Screenshot sweep | required | **NOT_RUN** (no dev server/Playwright) | Manifest prepared; script ready. |

## 2. Human Review Queue (non-STATIC_UI only) — approve/reject in ~10 minutes

Every row lives in `audit-out/content-ledger.json` with `human_approved: null`. Reply with `approve C-GR-001, C-SR-…`
or rejections; nothing moves until then.

### 2.1 GLOBAL_RULE
| ID | Rule | Current source | Target store | Owner | Priority |
|---|---|---|---|---|---|
| C-GR-001 | ₹15 platform fee (`1500` paise) | `domain/rules.ts:4`, seed:169 | `platform_configs:fee_schedule` | SUPER_ADMIN | P0 |
| C-GR-002 | Flat 60% application-fee refund | `rules.ts:5,18-22` | `platform_configs:refund_policy` | SUPER_ADMIN | P0 |
| C-GR-003 | 30-day refund expiry floor | `rules.ts:6,23` | `platform_configs:refund_policy` | SUPER_ADMIN | P0 |
| C-GR-004 | 500-credit grants (guide/college) | `rules.ts:7,132-135` | `platform_configs:credit_rules` | SUPER_ADMIN | P1 |
| C-GR-005 | 500-credit external-admission reservation | `rules.ts:8`; `student2.tsx:28`; `claims.tsx:31` | `platform_configs:external_admission` | SUPER_ADMIN | P0 |
| C-GR-006 | Proof policy: ≤5 MB, pdf/jpg/png, 3-year retention | `rules.ts:9-11,31-35` | `platform_configs:document_policy` | SUPER_ADMIN | P1 |
| C-GR-007 | Claim clock Day 3/6 reminders, Day 7 auto-reject | `rules.ts:36-40` | `platform_configs:external_admission` | SUPER_ADMIN | P0 |
| C-GR-008 | Sponsored click 1 credit/day/student/college, zero pauses | `rules.ts:41-46` | `platform_configs:sponsor` | SUPER_ADMIN | P1 |
| C-GR-009 | Trust weights 40/25/20/15 = 100 | seed:147; `admin2.tsx:76-84` | `system.app_config` (trust_rules) | SUPER_ADMIN | P0 |
| C-GR-010 | Pricing master (50/120/250 credits; 50000/100 paise) | seed:148-152 | `platform_configs:pricing_master` | SUPER_ADMIN | P0 |
| C-GR-011 | Fee schedule v2 (1500/60/30/75000/1000000) | seed:167-170; `admin2.tsx:64-72` | `fee_schedules` | SUPER_ADMIN | P0 |
| C-GR-012 | SLA policy 24/72/120/12 h + remedy text | seed:156; `desk.tsx:66-68` | `system.app_config` | SUPER_ADMIN | P1 |
| C-GR-013 | Module flags (10 on; career_hub/learning_hub/student_benefits/learning_catalogue off) | seed:155; `migrations/140:35-49` | `system.module_releases` | SUPER_ADMIN | P0 |
| C-GR-014 | Company profile (name, CIN, address, email, phone, grievance officer) | seed:157; `admin1.tsx:127-131` | `platform_configs:company_profile` | SUPER_ADMIN | P1 |
| C-GR-015 | Fee bounds ₹1–₹750 app / ₹1–₹10,000 admission | `ops/colleges.tsx:44,55`; seed:165 | `system.profile_fields` | SUPER_ADMIN | P1 |
| C-GR-016 | Growth levels 0/60/80/95 + metrics 40/30/15/15 | seed:153-154 | `system.growth_levels/metrics` | SUPER_ADMIN | P1 |
| C-GR-017 | Mapping guardrails (MAX_PENDING 3, languages, connection cards, buckets, proof) | `services/local/mapping-actions.ts:5-14,49-100` | `platform_configs:guide_mapping` | SUPER_ADMIN | P1 |

### 2.2 STRUCTURED_COLLECTION (gaps highlighted)
| ID | Collection | Gap type | Current source | Target | Priority |
|---|---|---|---|---|---|
| C-SC-001 | Important dates (TNEA 2026) | **DB_SEEDED_NO_API** | `migrations/029` (public SELECT only) + hardcoded `DATES` `student1.tsx:39` | `system.important_dates` + admin CRUD | P0 |
| C-SC-002 | Government schemes (6) | **LOCAL_SEED_ONLY** | `student2.tsx:93` | `new_table:content_scholarship_schemes` | P0 |
| C-SC-003 | Safety guidelines (5) | **LOCAL_SEED_ONLY** + divergent `/guidelines` | `student2.tsx:95`; `(site)/guidelines/page.tsx` | `content_blocks` | P1 |
| C-SC-004 | NILA Q&A KB | **PORTAL_DIVERGENT_FROM_PUBLIC** | local `db.kb` `student2.tsx:79-92` vs live `/nila` `features/student/nila.tsx` | `engagement.nila_kb` + admin editor | P0 |
| C-SC-005 | Site/legal pages (15 keys) | LOCAL_SEED_ONLY in portal; DB API exists | seed:28-44,171; `desk2.tsx:110-130` | `site_pages` | P0 |
| C-SC-006 | Landing partners + hero | **DB_SEEDED_NO_API** (admin panel exists shipped) | `migrations/049/072`; seed:184 | `system.landing_partners/assets` | P1 |
| C-SC-007 | Categories/courses/profile schema | **DB_SEEDED_NO_API** (shipped admin panels exist) | `migrations/074/086/064`; seed | `catalog.*`, `system.profile_*` | P1 |
| C-SC-008 | Benefits, career/learning hub items, certificates | LOCAL_SEED_ONLY | seed:179-193 | migrations 149/150 tables + admin | P2 |
| C-SC-009 | Ticket macros, grievance categories, reason lists | **DB_API_NO_ADMIN_UI** | `ops/desk.tsx:13,32`; `student2.tsx:58` | `platform_configs:taxonomies` | P2 |
| C-SC-010 | Module releases | **DB_SEEDED_NO_API** | `migrations/140:35-49` | `system.module_releases` | P0 |

### 2.3 EDITORIAL_BLOCK
| ID | Block | Current source | Target | Priority |
|---|---|---|---|---|
| C-ED-001 | `/student/passport` + `/student/student-id` templates ("Valid until 31 May 2027", 7 completion items) | `student1.tsx:128-143` | `content_blocks` | P1 |
| C-ED-002 | Portal gated empty-states ("Reviewer: switch this module on…") | `student2.tsx:31,92-95` | `content_blocks` | P2 |
| C-ED-003 | `/about`, `/how-it-works`, `/contact`, `/faqs` full pages | page components | `content_blocks` (en/ta) | P1 |
| C-ED-004 | Legal DOC_META + sidebar help card + "Sandbox" fee copy | `legal-doc-page.tsx:1-248`; `fees/page.tsx:4-7` | `system.legal_documents` + `content_blocks` | P1 |
| C-ED-005 | Home hero/how-it-works/why-aarvethu copy | `landing-view.tsx`; `components/how-it-works.tsx`; `why-aarvethu.tsx` | `content_blocks:home` | P1 |
| C-ED-006 | NILA intro + emergency helpline copy (112 / 1800-180-5522) | `features/student/nila.tsx:130-140,197-215` | `content_blocks:nila` | P1 |
| C-ED-007 | Prototype PublicShell nav/footer labels | `screens/public.tsx:26-27,28-41` | `platform_configs:nav_footer` | P2 |
| C-ED-008 | Dev/QA login/sandbox copy (prod leak) | `login/page.tsx:409-470`; `verify-mobile/page.tsx:124-128` | remove in Wave 0 | P0 |
| C-ED-009 | Status/label vocabulary + ERR[] messages | `domain/labels.ts:1-71` | keep code (i18n only) | P2 |
| C-ED-010 | Prototype PAGE_BODY editorial prose (15 pages) | `data/seed/index.ts:28-44` | `site_pages` | P1 |

Note on the `/fees` copy: exact code value is **₹15 = 1500 paise** (`rules.ts:4`, seed fee v2); the `fees` page renders DB `fee_schedule` via `LegalDocPage`. The comment in `fees/page.tsx:7` still describes a sandbox gateway — verify the DB-published legal doc text before launch (DB check NOT_RUN).

## 3. DB, Env & Security Readiness Snapshot

- **Migrations**: 152 files at HEAD; baseline's `153`/`154_v4_districts_cities_backfill.sql` absent. `go run ./cmd/migrate --verify` **NOT_RUN**; missing-object count and pending list (139,140,142,144–151 hints) are unverified until run on a machine with `server/.env`.
- **District/city backfill**: unmatched NULL counts/top-10 strings **BLOCKED_PENDING_MIGRATION** (table untouched from this session; no DDL/SELECT run).
- **`fee_schedules` v2**: code truth `platformFee 1500, refundPct 60, expiryDays 30, appFeeMax 75000, admissionFeeMax 1000000` (`rules.ts:4-6`, seed:167-170). DB row **not verified** (`BLOCKED_UNVERIFIED_DB`).
- **`module_releases`**: source-confirmed seed (140:35-49) — 10 enabled true, `learning_hub`, `career_hub`, `student_benefits`, `learning_catalogue` false. DB row not queried.
- **`gateway_refunds`**: `CHECK (amount_paise >= 0)` confirmed at `151:90`; tighten to `>= 1` in a forward migration. `gateway_orders` amount `% 100 = 0` not re-verified by SELECT.
- **Trust weights**: only code truth known (40/25/20/15 = 100); DB not queried.
- **Colleges coverage** (state/district/listing_type/status): **NOT_RUN**.
- **Env checklist**: no `.env` / `.env.local` files exist in this checkout (project listing), so every required var is `MISSING`: `NEXT_PUBLIC_DATA_SOURCE` (code default `local`), `NEXT_PUBLIC_OTP_MOCK_ENABLED` (code default `true`), `QA_TEST_ACCOUNTS_ENABLED`, `RAZORPAY_MODE` (prod requires test/live), `CORS_ORIGINS`, `BANK_ENCRYPTION_KEY`, `R2_*`, `SMTP_*`, `OTP_STORE_BACKEND`, `VALKEY_*`, `API_INTERNAL_URL`, `NEXT_PUBLIC_API_URL`, Google ids, Firebase ids. No secret values were read or printed.
- **Prod leaks confirmed in code/screenshots-free audit**: ProtoBar + Reviewer controls on every portal (`providers.tsx:4,18`, `kit/shell.tsx:31-47`), `/prototype-map` + footer link (`screens/public.tsx:27`), demo sign-in buttons gated on `dataSource === 'local'` (`login/page.tsx:448-470`), Reviewer payment/gateway simulation controls (`kit/checkout.tsx:30-31`, `ops/money.tsx:43`, `student2.tsx:31,46`), local-store bell + logout, "Sandbox" copy. Playwright visual findings **NOT_RUN** (no captures taken).

## 4. Dependency-Ordered Wave Roadmap (binary gates)

Wave entries map to ledger rows; run one row at a time via `/run-slice`.

### Wave 0 — Prod Lockdown & Bundle Isolation
Targets: `infra I-P0-001..016`, `content C-ED-008` (plus `C-ED-004` sandbox wording).
- Gate/remove `ProtoBar` (`(portals)/providers.tsx:18`), make `/prototype-map` dev-only or 404 in prod and drop its footer link (`screens/public.tsx:27`), remove demo login buttons (or gate behind dev-only flag), hide Reviewer payment/webhook controls, dead `screens/otp.tsx` removal after grep confirm, fail-closed `NEXT_PUBLIC_DATA_SOURCE=http` in prod (config default `http` when NODE_ENV=production), dynamic-import/exclude `services/local`, `data/seed`, `data/accounts`, `qa-accounts.ts` from prod bundle, `NEXT_PUBLIC_OTP_MOCK_ENABLED=false` default, Next.js CSP/HSTS/XFO/XCTO/Permissions-Policy headers + `X-Robots-Tag` for `/student/:path*`, `/guide/:path*`, `/prototype-map`, `/college/:path*`, metadata for `/college`.
- Exit gates: `next build` + grep `.next/static` for `ProtoBar|aarvethu-prototype-v4|Demo sign-in|QA_TEST_OTP` (none in prod chunk); `curl -sI` shows CSP/HSTS/XFO and X-Robots; 0 overlay DOM in prod `<ContentAuditOverlay/>` (renders null when `NEXT_PUBLIC_CONTENT_AUDIT` unset).

### Wave 1 — DB Migrations, Error Swallowing & Server Hardening
Targets: `I-DB-001..009`.
- Apply `139–152` after explicit approval (never in CI), resolve districts/cities data, verify/publish `fee_schedule` v2, forward migration for `gateway_refunds >= 1`, fix `wave6.go` ignored `tx.Exec` errors (382,439,441,508,509,571,572), add `/ready`, add mid-session suspended check in middleware auth, move `30-day`/`60%`/mapping/claim rules server-side reading `platform_configs` (blueprint §1).
- Exit gates: `go vet ./...`, `go test -race ./...`, `go run ./cmd/migrate --verify` exit 0; new integration tests for refund window + suspended session; ledger `validate-ledgers.mjs`.

### Wave 2 — Foundation & Unified Content Hub
Targets: registry blueprint §1–4; ledger `C-SC-004,005,010`, `C-GR-011,013`, `C-ED-003,004,005`.
- Forward migrations for `platform_configs` + `content_blocks` + missing collection tables; Go registry/validators/RBAC/audit logs; unified Site & Portal Content admin hub (Support draft / Super publish) with reason note + diff preview + en/ta toggle; wire portal screens to HTTP (replace local store reads for admin/support/public slices where backend exists); `/api/notifications` bell; fix `PublicShell` logout to HTTP.
- Exit gates: migrations apply cleanly on a throwaway DB; `GET/PUT` config round-trip with `audit_logs` row; `next build`; `tsc --noEmit`; Playwright: Support drafts → Super publishes → public page shows new text after hard reload.

### Wave 3 — Role-by-Role Live HTTP Wiring + Micro-Actions
Targets: all `W-TX-*` groups, `W-EX-001..006`, `W-CRF-001..008`, portal tabs 83.
- Order: Student (`/apply` + real Razorpay ₹15 checkout + Refunds + Claims + live NILA KB + Dates/Schemes/Guidelines) → Guide (offers/leads/referrals/SLA/claims) → Support (20 tabs) → Super Admin (35 tabs, remaining tx + direct exports) + double-submit guards on every mutation button + coded `ERR[]` toasts; no local fallback under `NEXT_PUBLIC_DATA_SOURCE=http`.
- Exit gates per slice: `tsc --noEmit`, `next build`, targeted Go tests, Playwright flow at 1440×900 + 390×844, 0 console/network ≥400 errors, double-click idempotency, `audit_logs` row.

### Wave 4 — Public SEO & Scale
Targets: `I-P0-012,013`, infra SEO rows; public pages.
- Add `app/sitemap.ts` + robots; per-leaf metadata/OG/canonical for the 27 `(site)` routes lacking it; `/colleges` server pagination + debounce (remove client-side full fetch where applicable); incident reference (`X-Request-Id`) surfaced in `app/error.tsx`/`global-error.tsx`.
- Exit gates: `next build` with metadata check script; sitemap XML lists all public routes; crawl smoke 200s; mobile 390×844 overflow check.

### Wave 5 — Full Cross-Role Production E2E & Evaluator Sign-Off
- Stack: `next build && next start` with `NEXT_PUBLIC_DATA_SOURCE=http`, `NEXT_PUBLIC_CONTENT_AUDIT` unset, Go API + Postgres + `rzpmock`.
- Playwright flows 1–8 (`W-CRF-001..008`), `content-verifier` agent run per approved slice (audit_logs SELECT proof, hard-reload reader proof, clean revert), 0 console/network errors, mobile pass, `node scripts/audit/validate-ledgers.mjs` exit 0, ledgers show `VERIFIED` only with evaluator sign-off.

## 5. Tooling & Harness Deliverables

- `scripts/audit/scan-content.mjs` — TypeScript-AST extractor → `audit-out/content-inventory.json` (jsx text, copy props, module data, business-value flags, noise histogram, top-25 files). Requires `client/web/node_modules/typescript` (not installed on device; NOT RUN).
- `scripts/audit/scan-sql-seeds.mjs` — SQL/Go seed+route+audit-log inventory → `audit-out/sql-seed-inventory.json` (tables seeded without Admin UI). NOT RUN.
- `scripts/audit/scan-wiring.mjs` — routes/tabs/tx/exports/handlers/selects/ignored-Exec/swallowed-catch inventory + drift report → `audit-out/wiring-inventory.json`. NOT RUN.
- `scripts/audit/validate-ledgers.mjs` — schema/duplicate-ID/inventory-coverage/no-fake-VERIFIED gate (exit non-zero on failure). NOT RUN in this session (Node not executed here); logic reviewed by inspection.
- `scripts/audit/capture-audit-screenshots.mjs` — Playwright sweep (28 routes × 2 viewports, audit overlay enabled) → `audit-out/screenshots/` (gitignored) + `screenshot-manifest.json`. NOT RUN.
- Dev-only overlay: `client/web/src/lib/content-audit.ts` (`auditAttr` returns `{}` when off) + `client/web/src/components/dev/content-audit-overlay.tsx` (MutationObserver, outlines green/orange/red/amber + legend pill, renders null in prod), mounted in `client/web/src/app/layout.tsx`. PoC tags: `nila.kb.answer` (live API, green) in `features/student/nila.tsx`, `student.nila.kb` (seeded-no-ui, orange) and `student.dates.list` (local-seed, red) in `screens/student2.tsx`.
- Docs/skills: `docs/CONTENT_REGISTRY_BLUEPRINT.md`; `.opencode/skills/add-editable-content/SKILL.md`, `.opencode/skills/verify-content-slice/SKILL.md`; `.opencode/agents/content-verifier.md`; `.opencode/commands/run-slice.md`; `AGENTS.md` appended with Mock-to-Prod Harness Rules.
- Ledgers: `audit-out/content-ledger.json`, `audit-out/wiring-ledger.json`, `audit-out/infra-ledger.json`, plus `audit-out/db-readiness.json`, `audit-out/screenshot-manifest.json`.

### Sanity checks requested before stopping
| Check | Result |
|---|---|
| `node scripts/audit/validate-ledgers.mjs` | **NOT_RUN** (no Node on device). Ledgers reviewed: IDs unique; all statuses PENDING/READY/OUT_OF_SCOPE/BLOCKED; zero VERIFIED entries. |
| `npx tsc --noEmit` (client/web) | **NOT_RUN** (no node_modules). Overlay + `auditAttr` reviewed for types: helper returns `Record<string,string>`; overlay returns `null`; JSX spreads only on DOM elements (`div`, `ul`); no unused imports (`auditAttr` used in both files). |
| `git status` scope | Only `client/web/src/{app/layout.tsx,features/student/nila.tsx,screens/student2.tsx,lib/content-audit.ts,components/dev/content-audit-overlay.tsx}`, `scripts/audit/*`, `audit-out/*`, `docs/CONTENT_REGISTRY_BLUEPRINT.md`, `.opencode/{skills,agents,commands}/*`, `AGENTS.md` (harness append only), `.gitignore`, `IMPLEMENTATION_READY_REPORT.md`. The CI setup files are removed and `Makefile` matches HEAD. No app business logic, no migrations, no `.env`, no `client/<demo>/`, no `college/[[...rest]]/page.tsx`, no `E2E_VIDEO_SCRATCHPAD.md`. |

**Next step:** approve/reject rows in §2 (Human Review Queue). Wave 0 starts only after approval.

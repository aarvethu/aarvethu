 ## Appendix B — File-to-Requirement Traceability
 
 | File | What it implements | Requirement source |
 |---|---|---|
 | `server/migrations/*.sql` | 38 tables, 16 enums, RLS, triggers | `db-schema.md`, `ARCHITECTURE.md` §3 |
 | `server/internal/domain/identity/handler.go` | Login, register, refresh, logout, me | `ARCHITECTURE.md` §2, §14.6 X-1/X-2 |
 | `server/internal/domain/catalog/service/college_service.go` | ARV score, completion, search | `ARCHITECTURE.md` §8.1, §8.2, §14.3 S-4 |
 | `server/internal/domain/admissions/service/application_service.go` | Status machine, SLA, duplicate guard | `ARCHITECTURE.md` §7.1, §8.3, §14.3 S-7 |
 | `server/internal/platform/middleware/rls.go` | Row-Level Security context | `db-schema.md` §11, trust rules §12.4–12.6 |
 | `server/internal/domain/engagement/handler/chat_handler.go` | Long-poll chat | `ARCHITECTURE.md` §14.3 S-11, user spec |
 | `server/internal/domain/admissions/handler/document_handler.go` | R2 upload + signed URLs | `ARCHITECTURE.md` §11, trust rule §12.5 |
 | `server/internal/integration/digilocker/digilocker_service.go` | DigiLocker sandbox fetch | `ARCHITECTURE.md` §14.3 S-7 step 3 |
 | `server/internal/domain/system/service/cache_service.go` | Valkey cache | User spec |
 | `server/internal/platform/middleware/security_headers.go` | HSTS, CSP, nosniff, frame deny | OWASP Security Misconfiguration, clickjacking |
 | `server/internal/platform/middleware/csrf.go` | Double-submit CSRF token | OWASP Broken Access Control (CSRF) |
 | `server/internal/platform/middleware/request_id.go` | Correlatable request ID | Audit correlation (trust rule §12.8) |
 | `server/internal/platform/middleware/body_limit.go` | Request body size cap | DoS / unbounded consumption prevention |
 | `server/internal/integration/llm/llm_service.go` (if 0.9=B/C) | LLM orchestration with guardrails | OWASP LLM Top 10 2025 (LLM01/06/07/10) |
 | `server/internal/integration/llm/llm_screening.go` (if 0.9=B/C) | Input + output screening | OWASP LLM01 prompt injection mitigation |
 | `server/migrations/013_llm_audit_log.sql` (if 0.9=B/C) | Append-only LLM I/O log | Incident response, detection |
 | `server/internal/domain/*/dto.go` | Per-domain DTOs (no shared god-object) | `server-architecture.md` §3.3 (module isolation) |
 | `server/internal/support/handler.go`, `repository.go` | `/api/support` tickets (list/close) + flat documents | `ARCHITECTURE.md` §14.5 SA-1, `reference` SupportArea L1376–1383 |
 | `client/src/app/support/dashboard/page.tsx` | Support console route (`role=support`) | `reference` SupportArea L1376–1383, `ARCHITECTURE.md` §14.5 |
 | `client/src/features/support/*` | Support console hooks + area (3 tabs) | `reference` SupportArea L1376–1383 |
 | `client/src/features/shared/shared-panels.tsx` | Tickets/Reviews/Documents panels shared by support+admin (moved from `features/admin/`) | `reference` TicketsPanel L1381, ReviewModerationPanel L1391 |
 | `server/internal/admin/console.go`, `repository.go` (admin-console methods) | `/admin/applications`, `/admin/payments`, `/admin/colleges/:id`, `/admin/questions`, overview pending+data-quality, college completion/ARV (via `router/adapters.go` `portalAdapter`) | `reference` AdminArea L1409–1497, `ARCHITECTURE.md` §14.5 SA-2 |
 | `server/internal/router/adapters.go` | Composition-root adapter: catalog `PortalService` → `admin.PortalProvider` | `server-architecture.md` §3.5 (cross-domain via interfaces) |
 | `client/src/app/admin/dashboard/page.tsx` | Super Admin console route (`role=admin`) | `reference` AdminArea L1409–1497 |
 | `client/src/features/admin/admin-area.tsx` | 10-tab AdminArea + global search + suspend/question/detail modals | `reference` AdminArea L1409–1497 |
 | `client/src/app/**` | All screens (verbatim port), domain route groups | `reference/aarvethu-app-v8.html`, `ARCHITECTURE.md` §14 |
 | `client/src/components/icons.tsx` | 40+ SVG icons | `reference/aarvethu-app-v8.html` lines 24–70 |
 | `client/src/lib/tokens.ts` + `client/tailwind.config.ts` | UI-refactor color roles (trust/action/growth/bg/surface/ink/body/muted/border) + deprecated aliases | User-directed amendment (supersedes §0.10), `client-architecture.md` §3.1 |
 | `client/src/components/ui/index.tsx` | Rebuilt UI kit: white inputs w/ border+focus ring (search-bar fix), StatCard, SectionHeader, CardRail, TrustBadge, EmptyState, Skeleton, ExpandableDescription | UI refactor Phases A/B, `client-architecture.md` §3.2a |
 | `client/src/components/page-hero.tsx` | `PageHero` — shared `HERO_BG` hero band (eyebrow/title/subtitle/slot) + `PageHeroStat` for real platform-stat rows on public pages | Home-page standard §6.1d, `client-architecture.md` §6.1d |
 | `client/src/components/legal-doc-page.tsx` | `LegalDocPage` — shared Terms/Refund layout: hero + version `Pill`s + `Skeleton`/`EmptyState`/Retry + body + "Related document" cross-link | Home-page standard §6.1d, `client-architecture.md` §6.1d |
 | `client/src/lib/tokens.ts` `PAGE_CONTAINER` | Single `max-w-6xl mx-auto px-4 sm:px-5 lg:px-6` container constant | Home-page standard §6.1d (ends container drift) |
 | `client/src/components/mobile-nav.tsx` | Mobile hamburger drawer (**public** routes only). `bottom-nav.tsx` **deleted** — the role shells replaced it with the HiCore single-aside pattern (see role-shell row) | UI refactor Phase D (mobile navigation gap) + user-directed amendment |
 | `client/tests/e2e/mobile-nav.spec.ts` | Mobile shell verification: public TopBar drawer + student single-aside sidebar drawer (sticky Menu → full sidebar w/ Logout → Escape), `/search` filter sheet, search-input bg | UI refactor Phase B/D |
| `client/tests/e2e/student-search.spec.ts` | Search redesign verification (desktop 1440px): hero + verified card + five sidebar groups, institution-type single-select, course-level facet counts, Grid/List toggle, hero pill search | Student search redesign, `client-architecture.md` §6.1f | | `client/src/components/filter-sheet.tsx` | `/search` mobile filter bottom sheet + removable chips | UI refactor Phase B |
 | `server/migrations/021_college_profile_views.sql`, `022_security_definer_record_college_view.sql` | `catalog.college_profile_views` + view recorder fn | UI refactor Phase C (real 30d view counts), `db-schema.md` |
 | `server/migrations/023_security_definer_public_college_metrics.sql` | `fn_public_college_metric(s)` — applications_30d, views_30d, courses_count, has_open_drive | UI refactor Phase C (real social proof) |
 | `server/migrations/025_security_definer_platform_weekly_apps.sql` | `fn_platform_weekly_apps()` — college motivation banner | UI refactor Phase F (honest loss aversion) |
 | `server/migrations/026_drop_platform_stats.sql` | `DROP FUNCTION fn_platform_stats()` — removes landing trust-strip aggregate (migration 024 deleted) | User-directed removal of landing trust strip |
 | `server/internal/domain/admissions/service.go` `CheckEligibility` + `handler.go` `CheckEligibility` | `POST /applications/eligibility-check` — real student-vs-course criteria evaluation | UI refactor Phase E (micro-commitment; NOT a checkbox decoration) |
 | `server/internal/integration/digilocker/handler.go` `Status` | `GET /digilocker/status` — honest mode label for TrustBadge | UI refactor Phase E (authority anchoring) |
 | `server/internal/domain/catalog/college_portal_service.go` `GetMotivation` | `GET /college/portal/motivation` — own views/applications + platform weekly aggregate | UI refactor Phase F (reciprocity + honest loss aversion) |
 | `client/src/app/apply/page.tsx` (step 1/3) | Check Eligibility action + DigiLocker trust zone | UI refactor Phase E |
 | `client/src/app/colleges/[id]/page.tsx` | Hero card + real metric tiles + ExpandableDescription + rating-bar review cards | UI refactor Phase E |
 | `client/src/features/college/tabs/analytics.tsx` | StatCards + funnel + free-insights reciprocity card + honest motivation banner + Sponsor upsell | UI refactor Phase F |
 | `client/src/lib/tokens.ts` | 5 design tokens + extended `C` roles (the former `C.shellHairline`/`C.shellActiveSoft`/`C.shellActiveBorder` blue-shell tokens were superseded by `SHELL_THEMES` — the active-pill ratios now live per-theme in the role-shell theme record) | `reference/aarvethu-app-v8.html` line 22 → role-shell amendment |
 | `client/src/features/<domain>/use*.ts` | TanStack Query hooks (per-domain) | Replaces `db` object (§1.2) |
 | `client/src/components/role-shell.tsx` | **Generalized HiCore shell** for all 4 roles (was `student-shell.tsx`): themable sidebar + glass content card; notification bell as pill; sidebar logout; **per-role continuous shell backdrop** (painted inline from `SHELL_THEMES`); brand logo + name in a white pill; glass content `<main>` (`bg-white/90` + blur); **single-aside mobile pattern** (one `<aside>` = sidebar + overlay drawer, sticky Menu hamburger, backdrop/X/Escape close, <md `<main>` full-bleed 100dvh); `navMode` `route` (student) or `tab` (consoles, `?tab=` deep link) | User-directed deviation (role shells), `client-architecture.md` §6.1a |
| `client/src/components/nav-config.ts` | Per-role shell configs (`STUDENT_SHELL`/`COLLEGE_SHELL`/`ADMIN_SHELL`/`SUPPORT_SHELL`): theme, nav items (grouped for college), roleLabel, homePath, storageKey | User-directed deviation (role shells), `client-architecture.md` §6.1a |
| `client/src/components/app-shell.tsx` | Route+role dispatch → matching `RoleShell` (student area / console prefixes `/college` `/admin` `/support`) or TopBar for public/logged-out/wrong-role | User-directed deviation (role shells), `client-architecture.md` §6.1a #1 |
| `client/src/lib/tokens.ts` `SHELL_THEMES` | `ShellTheme` record (blue/orange/purple) — one painter for all role shells, contrast decided once | User-directed deviation (role shells), `client-architecture.md` §3.1 |
| `client/src/lib/use-tab-param.ts` | `useTabParam` — reads/pushes the `?tab=` search param (single source of truth for console tab state) | User-directed deviation (role shells), `client-architecture.md` §6.1a #4 |
 | `client/src/features/college/` + `tabs/` | College console moved out of `features/catalog` (was `college-area.tsx`, 1138 lines) into a role module split into 16 tab files; `college-overview.tsx`, `hooks.ts` (portal hooks + college-side admissions re-exports) | User-directed deviation (role-aligned tree), `client-architecture.md` §6.2 |
 | `client/src/features/catalog/hooks.ts` | Trimmed to PUBLIC catalog hooks only (`usePostReview`, `useCollegeCutoffs`); the college-role portal hooks it used to carry now live in `features/college/hooks.ts` (single source — §6.3a) | User-directed deviation (role-aligned tree), `client-architecture.md` §6.2 |
 | `client/src/components/student-shell.tsx` | **Deleted** — superseded by the generalized `role-shell.tsx` (app-shell's only consumer now renders `RoleShell`) | User-directed deviation (role shells), `client-architecture.md` §6.1a |
 | `client/tests/e2e/role-shell.spec.ts` | Role-shell verification: college → orange backdrop + `?tab=` nav; admin → purple backdrop + theme activeText; support → purple + 3 nav items | User-directed deviation (role shells), `client-architecture.md` §6.1a |
 | `client/src/styles/globals.css` | `aur-shell-backdrop` pastel blue ditto gradient (#F3F8FF→#E9F2FF) | User-directed deviation (student shell) #12 |
 | `client/src/components/notification-bell.tsx` | Extracted bell + dropdown (real notifications), shared role-shell + TopBar (`accent` prop for theme) | User-directed deviation (student shell) #3 → generalized in role shells |
 | `client/src/components/site-footer.tsx` | Minimal public-route footer | User-directed deviation (student shell) #9 |
 | `client/src/app/saved-colleges/page.tsx` | Real saved-colleges list (profile + colleges pattern) | Student shell sidebar item, `ARCHITECTURE.md` §14.3 S-2 |
 | `client/src/app/cutoff-predictor/page.tsx` | Honest cutoff page vs published cutoffs | Student shell sidebar item, no fabricated data |
 | `client/src/app/guidelines/page.tsx` | Support guidelines content + legal-doc links | Student shell sidebar item, `ARCHITECTURE.md` §14.3 S-10 |
 | `server/internal/domain/catalog/cutoff_repository.go` + `ListCutoffs` (service/handler) + `migrations/027_security_definer_public_college_cutoffs.sql` | `GET /colleges/cutoffs` — real college-published admission text | Student shell Cutoff Predictor, `client-architecture.md` §6.1 #7 |
  | `client/tailwind.config.js` | Tailwind config matching v2 | Phase 0.1 decision |
  | `client/src/lib/auth-redirect.ts` | Internal post-login redirect intent (sessionStorage + `sanitizeRedirectPath`, 15-min expiry) — never a URL param | User-directed login-page migration, `client-architecture.md` §6.1 |
  | `client/src/app/login/page.tsx` | `/login` — password-only login page (bare shell, email+password+remember-me → `POST /auth/login`, pending-redirect return, authed bounce, `RegisterModal` mount) | User-directed login-page migration, `client-architecture.md` §6.1 |
  | `client/src/components/auth-modals.tsx` | `RegisterModal` only (`LoginModal` + demo chips removed — login is now the `/login` page) | User-directed login-page migration, `client-architecture.md` §6.1 |
  | `client/src/lib/auth-context.tsx` `login` | Forwards `rememberMe` to `POST /auth/login` | User-directed login-page migration, `client-architecture.md` §6.1 |
  | `server/internal/domain/identity/{dto,service,handler}.go` | `LoginRequest.RememberMe` → session + refresh-cookie TTL (24h unchecked, 720h/30d checked) | User-directed login-page migration, `server-architecture.md` §14.6 X-1 |
| `server/internal/domain/catalog/{repository,service,handler}.go` + `migrations/030_search_facets.sql` | `SearchFilters.MinFee`/`CourseLevel` + `GET /colleges/facets` (`fn_public_search_facets`) — search sidebar counts (ownership + course level) | Student search redesign, `client-architecture.md` §6.1f |
| `client/src/features/student/search.tsx` + `search-filters.tsx` + `app/search/page.tsx` | Search page ditto: hero + five-group sidebar + Grid/List toggle; thin orchestrator in `app/` | Student search redesign, `client-architecture.md` §6.1f |
| `client/src/hooks/use-search-facets.ts` + `components/ui/dual-range.tsx` + `filter-sheet.tsx` (additive props) + `ui/icons.tsx` (Grid/List) | Search sidebar counts hook + accessible dual-range slider + mobile parity | Student search redesign, `client-architecture.md` §6.1f |

 ---
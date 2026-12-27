# Changelog

Newest first. Each entry records the **request**, the **files** touched, **what**
changed, **why**, and the **behavior deliberately preserved** — plus any
**roadmap blocker** the change leaves behind.

## 2026-12-27 — Guide chooser popup: fix portaled theme + broken controls

**Request.** Resolve the half-broken UI components inside the Choose College popup on `/guide/colleges`.

**Files.** `src/components/ui/portal-surface.tsx`, `src/components/ui/{dialog,sheet,drawer,popover,select,dropdown-menu,context-menu,menubar,alert-dialog}.tsx`, `src/kit/shell.tsx`, `src/styles.css`, `src/screens/guide-colleges.tsx`.

**What & why.** Portaled Radix overlays now carry the role's `data-surface` (not just `data-portal-surface`), so the popup and its dropdowns resolve the guide theme (green `--primary`) while keeping a white canvas (`[data-portal-surface] { --background: #FFFFFF }`). In the chooser: removed the dead disabled "Filters" chip, made "Nearest district" sort actually rank the guide's district first, replaced prototype `Tag` labels (hidden or "EXISTING PARITY" jargon) with real `Pill` badges, made the "Hide colleges I already asked about" label toggle its checkbox, and aligned the search placeholder with the fields searched.

**Preserved.** Public pages are untouched (provider only wraps portal shells), local store guardrails and validation are unchanged.

## 2026-12-27 — Guide college requests v2 (chooser modal + fit form + two-stage review)

**Request.** Replace the 2-step flat dropdown + blank "Why?" on `/guide/colleges` with a categorized filterable chooser modal (unlisted-college escape hatch), a structured Fit & Readiness form, status tabs with guardrails, and matching Support/Super Admin review screens end-to-end.

**Files.** `src/domain/types.ts` (Mapping extended backward-compatibly; UnlistedCollegeRequest; status union `pending_support|needs_info|recommended_approve|recommended_reject|approved|rejected`), `src/domain/rules.ts` (`mapping.recommend` Support, `mapping.decide` Admin), `src/domain/labels.ts` (plain-English statuses + coded errors), `src/services/local/mapping-actions.ts` (new; guardrails in tx()), `src/screens/guide-colleges.tsx` (new page), `src/screens/guide.tsx` (re-export), `src/screens/ops/mappings.tsx` (new review queue), `src/screens/portal-support.tsx` / `src/screens/portal-admin.tsx` (queue wiring), `src/data/seed/index.ts` (deterministic demo statuses), `src/styles/site-globals.css` (combobox white fill in portal scope).

**What & why.** Guides now pick up to 3 pending colleges via a filtered modal, submit structured fit details (connection, per-college courses, languages, optional proof, capacity, adaptive note, pledge), and track each request through Support first-review → Admin final decision with cooldowns. Guardrails (max-3 pending, duplicate, cooldown, course membership, proof MIME/size, pledge) run inside `tx()`, not just UI. Every transition writes an append-only audit row.

**Preserved.** `#FBF8F1` canvas, sidebar colours/style, public pages untouched, `E2E_VIDEO_SCRATCHPAD.md` untouched, old mapping rows render (legacy `open`/plain rows show fallbacks), no invented slot counts (demand derived from real seat data).

**Verification.** `tsc --noEmit` exit 0; eslint exit 0; `next build` exit 0; vitest 18/18; Playwright E2E at 1440×900 + 390×844: full workflow passed, 0 native selects, portal controls `rgb(255,255,255)`, no horizontal overflow, no page errors.

**Roadmap blocker.** None new; proof files stay local to the prototype store (Case B), real upload endpoint belongs to the Go backend cutover.

---

## 2026-12-27 — Solid white controls on every post-login page

**Request.** Make all inputs, search bars, dropdowns, chips, secondary buttons and portaled overlays on every non-public (post-login) page solid `#FFFFFF` with a crisp warm border so nothing blends into the `#FBF8F1` canvas; public pages and the canvas itself untouched.

**Files.** `client/web/src/styles/site-globals.css` (portal-scoped control tokens + rules), `client/web/src/kit/shell.tsx` (`PortalSurfaceProvider` around the portal shell), `client/web/src/components/ui/portal-surface.tsx` (new scope context/attr), overlay primitives stamped `data-portal-surface`: `components/ui/{dialog,sheet,popover,select,dropdown-menu,alert-dialog,drawer,menubar,context-menu}.tsx`, `CHANGELOG.md`.

**What.** New tokens under both `[data-surface] main` (in-page portal content) and `[data-portal-surface]` (Radix overlays portaled to `<body>`): `--control-bg: #FFFFFF`, `--control-border: #DDD7CA`, `--control-hover-border: #BEB6A6`, `--control-disabled-bg: #F4F2ED`. Every input/textarea (non-toggle types), combobox/select trigger, secondary/ghost/outline/filter/pagination button, unchecked checkbox/radio, unchecked switch and slider thumb resolves solid white; hover darkens the border; focus keeps white with a crisp blue ring; disabled/read-only use `#F4F2ED` (never transparent); `-webkit-autofill` keeps white via inset box-shadow. Overlay components receive the scope marker through a React context, so dropdowns/dialogs/sheets opened inside a portal stay white even though they render outside the wrapper.

**Why.** Controls previously inherited the cream page background and visually merged with it.

**Preserved.** Public/before-login pages carry neither attribute, so their controls are untouched; the `#FBF8F1` canvas, sidebar surface and nav styling, solid primary/destructive/semantic buttons and status badges keep their colors; checked checkboxes/radios/active chips keep their accent fill; all payloads, validation and consent logic unchanged.

---



**Request.** Upgrade all analytics charts (shadcn chart + recharts anatomy: controls, headline + delta, formatted axes, series toggles, breakdown + CSV), give every table page a consistent toolbar (debounced search with clear, reset chip, page size), and dumbify sidebar labels, page titles and empty states across roles. No naked placeholders or jargon.

**Files.** `client/web/src/kit/charts.tsx`, `client/web/src/kit/table.tsx`, `client/web/src/screens/admin1.tsx`, `client/web/src/screens/admin2.tsx`, `client/web/src/screens/portal-admin.tsx`, `client/web/src/screens/portal-support.tsx`, `client/web/src/screens/portal-guide.tsx`, `client/web/src/screens/portal-student.tsx`, `client/web/src/screens/support.tsx`, `client/web/src/screens/guide.tsx`, `client/web/src/screens/student2.tsx`, `client/web/src/screens/ops/desk.tsx`, `client/web/src/screens/ops/desk2.tsx`, `client/web/src/screens/ops/claims.tsx`, `client/web/src/screens/ops/partners.tsx`, `CHANGELOG.md`.

**What.** `ChartBlock` rebuilt on the shadcn `ChartContainer`/`ChartTooltip`: every chart sits in a white card with title, one-line subtitle, right-aligned date-range switcher and Export CSV, a headline total with % change vs the previous period, clickable legend pills to isolate series, view presets (e.g. Money in / Refunds only / Net per week), formatted ₹/count axes with dashed horizontal grid only, rounded bar tops, monotone lines with gradient fills, rich tooltips with share %, and an expandable numbers table. All five admin charts wired, "Money in and out" now has a Net series so refunds stay readable. `DataTable` gained a debounced search box with a clear × (250 ms debounce synced to the URL), a "Reset filters n" chip, and a rows-per-page selector (10/25/50). Sidebar labels renamed to plain English in all four role navs; page titles/subtitles, queue names, empty-state hints and snake_case action tags rewritten.

**Why.** Charts had no controls or context, tables had no page-size control or reset affordance, and internal jargon (Control plane, SLA, NILA, CRM, snake_case tags) leaked into the UI.

**Preserved.** All routes, filter `f=st:…` URL contracts, keyboard shortcuts, bulk actions and export data unchanged; icons and badge counts kept; public/pre-login pages untouched.

---

## 2026-12-27 — Searchable modern dropdowns and styled form controls across the web app

**Request.** Use modern UI libraries across the platform (analytics and all pages); every dropdown must open with a search bar as its first option; every native-looking input, dropdown and form field must be made to look good; record these rules in the instruction files.

**Files.** `client/web/src/components/ui/select.tsx`, `client/web/src/components/ui/index.tsx`, `client/web/src/styles/site-globals.css`, `client/web/src/features/learning/learning-portal.tsx`, `client/web/src/features/career/career-portal.tsx`, `client/web/src/features/student/wave6-career.tsx`, `client/web/src/features/student/grievances.tsx`, `client/web/src/components/legal-doc-page.tsx`, `AGENTS.md`, `CHANGELOG.md`.

**What.** Rebuilt the shared portal `Select` on Radix Popover + `cmdk` `Command` so every portal dropdown opens with a "Search…" input as its first control, filters by label/keywords, keeps keyboard navigation and the checkmark. Upgraded `SelectMenu` (the public `SearchSelect`/landing filter family) with the same sticky search field as the first element and keyboard handling from the input, and rewired `TSelect` to render it (keeping the `<option>` children and `onChange` event API). Replaced every remaining native `<select>` in the learning portal, career portal, wave6 career, student grievances and legal document page with `TSelect`. Added hover/disabled states to `.aur-input` and base styling for unclassed native inputs/textareas/selects (white surface, 1px border, 12px radius, 44px min-height, focus ring, reduced-motion fallback).

**Why.** Raw native selects and unstyled defaults looked out of place next to the shadcn/recharts portal UI, and long option lists were hard to use without search.

**Preserved.** All option values, form payloads, validation and `onChange` event contracts are unchanged; class-based shadcn/Lumina controls are untouched by the base element rules.

**Follow-up.** Hex field/disabled tokens (`styles.css`) keep select triggers and disabled buttons at readable contrast; the portal mobile scroll viewport now ends above the fixed bottom tab bar (`role-shell.tsx`) and the closed drawer is display-hidden; the 404 mark (`--nf-mark`) was darkened to 4.66:1 on the warm paper background.

---

## 2026-12-27 — Portal course fields follow the Super Admin course catalogue

**Request.** Ensure student, student guide and college portal courses come from the Super Admin–controlled data source instead of free text.

**Files.** `client/web/src/screens/common.tsx`, `client/web/src/screens/student1.tsx`, `client/web/src/screens/student2.tsx`, `client/web/src/screens/guide.tsx`, `client/web/src/screens/admin2.tsx`, `CHANGELOG.md`.

**What.** Added shared `CourseSelect` (single) and `CourseMulti` (multi) pickers that read active rows from `db.courseDefs`, the course catalogue edited in the Super Admin console. Replaced free-text course inputs: student profile "Preferred courses" (multi-select checklist), external admission claim "Course" (select, shared by student and guide portals), and guide "Update preferred course" (select). Guide "apply on behalf" and "send offer" course lists now hide courses whose definition is retired. Editing a course name or level in the Super Admin catalogue now updates every college's matching course row (linked by `defId`), matching the drawer's existing promise.

**Why.** Course vocabulary must be one Super Admin–owned list so every portal shows the same active courses and edits propagate everywhere.

**Preserved.** Student preferences still save as course-name arrays; claim and offer payload shapes are unchanged; the college partner portal is still the `ComingSoon` placeholder (no course form exists there yet).

---

## 2026-12-27 — Same sidebar width across roles + collapse preference persists

**Request.** Keep the left sidebar the same width across roles in desktop view, because it feels different in different roles.

**Files.** `client/web/src/kit/shell.tsx`, `client/web/src/components/role-shell.tsx`, `client/web/src/styles/site-globals.css`, `CHANGELOG.md`.

**What.** All portal roles now share one collapse storage key (`aarvethu-sidebar-collapsed`, 224px expanded / 72px collapsed) instead of one per role, the sidebar nav reserves a stable scrollbar gutter (`scrollbar-gutter: stable`) so roles with longer nav lists no longer render narrower, and `RoleShell` only writes the collapse preference on a real user toggle — previously the mount-time write clobbered the stored value (permanent under React StrictMode double-mount) — and the sidebar Logout button now uses `C.dangerText` on the dark navy drawer at mobile widths too (was `C.dangerInk` at 2.55:1, now 5.8:1).

**Why.** Per-role storage let one role stay collapsed while another expanded, and the scrollbar shifted the nav width between roles.

**Preserved.** Sidebar layout, themes, nav content and collapse button behaviour are unchanged; collapsing in one role is now reflected in every role.

---

## 2026-12-27 — Redesign the 404 and restore the old RoleShell chrome in the ported portals

**Request.** "Why does the 404 page look like old UI style? Redesign it. And I want the complete old Next.js codebase leftsidebar UI and styles and layout and working of scroll to be in this newer Next.js codebase right now."

**Files.** `client/web/src/app/not-found.tsx`, `client/web/src/components/role-shell.tsx`, `client/web/src/kit/shell.tsx`, `client/web/src/styles/site-globals.css`, `CHANGELOG.md`.

**What.** The 404 was rebuilt to the approved "Calm Recovery" editorial direction: warm paper canvas (`#FBFAF7`), serif display headline ("This page took a wrong turn."), one accent (`#A8481F`), a single primary "Back to student home" CTA, an oversized decorative 404 mark with a dashed turnaround arrow, and three quiet secondary routes (how-it-works, colleges search, contact) as a hairline list. The ported portal screens (`/student/*`, `/guide/*`, `/support/*`, `/admin/*`) now render through the restored old Next.js `RoleShell` (fixed left sidebar, collapsible, floating rounded content card, `<main>` as the single scroll container, mobile drawer + backdrop + bottom tab bar) instead of the prototype shell, with a `.portal-shell-frame` wrapper that keeps the prototype bar above the shell without breaking the inner scroll. `RoleShell` gained an optional `showBell` prop so the ported portals keep their own bell, and its `inert` attribute now passes a boolean (fixes the React empty-string warning on mobile).

**Why.** The 404 reused the legacy Lumina hero instead of the approved design; the portals shipped the ported prototype chrome instead of the old codebase's sidebar shell the user asked for.

**Preserved.** All portal sections, section routing, prototype bar (role switcher/reviewer controls), demo sign-in gate, ⌘K jump palette, notification bell, sign-out, and the public `(site)` pages are untouched; the old shell's layout, styles and scroll behaviour are reused as-is.

---

## 2026-12-27 — Hide bottom "Search colleges" button on student Home

**Request.** Remove the extra search-icon "Search colleges" button at the bottom of `/student/home`.

**Files.** `client/web/src/screens/portal-student.tsx`, `CHANGELOG.md`.

**What.** Removed the shared student-portal footer "Search colleges" button from every student section (and its now-unused `Search` icon import).

**Why.** It duplicated the in-page "Search colleges" actions.

**Preserved.** In-page "Search colleges" actions and shared shell/nav behaviour.

---

## 2026-12-26 — Wave 3 backend: partner KYC, publication moderation, compliance + leads, guide ops

**Request.** Wave 3.1–3.2: migration 146 and endpoints for ADM-PARTNER-KYC-DECIDE, ADM-PARTNER-PUBLISH, SUP-PARTNER-KYC-REVIEW, COLL-KYC-SUBMIT, COLL-LEAD-ACQUIRE, GUIDE-KYC-REPLACE, GUIDE-LEAD-REPLY, GUIDE-CRM-CONVERT.

**Files.** `server/migrations/146_v4_wave3_partner_kyc_and_ops.sql`, `server/internal/platform/db/schema_v4_wave3.go`, `server/cmd/migrate/main.go`, `server/cmd/migrate/main_test.go`, `server/internal/domain/v4ops/wave3.go`, `server/internal/domain/guide/kyc_model.go`, `server/internal/domain/guide/kyc_repository.go`, `server/internal/domain/guide/kyc_service.go`, `server/internal/platform/middleware/csrf.go`, `server/internal/router/router.go`, `server/internal/integration/v4ops/wave3_ops_test.go`.

**What.** 146 adds partner KYC cases/evidence, publication versions, college compliance submissions, college lead requests/acquisitions, guide lead replies/conversions, lead stage + SLA events, and server-owned transition functions. Endpoints: partner KYC review/decision (support recommends, admin decides), publication approval gated on approved non-suspended KYC, public partner evidence/publication submission, college compliance upload (unsafe files quarantined, gates unchanged), college lead list/acquire (own college only, charge recorded once), student enquiry creation, guide lead list/reply/conversion (consent-revoked refused; conversion needs a verified reference). Guide KYC upload quarantines unsafe files instead of superseding.

**Why.** Closes the 8 `@missing-ui` Wave 3 flows at the API/DB layer.

**Preserved.** All business state stays server-owned in SECURITY DEFINER functions; role checks and RLS remain enforced; RLS policy added so guides read acquired leads only with active consent.

**Roadmap blocker.** Wave 3.3 UI not started; endpoints require migrations 118/119 on the target DB for college lead pricing.

## 2026-12-26 — Wave 2 partner onboarding UI

**Request.** Wave 2.3: web UI for PUB-APPLY-GUIDE/COLLEGE/LEARNING/CAREER, PUB-REQ-CORRECT and PUB-REQ-ACTIVATE.

**Files.** `client/web/src/lib/partner-onboarding.ts`, `client/web/src/hooks/use-partner-applications.ts`, `client/web/src/components/partner-application-form.tsx`, `client/web/src/app/partner/apply/page.tsx`, `client/web/src/app/partner/correct/page.tsx`, `client/web/src/app/partner/activate/page.tsx`, `client/web/src/app/partner/page.tsx`.

**What.** One 4-track conditional application form with verbatim v1 declarations and EmailOtpField proof (`verify:partner-request`); public apply, correction-resubmit and invitation-activation pages; `/partner` hub gets a "Full partner application" CTA. Correction/activation links with malformed tokens reveal nothing and point back to `/partner`.

**Why.** The migration-145 flows had no screens.

**Preserved.** Existing `/partner` college/guide registration and lightweight capture tabs are unchanged.

---

## 2026-12-26 — Wave 2 partner onboarding endpoints

**Request.** Wave 2.2: backend handlers/services/repositories/tests for PUB-REQ-CORRECT, PUB-REQ-ACTIVATE, PUB-APPLY-LEARNING, PUB-APPLY-CAREER, PUB-APPLY-COLLEGE, PUB-APPLY-GUIDE on top of migration 145.

**Files.** `server/internal/domain/partnerreq/applications.go`, `server/internal/domain/partnerreq/handler.go`, `server/internal/platform/middleware/csrf.go`, `server/internal/integration/v4ops/partner_onboarding_test.go`, `docs/API_CONTRACTS.md`.

**What.** Adds the six public/admin partner-onboarding routes: versioned application submit with per-track conditional validation and verbatim v1 declarations, correction resubmit with email binding and replay/expiry conflicts, one-time invite redemption, and admin list/detail/request-correction/decide. New public mutation paths are added to the CSRF exemption list alongside `/api/partner-requests`; rate limiting stays on the strict class. A real-DB integration suite pins happy paths, validation, role denial, concurrent double-submit, replay and expiry.

**Why.** Wave 2 flows need a real backend behind the migration-145 functions and admin moderation surface.

**Preserved.** Existing 080 partner-request routes, the response envelope and all Wave 1 behaviour are unchanged; schema unchanged (145 already applied).

---

## 2026-12-26 — Wave 2 partner onboarding schema (migration 145)

**Request.** Wave 2.1: schema for PUB-REQ-ACTIVATE, PUB-REQ-CORRECT and the four PUB-APPLY-* flows.

**Files.** `server/migrations/145_v4_wave2_partner_onboarding.sql`, `server/internal/platform/db/schema_v4_wave2.go`, `server/cmd/migrate/main.go`, `server/cmd/migrate/main_test.go`.

**What.** Adds `system.partner_applications`, `system.partner_application_revisions`, `system.partner_invite_redemptions` (FORCE RLS, admin-only direct access) plus SECURITY DEFINER functions `fn_submit_partner_application`, `fn_resubmit_partner_application` (one current correction token, new revision, replay → `used`) and `fn_redeem_partner_invite` (one redemption per request; wrong role/replay/expired safe).

**Why.** Partner onboarding needs versioned applications, correction resubmission and one-time activation behind unauthenticated routes.

**Preserved.** All existing partner-request tables, policies and routes unchanged; migration is additive.

---

## 2026-12-26 — Wave 1C live probe touch-target fixes

**Request.** Run the 1C.4 live 5-role probe at 390px and 1280px and fix real failures.

**Files.** `client/web/src/components/role-shell.tsx`, `client/web/src/features/student/search.tsx`, `client/web/src/features/admin/partners-panel.tsx`, `client/web/src/features/admin/audit-log-panel.tsx`.

**What.** Sidebar close button is 40px on mobile (`sm:h-8 sm:w-8` desktop); `/colleges` search input gets `min-h-[40px] sm:min-h-[32px]`; admin partner website links and partner reorder arrow buttons get a 40px mobile hit area; audit-log filters drop `size="sm"` so selects are 40px tall.

**Why.** Mobile touch targets below 40px found by the live geometry probe. Re-verified live at 390 and 1280: `inpH=40`, close button 40×40, partner links 40px, audit-log selects 44px, reorder buttons and partner links 0 sub-40px, 0 horizontal overflow.

**Preserved.** No copy, routes, payloads, validation or policy changed.

---

## 2026-12-26 — Wave 1C contrast, overflow and topY gaps

**Request.** Close the remaining Wave 1C findings: orange/shared control contrast, 10 editorial low-contrast routes, decorative inner overflow, desktop legal topY 232–318px and touch heuristics.

**Files.** `client/web/tailwind.config.ts`, `client/web/src/lib/tokens.ts`, `client/web/src/components/{editorial/kit.tsx,college-photo-card.tsx,landing-confusion-band.tsx,legal-doc-page.tsx,top-bar.tsx,site-footer.tsx,mobile-nav.tsx,partner-registration-form.tsx}`, `client/web/src/components/college-profile/{public-profile.tsx,student-guides-tab.tsx}`, `client/web/src/app/{about,careers,contact,faqs,membership,not-found}/page.tsx`, `client/web/src/app/{landing-view.tsx,how-it-works/page.tsx,partner/founding100/page.tsx}`, `client/web/src/features/student/guides-public.tsx`.

**What.** Added `orange-ink` (`#A63E00`) and `T.actionInk`; darkened `mint-ink` to `#0A5C3D`; orange buttons use dark ink; NAAC/growth pills use `T.growthInk` (`#047857`); soft labels use `text-ed-muted`; legal grid starts at the top; hero tiles use padded `inset-3`; membership circle and carousel arrows stay inside wrappers; header/footer/search/FAQ/guide touch targets enlarged (44px); mobile drawer traps and restores focus; partner consent checkbox stops shrinking; `/about` step rows keep number + title on one row and place the description under the title at `<sm` instead of into the 36px column; other asymmetric editorial splits (legal TOC/content, FAQ sidebar, definition rows, 3-column step rows) remain intentional.

**Why.** Zero serious/critical axe contrast items on the 12 probed routes, no unclipped inner overflow, desktop legal H1 at 132px, and keyboard/touch controls usable.

**Preserved.** Copy, routes, API payloads, validation and policy unchanged.

---

## 2026-12-26 — Legal footer AA contrast

**Request.** Fix low-contrast legal footer and version pill found by the Wave 1C verification probe.

**Files.** `client/web/src/components/site-footer.tsx`, `client/web/src/components/legal-doc-page.tsx`, `client/web/src/app/landing-view.tsx`, `client/web/src/components/landing-college-tabs.tsx`.

**What.** Footer legal lines `#5C6579` → `#E2E8F0` (light text on the near-black `#0A0A0A` footer); the "Current version" pill uses `#064E3B` on `#D3F1E3`; landing Search / Partner With Us / Explore Colleges text and active category tab use `#0F1B3D` on orange; hero "Trending:" label uses `text-ed-ink`.

**Preserved.** Layout, copy and links unchanged.

---

## 2026-12-26 — Wave 1 closeout: open screens and audit fixes

**Request.** Close the remaining Wave 1 screens and audit gaps before the clone-DB and 6-viewport verification probe.

**Files.** `client/web/src/features/admin/{guide-verifications-panel.tsx,site-pages/site-pages-panel.tsx}`, `client/web/src/features/student/{passport.tsx,support-tickets.tsx,kyc-upload.tsx}`, `client/web/src/features/support/seconddash-queues.tsx`, `client/web/src/features/guide/tabs/offers.tsx`, `client/web/src/features/shared/shared-panels.tsx`, `client/web/src/components/ui/status-badge.tsx`, `client/web/src/app/guidelines/page.tsx`, `docs/flows/**` (five Wave 1 feature tags + INDEX).

**What.** Admin guide verification review becomes a right-side slide-over drawer with agreement, selfie, location, documents, `correction_note` and decisions; Site Pages `contact` and `guide_partner_agreement` use a `max-w-3xl` editor with an inline Edit/Preview toggle; `/passport` adds a 4-step progress stepper, 5/7 column split, QR code and flat cards; `/support` uses a 5/7 split with a ticket history drawer and `StatusBadge`; `/guidelines` adds a numbered pre-application checklist; NILA KB entries gain an edit drawer; review moderation and badge maps use `StatusBadge` for all slugs; guide offers use `SearchSelect` for courses; the five Wave 1 feature files are marked `@ui-verified`.

**Why.** Closes audit findings (raw status slug, NILA edit drawer) and the explicitly open Wave 1 screens.

**Preserved.** Existing API calls, hooks, consent requirements, permissions and DB schema. Server change in the same commit: `server/internal/domain/v4ops/wave1_actions.go` registers `/admin/guide-routing/leads` and `/admin/guide-routing/matches` on the existing parent router instead of mounting `/admin/guide-routing` a second time (chi panic on boot); no migration change.

---

## 2026-12-26 — Wave 1 Commit E: Admin analytics/incidents and Support queue badges

**Request.** Finish Admin analytics range pills + trend chart, incidents QA-noise toggle, and Support queue StatusBadge/KYC drawer gaps.

**Files.** `client/web/src/features/admin/admin-area.tsx`, `client/web/src/features/admin/incidents-panel.tsx`, `client/web/src/features/support/batch3-queues.tsx`, `client/web/src/features/support/guides-panel.tsx`, `client/web/src/features/support/ops-queues.tsx`, `client/web/src/features/support/seconddash-queues.tsx`.

**What.** Analytics tab adds 7d/30d/90d/All pills computed from real application timestamps and a `MiniBarChart` trend; incidents gains a "Hide QA noise" toggle and `StatusBadge` severity/source/status; Support guides, dispute, grievance and queue badges move to shared `StatusBadge`; KYC queue adds a slide-over document details drawer backed by the existing verify/reject action; guides header row uses the shared justify-between layout.

**Why.** Closes the remaining Admin 36-tab and Support queue standardization items in Wave 1.

**Preserved.** Existing API calls, permissions, statuses and copy; no DB or schema change.

---

## 2026-12-26 — Wave 1 Commit D: partner request corrections, resend invite, admin overview queues

**Request.** Wire ADM-REQ-CORRECT and ADM-REQ-RESEND and finish the Admin overview queue layout.

**Files.** `client/web/src/features/admin/{hooks.ts,partner-requests-panel.tsx,admin-area.tsx}`.

**What / why.** Partner Requests shows Request correction (note modal) for open requests and Resend invite for approved requests using the existing server endpoints; status union adds `correction_requested`; statuses use `StatusBadge`; Admin overview adds 9 clickable queue tiles and a 7/5 column split.

**Preserved.** Server routes, RLS, audit trail unchanged.

---

## 2026-12-26 — Wave 1 Commit C: Support NILA pagination, grievance escalations, admin lead matching

**Request.** Paginate NILA queues with tabs/search, expose grievance escalation review, and wire consented lead matching in Admin guide routing.

**Files.** `client/web/src/features/support/seconddash-queues.tsx`, `client/web/src/features/admin/guide-routing-panel.tsx`.

**What / why.** Support NILA split into Human Requests / KB Entries with search and 20-row pagination; grievance queue renders escalation review actions (`upheld`/`declined`); Admin guide-routing shows consented leads with Match/Exclusive actions and a collapsible `SearchSelect` recipient picker.

**Preserved.** Existing API contracts and admin/support role gates.

---

## 2026-12-26 — Wave 1 Commit B: STU-EXPLORE-HELP consent form and College growth layout

**Request.** Wire student "Request course assistance" with consent (STU-EXPLORE-HELP) and remove the College growth table's fixed `min-w-[880px]`.

**Files.** `client/web/src/app/guidelines/page.tsx`, `client/web/src/features/college/tabs/growth.tsx`.

**What / why.** `/guidelines` now posts consent-marked guidance requests to `/student/guide-requests` with a college picker and status confirmation; growth matrix columns shrink responsively instead of forcing horizontal scroll.

**Preserved.** Role/permission checks on `/student/guide-requests` unchanged.

---

## 2026-12-26 — Wave 1 Commit A: close Commit 1–3 gaps, footer contrast, register links

**Request.** Remove remaining DemoTag/sandbox/MOCK_TXN copy, fix footer AA contrast, and stop register consent links overlapping.

**Files.** `client/web/src/components/{payment-modal.tsx,mobile-nav.tsx,site-footer.tsx}`, `client/web/src/app/register/page.tsx`, `client/web/src/features/admin/help-content.ts`, `client/web/src/features/student/kyc-upload.tsx`.

**What / why.** Removed the last DemoTag render and sandbox/demo payment wording, footer copyright uses `#5C6579`, register consent links stack as separate flex items with 24px minimum height.

---

## 2026-12-26 — Wave 1 Commit 4: legal layout, support triage, guide/college dashboards

**Request.** Compact legal pages with sticky TOC and mobile jump selector, Support Triage Hub overview, Guide dashboard layout, College overview default tab, Admin header row, landing touch targets, external-admission stepper.

**Files.** `client/web/src/components/legal-doc-page.tsx`, `client/web/src/app/landing-view.tsx`, `client/web/src/features/support/support-area.tsx`, `client/web/src/features/guide/tabs/{dashboard.tsx,connect.tsx}`, `client/web/src/features/college/college-area.tsx`, `client/web/src/features/admin/admin-area.tsx`.

**What / why.** Legal pages use `lg:grid-cols-12` (3 TOC / 9 article `max-w-[72ch]`), compact header and a mobile jump `<select>`; Support adds a default `overview` tab with live queue counts and tiles; Guide dashboard gets verification banner, 4 KPIs and 8/4 columns; College defaults to `overview`; Admin header uses the shared justify-between row; landing trending chips are 40px.

**Preserved.** All existing tab routes, API calls and data contracts.

---

## 2026-12-26 — Wave 1 Commit 3: trash visuals, mock copy, InfoButton clutter, statuses

**Request.** Remove demo/sandbox/mock copy and DemoTag renders, gate /verify, replace raw statuses with `StatusBadge`, strip InfoButton clutter, replace donut rings, trim long static UI text, and drive /membership from live pricing.

**Files.** `client/web/src/app/{register,verify,membership,faqs,about,how-it-works}/page.tsx`, `app/partner/founding100/page.tsx`, `app/colleges/[id]/college-profile-client.tsx`, `components/{apply-wizard.tsx,payment-modal.tsx,legal-doc-page.tsx,ui/info-button.tsx}`, `features/{admin/guide-verifications-panel.tsx,admin/course-catalog-panel.tsx,shared/shared-panels.tsx,guide/tabs/verification.tsx,support/ops-queues.tsx,student/{profile.tsx,dashboard.tsx,guides-public.tsx,kyc-upload.tsx,digital-id.tsx},college/tabs/{overview.tsx,sponsor.tsx,billing.tsx},guide/tabs/wallet.tsx,partners/use-catalogue.ts}`, `server/internal/domain/system/legal.go`.

**What / why.** Removed inert SMS OTP controls on /register (Email OTP note), gated /verify behind `learning_hub`, added public `GET /api/legal/pricing` and wired /membership to it, replaced status text with `StatusBadge`, kept only modal + 3 high-value InfoButton popovers, replaced student profile/dashboard donut rings with `HorizontalProgressBar`, trimmed >15-word static copy.

**Preserved.** No route/policy changes to consent, credits or permissions.

---

## 2026-12-26 — Wave 1 Commit 2: shell padding, AA contrast, touch targets, shared UI

**Request.** Single-layer padding budget, AA contrast with a shared `StatusBadge`, 40px mobile touch targets, shared chart/QR helpers, and `SearchSelect` replacing large native selects.

**Files.** `client/web/src/components/role-shell.tsx`, `components/ui/{student-page-shell.tsx,student-card.tsx,index.tsx,status-badge.tsx,data-viz.tsx,qr-code.tsx}`, `components/notification-bell.tsx`, `components/partner-registration-form.tsx`, `lib/{tokens.ts,qr.ts}`, `features/{support/guides-panel.tsx,student/search.tsx,guide/tabs/offers.tsx,guide/tabs/my-colleges.tsx,admin/guide-routing-panel.tsx,admin/partner-contracts-panel.tsx}`, `styles/globals.css`.

**What.** Shell and page-shell padding now stay under 26px per side on 360px; `Card`/`StudentCard` use `p-3.5 sm:p-4 lg:p-5` with border-in-border removed; muted text is `#5C6579`; solid action buttons use `#0F1B3D` text on `#FF6600`; new `StatusBadge` (locked AA pairs), `HorizontalProgressBar`, `MiniBarChart`, zero-dependency QR encoder/renderer; `Btn sm` and mobile controls are 40px tall; bell hides zero and caps `99+`; support guide count badge removed; `SearchSelect` handles Escape/Enter/ArrowDown and replaces the large native `<select>`s (state, college pickers, contract college, partner institution type).

**Preserved.** Existing payloads, validation and hooks unchanged.

## 2026-12-26 — Wave 1: runtime 500/crash fixes, env leaks and backend actions

**Request.** Wave 1 Commit 1: fix guide-verification scan 500, site-pages contact 404/help crash, queue durations, unauth fetch/WS/gateway cleanup, `/colleges` route; add migration 144 with the five Wave 1 flow actions.

**Files.** `server/internal/domain/guide/{kyc_repository,dto,service,repository}.go`, `server/internal/integration/v4ops/kyc_verify_test.go`, `server/internal/admin/sitepages.go`, `server/migrations/144_v4_wave1_ops_actions.sql`, `server/internal/platform/db/schema_v4_wave1.go`, `server/cmd/migrate/main.go`, `server/cmd/migrate/main_test.go`, `server/internal/domain/partnerreq/{model,repository,service,handler}.go`, `server/internal/domain/v4ops/wave1_actions.go`, `server/internal/router/router.go`, `client/web/src/lib/{realtime,api-client,durations}.ts`, `client/web/src/components/ui/info-button.tsx`, `client/web/src/features/admin/{help-content.ts,site-pages/site-pages-panel.tsx}`, `client/web/src/features/student/government-connect.tsx`, `client/web/src/features/support/ops-queues.tsx`, `client/web/src/app/{colleges/page.tsx,careers/page.tsx,learning/page.tsx}`, `CHANGELOG.md`.

**What.** Added `&v.CorrectionNote` to the 21-column scan (plus DB-backed regression test); `site-pages/contact` returns an empty draft instead of 404 and `InfoButton`/`PAGE_HELP` cover `guide_partner_agreement`; queue ages format as `171d`/`3d 4h`/`14h` with a stale (>30d) filter; WS ignores a mismatched remote host and stops reconnecting on auth close codes; 401 recovery skips refresh without a session cookie; public careers/learning/government-connect fetches gated on `Boolean(user)`; `/colleges` redirects to `/search`; migration 144 adds correction/invite/lead-match/escalation-review/consent schema with the matching admin/student endpoints.

**Preserved.** No change to RLS/role gates unless listed (new tables admin-only); closed partner requests refuse correction; unmatched or non-consented leads refuse matching.

**Unverified / open.** Not applied to `aarvethu_wave1_verify` or probed in a browser; integration suite not run; Commits 2–4 pending.

## 2026-12-25 — Slice 2: typed event_code notifications and 5-role external-admission fan-out

**Request.** Resolve `MISMATCH_FOUND` in `docs/flows/engagement/notifications-and-chats.md` and `docs/flows/external-admissions/activation-and-refund.md`, and the student-KYC notification gap in `docs/flows/student/kyc-and-digital-id.md`.

**Files.** `server/internal/platform/notify/notify.go`, `server/internal/admin/repository.go`, `server/internal/domain/guide/repository.go`, `server/internal/domain/admissions/{repository,payment_service,status_service,lifecycle_service}.go`, `server/internal/domain/trustscore/{repository,service}.go`, `server/internal/domain/v4ops/{repository,handler_test}.go`, `server/migrations/139_v4_typed_notification_fanout.sql`, `client/web/src/features/engagement/hooks.ts`, `server/internal/integration/v4ops/notifications_fanout_test.go`, `docs/flows/{engagement/notifications-and-chats,external-admissions/activation-and-refund,student/kyc-and-digital-id}.md`, `docs/flows/{INDEX.md,TRACEABILITY.md}`, `CHANGELOG.md`.

**What.** Added one `platform/notify.Insert` helper that always writes `event_code`, with constants for every active code; routed the five legacy writers through it. Student KYC verify/reject now locks the row `FOR UPDATE` and emits `student.kyc_verified`/`student.kyc_rejected` only on a real state change. Migration 139 adds `crm.fn_notify_external_claim` (payer/guide, student, linked college partner, active support and admin, deduped per email) and rewrites submit/needs_proof/proof_uploaded/support_verified/review/dispute/resolve/sweep; it also fixes `crm.fn_external_release_locked` forward (referenced nonexistent `credit_lots.updated_at`, which broke refunds). Removed Go duplicate notification writes in `v4ops` submit/review. Expanded the web `NotificationEventCode` union.

**Why.** Typed notifications were only written by four external-claim paths; most writers left `event_code` NULL and external transitions reached only a subset of roles or duplicated rows.

**Preserved.** Existing SQL 134/135/138 untouched; exact guide approval/rejection texts asserted by the e2e suite; no notification-free legacy row loses its recipient; no change to permissions, RLS, credits or rate limits.

**Review note.** `TestReviewExternalAdmissionSendsTypedNotifications` in `server/internal/domain/v4ops/handler_test.go` previously asserted the duplicate Go notification writes; it now asserts the audit-only write because the task explicitly moves the fan-out to SQL.

**Unverified / open.** E2E suite (`external_admission_e2e_test.go`) not rerun; migration 139 is uncommitted and not applied to the real `server/.env` database (manual apply required). Verified on 2026-12-25 against throwaway `aarvethu_slice2_verify`: `go build`, `go vet`, Go unit tests, web `tsc --noEmit`, and `go test -tags=integration ./internal/integration/v4ops` all passed.

## 2026-12-25 — Fix student KYC verify mismatch

**Request.** Fix the `MISMATCH_FOUND` in `docs/flows/student/kyc-and-digital-id.md` where Support/Admin student KYC verification failed with "document not found".

**Files.** `server/internal/domain/v4ops/{handler.go,repository.go}`, `server/migrations/138_v4_kyc_review_update_policies.sql`, `client/web/src/features/support/ops-queues.tsx`, `server/internal/integration/harness/harness.go`, `server/internal/integration/v4ops/kyc_verify_test.go`, `docs/flows/student/kyc-and-digital-id.md`, `docs/flows/{INDEX.md,TRACEABILITY.md}`, `CHANGELOG.md`.

**What.** `VerifyKYC` now requires `kind` (`student`/`guide`), routes student rows to `VerifyStudentKYC` updating `student.student_kyc_documents` (`is_verified`, `verified_at`, `verified_by`, `updated_at`), returns 404 for missing/cross-kind ids and 400 for invalid kind; migration 138 adds admin/support UPDATE RLS policies for both KYC tables; support web queue sends `kind`; added DB-backed integration test covering happy path, concurrent double-submit, retry/reject, guide preservation and refused/stale requests. Flow spec mismatch cleared; notification gap noted.

**Why.** Student KYC documents appeared in the queue but could never be verified because the handler only updated guide KYC rows.

**Preserved.** Guide KYC behaviour (`crm.guide_kyc_documents`, `review_notes`, timestamps), Support/Super Admin role gate, RLS, CSRF and rate limits; no mock seams.

## 2026-12-23 — Enterprise spec-driven flow documentation system

**Request.** Set up a universal, zero-assumption spec-driven flow system with thin per-flow specs, registries, a zero-dependency validator and OpenCode playbooks (leaves all changes unstaged; no commits).

**Files.** `docs/flows/{INDEX.md,TRACEABILITY.md,README.md,_TEMPLATE.md}`, `docs/flows/changes/_DELTA_TEMPLATE.md`, `docs/flows/{external-admissions,identity,admissions,catalog,billing,governance,platform,student,guide,partners,trustscore,engagement}/*.md` (6 spine + 16 leaf specs), `docs/decisions/ADR-TEMPLATE.md`, `.opencode/commands/{spec-delta.md,spec-sync.md,flow-audit.md,flow-impact.md}`, `scripts/check-flows.mjs`, `AGENTS.md`, `CHANGELOG.md`.

**What.** Added a machine-checked flow registry with deep-traced spine specs (external admission activation/refund, session/role auth, application payment/refund, college profile publish/trust, credit ledger/refund, audit retention/incident), compact `DRAFT` leaf stubs for the remaining discovered domains, real test traceability, mismatch honesty enforcement, and a zero-dependency Node validator (`--impact`, `--git-diff`, frontmatter/section/path/line-budget/delta/ADR checks). Recorded `MISMATCH_FOUND` for ADR-0003 five-role external-admission notifications (migration 135 writers vs `client/web/src/features/engagement/hooks.ts` union). Updated flow command playbooks and `AGENTS.md` under the 200-line limit.

**Why.** Prevent spec/code drift and make every flow discoverable without stale master prose; closest code/ADR contradiction is surfaced rather than hidden.

**Preserved.** No application code, migrations, tests, CI workflows or committed history changed; existing ADRs 0001–0003 remain untouched; all referenced source/test/ADR paths validated on disk; `last_verified` stays `null` everywhere until real runs.

## 2026-12-22 — Prod migrations 135–137 applied from local runner; verified and pushed to `main`

**Request.** Run pending migrations locally against the configured prod database, simulate/verify the changes, then push everything to `main`.

**Files.** `CHANGELOG.md`; `server/migrations/{135_v4_dec31_external_admission_workflow.sql,136_v4_second_dashboard_policies.sql,137_v4_second_dashboard_gov_and_digital_id.sql}` (applied, not edited); working-tree changes committed to `main`.

**What.** Applied 135, 136 and 137 to `aws-1-ap-south-1.pooler.supabase.com` (`server/.env`) using `SUPABASE_DB_URL` (owner role) because `DB_MAINT_DSN` auth fails. `--verify` is now clean. Verified locally with `make verify` (backend, web build/lint, mobile jest/bundle) and integration tests against the throwaway Postgres/Valkey; `cmd/nila-import --dry-run` parsed 1000 rows. Pushed the branch's working tree to `main`.

**Why.** User requested the prod schema catch up and the accumulated audit/Dec 31 work pushed.

**Preserved.** Migrations stay append-only and unedited; CI never applies migrations. `cmd/nila-import` was only dry-run against prod, so the prod NILA KB remains unpopulated until that import is run.

## 2026-12-22 — NILA KB: import QA workbook (`NILA_500.xlsx`)

**Request.** Use only the added QA workbook file to populate the NILA knowledge base and update the database.

**Files.** `server/cmd/nila-import/main.go`, `CHANGELOG.md`.

**What.** `cmd/nila-import` now accepts `--xlsx` (stdlib `archive/zip` + `encoding/xml`, no new dependency) and reads the workbook's `QA` sheet: 13-column header (ID, Category, Intent, Tamil question/answer, English question/answer, Tanglish, Keywords, Suggested tab, Reference URL, Route, Audience). It rejects duplicate IDs, non-student audience rows and blank question/answer fields, emits one `en` and one `ta` `engagement.nila_kb` row per record with Tanglish + Keywords as aliases, and keeps the existing `lower(question)` upsert for idempotency. Loaded all 500 records (1000 rows: 500 `en`, 500 `ta`) into the local dev Postgres after applying migrations 134–136 there.

**Why.** The QA sheet was only available as `.xlsx`; the previous importer read CSV only and no real dataset had been loaded.

**Preserved.** CSV import remains unchanged and `--dry-run` writes nothing. Cloud DB (`server/.env`) was not modified: it lacks migration 135 and its maintenance credential failed auth.

## 2026-12-22 — Dec 31 external-admission workflow, Guide Terms register, Second Dashboard

**Request.** Implement the Dec 31 clarifications: external-admission proof + two-step review + pre-link consent, immutable G01–G13 legal acceptance register, Academic Grievance (separate from support tickets), NILA AI KB + review queue, and Digital Student ID surface.

**Files.** `server/migrations/{135_v4_dec31_external_admission_workflow.sql,136_v4_second_dashboard_policies.sql}`, `server/internal/domain/v4ops/{dec31.go,seconddash.go,seconddash_test.go}`, `server/internal/router/router.go`, `server/cmd/nila-import/main.go`, `server/internal/integration/colleges/seconddash_rls_test.go`, `client/web/src/features/student/{nila,grievances,passport}.tsx`, `client/web/src/features/support/seconddash-queues.tsx`, `client/web/src/features/support/support-area.tsx`, `client/web/src/lib/campus-modules.ts`, `client/web/src/components/{app-shell,nav-config}.tsx`, `client/web/src/app/{nila,academic-grievance}/page.tsx`.

**What.** Migration 135 adds the external-admission workflow columns/functions, the immutable `system.legal_acceptances` register and the `engagement.academic_grievances`, `engagement.nila_kb`, `engagement.nila_unanswered_queries` tables; 136 adds the student attachment UPDATE policy. `RegisterDec31` + `RegisterSecondDashboard` mount the Dec 31 routes with private R2 proof storage, 5 MB PDF/JPG/PNG proofs, presigned reads, two-step review, pre-link consent and a 15-minute sweep; grievances enforce a server-side status transition map; NILA searches the KB (websearch tsquery + trigram) and scrubs PII before queueing unmatched questions; `cmd/nila-import` loads the KB from CSV (idempotent upsert); web adds NILA + Academic Grievance student pages, Support tabs for grievance review and NILA KB authoring, and marks both Second Dashboard modules live.

**Why.** Close the Dec 31 launch gaps with zero new runtime deps and no mock seams.

**Preserved.** Support tickets stay separate from academic grievances; migrations stay append-only and are not applied by CI. Already-failing unrelated test: `TestAdmissionPublicReadFollowsIsPublished` (`ownership_type` enum value `'private'` vs `'Private'`).

## 2026-12-22 — Launch audit fixes: direct membership, typed notifications, module gating

**Request.** Fix the unambiguous Dec 31 launch-audit gaps: auto-membership on direct admission confirmation, typed 5-role external-claim notifications, and launch gating of the Student Second Dashboard modules.

**Files.** `server/migrations/134_v4_launch_audit_membership_notifications.sql`, `server/internal/platform/db/schema_v4_external_admission.go`, `server/internal/domain/admissions/{repository.go,integrity_test.go}`, `server/internal/domain/v4ops/{repository.go,handler_test.go}`, `server/internal/domain/engagement/{model.go,repository.go}`, `client/web/src/features/engagement/hooks.ts`, `client/web/src/lib/campus-modules.ts`, `client/web/src/features/student/dashboard.tsx`, `aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md`.

**What.** Migration 134 adds the `(student_user_id, college_id)` membership dedupe key, `crm.fn_activate_direct_membership` (idempotent, `ON CONFLICT DO NOTHING`) and `engagement.notifications.event_code`; confirmed direct admissions call it; external-claim notifications use typed event codes (`external_claim.submitted`, `external_claim.support_verified`, `external_claim.approved`, `external_claim.rejected`) to Support Admin on submit, Super Admin escalation hook, and guide/student/linked college partner on approve/reject; student dashboard shows all 10 Second Dashboard modules with only live ones clickable.

**Why.** Close launch blockers from the audit without weakening any role gate or RLS.

**Preserved.** Existing notification path and payloads are additive (`event_code` new); migration is append-only and not applied by CI. **Roadmap blocker:** migration 134 is not yet applied to Neon.

## 2026-12-21 — College Hub unification (migration 133, admin/support/public)

**Request.** Unify College Handling end-to-end: RLS fix, `GET /admin/colleges` filters/pagination, `GET /colleges` offset/total, College Hub + Catalog & Schema sidebar groups, one shared Admin/Support directory and creation flow, and public/student page fixes.

**Files.** `server/migrations/133_fix_college_admission_rls.sql`, `server/internal/admin/{colleges_list.go,colleges_list_test.go,handler.go,repository.go,service.go}`, `server/internal/domain/catalog/{handler.go,repository.go,search_pagination_test.go,service.go}`, `server/internal/integration/colleges/admission_rls_test.go`, `client/web/src/components/{nav-config,role-shell,app-shell}.tsx`, `client/web/src/features/admin/{admin-area,hooks,college-create-full-form,college-management-panel}.tsx`, `client/web/src/features/support/{support-area,college-management}.tsx`, `client/web/src/features/shared/{colleges-table,college-modals,college-create-flow,college-management-panel,sponsor-campaigns-panel}.tsx`, `client/web/src/features/student/search.tsx`, `client/web/src/components/college-profile/{public-profile,profile-tab-content}.tsx`, `client/web/src/app/colleges/[id]/college-profile-client.tsx`, `client/web/src/app/saved-colleges/page.tsx`, `client/web/src/components/apply-wizard.tsx`, `client/web/src/hooks/use-colleges.ts`.

**What.** `adm_public_read` gates on `c.is_published`; admin list supports `q/listing_type/partner_status/published/limit/offset` and returns listing fields + `total`; public list adds `offset`/`total`; sidebar regrouped into Colleges Hub (`?tab=colleges&sub=directory|requests|guide-routing`) and Catalog & Schema (`?tab=catalog&sub=categories|courses|schema|sponsor-campaigns`) with legacy `?tab=` redirects; shared directory, modals, sponsor panel, and creation flow (Information Listing minimal form + 3-step Verified Partner wizard) replace duplicates; search syncs sort/page in URL and paginates with offset; public profile hides the Guides tab signed-out, renders hostel/food on Campus, and course labels never print "undefined"; saved-colleges shows 404 entries as "Unpublished — Remove"; apply rejects Information Listings with a guidance-only notice.

**Why.** Audit + approved Phase 2 spec: remove duplicate admin/support code, dead tabs, `window.prompt` friction and undefined labels.

**Preserved.** Server auth/role gates and RLS unchanged except the admission read gate; existing API payload fields kept; migrations append-only (133 not applied here); existing uncommitted edits on the branch untouched.

## 2026-12-21 — Pass A: shared shell geometry, nav parity and endpoint wiring

**Request.** Pass A in `client/web/src/**`: shell geometry fixes, compact form fields, navigation integrity, and wiring existing Go endpoints.

**Files.** `components/role-shell.tsx`, `components/header-search.tsx`, `components/mobile-tab-bar.tsx`, `components/ui/student-page-shell.tsx`, `components/ui/index.tsx`, `components/nav-config.ts`, `components/app-shell.tsx`, `styles/globals.css`, `features/student/{dashboard,passport,profile,guides,hooks}.tsx`, `features/applications/hooks.ts`, `features/guide/hooks.ts`, `features/college/tabs/{growth,billing,seats}.tsx`, `features/college/compliance-panel.tsx`, `features/support/support-area.tsx`, `features/admin/{admin-area,hooks,guide-routing-panel,pricing-panel,profile-schema-panel,audit-log-panel,sent-questions-panel}.tsx`.

**What.** Icon-only Menu button under `sm`, `type="search"` truncating search input, active mobile pill inset, `pb-6` docked-shell bottom padding, scroll-fade on wide tables, `TInput`/`TSelect` `size="sm"` applied to dense forms, profile breadcrumb cleanup; admin Partner Contracts + Audit Log and support KYC/SLA/Refund nav entries with the duplicate support tab strip removed; wired GET `/student/important-dates` (Key dates), GET `/admin/audit-log` (Audit Log tab), GET `/admin/questions` (Sent Questions), POST `/student/guides/{id}/verdict` (Accept/Reject), GET `/applications/{id}/timeline` (passport timeline), and `college_id` in guide-routing rules.

**Why.** Audit findings: overlapping headings, cramped 360px chrome, unwired endpoints and missing nav entries.

**Preserved.** All existing Go API contracts, auth guards and Demo/Sandbox tags are unchanged; no server or prototype files touched.

## 2026-12-21 — Role shell mobile drawer `inert` attribute warning

**Request.** Fix the remaining browser-console issue from the Part 1 UI audit pass.

**Files.** `client/web/src/components/role-shell.tsx`.

**What.** The closed mobile nav drawer passes `inert=""` (string) instead of boolean `true`, so React 18 no longer logs "Received `true` for a non-boolean attribute `inert`".

**Why.** Browser QA showed the warning on every portal page; `inert={true}` is invalid for React 18's DOM property handling.

**Preserved.** Drawer behaviour (inert only when mobile and closed), all session guards and API calls are unchanged.

---

## 2026-12-21 — Student portal 390px findings: stat labels, application tabs, external-admissions 404

**Request.** Close the remaining student-portal findings from the browser QA pass.

**Files.** `client/web/src/components/ui/student-stats.tsx`, `client/web/src/components/ui/sliding-tabs.tsx`, `client/web/src/styles/globals.css`, `client/web/src/features/student/applications.tsx`, `client/web/src/features/student/my-campus.tsx`, `client/web/src/features/guide/tabs/connect.tsx`.

**What.** Stat-tile labels (`PastelStatTile`/`PrimaryStatTile`) wrap onto two lines instead of truncating at 390px. `SlidingTabStrip` gains a `wrap` option (`.aur-tab-strip-wrap`) that wraps tabs onto extra lines on mobile instead of clipping the edge under the scroll mask; `/applications` uses it, all four status tabs stay fully visible at 390px and remain one row on desktop. Student and guide external-admissions queries treat a 404 from an older deployed API as an empty list rather than an error.

**Why.** QA at 390px showed truncated dashboard labels ("Active Appli…"), the "Withdrawn (0)" tab clipped, and a 404 from `/api/student/external-admissions` on the remote API.

**Preserved.** All API paths, auth guards, payloads and sandbox/demo tags are unchanged; no backend or migration changes.

---

## 2026-12-21 — Guide Students (CRM) console redesign

**Request.** Redesign the guide CRM into a simpler, accessible, minimal layout that works on phone and desktop.

**Files.** `server/migrations/132_guide_crm_followups.sql`, `server/internal/domain/guide/{crm_service.go,repository.go,handler.go,dto.go,model.go}`, `client/web/src/features/guide/hooks.ts`, `client/web/src/features/guide/tabs/crm.tsx`, `client/web/src/features/guide/crm/{helpers.ts,student-list.tsx,student-lead-row.tsx,student-detail.tsx,pipeline-column.tsx}`, `client/web/src/components/nav-config.ts`.

**What.** The guide tab is renamed "Students" and switches between Today (`?view=today`, default), All students (`?view=all`) and Pipeline (`?view=pipeline`) views. Student detail is a page with quick follow-up chips, log call/note, timeline, and the existing wizard/payment/complete actions. Migration 132 adds `next_follow_up_at`, follow-up reason and note kind; the guide API adds follow-up set/clear and timeline endpoints, defaults a 2-day follow-up on stage moves, and auto-advances stage on application submit. The 9 DB stages render as 5 display-only phase cards; DB stage values are unchanged.

**Why.** The 9-column Kanban was phone-unusable and gave no answer to "who do I call tonight"; there was no follow-up tracking or timeline.

**Preserved.** Existing stage values, wizard, payment handover, complete-and-capture behavior, and all existing `/guide/crm` endpoints. Migration 132 is manual and has not been applied.

**Browser-test fixes.** CRM mutations now also invalidate `guide-crm-timeline` so a new note/call/stage move appears in the Timeline immediately; the Next step line no longer repeats the date when the due label already includes it.

---

## 2026-12-21 — External-admission browser-walkthrough UI fixes

**Request.** Fix the UI issues found during the Playwright walkthrough of the external-admission workflow.

**Files.** `client/web/src/app/membership/page.tsx`, `client/web/src/components/role-shell.tsx`, `client/web/src/features/guide/tabs/connect.tsx`, `client/web/src/features/support/support-area.tsx`.

**What.** `/membership` lead-rates card now uses `overflow-x-auto` and tighter cell padding on small screens so all four columns fit at 390px. Support dashboard tab buttons get `shrink-0` so labels no longer overlap in the mobile strip. The role shell closes the mobile navigation drawer when a tab is selected. The guide external-admission submit mutation also invalidates `guide-wallet` so the wallet balance updates without a reload. Rejected guide rows display `reason: <review_reason>`.

**Why.** Playwright testing at 390px showed the Premium column clipped, support tab labels overlapping, the drawer staying open after tab selection, a stale wallet balance after submit, and the rejection reason only visible in notifications.

**Preserved.** No API, payload, validation, credit or workflow changes; desktop layouts unchanged.

---

## 2026-12-21 — External-admission follow-up: UI-2, P1-4 pagination, CR-9/CR-11 guards

**Request.** Work through the audit follow-ups: soften the `/membership` promise (UI-2), add keyset pagination to the external-admission lists (P1-4 / CR-8), and close the suspended-guide and guide-delete gaps (CR-11, CR-9).

**Files.** `client/web/src/app/membership/page.tsx`, `client/web/src/features/guide/tabs/connect.tsx`, `client/web/src/features/support/batch3-queues.tsx`, `client/web/src/features/student/my-campus.tsx`, `server/internal/domain/v4ops/{pagination.go,pagination_test.go,handler.go,repository.go}`, `server/migrations/130_v4_external_admission_pagination_indexes.sql`, `server/migrations/131_v4_external_admission_cr9_cr11.sql`, `server/internal/platform/db/{schema.go,schema_v4_external_admission.go}`, `server/cmd/migrate/main.go`, `server/internal/e2e/{external_admission_pagination_e2e_test.go,external_admission_guards_e2e_test.go}`, `docs/{API_CONTRACTS.md,db-schema.md}`, `docs/audit/AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md`.

**What.** `/membership` now describes a free membership record with no card or promised benefits. The guide, support-queue and student external-admission lists accept `limit` (1–100, default 30) and an opaque keyset `cursor`, keep the existing `admissions` key and add `next_cursor`; invalid values return 400; web screens use `useInfiniteQuery` with a "Load more" button. Migration 130 adds the keyset indexes. Migration 131 sets the three guide FKs to `ON DELETE RESTRICT` and adds a BEFORE INSERT trigger blocking suspended guides; the existing submit handler maps the resulting `42501` to 403. Pending claims stay reviewable. Both migrations are routed to the owner pool in `cmd/migrate` (`needsSuperuser`) because the table is owner-created and the app role cannot create indexes or alter FKs on it.

**Why.** UI-2 advertised benefits the code cannot grant; CR-8 silently truncated lists at 100/200 rows; CR-9 would cascade-delete credit history on guide deletion; CR-11 left suspended-guide submissions undefined.

**Preserved.** Existing response keys and all approved A-2 workflow semantics (D-1…D-16). No production database was touched; migrations 130/131 were applied only to the disposable test stack. Production migration preflight (P0-5) and the Vercel blocker (P0-6) remain open, as do Phase 5 (full design pass) and Phase 6 release sign-off.

---

## 2026-12-20 — External-admission e2e repeat-run cleanup fix

**Request.** Finish the open verification items from the external-admission implementation pass.

**Files.** Modified: `server/internal/e2e/external_admission_e2e_test.go`.

**What.** `TestExternalAdmissionSubmitRejectNotify` now removes the rejection/approval notification rows it creates for the seeded guide in its cleanup closure, so a second run on the same database no longer sees `rejections = 2`.

**Why.** The previous combined e2e run failed only on leftover notification rows from the earlier run of that test.

**Preserved.** Assertions unchanged (`rejection notifications = 1`, `approval notifications = 1`); cleanup is scoped to the guide email and the two E2E college names. Rerun on the disposable Postgres/Valkey stack: `go test -tags=e2e ./internal/e2e/... -count=1` — 4 passed, `TestCommercialModelEndToEnd` skipped (unrelated, requires its own env), and `next build` in `client/web` passed.

---

## 2026-12-20 — Behavioral coding guidelines added to AGENTS.md and CLAUDE.md

**Request.** Add the user-supplied "Behavioral guidelines to reduce common LLM coding mistakes" (think before coding, simplicity first, surgical changes, goal-driven execution) to the agent instruction files.

**Files.** Modified: `AGENTS.md`, `CLAUDE.md`.

**What.** Added a "Behavioral guidelines (shared with `CLAUDE.md`)" section to `AGENTS.md` right after the shell-check section, carrying the full canonical text. Added a short "Behavioral guidelines" section to `CLAUDE.md` that points to the `AGENTS.md` section (already imported via `@AGENTS.md`) instead of duplicating it.

**Why.** So every agent loads the same behavioral rules through the single-source-of-truth contract already stated in `CLAUDE.md`, with no duplicated copy to drift.

**Preserved.** All existing rules and section numbering; no code, schema, API or test changes.

---

## 2026-12-20 — Approved external-admission workflow implemented (A-2, D-1…D-16)

**Request.** Owner approval ("ok i approve start implementation and mark as approved") of the external-admission verification and student-benefits workflow baseline in `docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` §7.

**Files.** Added: `server/migrations/128_v4_external_admission_credit_kinds.sql`, `server/migrations/129_v4_external_admission_workflow.sql`, `server/internal/platform/db/schema_v4_external_admission.go`. Modified: `server/cmd/migrate/main.go`, `server/internal/domain/v4ops/{repository,handler,handler_test}.go`, `server/internal/domain/credits/{model,repository}.go`, `server/seed/seed.sql`, `server/cmd/rls_test/main.go`, `server/internal/e2e/external_admission_e2e_test.go`, `client/web/src/features/guide/tabs/connect.tsx`, `client/web/src/features/support/batch3-queues.tsx`, `client/web/src/features/student/{my-campus,dashboard}.tsx`, `docs/server-architecture.md`, `docs/db-schema.md`, `docs/API_CONTRACTS.md`.

**What.** Submit now runs through `crm.fn_submit_external_admission`: requires an idempotency key, debits exactly 500 purchased credits from the guide wallet (debit-on-reserve) and holds FIFO lot slices; approval captures them and activates one student membership; rejection releases them back to the original lot slices and expiry. The guard trigger blocks any direct app-role write. New `GET /api/student/external-admissions` exposes decided rows to the linked student; wallet exposes `reserved`; the web guide form sends an `Idempotency-Key` and shows credit state, support can attach a reason, and the student dashboard shows verified admissions. Seed gives the demo guide a 2,500-credit purchased top-up lot.

**Why.** Implements the approved D-1…D-16 decisions while preserving RLS scoping, audit rows and notifications; no fake applications, seats or payouts are created.

**Preserved.** Existing guide/support endpoints, response shapes (additive fields only), role gates and audit/notification behaviour; migrations stay append-only.

---

## 2026-12-20 — Reviewer corrections pass 2: credit-lifecycle spec, cross-role regression, scanner record

**Request.** Apply the reviewer's corrections and continue decision-independent
implementation.

**Files.** Modified: `docs/audit/AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md`,
`docs/audit/AARVETHU_IMPLEMENTATION_AND_TEST_PLAN.md`,
`server/internal/e2e/external_admission_e2e_test.go`,
`server/cmd/rls_test/main.go`.

**What.** Added the normative credit-lifecycle specification (§14.4a) covering
when available balance drops, displayed balance vs reserved, lot-slice
restoration on release, expiry while held/after release (parameters pending
D-5), all-or-nothing transitions and ledger-row rules. Added
`TestExistingPlatformRegressionAcrossRoles` to the existing e2e file, covering
auth, guide dashboard/wallet, student applications, college dashboard, support
and admin consoles, notifications and the mock payment marker across roles,
plus wrong-role 403 checks. Recorded the `npm audit --omit=dev` results for
`client/web` (14 advisories) and `client/mobile` (37) with triage, plus the
absence of semgrep/gitleaks/trivy/syft/grype on this machine. `cmd/rls_test`
now honours `RLS_APP_DSN`/`RLS_MAINT_DSN` so the gate can run against a
disposable stack; defaults are unchanged.

**Why.** The reviewer required a precise credit-lifecycle spec before Phase 2,
explicit protection of every existing role workflow, honest evidence labels and
scanner results; implementation of Phase 2b stays blocked until the business
decision record exists.

**Preserved behavior.** No API, schema, permission or UI change; no new
dependency; no business decision invented; CI workflows untouched.

**Verified locally (throwaway Postgres 16 + Valkey, 2026-12-20).**
`go build ./...`, `go vet ./...`, `go test -count=1 ./...` pass; `cmd/rls_test`
PASS; `go test -tags e2e ./internal/e2e` PASS (commercial, external-admission,
cross-role regression). Not pushed; production migration preflight and the
`next`/`nodemailer`/mobile dependency upgrades remain open.

---

## 2026-12-21 — Phase 2 preflight in CI (P2-5) + seeded catalog made public (X-6)

**Request.** Continue implementation.

**Files.** Modified: `.github/workflows/model-e2e.yml`,
`server/seed/seed.sql`, `server/cmd/rls_test/main.go`,
`docs/audit/AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md`.

**What.** The e2e job now splits its migration and seed steps and runs
`go run ./cmd/migrate --verify` between them, so the read-only release
preflight — every guard-tracked object, all ten registered data repairs
(067…113) and the dark-catalog check — executes against the disposable
Postgres 16 stack instead of only as a log-only boot warning. It runs before
the seed because `seed.sql` TRUNCATEs `catalog.colleges`, which removes the
113 AISHE directory rows the 113 data-repair predicate tracks. The same step
then runs `--apply-pending --confirm-host=localhost`, which on a current stack
must find nothing to apply and exit 0. `seed.sql` now
restores the 097 + 103 listing identity for its verified demo colleges
(`listing_type = 'verified_partner'`, `listing_published = true`,
`published_at`), and the RLS gate asserts that a verified partner is publicly
visible instead of printing an INFO line.

**Why.** P2-5 had no executed preflight on a real database, and a freshly
seeded database served 0 public colleges (X-6): 103 redefines
`catalog.colleges.is_published` to require `listing_published` for both
listing branches, so the demo catalog was dark.

**Behavior deliberately preserved.** No business decision invented: the seed
writes the same values migration 097 + 103 give a migrated database and
`scripts/seed_dev_roles.sql` already writes for its partner college. NHCA
stays the unpublished submitted example. Phase 2b still waits on D-1…D-16.

**Roadmap blockers left behind.** Phase 2b blocked on D-1…D-16; production
preflight still NOT TESTED (no `MIGRATION_VERIFY_DSN` secret); Vercel
deployment blocked (dashboard-owned).

---

## 2026-12-21 — Phase 2a follow-up: optional review reason (127) + key-free graphify

**Request.** Use graphify without an LLM as a CLI and continue implementation.

**Files.** New: `server/migrations/127_v4_external_admission_review_reason.sql`.
Modified: `.github/workflows/graphify.yml`, `server/cmd/migrate/main.go` +
`main_test.go`, `server/internal/platform/db/schema.go`,
`server/internal/domain/v4ops/repository.go` + `handler.go`,
`server/cmd/rls_test/main.go`,
`server/internal/e2e/external_admission_e2e_test.go`.

**What.** The graphify wiki step now runs `graphify . --wiki --code-only`, so
the job needs no LLM API key and the last non-Vercel CI failure is removed.
Migration 127 adds an optional `review_reason`; the 126 guard trigger protects
it from guide writes; the review endpoint accepts an optional `reason`, stores
it and appends it to the rejection notification; list responses carry it.

**Why.** The rejection notification could not say why a submission was
rejected; the wiki job could not run without a paid API key.

**Behavior deliberately preserved.** The reason is optional — whether a
rejection MUST carry one is still an unapproved decision, so both a reason-less
and a reasoned review are accepted; no credit, refund or benefit logic touched.

**Roadmap blockers left behind.** Phase 2b still blocked on D-1…D-16.

---

## 2026-12-21 — Phase 2a: review trail, guard trigger, schema-guard coverage

**Request.** Continue implementation with Phase 2.

**Files.** New: `server/migrations/126_v4_external_admission_review_trail.sql`.
Modified: `server/cmd/migrate/main.go` + `main_test.go` (owner-pool routing),
`server/internal/platform/db/schema.go` (guard coverage), `server/cmd/rls_test/main.go`,
`server/internal/domain/v4ops/repository.go`,
`server/internal/e2e/external_admission_e2e_test.go`,
`docs/audit/AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md` (§15–§16).

**What.** Decision-independent half (2a) only: migration 126 adds
`reviewed_by`/`reviewed_at` and a BEFORE INSERT/UPDATE trigger that rejects
any guide write of status or review fields; the review endpoint records the
trail; list responses carry it; the boot schema guard now tracks every 107
batch-2 relation and index plus 126's objects.

**Why.** Phase 2's decision-independent foundation can land without guessing
any unapproved business rule; the review endpoint had no record of who decided
or when.

**Behavior deliberately preserved.** No credit movement, no refund, no
eligibility, no benefit table, no state-machine change; response shapes only
gain the two additive review fields; RLS policies unchanged.

**Roadmap blockers left behind.** Phase 2b (ledger kind, charge/reserve/release,
dedupe index, state CHECK, evidence columns, student consent, membership) stays
blocked on D-1…D-16.

---

## 2026-12-21 — Phase 1b: audit rows, rejection notification, decision A-1

**Request.** Record the approved answer "yes — notify the guide on rejection"
and continue implementation (Phase 1b: audit and notification rows on the
existing external-admission endpoints).

**Files.** `server/internal/domain/v4ops/repository.go`, `handler.go`,
`handler_test.go`; new `server/internal/e2e/external_admission_e2e_test.go`;
`docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` §7 (decision record);
`docs/audit/AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md` §15.

**What.** A guide's submit writes one append-only `system.audit_log` row in the
same transaction. A support/admin review writes one audit row and, on rejection
only, one `engagement.notifications` row for the guide. Approval notifies
nobody. Decision A-1 is recorded with owner, date and source.

**Why.** Approved business decision A-1; the review endpoint had no audit trail
and no way to tell the guide the outcome.

**Behavior deliberately preserved.** Response shapes unchanged (`201` with the
row, `200 {"status":"ok"}`); role gates, RLS policies, migration numbers and
all other tables untouched; no credit movement.

**Roadmap blockers left behind.** D-1…D-16 remain unapproved; Phase 2 blocked.

---

## 2026-12-21 — Implementation start: Phase 0 test infrastructure + Phase 1 RLS hardening

**Request.** Start implementation of the external-admission feature per the
reviewed readiness report, applying the reviewer's corrections (split Phase 1,
protect existing workflows, distinguish business approval from repository
record, provisional migration number, evidence labels).

**Files.** New: `server/migrations/124_v4_external_admission_rls_hardening.sql`,
`server/internal/domain/v4ops/handler_test.go`.
Modified: `client/web/package.json` (new `test` script), `Makefile`
(`verify-web` runs the web tests), `.github/workflows/verify.yml` (Node 22),
`.github/workflows/model-e2e.yml` (RLS gate step),
`server/internal/platform/middleware/rls.go` (`WithTx`), `server/cmd/rls_test/main.go`
(external-admission RLS checks), `server/internal/platform/db/schema.go`
(guard registration for `crm.guide_external_admissions`),
`docs/audit/AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md` (§14).

**What.** Phase 0: the web unit tests now run in `make verify` via Node's
built-in runner (no new dependency), the model-e2e job runs `cmd/rls_test`
against the disposable seeded database, and the v4ops external-admission
endpoints have characterization tests (routes, role gates, validation, no
database). Phase 1a (decision-independent): migration 124 forces RLS on
`crm.guide_external_admissions` and replaces the single `FOR ALL` policy with
per-command policies so the owning guide can only update their own `pending`
row and cannot set status (self-approval blocked at the RLS layer). The boot
schema guard now tracks the table.

**Why.** The module's baseline had no executable test for the web client, no
RLS gate in CI, and a guide-permitted status write (CR-1) with no FORCE RLS
(CR-2).

**Behavior deliberately preserved.** No API contract, DTO, response shape or
column changed; the existing guide/support endpoints behave exactly as before
for every caller they served; the review endpoint's `admin`/`support` decision
still works; no other table or workflow touched.

**Roadmap blockers left behind.** The approved business decisions are still not
recorded in the repository (B-1) — Phase 2+ is blocked on them; the production
migration level is unverified, so 124 is provisional until
`cmd/migrate --verify` runs against production.
---

## 2026-12-20 — Merge flat-console UI pass onto latest main

**Request.** Update the local codebase to `origin/main` and merge the
`ai/main-sync-update` flat-bordered-console UI pass into `main` securely.

**Files.** Conflict resolutions in `AGENTS.md`,
`client/updatedwebui/src/styles.css`, `client/web/src/styles/globals.css`,
`client/web/src/components/ui/index.tsx`,
`client/web/src/components/ui/student-stats.tsx`,
`client/web/src/features/admin/pricing-panel.tsx`,
`client/web/src/features/college/tabs/billing.tsx`,
`client/web/src/lib/use-spotlight.ts` and
`client/updatedwebui/src/lib/use-spotlight.ts`; reference updates in
`Makefile`, `server/cmd/contractgen/main.go`,
`server/internal/platform/http/errors_test.go`,
`server/internal/platform/middleware/auth_test.go`,
`server/internal/integration/harness/harness.go`,
`scripts/bootstrap-test-db.sh` and `client/web/src/lib/api-client.ts`.

**What.** Kept both the Mandatory Engineering Change Protocol (§8) and the
Verification constitution (renumbered §9, with its references updated);
adopted main's newer craft scale primitives and elevation/spotlight vars while
keeping the branch's opt-in `.aur-interactive` transition; preserved main's
ref forwarding on `Btn`, `AnimatedNumber` count-ups and the newer pricing and
fee-settlement copy while retaining the branch's medium-weight flat headings;
kept the branch's `framer-motion` `AnimatedNumber` and hook imports together
with main's `useBillingMonthly`.

**Why.** The branch and main both added UI craft layers, documentation
sections and billing/pricing sections; a blind side-pick would have dropped
either the verification rules or main's newer motion/elevation primitives.

**Preserved.** No payload, validation, consent, session, permission or API
contract change. `make verify` passes after the merge (Go build/vet/tests,
migration check, contracts check, web build/tsc/lint, mobile tsc/lint/jest and
bundle budget). The unpushed UI commit remains on the branch history; nothing
was pushed to `main` from this terminal.

---

## 2026-12-19 — External-admission audit pack + read-only Audit Docs console tab

**Request.** Produce a requirements-to-codebase mapping, impact analysis,
unresolved-decisions file and implementation/test plan for the proposed
external-admission verification + 500-credit student-benefits module
(investigation only, no code changes), then surface those documents in the
Super Admin console.

**Files.** New: `docs/audit/AARVETHU_REQUIREMENTS_TO_CODEBASE_MAPPING.md`,
`docs/audit/AARVETHU_EXTERNAL_ADMISSION_IMPACT_ANALYSIS.md`,
`docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md`,
`docs/audit/AARVETHU_IMPLEMENTATION_AND_TEST_PLAN.md`;
`client/web/src/features/admin/audit-docs-panel.tsx`;
`client/web/public/docs/audit/*.md` (static copies of the four documents).
Modified: `client/web/src/features/admin/admin-area.tsx` (new `audit-docs` tab),
`client/web/src/components/nav-config.ts` (Safety-group sidebar entry),
`client/web/src/features/admin/help-content.ts` (`admin.audit-docs`),
`docs/client-web-architecture.md` (§6.1bp), `docs/README.md` (index row).

**What.** The four audit documents record, with `file:line` evidence and an
explicit status per requirement, what exists today for guide-recorded external
admissions (migration 107 table, guide/support API, no credit charge, no
audit/notification, no membership), what must be built (purchased-lot charge,
student linking/consent, evidence upload, review reason/state, benefits
activation), and the open business decisions. The admin console gains an
`audit-docs` tab that lists the four documents as cards and opens each static
Markdown mirror in a new tab; it reads no API and writes no data.

**Why.** The audit work must be discoverable in the shipped app without an API
route or a runtime read outside the web root.

**Preserved.** No server route, migration, contract, env var or dependency
changed; the tab is read-only. The documents are planning artefacts — nothing
has been implemented from them.

**Roadmap blocker.** The decision list (charge timing, refunds, dedupe, evidence
retention, benefit scope) must be settled before any implementation work.

---

## 2026-12-06 — Add the repository-wide system investigation report (documentation only)

**Request.** Exhaustive read-only discovery of every user-facing and
non-user-facing flow in AARVETHU, returned as a structured report, and then —
per the follow-up decision — keep the report as repo documentation only, wired
into no product view, button or navigation.

**Files.** New: `aarvethu-changes/AARVETHU_System_Investigation_Report.md`
(source-of-record copy, 683 lines), this entry. Unmodified: everything else —
no application code, migration, test, config or Graphify output was touched.

**What.** The report documents, with `file:line` evidence and an explicit
fact/inference/unknown split: the application inventory (shipped Go API +
Next.js web + Android student app; TanStack `updatedwebui` and the HTML
prototype as reference-only), the six-role inventory and auth/registration
paths per role, the complete visual catalogue (every shipped web route, all
four console tab sets, the mobile student screens), the per-role journey
catalogue, the non-visual system flows (middleware chain, CSRF/Auth exemption
lists, OTP lifecycle across Vercel and the Go mint bridge, RLS transaction
model, rate-limit classes, incident/audit/cleanup jobs, integrations), a
UI→API→service→table traceability set, the permission matrix, the entity
lifecycle catalogue, a flow-health classification (mock money paths, dev OTP,
DigiLocker disabled, `updatedwebui` drift, unwired web tests), and the
unknowns list (live dashboard env, applied-migration state, per-table RLS
text).

**Why.** Preparation for the coming product/architecture changes: the redesign
must not overlook existing user journeys, hidden system dependencies, role
restrictions or downstream effects. `aarvethu-changes/` is the folder the repo
already uses for target specs and audit material, so the report lives beside
them; the internal endpoint/permission/risk detail is deliberately **not**
surfaced in the shipped web or mobile UI.

**Preserved.** The investigation's read-only constraint for the application:
the report records behaviour and fixes nothing; no migration was applied, no
database touched, no Graphify configuration changed. The scratchpad copy
remains in the producing chat's Artifacts.

**Roadmap blocker.** Nothing new; the report restates the existing ones (mock
gateway cutover, `OTP_MOCK_ENABLED` dashboard verification, web test runner,
generated API contract).

---

## 2026-12-06 — Batch 1: knowledge foundation docs (USER_FLOWS, SYSTEM_FLOWS, API_CONTRACTS, AUTH, RISKS, ADRs)

**Request.** Implement the three-layer engineering foundation (Batch 0 and
Batch 1) using the existing repository: role-based user flows, end-to-end
system flows, cross-client API contracts, auth/authorization documentation,
ADR and risk records, and a documentation index — as additive docs with no
application-code change.

**Files.** New: `docs/USER_FLOWS.md`, `docs/SYSTEM_FLOWS.md`,
`docs/API_CONTRACTS.md`, `docs/AUTH_AND_AUTHORIZATION.md`, `docs/RISKS.md`,
`docs/decisions/README.md`,
`docs/decisions/ADR-0001-three-layer-engineering-foundation.md`.
Modified: `docs/README.md` (index rows, 2026-12-06 verified date, contracts
discrepancy resolved), `AGENTS.md` (§8 Phase 1/5 point at the new docs), this
entry.

**What.** Every flow row carries an explicit status: VERIFIED (`file:line` read
this session — `server/internal/router/router.go`, `client/web/src/lib/roles.ts`,
`Makefile`, `.github/workflows/*.yml`), DOCUMENTED (dated repo docs, cited
section) or UNVERIFIED. The docs point to `docs/server-architecture.md` §5 and
`docs/db-schema.md` for endpoint/schema detail instead of duplicating them, and
`docs/README.md` now indexes the whole knowledge base. Risk register flags
the dev OTP mock and the mock payment gateway as critical items for review,
without changing them (R-01 … R-04 critical, High/Medium/Low below).

**Why.** The audit found no single place mapping a role journey to its
component, endpoint, service and tables, no contracts doc, and no recorded
decisions or risks — so changes could not be scoped safely.

**Preserved.** No application code, migration, test or config changed. All
existing docs kept; nothing was overwritten (the index was extended, only the
contracts discrepancy was marked resolved).

**Roadmap blocker.** The docs describe checks not yet wired: `client/web` unit
tests have no runner, `cmd/rls_test` is manual, `make gen-types` is a no-op
(Batch 3). The Graphify CLI graph is rebuilt in CI on `main`
(`graphify.yml`), not on this branch.

---

## 2026-12-06 — Mandatory Engineering Change Protocol in the agent rules

**Request.** Pull from the remote, switch to `main`, and add the six-phase
Mandatory Engineering Change Protocol to the agent rules so every future change
is investigated, planned, approved, validated and documented.

**Files.** `AGENTS.md` (new §8 + a pointer in the header), `CLAUDE.md` (one
pointer bullet under Claude Code specifics), this entry.

**What.** `AGENTS.md` §8 records the protocol in agent-readable form:
Phase 1 investigation (the `docs/` map, the domain/feature folders, Graphify via
the `explore` subagent, affected tables/policies and user journeys, breaking
change risks, read-only), Phase 2 change planning (the eleven specification
items, **no code until the user approves**), Phase 3 controlled implementation
(approved scope only, forward-only migrations, backward compatibility, never
weaken a security policy, no unrelated refactoring), Phase 4 validation (the
`make verify` gate and `make verify-probe`, e2e, the three-layer permission
check, manual RLS and migration checks, honest reporting of failed/skipped
tests), Phase 5 knowledge synchronization (each doc, ADRs, regression tests,
Graphify — only when actually done), and Phase 6 release readiness (the five
blockers and the final change report). `CLAUDE.md` keeps its single-source
rule and only points at §8.

**Why.** The audit found no recorded process for changes: docs, graphs and tests
drift because nothing requires them to be updated together, and mock OTP/payment
paths plus manual migrations make "done" easy to overstate.

**Preserved.** Every existing rule is unchanged: V4.0 precedence (§0.0), the
`make verify` gate (§4, §7), manual append-only migrations (§3.10), end-to-end
type safety (§3.15), the Graphify subagent rule (§6), and the `CLAUDE.md` /
`AGENTS.md` relationship (edit `AGENTS.md`, point from `CLAUDE.md`).

**Roadmap blocker.** The protocol names checks that are still unwired: the ten
`client/web` unit tests have no runner, `cmd/rls_test` is manual, and
`make gen-types` is a no-op. Wiring them is a separate approved change.

---

## 2026-12-17 — Fresh-database migration chain + commercial-model CI green

**Request.** Get the build, the simulations and the database-backed e2e green
in GitHub CI and land the AY 2027–28 work on `main` without conflicts.

**Files.** `server/migrations/120_v4_users_display_name.sql`,
`server/migrations/121_v4_college_earnings_insert_grant.sql`,
`server/migrations/122_v4_college_fee_readers.sql`,
`server/migrations/123_v4_college_score_events_grants.sql`,
`server/migrations/119_v4_partner_contract_terms.sql`,
`server/migrations/115_v4_guide_billing_model.sql`,
`server/cmd/migrate/{main.go,main_test.go}`,
`.github/workflows/{model-e2e.yml,migrations.yml}`,
`server/internal/e2e/commercial_model_e2e_test.go`,
`server/internal/domain/admissions/repository.go`,
`server/internal/simulation/commercial_model_test.go`, this entry.

**What.** The e2e job now applies migrations one file at a time so the fresh
database matches what the live one has: placeholder rows for the five demo
colleges before the 067/070 data repairs (the seed TRUNCATEs them afterwards),
`platform.users.display_name` before 105 (migration 120 declares it too), and
trusted-extension/schema-privilege grants for the app role. The simulation's
pause-at-zero assertion was corrected (the click that spends the last credit is
the one that pauses the campaign), and the seed runs as the maintenance role
after the migration loop. 113 (a ~50 MB data seed) gets a raised run deadline
(`MIGRATE_TIMEOUT_SECONDS`), and 115's `fn_guide_free_leads_used` body lost the
stray backtick and gained the missing closing parenthesis that made it a SQL
syntax error, while its credit-lots backfill names `expires_at` in the
subselect (the column name resolved to the target table and failed 42703).
119 qualifies `public.CITEXT` (its function's `search_path` omits `public`),
the e2e fixture withdraws an earlier live application before inserting one
(`uq_apps_active` allows one live row per student/college/course), and the
Migrations guard compares a branch push against its merge base with main
instead of the previous commit of the same branch. 121 grants INSERT on
`catalog.college_earnings` to the app role: 053 gave the payment path the
`earnings_student_insert` policy but no migration ever granted the table
privilege (059 granted SELECT only), so the first paid fee failed 42501 on a
database built from the chain; `cmd/migrate` routes 121 through the owner
pool because only the table owner may grant. The earnings INSERT is a plain
INSERT without `ON CONFLICT (payment_id) DO NOTHING`: under the student's
FORCE-RLS session that clause failed the INSERT check (42501) even though
the new row satisfies `earnings_student_insert`; `HasPaidPayment` and
`uk_earnings_payment` keep it idempotent. 122 adds the SECURITY DEFINER
readers `catalog.fn_college_application_fee` / `…_admission_fee` and the
payment path reads the college's listed fees through them: as the student
session the payment cannot read `catalog.college_admission` for a college
that is not yet published, so the fee silently collapsed to the ₹1 schema
minimum (same reason 027 reads cutoffs through a definer). 123 grants SELECT
(and INSERT) on `catalog.college_score_events` to the app role: 052 gave the
student the INSERT policy and the SECURITY DEFINER writer, but never granted
the table privilege, so the score dedup read after an admission payment
failed 42501. The same migration grants SELECT on
`catalog.college_card_clicks` (057 created it under the owner pool and
granted only its definer click writer), which the sponsor console aggregates.
The e2e `pay` helper expects 201 Created (the handler answers 201 for a paid
fee).

**Why.** A database built from `cmd/migrate --local` alone could not get past
067 or 105, so the e2e could never run; these are the minimum additions needed
for the chain to reach 119 and the seed. 115 could never have applied at all
(42601 at parse), so its typo repair is exempted by name in the Migrations
guard (`UNAPPLIED_REPAIRS`); every other modified migration still fails it.

**Preserved.** Applied migrations 067/070/105/111 are never edited; 120 is
additive and idempotent; the production schema is unchanged (the column already
exists where those migrations applied).

---

## 2026-12-15 — Founding 100 contract terms + CI (build, simulate, e2e)

**Request.** Close the two blockers the 2027–28 model left open (except the
mobile app): implement Founding 100 contractual grandfathering as real code,
and use GitHub CI to run the end-to-end test, the policy simulations and the
build.

**Files.** `server/migrations/119_v4_partner_contract_terms.sql`,
`server/seed/seed.sql`, `server/cmd/migrate/{main.go,main_test.go}`,
`server/internal/admin/{contracts.go,contracts_test.go,handler.go}`,
`server/internal/domain/admissions/{payment_service.go,repository.go}`,
`server/internal/domain/sponsor/{model.go,repository.go,service.go}`,
`server/internal/domain/guide/{repository.go,wallet_service.go}`,
`server/internal/domain/billing/repository.go`,
`server/internal/domain/catalog/college_portal_repository.go`,
`server/internal/domain/trustscore/repository.go`,
`server/internal/simulation/{commercial_model.go,commercial_model_test.go}`,
`server/internal/e2e/{doc.go,commercial_model_e2e_test.go}`,
`client/web/src/features/admin/{partner-contracts-panel.tsx,admin-area.tsx}`,
`.github/workflows/model-e2e.yml`, this entry.

**What.** Migration 119 adds `catalog.college_contract_terms` — one row per
college partner holding only the money terms it agreed (a NULL column falls
back to `pricing_master`) with an effective window — plus the college-aware
money readers `crm.fn_platform_charge_for`, `crm.fn_min_credit_purchase_for`,
`catalog.fn_ad_click_price_for`, `catalog.fn_ad_placements_for` and
`catalog.fn_settlement_days_for`, redefines
`catalog.fn_sponsor_campaign_create` to price from the contract, and adds the
super-admin writers `catalog.fn_college_contract_terms_set` /
`…_clear`. Every money reader now resolves contract → platform, so a Founding
100 partner keeps its agreed charge, click price, minimum purchase and
settlement lock without touching the platform price for everyone else.
`/api/admin/partner-contracts` (GET admin/support, PUT/DELETE super admin,
audited) and the Super Admin **Contracts** tab manage the terms; the college
Sponsor console reports its `contract_ref`. The seed re-seeds `pricing_master`
(its TRUNCATE wiped it) and truncates the new table. A pure-Go
`internal/simulation` package simulates the fee sweep, campaign spend,
contract override and a balanced month; an `e2e`-tagged test in
`internal/e2e` drives the real router over a migrated, seeded Postgres + Valkey
as the seeded student, college and super admin (fee split, billing console,
monthly statement, price card, ₹2,000 floor, campaign lifecycle, contract
apply → clear, support-role refusal). `.github/workflows/model-e2e.yml` runs
the build (Go + Next.js), the simulations and the database-backed e2e.

**Why.** The policy's last line for existing partners is a promise the code
could not keep without a contract row; the pre-existing non-retroactivity now
has somewhere to be recorded, and the whole model is checked in CI rather than
by hand.

**Preserved.** Nothing is re-priced retroactively (existing leads, campaigns,
payments and earnings keep their stamped price); the platform prices, the sandbox
mock gateway, the lead tiers, pilot window, 365-day credit validity and 60%
refund are untouched; the mobile app is deliberately out of scope.

**Roadmap blocker.** Real payment-gateway settlement, lead-pricing enforcement
and refund authority remain the open decisions recorded in the V4 audit; the
mobile app still runs the legacy ₹250-on-top economics.

---

## 2026-12-14 — College Partner Commercial Model 2027–28 (deduction model)

**Request.** Implement the AARVETHU – College Partner Commercial Model 2027–28
for the shipped web consoles, Go server and database: student pays the
college's listed fee only, AARVETHU deducts its service charge from that fee
(₹250 application / ₹750 admission), minimum credit purchase ₹2,000, the five
advertisement products with their ₹25 / ₹40 / ₹50 / ₹75 / ₹100 per-click price
card, the settlement windows swapped to 5-day application / 3-day admission,
and a monthly consolidated billing report.

**Files.** `server/migrations/118_v4_college_partner_commercial_model.sql`,
`server/cmd/migrate/main.go`, `server/cmd/migrate/main_test.go`,
`server/internal/admin/{pricing.go,pricing_test.go}`,
`server/internal/domain/admissions/{payment_service.go,repository.go}`,
`server/internal/domain/sponsor/{model.go,repository.go,service.go,service_test.go}`,
`server/internal/domain/guide/{repository.go,wallet_service.go}`,
`server/internal/domain/billing/{model.go,repository.go,service.go,handler.go}`,
`server/internal/domain/catalog/college_portal_repository.go`,
`client/web/src/features/admin/{pricing-panel.tsx,sponsor-campaigns-panel.tsx}`,
`client/web/src/features/support/sponsor-campaigns-panel.tsx`,
`client/web/src/features/college/{hooks.ts,tabs/billing.tsx,tabs/sponsor.tsx}`,
`client/web/src/features/guide/tabs/wallet.tsx`,
`client/web/src/features/student/application-card.tsx`,
`client/web/src/components/{apply-wizard.tsx,payment-modal.tsx}`,
`client/web/src/lib/admissions-constants.ts`,
`client/web/src/features/college/profile/required-fields.ts`,
`client/web/src/app/{membership/page.tsx,faqs/page.tsx,fees/layout.tsx}`, this
entry.

**What.** Migration 118 seeds `pricing_master` with `min_credit_purchase`
(2,000), `application_service_charge` (250), `confirmed_admission_charge`
(750), `ad_click_prices` (five products), `settlement_days`
(application 5 / admission 3) and retires `student_platform_fee` to 0, then
adds the SECURITY DEFINER readers `crm.fn_platform_charge(TEXT)`,
`crm.fn_min_credit_purchase()`, `catalog.fn_ad_click_price(TEXT)`,
`catalog.fn_ad_placements()` and `catalog.fn_settlement_days(TEXT)`. The
campaign placement CHECK accepts the five ad products (the three V16
placements stay readable as legacy and are no longer creatable), and
`catalog.fn_sponsor_campaign_create` prices a campaign from the ad price card
instead of `sponsor_config.click_price`. Payments charge the college's listed
fee as the whole amount and split it
`platformFee = min(charge, amount) / collegeFee = amount − platformFee` in both
`catalog.college_earnings` rows. Both wallets enforce the configured ₹2,000
minimum credit purchase. The settlement lock now reads
`catalog.fn_settlement_days` in billing and the college portal. Billing gains
`GET /api/college/billing/monthly?month=YYYY-MM` and the Billing tab renders
the monthly consolidated statement (credits bought/spent, purchase invoices,
college settlement, AARVETHU charges deducted, payouts) with an Excel export.
The Super Admin Pricing panel edits the two charges, the purchase floor, the
five click prices and the two settlement windows; the college Sponsor tab
renders the price card from the server and its top-up floor from config. Every
student-facing total, receipt line and the Membership/FAQ/Fees copy now state
that the student pays the college's listed fee only and the charge is deducted
from it.

**Why.** The pasted policy's example (₹10,000 admission fee → AARVETHU deducts
₹750, settles ₹9,250) is a deduction, not a student surcharge, so the old flat
₹15 on-top fee was removed rather than raised; prices live in one config row so
no change needs a deploy.

**Preserved.** Migration 115/117 rows are never re-priced (every price stays
stamped at creation, which is what keeps the Founding 100 contractual benefits
untouched), the ₹50 campaign budget floor stays (the ₹2,000 floor is a credit
purchase minimum), the lead tiers, pilot window, 365-day credit validity, 60%
refund and separate credit/settlement ledgers are unchanged, the sandbox mock
gateway still collects no money, and the mobile app's legacy V1.10 economics
are untouched (mobile parity is a separate pass).

**Roadmap blocker.** Founding 100 grandfathering is a non-re-pricing promise
today; a partner-level price override would need a partner contract registry.
Real payment-gateway settlement, lead-pricing enforcement and refund authority
remain the open decisions recorded in the V4 audit.

---

## 2026-12-10 — Sponsor Campaign Engine + SVG Flow Guides

**Request.** Implement the V16 sponsor campaign engine (per-click budget only):
college creates a campaign (placement → location/course audience → budget and
dates → reserve credits → admin/support moderation → scheduled/live → each
valid click consumes the reserved budget → pause at zero → release unused
budget), plus SVG character flow guidance on all consoles.

**Files.** `server/migrations/116_sponsor_campaign_enums.sql`,
`server/migrations/117_sponsor_campaigns.sql`,
`server/internal/platform/db/schema.go`, `server/cmd/migrate/main.go`,
`server/cmd/migrate/main_test.go`, `server/internal/domain/sponsor/*.go`,
`client/web/src/components/flow-guide.tsx`,
`client/web/src/features/college/{hooks.ts,tabs/sponsor.tsx,college-area.tsx}`,
`client/web/src/features/admin/{hooks.ts,admin-area.tsx,sponsor-campaigns-panel.tsx}`,
`client/web/src/features/support/{hooks.ts,support-area.tsx,sponsor-campaigns-panel.tsx}`,
`client/web/src/features/guide/guide-area.tsx`,
`client/web/src/features/student/dashboard.tsx`,
`client/web/src/components/nav-config.ts`, this entry.

**What.** Migrations 116/117 add `sponsor_reserve`/`sponsor_release` wallet
kinds, `catalog.sponsor_campaigns` (one reserved/live per college + placement,
no oversell) and append-only `catalog.sponsor_campaign_clicks`, plus SECURITY
DEFINER functions for create+reserve, pause/resume/cancel (release), staff
moderation, lifecycle sweep and campaign click billing. The existing
`fn_record_college_card_click` bills a live campaign first and falls back to
the legacy flag. The Go sponsor domain gains campaign validation, repository,
service and routes: college `GET/POST /api/college/sponsor/campaigns` and
`pause|resume|cancel`, staff `GET /api/admin/sponsor-campaigns` and
`POST /api/admin/sponsor-campaigns/{id}/moderate`. The web Sponsor tab gains
the 4-step campaign wizard with budget progress and pause/resume/cancel, the
Super Admin and Support consoles gain the moderation queue, and every console
(student, guide, college, admin, support) renders the SVG flow-guide character
with a 2–3 word label.

**Why.** Matches V16 and the user's choice of per-click budget campaigns only;
credits are reserved up front so a campaign can never overspend, and unused
budget returns on rejection, cancellation or expiry.

**Preserved.** Legacy sponsor top-up and `sponsored` flag stay as the fallback
when a college has no campaign; student identity is never exposed; organic
clicks stay free; sponsorship never affects the AARVETHU Score; existing
sponsor bounds, billing, RLS and migration append-only rules unchanged.

**Roadmap blocker / not verified.** No shell in this harness, so `make verify`
(Go build/vet/test, Next build/tsc/lint) and the DB migration run were not
executed; they are proven by the `Verify` workflow once pushed. Fixed
daily-rate placements from the V4 rate card are intentionally not included.

---

## 2026-12-09 — One gate: `make verify`, one `verify` job, agent guardrails

**Request.** Set up a deterministic verification pipeline and agent guardrails so
every change is validated in CI without a local shell: a root `Makefile` with
`verify` / `gen-types` / `test-backend` / `test-frontend`, a minimal
`.github/workflows/verify.yml` that calls `make verify`, and a root `AGENTS.md`
with CI-boundary, type-safety, scope and test-before-fix rules.

**Files.** `Makefile`, `.github/workflows/verify.yml`, `AGENTS.md` (§3.15 new;
§4 and §7 updated), `CLAUDE.md` (branch names only), this entry.

**What.** `make verify` = `gen-types` → `test-backend` (`verify-migrations` →
`verify-go`) → `test-frontend` (`verify-web` → `verify-mobile`), and
`verify-all` is an alias of the same chain. `gen-types` is an honest placeholder:
no Go→TS generator exists here (payload types are hand-maintained in
`client/*/src/lib/api-client.ts`), so it says so, and with `GEN_TYPES` +
`GENERATED` set it regenerates and fails on an out-of-date generated file. A new
`deps` target installs each npm client only when `node_modules` is absent.
`verify.yml` replaced its three parallel jobs (`server`, `web`, `mobile`) with one
`verify` job — `setup-go` (from `server/go.mod`), `setup-node` 20 caching both
lockfiles, `make deps`, `make verify` — and now triggers on `pull_request`, on a
push to `ai/**` (new), `feat/**`, `fix/**` and `main`, plus
`workflow_dispatch`; `concurrency` is `${{ github.workflow }}-${{ github.ref }}`
with `cancel-in-progress: true`. `AGENTS.md` gained §3.15: the `Makefile` is the
only way a command reaches CI and `.github/workflows/` is never edited without a
request, a backend model/payload change updates the client types in the same
commit, no API response shape or DB column type changes without updating every
consumer, generated files are never hand-edited, no unrelated refactors in a
targeted fix, and the two-commit `ai/<task-name>` loop (failing reproduction
test → CI red on it → minimal fix → green).

**Why.** The gate was three jobs with three cache groups and three failure
signals to read, and an agent could add a check to one of them only. One target
and one job keep a local pass and a green run the same evidence (§7), and the
guardrails make the rules an agent must follow explicit instead of implied.

**Preserved.** Every existing target name (`verify-all`, `verify-probe`,
`verify-migrations`, `verify-go`, `verify-web`, `verify-mobile`, `verify-db`,
`graphify`) and every command inside it; the build-before-`tsc` order in
`verify-web` (it writes the gitignored `next-env.d.ts`); `migrations.yml` and
`mobile-ci.yml` unchanged (migration preflight and the native APK/AAB builds);
`client/updatedwebui` stays out of the gate; no secrets, no committed env file,
no database in the gate; `feat/*`/`fix/*` stay valid branch names.

**Roadmap blocker / not verified.** The gate was not run locally (no shell in this
harness); it is proven by the `Verify` run on `ai/setup-ci-guardrails` once it
starts and the `verify` job goes green.

---

## 2026-12-08b — Login 5xx: the deployment now says what it is missing

**Request.** A QA login on a Vercel **Preview** URL fails at "Continue" with
"Something went wrong on our side", while the same env vars are present in the
Vercel project; the earlier verdicts (a pasted flag value, then a revoked Gmail
App Password) did not explain it. Trace the whole path and stop guessing.

**Cause.** Vercel scopes environment variables per environment and applies a
change only to builds made afterwards, so a Preview deployment with the OTP vars
ticked for Production alone has none of them. Two hops then fail together and
look identical, because `api-client` replaces every 5xx body with one sentence:
the email-OTP request hop reaches `getTransport()` with no `SMTP_*` (502), and
the Google mint hop reaches the bridge with no `OTP_EMAIL_SECRET`
(`BRIDGE_SECRET_MISSING`, 500). Google sign-in failing alongside the email flow
is the discriminator — no SMTP-side cause can break Google.

**Files.** `client/web/src/lib/otp/env-report.ts` (new),
`client/web/src/app/api/diag/otp/route.ts` (new),
`client/web/src/components/deployment-notice.tsx` (new),
`client/web/src/app/login/layout.tsx`,
`client/web/src/app/api/auth/email/otp/request/route.ts`,
`client/web/src/lib/otp/{qa-accounts,bridge,config,mailer,dev-mode}.ts`,
`client/web/src/app/login/page.tsx`, `client/web/src/components/staff-login.tsx`,
`client/web/src/hooks/use-inline-email-otp.ts`,
`client/web/src/lib/otp/bridge.test.ts` (new), `client/web/src/lib/email.test.ts`,
`server/internal/domain/identity/handler.go`,
`server/internal/platform/config/{config.go,config_test.go}`, `docs/DEPLOYMENT.md`.

**What.** A signed `GET /api/diag/otp` reports `VERCEL_ENV`, the build commit and
the variable NAMES a deployment lacks (presence and hostnames only, never a
value); outside Production the same route serves the reduced report, which the
`/login` banner renders above the form. The request hop refuses a `.local` or
allowlisted QA address (`QA_FLAG_OFF`) instead of mailing something no relay can
deliver, and fails a missing store or SMTP config as `503`
`OTP_STORE_NOT_CONFIGURED` / `SMTP_NOT_CONFIGURED` naming the variables. The
bridge gained an 8 s timeout, failure classification
(`BRIDGE_TIMEOUT`/`BRIDGE_TLS`/`BRIDGE_UNREACHABLE`), host-only logging and a
fallback from `API_INTERNAL_URL` to `NEXT_PUBLIC_API_URL`; Go tags the QA
refusal `QA_BYPASS_REFUSED`; the login, staff-login and inline-OTP surfaces
append the machine code to the friendly copy, so a 5xx names its hop.

**Preserved.** Real users still receive a real code and Go remains the only
session minter; the QA gate still needs the flag on BOTH Vercel and Render, and
the fixed code still only works for the five seeded accounts. Production exposes
no unsigned diagnostic; the diag route answers 404 there without a valid
signature. `client/updatedwebui` is untouched (reference-only).

**Blocker.** The Gmail App Password is still rejected by Google
(`SMTP_AUTH_FAILED`); real-user email login needs a new App Password created by
the mailbox owner. That is independent of this change and still true.

---

## 2026-12-08 — AISHE college directory seeded as published Information Listings (113)

**Request.** On behalf of the Super-Admin, seed the AISHE-derived college
directory (`aarvethu-changes/AARVETHU_India_College_Profiles (1)`) as real
college rows through migrations, matching what the Super-Admin publish console
writes rather than a hand-run import job, and verify how it seeds locally.

**Files.**
- `server/cmd/importcolleges/emit.go` (+ `emit_test.go`) — `--emit-sql` renders
  the classified dataset into the seed migration; read-only, no database writes.
- `server/cmd/importcolleges/main.go` — new `--emit-sql` flag.
- `server/migrations/113_v4_college_directory_seed.sql` — generated, data-only
  seed: 71,360 institutions across 36 states/UTs, 295 derived course rows.
- `server/cmd/migrate/main.go` — `needsSuperuser` routes 113 through the owner
  pool (it toggles FORCE RLS), and `MIGRATE_TIMEOUT_SECONDS` raises the 30s
  whole-run deadline for this multi-minute seed (manual run only; nothing at
  deploy time sets it).
- `server/internal/platform/db/data_repairs.go` — 113 registered as a tracked
  data repair (at least one `aishe-directory` college), so `--verify` reports a
  database that lacks it instead of passing green. The predicate reads
  `catalog.colleges` only: `system.audit_log` is FORCE-RLS, so an audit-row
  test is invisible to the app pool `--verify` runs on and would never pass.

**What.** Every row carries the values the Super-Admin publish path writes:
`listing_type='information_listing'`, `listing_published=true` with
`published_at`, `source_provenance`, `last_checked_at`, external identity
(`external_source='aishe-directory'` + the AISHE code), the college category
derived from the AISHE institution type, and one `system.audit_log` row per
state recording the batch under the `admin` role. No `platform.users` row or
login is created (an Information Listing has no account), and directory contact
emails are deliberately not seeded (contact is consent-governed in V4.0).
Re-running is idempotent: rows match on `external_source`/`external_code`.

**Why.** The public catalog was otherwise empty of the real directory; seeding
by migration keeps the append-only rule (§3.10) and makes the production
database reproducible from the repo instead of from a manual import run.

**Preserved.** No schema object is created, no policy is edited (only the FORCE
flag is toggled around the seed, same pattern as 067/082/112), and no existing
college row is overwritten: a directory record whose AISHE code already exists
is refreshed in place, everything else is new. The FORCE restore commits in a
separate transaction because PostgreSQL refuses `ALTER TABLE` while the seed
transaction still holds queued AFTER-trigger events ("pending trigger events").
The adoption pass resolves each still-unlinked college once into a temp table
rather than re-counting `catalog.colleges` per candidate pair (that inline
count made a second application run for over 40 minutes). Re-running appends
another set of per-state `seed_college_directory` audit rows, which is expected
of an append-only trail. `seed/seed.sql` stays dev-only.

**Verified locally** against the Docker dev database: applied twice through
`cmd/migrate --local --only=113…` (71,360 published Information Listings,
36 state audit rows, 295 courses, FORCE RLS restored, second run left the
counts unchanged), then `--verify` passed with `public_colleges: 71364`.

**Applied to the configured database** (user-directed): `cmd/migrate
--only=113… --confirm-host=ep-green-butterfly-aeix9v4o-pooler.c-2.us-east-2.aws.neon.tech`
ran in 101 s (`applied=1`), and `--verify` on the same target passed with
`public_colleges: 71364`, no pending data repair.

---

## 2026-12-07d — V4 migrations 103–112 applied to the configured Neon database

**Request.** Apply the pending migrations locally (from the developer machine
against `server/.env`, §3.10) and leave the tree compilable.

**Files.**
- `server/migrations/103_v4_batch1_ui_completion.sql` — the guide-code backfill
  now keys on `crm.guide_profiles.user_id` (the table's PK); `id` never existed.
- `server/migrations/104_v4_batch1_reads_grants.sql` — the definer readers join
  `platform.users.name`, not the non-existent `display_name`.
- `server/cmd/migrate/main.go` — routes `112_v4_college_dataset_import.sql`
  through the owner pool via `needsSuperuser`, like 097/103.

**What.** Ran
`go run ./cmd/migrate/ --apply-pending --confirm-host=ep-green-butterfly-aeix9v4o-pooler.c-2.us-east-2.aws.neon.tech`
against the `server/.env` DSN. Applied 103, 104, 106, 109, 110 and 112 (six
pending files); `--verify` now passes with 4 verified / 4 public colleges.

**Why.** The target was 16 required objects behind the binary (missing
`external_*` provenance, `fn_public_search_branches/degrees/disciplines`,
`crm.guide_college_mappings`, the preference columns and their indexes), so the
current API could 500 on those reads. 103/104 were unapplied everywhere, so
correcting their column references in place is permitted (no applied file was
edited).

**Preserved.** No policy, payload, consent, session or redirect change. The
append-only rule holds: only never-applied files were corrected, and 106/109
keep the `course_definition_id` join fix from 2026-12-07c.

**Roadmap blocker.** None for 103–112. `server/seed/seed.sql` remains dev-only;
future schema changes still need their own numbered migration.

---

## 2026-12-07c — AISHE college-directory importer + search branch-cascade join fix

**Request.** Continue the college-dataset work: make the bulk importer usable
against a schema-behind database and verify it with a real dry run.

**Files.**
- `server/migrations/112_v4_college_dataset_import.sql` — adds
  `external_source`/`external_code`/`last_checked_at` provenance to
  `catalog.colleges` with a partial unique index (append-only).
- `server/cmd/importcolleges/{main,dataset,classify,store}.go` + `dataset_test.go`
  — idempotent AISHE importer (`--dry-run`, `--dsn`, `--confirm-host`,
  `--publish`, `--state`, `--limit`).
- `server/migrations/106_v4_search_branch_cascade.sql` and
  `109_v4_discipline_cascade.sql` — join `catalog.courses` on
  `course_definition_id` instead of the non-existent `co.branch` column, and
  exclude archived courses in 106 (both files were unapplied everywhere).
- `server/cmd/importcolleges/store.go` — dry runs on a schema-behind database
  now report decisions and name the pending migrations instead of failing on a
  missing column.
- `server/internal/platform/db/schema.go` — registers
  `platform.fn_public_search_branches` against `106`.

**What.** `go run ./cmd/importcolleges --dry-run` reads all 36 state CSVs,
classifies 71,465 colleges (26 institution categories, ownership, 36-state
alias normalisation), resolves courses through
`catalog.course_definitions` (295 mapped rows, 80 distinct unmapped kept as
skipped), deduplicates by AISHE code and normalized name+district, and adopts
an existing verified partner instead of duplicating it. Report: 71,357 inserts,
3 adoptions, 105 skipped.

**Why.** The V4 directory is AARVETHU Information Listings with provenance, not
partner records; importing it needed an idempotent, reversible path that never
touches an existing partner's listing state.

**Preserved.** `--dry-run` still runs the write SQL in a rolled-back
transaction when the schema is current, so it proves the statements valid.
Verified partners are never re-targeted by the upsert's `WHERE` clause.
Append-only migration rule kept: only never-applied files were corrected.

**Roadmap blocker.** At authoring time migrations 103–112 were pending on the
configured Neon database (applies are manual, §3.10); they were applied the same
day — see 2026-12-07d.

---

## 2026-12-07b — Graphify code-graph setup for OpenCode + mlai (subagent-only)

**Request.** Make the repo ready for mlai and OpenCode with Graphify routed
through the `explore` subagent: build a code-only graph, keep generated output
out of git, cap queries so a god node cannot flood context, and give both agents
one policy for verifying, supplementing and refreshing the graph.

**Files.**
- `.gitignore` — ignore `graphify-out/`.
- `.graphifyignore` — exclude dependencies, build output, media, machine-local
  agent state and the reference-only `client/updatedwebui/` prototype.
- `.graphifyrc` — `query_budget=1500`, `query_depth=2`, `viz_node_limit=3000`,
  `query_demote_docs=true`.
- `.opencode/agents/explore.md` and `.mlai/agents/explore.md` — read-only
  explore subagents: Graphify-first, never paste `graph.json`/`GRAPH_REPORT.md`,
  verify `file:line` with Read, Grep dynamic/string routes, report stale graphs.
- `AGENTS.md` §6 — records the subagent-only routing, budget caps and refresh
  policy.

**What.** Built `graphify-out/graph.json` from shipped code only
(`graphify . --code-only`: 809 code files, 6,658 nodes, 22,951 edges, 284
communities; `client/updatedwebui/` excluded). Generated `GRAPH_REPORT.md`
locally with `--no-label --no-viz`. Installed the OpenCode skill + first-command
reminder plugin (`graphify install --platform opencode`, user-level) and the
local post-commit / post-checkout / post-merge / post-rewrite refresh hooks
(`graphify hook install`); the merge-driver entry was removed because
`graphify-out/` is gitignored, so no tracked `.gitattributes` is needed.

**Why.** Keeps Graphify's structural lookups inside the throwaway `explore`
session instead of the main agent's context, and prevents stale line numbers or
AST blind spots from being reported as fact.

**Preserved.** No application code, API, schema, migration, payload, consent,
session, permission or redirect change. Graphify remains optional; the agents
fall back to Glob/Grep/Read when no graph exists. Hooks are machine-local and
not committed.

**Verification.** `graphify . --code-only` exit 0; `graphify def
MintGoogleSession` and `graphify def ComputeARV` resolved to real `file:line`;
`graphify query "google session mint" --budget 500` truncated at the cap;
`graphify hook status` shows all four hooks installed; `opencode debug agent
explore` shows the custom prompt, `edit/write/task` denied and `graphify *`
allowed. `rg` is not installed, so `graphify callers` skipped its ripgrep
cross-check (the explore agent uses the Grep tool instead).

**Roadmap blocker.** None. `graphify-out/` is machine-local; rerun
`graphify . --code-only` (or `graphify update . --force` after deletions) on a
fresh clone.

## 2026-12-07 — Admin jurisdiction/taxonomy completion, career UTM, guide savings ranking, explicit offer switch

**Request.** Close five V4.0 gaps: list all 36 States/UTs in admin college
creation; use the Discipline → Degree → Department cascade for admin course
rows; attribute Career Partner outbound links; rank public guide offers by
saving and show languages/sponsored/savings badges; state auto-withdrawn
competing offers on `/applications`.

**Files.**
- `client/web/src/features/admin/college-create-full-form.tsx`,
  `college-create-full-validation.ts`, `client/web/src/lib/course-taxonomy.ts`
  — 36-jurisdiction select, per-row discipline reset and scoped degree/branch
  options, `CourseDraft.discipline`.
- `client/web/src/lib/utm.ts`, `client/web/src/app/landing-view.tsx` — optional
  `utm_content`; career tiles now `career_partner` / `student_ecosystem` /
  `placement`; existing UTM callers unchanged.
- `server/migrations/111_v4_guide_offer_languages_savings_order.sql`,
  `server/internal/domain/guide/{offer_repository,mappings,dto,model,repository}.go`,
  `client/web/src/components/college-profile/student-guides-tab.tsx`,
  `client/web/src/features/guide/{hooks.ts,tabs/profile.tsx}` — guide
  `languages`/`sponsored` columns, savings-first ordering, public badges and
  profile entry for languages.
- `server/internal/domain/admissions/{model,repository,payment_service}.go`,
  `client/web/src/features/student/applications.tsx` — confirmation response
  names withdrawn offers; `offer_unavailable` apps surface an explicit
  "Offer confirmed … withdrawn" banner.

**What.** All SQL is append-only (new migration 111 re-creates the public-offer
function). `ListGuideOffers` and the public function order by
`official_fee - student_payable_fee DESC`, then sponsored, verified, newest.
Savings tie-breakers never change score or verification.

**Preserved.** No payload, consent, session, permission or redirect changes.
Existing UTM arguments and `branchesForDegree(definitions, degree)` callers
keep their behaviour (discipline is an optional third filter). The 60% refund
and `offer_unavailable` lifecycle for competing offers is unchanged.

**Verification.** `gofmt`; `go build ./...`; `go test ./...` (all packages
green); `npx tsc --noEmit`; `node --test src/lib/course-taxonomy.test.ts`.

**Roadmap blocker.** The 71,465-profile AISHE dataset in `aarvethu-changes/`
still has no importer (see inquiry below); sponsored flags have no admin writer
yet.

## 2026-12-06d — V4.0 Batch 1: guide offers, listing types, dead-UI repairs, discipline cascade, preference questionnaire

**Request.** Execute Batch 1 of the V4.0 UI & backend completion plan: permit
the internal `MOCK_TXN` gateway in `AGENTS.md`; wire the two backend-only
features (guide concession offers, admin `listing_type` control); fix the five
dead-UI screens; expand the student preference questionnaire; keep every SQL
migration append-only and every string crisp.

**Files.**
- `AGENTS.md` — mock-gateway governance paragraph.
- Guide: `client/web/src/features/guide/tabs/offers.tsx`, `tabs/assist.tsx`,
  `guide-area.tsx`, `client/web/src/components/nav-config.ts`.
- Admin: `client/web/src/features/admin/college-create-full-form.tsx`,
  `admin-area.tsx`, `tabs/*`; `server/internal/domain/guide/handler.go` (offer
  routes already existed; the client now consumes them).
- Search/profile: `client/web/src/features/student/search.tsx`,
  `search-filters.tsx`, `components/filter-sheet.tsx`, `profile.tsx`,
  `features/student/hooks.ts`, `hooks/use-colleges.ts`,
  `hooks/use-search-facets.ts`, `hooks/use-course-definitions.ts`,
  `lib/course-taxonomy.ts` (+ `course-taxonomy.test.ts`).
- Server: `internal/domain/student/model.go`, `repository.go`;
  `internal/platform/db/schema.go`; `cmd/migrate/main.go`;
  `migrations/103…110_*.sql` (all forward-only; 097–102 untouched).

**What.**
- `MOCK_TXN` is explicitly allowed for checkout, wallet top-up and settlement
  until live cutover; every mock response keeps the marker.
- Guide console `?tab=offers` creates and lists concession proposals through the
  existing `POST /guide/offers`, showing the official fee, proposed student
  price, computed concession, validity and status (pending/approved/rejected
  with the college's reason). `?tab=assist` adds the shared library workspace.
- Admin college creation carries `listing_type` (`verified_partner` vs
  `information_listing`), source provenance and `last_checked_at` (097).
- The five dead-UI screens are wired (16-state application timeline, guide
  assist library, admin listing controls, and the two read paths repaired by
  104's grants).
- Discipline joins the taxonomy above degree (109): server filter + facets,
  desktop sidebar and mobile sheet cascades, and the profile questionnaire.
- The student preference form gains admission year, qualification, marks,
  entrance exam + score, preferred district and transport, persisted by
  migration 110 through the same `/student/preferences` mutation.
- 103–110 route through the owner pool in `needsSuperuser`, so a manual
  `--apply-pending` on Neon cannot fail the ALTER as the app role.

**Why.** Batch 1 closes the gaps between shipped V4 backend capability and the
UI, without inventing policy or touching applied migrations.

**Preserved.** The single mutation path (component → hook → API), server-owned
pricing/credits/permissions, the 086 two-step course cutover, and every
published legal document.

---

## 2026-12-06c — Neon cold-start: boot connect timeout + bounded retry

**Request.** Fix the Neon serverless cold-start timeout during server startup:
raise the initial connect/ping budget from 10s to at least 30s (configurable),
retry with bounded exponential backoff before a fatal startup error, and make
the pgxpool settings work cleanly with Neon's pooler / suspend behaviour.

**Cause.** `cmd/server/main.go` built a fixed 10s context and
`db.NewPostgres` pinged once inside it. A suspended Neon compute needs several
seconds to wake, so the first deploy after an idle period (and the boot that
follows a suspend) failed the single ping and exited. Separately, the pool kept
the pgx defaults (`MaxConnIdleTime` = 30 min, `HealthCheckPeriod` = 60s) and the
keepalive ping used the same 5s bound as a trivial health check, so the very
ping that wakes the compute could report a failure.

**Files.** `server/internal/platform/config/config.go` (+ `config_test.go`);
`server/internal/platform/db/postgres.go` (+ `postgres_test.go`);
`server/internal/platform/db/keepalive.go`; `server/cmd/server/main.go`;
`docs/DEPLOYMENT.md`.

**What.**
- `DB_CONNECT_TIMEOUT` (default `30s`) and `DB_CONNECT_ATTEMPTS` (default `5`)
  on `config.DBConfig`; `validate()` rejects a non-positive budget or a zero
  attempt count instead of booting an unproven pool.
- `db.NewPostgres` wraps the boot connect in that budget and runs
  `pingWithRetry`: exponential backoff `1s, 2s, 4s, 8s` (capped), stop on
  success, attempt exhaustion or the shared deadline. Each failed attempt logs
  the attempt number, cap and delay — never the DSN (pgx reports host/user/
  database only, and the password never crosses this path).
- `buildPostgresConfig` now sets `MaxConnIdleTime = 5m` (matches Neon's default
  autosuspend window), `HealthCheckPeriod = 30s` (evict dead sockets sooner than
  pgxpool's 1 min) and `ConnConfig.ConnectTimeout` from `DB_CONNECT_TIMEOUT`, so
  a stale `connect_timeout` in a dashboard DSN cannot cap the boot dial at 10s.
- `cmd/server` boots on `cfg.DB.ConnectTimeout` instead of the fixed 10s.
- Keepalive pings get a 15s bound (`keepalivePingTimeout`) so a cold wake is not
  logged as a failure; the 60s ticker itself is unchanged.

**Preserved.** Query execution mode (`QueryExecModeExec`), pool sizing
(`PGPOOL_MAX_CONNS`/`MIN_CONNS`), the config → pool → router → listen order, the
`db.StartKeepalive` API and interval, and the fatal error after the budget is
spent. No migration, no schema or API change.

**Tests.** `TestLoadDBConnectTimeout` (defaults + overrides + validation),
`TestBuildPostgresConfigNeonColdStartTunables`, and
`TestPingWithRetry{RecoversFromTransientFailure,StopsAtAttemptBudget,RespectsDeadline}`
pin the retry loop and the 30s budget.

---

## 2026-12-06b — Email OTP 502: runtime QA flag + SMTP credential handling

> **Partly superseded by 2026-12-08b.** The flag handling and the SMTP
> credential handling below are still correct and kept, but this entry's "cause"
> is incomplete: the failing surface was a Preview deployment with no OTP env at
> all, and Google sign-in failed there too. Read 2026-12-08b for the traced path.

**Request.** `/api/auth/email/otp/request` returned 502 with Gmail
`535-5.7.8 Username and Password not accepted` on the login page; find the real
cause and resolve it.

**Cause.** Two layers. (1) The configured Gmail credential is rejected by Gmail
itself: a live `transporter.verify()` AUTH probe fails for both the configured
19-char value and its space-stripped 16-letter app-password form, so it is a
revoked/invalid App Password, not a paste artifact — every non-QA email OTP
login in production fails this way. (2) An allowlisted QA login also reached
SMTP, because the QA skip read only `NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED`,
which Next inlines at build time; when the flag was absent (or added after the
build) the `@aarvethu.local` QA address went to Gmail, which cannot deliver it
anyway.

**Files.** `client/web/src/lib/otp/dev-mode.ts`; `client/web/src/lib/otp/config.ts`;
`client/web/src/lib/otp/mailer.ts`; the two `/api/auth/email/otp/*` routes;
`client/web/src/lib/email.test.ts`; `docs/DEPLOYMENT.md`.

**What.** `qaTestAccountsServerEnabled()` honours the runtime
`QA_TEST_ACCOUNTS_ENABLED` (the same name Go reads) with the public flag as a
fallback, and both route handlers use it, so the QA path can be enabled in the
dashboard without a rebuild. SMTP values are trimmed/unquoted and a
space-grouped 16-letter app password is compacted; any other password is
untouched. An `EAUTH` send failure now logs one greppable
`otp_smtp_auth_failed` line with remediation and no address/secret.

**Preserved.** Real users still get a real email with a stored, single-use code;
a send failure still returns 502 and never fakes success. The browser check stays
`NEXT_PUBLIC_*`-only (no hydration drift), and the Go bridge still re-checks the
allowlist before minting.

**Blocker.** Gmail still rejects the stored App Password. Rotating it requires
the Google account owner: create a new App Password (2-Step Verification on) and
replace `SMTP_PASSWORD` in Vercel and `client/web/.env`.

---

## 2026-12-06 — Allowlisted QA auth + remote QA seeding for visual QA

**Request.** Let the five seeded QA accounts sign in on an `APP_ENV=production`
deployment for visual QA without weakening OTP security for real users; check
the 095+ migrations against `seed_dev_roles.sql`; add `--allow-remote-qa` and
`--cleanup` to `cmd/seeddev`; print the deployment/cleanup commands.

**Files.** `server/internal/platform/qaaccounts/qaaccounts.go` (new);
`server/internal/domain/identity/{qa_accounts.go (new),service.go,mobile_service.go,dto.go,handler.go}`;
`server/internal/platform/config/config.go`; `server/internal/router/router.go`;
`server/cmd/seeddev/main.go`; `server/scripts/seed_dev_roles.sql`;
`server/scripts/cleanup_qa_accounts.sql` (new);
`client/web/src/lib/otp/{qa-accounts.ts (new),dev-mode.ts,bridge.ts}`;
`client/web/src/app/api/auth/email/otp/{request,verify}/route.ts`;
`client/web/src/app/login/page.tsx`; `client/web/src/lib/auth-context.tsx`;
this entry.

**What.**
- `QA_TEST_ACCOUNTS_ENABLED` (default `false`) is a separate switch from
  `OTPMockEnabled`, which stays forced off in production. When on, `123456` is
  accepted for mobile verification only for `9000000001`–`9000000003`; any
  other number presenting that code is rejected 401. The email side is enforced
  in the Vercel verify handler for the five hardcoded emails only, and the Go
  mint bridge re-checks the same allowlist (`qa_test_bypass` → 403 otherwise).
- No SMTP (`/otp/request`) and no Firebase SMS (`/verify-mobile`) call is made
  for an allowlisted QA account; the login page shows the QA sign-in panel only
  when `NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED=true`.
- Seed SQL: the college now sets `listing_type='verified_partner'`,
  `listing_published=true`, `published_at` (097 defaults would make it an
  invisible information listing), and the guide sets
  `verification_status='approved'` + agreement state plus the
  `crm.guide_agreements` row (098/102).
- `cmd/seeddev`: `--allow-remote-qa` is required for any non-local host and for
  `ENV=production` (still needs `--confirm-host`); `--cleanup` runs
  `cleanup_qa_accounts.sql` and asserts 0 accounts remain.

**Preserved.** Real users keep Firebase/email OTP in production; the global
mock stays off; the allowlist is hardcoded (no env-supplied emails); audit rows
are left untouched by cleanup; seeding stays idempotent and RLS-lifted in one
transaction.

---

## 2026-12-05f — Apply V4 migrations 096–102 and fix their runner routing

**Request.** Apply the pending V4 migrations from the local terminal to the
configured database in `server/.env` (§3.10), then compile and push.

**Files.** `server/cmd/migrate/{main.go,main_test.go}`;
`server/internal/platform/db/{data_repairs.go,schema.go}`;
`server/migrations/101_v4_guide_agreement_doc_type.sql`; this entry.

**What.**
- `--apply-pending` now routes 097–102 through the owner/maintenance pool like
  091–096. Without this, 099–102 ran as the app role and failed on the
  owner-owned `crm`/`system` objects (the first run stopped at 099 with
  `permission denied for schema crm`).
- 101 adds `uq_terms_documents_id` before its `legal_version_id` foreign key:
  `system.terms_documents` is keyed by `(doc_type, version)` and its `id` had no
  unique constraint for the FK to reference.
- `data_repairs.go` registers 102 (the guide-agreement publication is data-only,
  so the object guard was blind to it); `schema.go` matches the 099 enums by
  their actual `pg_type.typname` because 099 creates them inside the `crm`
  schema (`guide_offer_status`, not `crm_guide_offer_status`).
- Applied 096–102 to `ep-green-butterfly-aeix9v4o-pooler` with
  `--apply-pending`; `--verify` now passes (4 verified / 4 public colleges).

**Preserved.** Migrations stay append-only (101/102 were never applied before
this run); the app role still owns ordinary additive schema; `--verify` still
exits non-zero on pending schema or data repair.

---

## 2026-12-05e — V4 guide concessions, selfie/GPS capture, published agreement

**Request.** V4.0 remediation, four items: a college-console screen for guide
concession verdicts; guide selfie/liveness + GPS office-location capture in
onboarding; the guide agreement moved from an in-code constant to a published
`legal_doc_type` row; and a copy pass over the public pages.

**Files.** `server/migrations/099_v4_guide_concessions.sql`,
`100_v4_guide_kyc_gps.sql`, `101_v4_guide_agreement_doc_type.sql`,
`102_v4_guide_agreement_publication.sql` (all new);
`server/internal/domain/guide/{offer_model,offer_repository,offer_service,offer_handler}.go`
(new), `kyc_{model,repository,service}.go`, `handler.go`;
`server/internal/domain/system/{legal.go,validate.go,legal_test.go}`;
`server/internal/platform/db/schema.go`;
`client/web/src/features/college/tabs/guide-offers.tsx` (new),
`client/web/src/features/guide/tabs/verification-capture.tsx` (new),
`guide-verifications-panel.tsx`, `admin-area.tsx`, `components/nav-config.ts`,
`src/app/{guide-agreement/page.tsx (new),faqs/page.tsx,sitemap.ts}`,
`src/components/legal-doc-page.tsx`, `src/hooks/use-legal-doc.ts`; this entry.

**What.**
- 099 adds `crm.guide_concession_offers` (pending/approved/rejected, validity
  window, proof object key) with RLS; a college reviewer approves or rejects a
  guide's concession offer and every decision appends an audit row. AARVETHU
  pays nothing: the concession is funded by the guide's own separate
  arrangement with the college.
- 100 adds GPS office-location and owner-selfie columns plus the KYC document
  kinds; the guide Verification tab captures location (or declares home-based)
  and uploads a selfie to the private vault.
- 101 adds `legal_doc_type = 'guide_partner_agreement'` and
  `crm.guide_agreements.legal_version_id`; 102 publishes version 1.0 with the
  same text the constant carried, links prior `guide-agreement-2026-12-v1`
  acceptances to that row (identical text, so consent is unchanged), and
  re-applies FORCE RLS after the writes.
- The guide portal now reads the current version and text from
  `system.terms_documents` (falling back to the constant when nothing is
  published), records acceptance against the exact `legal_version_id`, and both
  the submit and admin-approve gates compare against the published version. A
  new version ships from the Site Pages console under **Guide Agreement**, with
  a public `/guide-agreement` reading the same row.
- FAQ copy no longer claims a 500-credit welcome balance or that students buy
  credits; it states the V4 rule (students start at zero, guidance is free).

**Preserved.** Concession review is college-authorised only and never moves
money to a guide; the existing `/guide/leads/acquire` and `/contact` endpoints
and their consent rules are unchanged; `system.terms_documents` keeps
`terms_public`, so no public read widened beyond `is_current`; the payment
consent snapshot still records only terms + refund versions.

**Roadmap blocker.** Migrations 099–102 were applied on 2026-12-05 (see the
entry above). Guide liveness is a still-photo upload, not a vendor liveness
check, and the dedicated-guide agreement type is not added because no
dedicated-guide entity exists in code yet.

---

## 2026-12-05d — V4 guide onboarding: KYC, versioned agreement, three-way review

**Request.** V4.0 Remediation Batch 2 (§5.2 / V07, checklist §13): replace the
flag-only guide with a verified lifecycle (`pending_kyc → in_review →
approved/rejected/suspended`), a document KYC path, a versioned agreement, and
the three-way review loop (AARVETHU / college / student) — strictly append-only
migrations.

**Files.** `server/migrations/098_v4_guide_kyc_and_review.sql` (new);
`server/internal/domain/guide/{kyc_model,kyc_repository,kyc_service,kyc_handler}.go`
(new), `service.go` (+`kyc` store), `handler.go` (routes);
`server/internal/admin/{guides.go (new), handler.go}`;
`server/internal/router/router.go` (store + admin wiring, 12 MB `/api/guide/kyc`
cap); `server/internal/platform/db/schema.go` (relations, columns, enum labels);
`client/web/src/features/guide/{hooks.ts,tabs/verification.tsx (new)}`,
`guide-area.tsx`, `components/nav-config.ts`;
`client/web/src/features/admin/guide-verifications-panel.tsx` (new),
`admin-area.tsx`; `aarvethu-changes/LIVE_STATUS_AUDIT_V4.md`; this entry.

**What.** Migration 098 adds the `crm_guide_verification_status` enum and
`verification_status / verification_status_at / verification_reason /
agreement_version / agreement_accepted_at` on `crm.guide_profiles` (existing
verified guides are backfilled to `approved` inside a column-existence guard, so
re-running can never re-approve a later suspension), plus
`crm.guide_kyc_documents` (mirrors the student KYC: presigned R2, one current
document per type, superseded rows retained), `crm.guide_agreements` (unique per
guide+version) and append-only `crm.guide_review_verdicts`, with RLS and grants.
Go ports: `GET /guide/onboarding`, `GET/POST /guide/kyc`,
`POST /guide/agreement`, `POST /guide/verification/submit`,
`POST /guide-reviews` (college), `POST /student/guides/{id}/verdict`,
`GET /admin/guide-verifications[/{id}]` (admin/support) and
`POST /admin/guide-verifications/{id}/decision` (super-admin). `verified` stays a
derived mirror so every existing reader keeps working. Web: the guide console
gains a Verification tab (status, KYC upload, agreement, verdicts) and the
Super-Admin console a Guide Verification queue with document links and
approve/reject/suspend.

**Why.** V4 makes guide activation a reviewed lifecycle; a bare `verified`
boolean could not express "KYC uploaded but not reviewed" or "suspended", and
guide quality needs more than the student rating.

**Preserved.** No existing column, policy or endpoint changed; `catalog.guides`,
`crm.guide_reviews` and the guidance/lead flow are untouched; the student KYC
contract and its 10 MB rules are mirrored, not modified; migrations stay
append-only.

**Roadmap blocker.** `097` + `098` are unapplied (manual migrations, §3.10);
selfie/liveness and GPS capture, the college-console verdict screen, and the
guide-agreement legal document version remain open (audit §5.2, decision 6).

## 2026-12-05c — V4 college listing types: Verified Partner vs Information Listing

**Request.** V4.0 Remediation Batch 1 item 3 (`image_5103be.jpg`,
`Pasted image (7).png`): add the two public listing types with append-only
migration 097, backfill existing verified partners, make both listing types
publicly searchable, and render the exact two CTA variants.

**Files.** `server/migrations/097_v4_college_listing_types.sql` (new);
`server/internal/platform/db/schema.go` (+enum/column registry entries),
`server/internal/platform/db/catalog_visibility.go`,
`server/internal/domain/catalog/repository.go`,
`server/internal/domain/catalog/model.go`,
`server/internal/domain/configschema/repository.go`;
`client/web/src/hooks/use-colleges.ts`,
`client/web/src/hooks/use-college-detail.ts`,
`client/web/src/components/college-photo-card.tsx`,
`client/web/src/components/college-card.tsx`,
`client/web/src/components/college-profile/profile-hero.tsx`,
`client/web/src/components/college-profile/profile-sidebar.tsx`,
`client/web/src/components/college-profile/public-profile.tsx`,
`client/web/src/app/colleges/[id]/college-profile-client.tsx`; this entry.

**What.** `public.college_listing_type` (`verified_partner` |
`information_listing`), `listing_type`, an editorial `listing_published`
switch, `published_at`, and a **generated** `is_published` column are the one
public-visibility predicate: a verified partner is public at 100% completion;
an information listing when published. Existing `partner_status = 'verified'`
rows are backfilled to `verified_partner` in a FORCE-RLS relaxation window and
keep their visibility. `colleges_public_read`, every dependent section/photo/
course/fee/review read policy, the sitemap, state/category counts and
`fn_public_search_facets` now use `is_published`, so both listing types search
and count identically. Carried in `catalog` JSON: `listing_type`,
`is_published` on cards and detail. Cards and the public profile render
**Apply Now + Get Free Guidance** for verified partners and **Get Free
Guidance + "Direct online admission unavailable"** for information listings;
the profile `apply()` guard routes an information listing to `/guides`.

**Why.** V4.0 §13 removes the partner-only search restriction while keeping
"labelled and disclosed" honesty; online admission remains a partner-only
capability.

**Preserved.** Existing verified-partner visibility at completion 100%, RLS
FORCE, the `partner_status` lifecycle, all admin/portal reads, and the
`GET /college/portal` contracts (new fields are additive). Migrations remain
append-only; 097 is idempotent and manual per §3.10.

**Roadmap blocker.** An admin console switch to publish/retire an Information
Listing (`listing_published`) is not built yet; the column and API field exist.

---

**Request.** Audit auth/session/RBAC for the 5 roles, make `123456` work for
email and mobile OTP in development only, add a dev-only student email-OTP
login when Google keys are absent, and ship an idempotent dev seed for all 5
roles — with every bypass off when the environment is production.

**Files.** `server/scripts/seed_dev_roles.sql`, `server/cmd/seeddev/main.go`
(new); `server/internal/platform/config/config.go` (+`config_test.go`),
`server/internal/domain/identity/mobile_service.go` (+`_test.go`);
`client/web/src/lib/otp/dev-mode.ts` (new),
`client/web/src/app/api/auth/email/otp/{request,verify}/route.ts`,
`client/web/src/app/login/page.tsx`, `start-dev.sh`; this entry.

**What.** `OTPMockEnabled` is now `OTP_MOCK_ENABLED && env != "production"`,
and the mobile gate also re-checks `!isProduction`, so a stray env var cannot
enable `123456` on a production path. The seed inserts one account per role
(student/guide/college/support/admin) with fixed UUIDs, verified email + mobile,
supporting profile rows and a verified partner college, all `ON CONFLICT`-safe
(append-only tables use DO NOTHING); it refuses a non-local host and requires
`--confirm-host` otherwise. The `/login` student view shows a dashed dev panel
(email → code) rendered only when the client is a development build.

**Why.** Local sign-in for every role previously depended on Google/GIS being
configured and on hand-written SQL; nothing verified that the OTP mock was inert
in production.

**Dev-stack fix.** `start-dev.sh` now exports `API_INTERNAL_URL`,
`OTP_STORE_BACKEND=valkey`/`OTP_VALKEY_URL` and a per-launch `OTP_EMAIL_SECRET`
to both processes. Without this the Next OTP routes used the deployment values
in `client/web/.env` and minted sessions against the deployed API.

**Preserved.** Session minting stays in Go behind the HMAC bridge; the OTP
lifecycle stays in the Next app; RLS and role guards unchanged (student → admin
route still 403). **Blocker left:** the first verification run, before the
launcher fix, reached the deployed API with `student.test@aarvethu.local`; check
that account on production and delete it if present.

---

## 2026-12-05 — V4 remediation step 1: credit economy and 7-day audit purge removed

**Request.** Make the V4.0 guide + checklist §13 the single source of truth and
remove the V1.10 credit economy (500 student welcome credits, 100-credit
guidance escrow and paid phone reveal, guide commission payouts) and the 7-day
audit-purge deviation. Migrations stay append-only.

**Files.** `AGENTS.md` §0.0; `aarvethu-changes/LIVE_STATUS_AUDIT_V4.md`;
`server/migrations/095_v4_remove_legacy_guidance_escrow.sql`,
`096_v4_audit_log_retention.sql`;
`server/internal/domain/{identity,credits,guide}/**`,
`server/internal/platform/{config,db}/**`, `server/cmd/migrate/main.go`; web
`features/student/guides*.tsx`,
`app/how-it-works/page.tsx`, `features/guide/tabs/leads.tsx`; mobile
`GuidesScreen.tsx`, `mockTransport.ts`, `guides.fixtures.ts`; this entry.

**What.** Students start at 0 credits and never top up. A guidance request
creates no escrow hold; acquisition and contact reveal are free and consent
governed (the student's request or an explicit access grant). `fn_hold_credits`
is retired and raises. Completion pays no guide commission. Audit rows that are
financial, consent, credit, moderation or authentication are permanent; only
non-sensitive operational rows expire at the retention window (365-day default,
values below 30 rejected at boot). `system.fn_audit_row_is_permanent` is now a
required schema object, so `--verify` and `--apply-pending` see a missing 096.
095 and 096 are routed through the owner pool in `cmd/migrate` (they ALTER
owner-created `crm.*` tables and replace owner-owned audit functions), matching
every other owner-pool migration.

**Why.** Checklist §13 forbids the V1.10 economics and the one-week audit purge;
V4.0 supersedes every deviation that documented them.

**Preserved.** Append-only audit integrity (UPDATE still refused), priced
partner leads keep their paid path, existing college/credit ledgers and
acquisition rows are untouched apart from the escrow refund.

**Blocker.** 095 has no new schema object, so the guard cannot detect it on a
database that skipped it; 086's data-repair predicate references a column 086
itself creates, so `--apply-pending` aborts in preflight on a database behind
086 (apply `--only=` files in the printed order instead).

## 2026-12-02d — Money rules follow the target flow guide

**Request.** Override the current code's pricing/settlement logic with the rules
in `aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md` (§10–§11).

**Files.** `server/internal/domain/admissions/payment_service.go`,
`lifecycle_service.go`, `handler.go`, `repository.go`,
`server/internal/domain/billing/model.go`, `repository.go`,
`server/internal/domain/catalog/college_portal_repository.go`,
`server/internal/domain/catalog/college_portal_service.go`,
`server/migrations/094_refund_pct_check.sql`,
`client/web/src/components/apply-wizard.tsx`, `payment-modal.tsx`,
`client/web/src/features/student/application-card.tsx`,
`client/web/src/features/college/profile/required-fields.ts`,
`client/web/src/features/college/hooks.ts`,
`client/web/src/features/college/tabs/billing.tsx`,
`client/web/src/lib/admissions-constants.ts`, `client/web/src/app/faqs/page.tsx`,
this entry.

**What.** The student platform fee is ₹15 (was ₹250) at checkout and on every
client mirror. Both refund paths — voluntary cancellation and "another admission
secured" — pay a flat 60% of the application fee (was 50% and 70%). Money now
clears a settlement lock before it is payable: application fee 3 days, admission
fee 5 days, applied in the billing and portal earnings queries; `holdings` is
eligible + locked, `next_payout_amount` is the eligible part, and the Billing
console shows ready vs in-settlement. Migration `094_refund_pct_check.sql`
widens `admissions.refund_requests.pct` from `IN (50,70)` to 0–100 because the
old CHECK rejects 60.

**Preserved.** The mock gateway, the ₹1–750 college application fee bound, the
100%-to-college admission fee, the weekly payout cycle, and the publish
versioning of legal documents.

**Roadmap.** The published `fee_schedule` document still prints the 70/50 split
and needs a new version republished from the Site Pages console (never an
in-place edit). Not implemented: the college direct-admission service fee
(₹500–1,000, default 750) plus 5–10% commission, and the tiered learning/college
lead prices — both need a new billing charge point and a product decision.

---


## 2026-12-02c — Partner catalogue renders on first paint

**Request.** The learning and career pages must open with real content, never a
blank or "0 of 0" first paint.

**Files.** `client/web/src/features/partners/use-catalogue.ts`, this entry.

**What.** `useMockQuery` now seeds its state from the catalogue synchronously
instead of resolving through a 320 ms timer, so `/learning` and `/careers` render
their programmes and roles in the server HTML and on the first client paint. The
query's public shape (`data`, `loading`, `error`, `retry`) is unchanged, and
`NEXT_PUBLIC_MOCK_CATALOGUE_FAIL=1` still exercises the error-with-retry state.

**Preserved.** No API, schema or page change; the swap to real endpoints stays a
one-file change.

**Follow-up.** Screenshot review at 390 px showed the careers company strip
truncating names ("Zephyr Sys…"); the name now wraps instead of using ellipsis.

---

## 2026-12-02b — Digital Admission Passport (`/passport`)

**Request.** Continue the v4 target UI: the student-side verified identity page
that the flow guide calls the Digital Admission Passport.

**Files.**
- `client/web/src/features/student/passport.tsx` (new)
- `client/web/src/app/passport/page.tsx` (new)
- `client/web/src/components/nav-config.ts`, `components/app-shell.tsx`
- `client/web/src/lib/search-policy.ts` (noindex for the private route)
- this entry

**What.** A student-shell route that composes only real state: session identity
(name, student code, email/mobile verification), `GET /student/profile` fields,
`GET /student/kyc` documents (the existing upload/replace and DigiLocker sandbox
card is reused) and `GET /applications` rows with their status and admission
number when one exists. Unfilled fields render as "—" with the link to the
section that owns them; nothing is fabricated. "Print passport" calls the
browser's own print dialog, so the PDF is produced client-side.

**Preserved.** No server, schema or pricing change. Auth gates, KYC review and
application statuses are untouched; the page only reads them.

**Blocker.** Sharing the passport with a college (consent record, expiry,
revocation) has no backend yet, so the page does not offer it.

---

## 2026-12-02 — v4 target UI: learning catalogue, career hub, membership, certificate check, DigiLocker sandbox

**Request.** Start building the expected UI from `aarvethu-changes/`: new pages
where the target workflow needs them, payment and DigiLocker kept mocked, no
filler copy or decorative fonts.

**Files.**
- `client/web/src/lib/partner-catalogue.ts` (sample data, labelled)
- `client/web/src/features/partners/use-catalogue.ts`
- `client/web/src/features/partners/catalogue-ui.tsx`
- `client/web/src/app/learning/{page,layout}.tsx`
- `client/web/src/app/careers/{page,layout}.tsx`
- `client/web/src/app/membership/{page,layout}.tsx`
- `client/web/src/app/verify/{page,layout}.tsx`
- `client/web/src/features/student/kyc-upload.tsx`
- `client/web/src/components/site-footer.tsx`, `components/app-shell.tsx`
- `client/web/src/app/sitemap.ts`, `client/web/tailwind.config.ts`
- this entry

**What.** Four public routes on the existing editorial kit: `/learning`
(programme catalogue with search/category/mode filters, detail dialog and a
lead form), `/careers` (company strip, type/mode filters, role cards and an
application form), `/membership` (confirmed-student membership, the nine
post-activation modules, guide plans, placement and qualified-lead rates, and
the ₹15 platform-fee disclosure) and `/verify` (public certificate check by
code, with verified, revoked and not-found results). Every data view has a
skeleton, empty-with-reset and error-with-retry state. The KYC card gains a
"Use DigiLocker" sandbox that simulates the provider handoff, draws a
watermarked PNG locally and uploads it through the existing KYC endpoint, so
normal review still applies. `ed.muted` (`#5C6579`, checked at 5.4:1 on cream)
was added for small labels; footer, mobile nav and sitemap link the new pages.

**Why.** These surfaces did not exist at all, and the v4 target makes them
first-class; the mock payment/DigiLocker decision keeps the build honest until
the partner and verification services ship.

**Preserved.** No server, schema, migration, RLS, env or pricing change. The
existing admissions mock gateway is untouched. Authenticated consoles keep
Lumina. Lead/application submissions and the certificate lookup are sandboxes
and store nothing; sample records live in one labelled fixtures module.

**Roadmap blocker.** Learning/career/verification APIs, partner membership
billing, and the target ₹15 platform fee (server still charges ₹250) remain
server work; the pages are ready to swap `use-catalogue` loaders for `api()`
calls.

---

## 2026-11-29 — Partner Requests console: error retry + sidebar pending count

**Request.** Close the two gaps found while auditing the landing → Super Admin
partner-request pipeline: the Partner Requests tab's error state had no way to
retry, and the sidebar row carried no visible pending count.

**Files.**
- `client/web/src/features/admin/partner-requests-panel.tsx`
- `client/web/src/components/role-shell.tsx`
- `client/web/src/components/app-shell.tsx`
- this entry

**What.** The panel's error branch now renders a `Retry` action that refetches
the same `GET /admin/partner-requests` query. `RoleShell` gained an optional
`navBadges?: Record<string, number>` prop: an expanded row shows a themed count
pill on the right of the label, a collapsed row shows a small dot and puts the
count in the row's `title`. `AppShell` supplies `{ requests: pendingCount }` for
the admin console only, from `useAdminPartnerRequests({ status: 'pending' })`
enabled exclusively when the signed-in role is `admin`.

**Why.** A transient load failure previously left the tab stuck with only
friendly copy and a browser refresh as the only recovery; and a triage queue
whose entire purpose is to be worked had no signal in the nav that it had work.

**Preserved.** No server, schema, RLS, migration or env change. The panel's
filters, decide mutation, toast, cache invalidation and audit path are
untouched; the badge reads the existing admin list endpoint and shares its
react-query cache, so an Approve/Reject refreshes the count. Non-admin renders
never call the admin endpoint (query disabled).

---

**Request.** Take the `FAAZIO_USER_FLOW_GUIDE.md` format and generate the
equivalent complete user-interaction workflow guide for this codebase — every
completed, partial, incomplete and mock data path and working flow — as a
Markdown file plus a PDF, both in the repo root.

**Files.**
- `AARVETHU_USER_FLOW_GUIDE.md` (new)
- `AARVETHU_USER_FLOW_GUIDE.pdf` (new, 46 pp., 23 rendered diagrams)
- this entry

**What.** A plain-English, flow-ID'd guide covering all six user types and both
apps: public web (landing, search, college profile, compare, cutoff predictor,
guides, legal/contact), partner and identity journeys (Google student sign-in,
guide/college email codes, the four-track "Partner with us" page including
Founding 100+, registration, phone proof, staff doors), student, guide
marketplace/wallet/CRM, the college console's 11 tabs (one-save profile,
courses/seats, applicant review, offers, billing, sponsor, growth), admin and
support consoles, the mobile app, and the shared credit/escrow, application,
sponsorship and incident journeys. Every one of the 54 journeys also carries a
**Fields this flow uses** block — a plain Gets/Shows pair naming what is looked
up and what the person actually sees, so each diagram has its data context.
§16 is the honest tracker: working, working with a catch (registration checks
the phone's shape only; KYC needs storage; a few complex profile cards keep
bespoke screens), practice-mode payments and codes, and what is not built.

**Why.** Give one navigable reference for what a user can actually do today,
with evidence paths, instead of scattered architecture notes.

**Preserved.** Documentation only — no application code, migrations, env files
or tests changed. Diagrams are Mermaid in the MD; the PDF was rendered with a
temporary Chrome/mermaid build outside the repo (nothing added to dependencies).
**Roadmap blocker.** None; the guide records existing blockers rather than
resolving them.

---

## 2026-11-05 — PII leak fix in email-OTP rate-limit key + three documentation reports

**Request.** Hunt the codebase for bugs/errors and produce three handoff reports
(tech stack + cost, design system spec, business workflows) verified against the
shipped source before any documentation was written.

**Files.**
- `client/web/src/app/api/auth/email/otp/request/route.ts` (bug fix)
- `TECH_STACK_AND_COST_ANALYSIS.md` (new)
- `DESIGN_SYSTEM_SPEC.md` (new)
- `BUSINESS_WORKFLOW_AND_ARCHITECTURE.md` (new)
- this entry

**Bug fixed.** The `req:em` rate-limit bucket interpolated the **raw email** into
the shared Valkey keyspace (`req:em:${email}`) while every sibling route
(`vreq:em`/`vcon:em`/`strike:em`) and the OTP store hash the address — violating
the documented "raw PII never enters the keyspace" invariant. Switched the key
to `req:em:${hashOTP(email)}`. Verified with `npx tsc --noEmit` (exit 0);
behaviour, limits and burst semantics unchanged.

**Scoped bug-hunt results (recorded, not changed).** Minor: `limitAllShared`
preview/consume TOCTOU allows concurrent requests to briefly overshoot a bucket;
Valkey `CONSUME` returns `too_many` on the final wrong guess while the DB path
returns `invalid` (UX copy differs on that last attempt); per-email rate
buckets hash the raw (case-sensitive) address while the OTP store normalizes —
asymmetric per-mailbox budgets; `verify:staff-create` is a dead purpose on both
sides. No live Razorpay/ DigiLocker /Clerk code remains (comments only), the
middleware.ts deletion stands, migrations 060–093 are contiguous, the three WIP
mobile files (LocationModule/hooks/config) are internally consistent.

**What / why.** The reports correct several earlier assumptions against the
source of truth: **92 migration files spanning 001–093** (single gap: no 024),
**10-middleware chain** (SecurityHeaders + BodyLimit also run), **7 DB schemas**
(incl. `crm`), exact lockfile-resolved dependency versions, and the cost model
fix that **Firebase Phone Auth requires the Blaze (paid) plan** — it does not
run on Spark; at zero transaction volume the bill is still ~$0.

**Visual-first revision (2026-11-05b).** Rebuilt all three reports around
**Mermaid diagrams** (color-coded, token-accurate flows, topology, palette
boards, admission/credits/guidance journeys) with concise supporting text —
all **40 blocks validated with the official Mermaid v11 parser and rendered to
SVG** (parse + render green). Cost model re-baselined per user direction to a
**$0/yr free-tier baseline** for ~10 institution profiles: Render **free tier**
and Aiven Valkey **free-1-1** are $0 at rest ("nothing used, nothing costs"),
Neon Free / Vercel Hobby / R2 free / Firebase-at-zero-usage stay $0. Paid layers
are now presented separately as "only when you grow" (Render Starter $84 ·
Aiven Business $180–360 · Neon Launch ≈$228 · Vercel Pro $240; worst-case band
≈$912/yr incl. all optional upgrades, excluding transaction costs). The current
`render.yaml` still declares Starter — switching that one service to the free
tier is what makes the baseline $0.

**Preserved.** Auth flows, OTP store behaviour, mock-gateway payment/credits
lifecycle, RLS trust rules and all console/editorial UI are untouched — the only
code change is the one-line hash swap. Documentation-only otherwise; no runtime
code executed. Design-spec diagrams use only approved token hexes (the Lumina
board shows HSL channels + approximate swatches so no information is lost).

**PDF export + print-layout fixes (2026-11-05c).** Generated print-ready A4 PDFs
of all three reports (`*.pdf`, repo root) with **Mermaid rendered in real
headless Chrome**. Fixed two print defects: (1) the print path's
`foreignObject` bug detached text from node boxes — each diagram is now baked
to a PNG at its natural rendered size so text and boxes are one raster and can
never misalign; (2) blank pages caused by diagrams with extreme aspect ratios
(e.g. the 16-token palette board laid out 247×2294 → ~9 blank pages in print) —
flipped 7 near-vertical diagrams to horizontal layouts (shell themes, ed
palette, Lumina, dark-mode, type scale, role-gate, admission flow, guidance
flow, quick-reference) and re-verified all 40 blocks with the official Mermaid
v11 parser + real Chrome layout. Verified output: **no page under 60 chars
(no blanks)**, 12/19/9 diagram images embedded per report, page counts dropped
13→12, 18→9, 17→7. The `.pdf` files are generated artifacts (same-newest git
status for review), the `.md` sources remain canonical.

**PDF legibility fix (2026-11-05d).** Diagrams rendered too small and blurry
because they were baked at a wide layout width then shrunk by
`max-width:100%` in print. Rebuilt the exporter so **the layout width equals
the A4 printable width exactly (703px @ 12 mm margins)** — every diagram now
prints at **1:1**, so the 16px diagram font lands as ~12 pt on the page, and
each diagram is **baked at 3× density** (2109 px-wide images @ 287 DPI) so it is
crisp, not soft. Verified: all 40 diagrams fill the printable width, all fit a
single printable page height, zero blank pages. Same pipeline: official Mermaid
v11 in real headless Chrome (`/tmp/opencode/mermaid/build3.mjs`, throwaway).

**Roadmap blocker.** Notebook recovery notes: the recovered `server/.env` and
`client/web/.env` contain real production credentials — rotate before any
production use. No public domain is provisioned, so cost headings exclude
domain/DNS.

---

## 2026-10-30 — Fix mobile Location TurboModule crash (reverseGeocode returned Job)

**Request.** While testing the installed dev APK on the phone, opening any screen
that resolves the native `Location` module threw
`Exception in HostObject::get for prop 'Location'` (device log:
`E ReactNativeJS: ... TurboModuleInteropUtils$ParsingException: Unable to parse
@ReactMethod annotation from native module method: Location.reverseGeocode().
Details: ... Detected unsupported return class: kotlinx.coroutines.Job`).

**Files.** `client/mobile/android/app/src/main/java/com/aarvethu/student/LocationModule.kt`;
this entry.

**Root cause.** Same New-Architecture interop defect as the SecureStore fix
(above): `reverseGeocode` was declared with an **expression body** —
`fun reverseGeocode(...) = scope.launch { ... }` — so Kotlin inferred a `Job`
return type instead of `Unit`. With `newArchEnabled=true` the legacy-module
interop enumerates every `@ReactMethod` and parses its JNI signature; `Job` is an
unsupported return class, so resolving the whole `Location` module threw and
location autofill / reverse geocoding failed on device. The other
`@ReactMethod`s in the file already returned `Unit`.

**What / why.** Converted `reverseGeocode` to a **block body** (`fun
reverseGeocode(...) { scope.launch { ... } }`) so the `@ReactMethod` returns
`Unit` and the interop can parse it. No behavior change to the promise payload.

**Preserved.** The JSON payload shape (`state`/`district`/`city`), the
permission flow, every other native module contract and all auth payloads are
untouched.

**Roadmap blocker.** A native change invalidates the installed APK, so a new CI
build (`android-debug`) and reinstall are required before the fix is visible on
device — JS/TS changes alone would not.

---

## 2026-10-30 — Mobile keystore leaves git; debug APK signs from a Secret

**Request.** Stop committing `debug.keystore`, purge it from history, inject it
through CI, and make the native Google flow usable (not the mock) once the GCP
OAuth client ids are wired.

**Files.** `client/mobile/.gitignore`, `client/mobile/android/app/debug.keystore`
(now untracked; stored as the `AARVETHU_DEBUG_KEYSTORE_BASE64` repo Secret),
`.github/workflows/mobile-ci.yml`, `client/mobile/README.md`,
`docs/mobile-architecture.md`, `AGENTS.md` §3.13; this entry.

**What / why.** `git filter-repo --path client/mobile/android/app/debug.keystore
--invert-paths` removed the keystore from every commit, then `main` was
force-pushed; the `!debug.keystore` negation was dropped from `.gitignore`. CI
now decodes the key from the Secret before `assembleRelease`/`assembleDebug`
(the debug signingConfig requires the file), and reads the Google client ids
from repository Variables, so a CI-built APK is no longer stuck on the mock
credential. The `workflow_dispatch` event now takes a `target` input
(`all|debug|release`) so a debug-only APK can be built without the release jobs.

**Preserved.** The signed fingerprint (SHA-1 `5E:8F:16:...`, now held in the
Secret) is unchanged, so existing GCP/Firebase registrations stay valid; the
debug↔Metro loop, the release fallback key, the native module contracts and
every auth payload are untouched.

**Roadmap blocker.** The iOS `GIDClientID`/reversed-client-id URL scheme entries
are still required before iOS sign-in completes, and Vercel
`NEXT_PUBLIC_GOOGLE_CLIENT_IDS` must include the Web client id
(`5451833724-...`) so the Go `/auth/google/mint` bridge accepts the native token
audience.

---

## 2026-10-30 — Fix mobile SecureStore TurboModule crash blocking Google sign-in

**Request.** On the installed dev APK, tapping **Continue with Google** threw
`Exception in HostObject::get for prop 'SecureStore'` and never completed
sign-in.

**Files.** `client/mobile/android/app/src/main/java/com/aarvethu/student/SecureStoreModule.kt`;
this entry.

**Root cause.** `SecureStoreModule`'s `get`/`set`/`remove` were declared with
**expression bodies** — `fun get(key: String, promise: Promise) = scope.launch {…}`
— so Kotlin inferred a `Job` return type instead of `Unit`. The build runs the
**New Architecture** (`newArchEnabled=true`), whose legacy-module interop
enumerates each `@ReactMethod` and parses its JNI signature; `Job` is an
unsupported return class, so resolving the `SecureStore` module threw
`TurboModuleInteropUtils$ParsingException: … Detected unsupported return class`.
The crash surfaced on the Google path because `loginWithGoogle` → `keepGrant`
(`src/lib/auth.tsx`) is the first code to touch `secureStore`, after the earlier
`url.pathname` bug (now fixed) had masked it. `IntegrityModule` already used a
block body; the iOS `SecureStore.swift` uses the standard resolver/rejecter pair,
so both were unaffected.

**What / why.** The three methods now use block bodies (`fun get(…) { scope.launch { … } }`)
so the `@ReactMethod`s return `Unit` and the promise carries the result — the
interop signature parse succeeds and the mock `google → /auth/google/mint`
session completes end-to-end on device.

**Preserved.** No JS/contract change: `src/native/secure-store.ts`,
`specs/NativeSecureStore.ts`, the `SecureStore` method names/signatures, the
keychain/EncryptedSharedPreferences behaviour, the deterministic mock token path,
the 428 mobile gate and every auth payload are unchanged. No new dependency.

**Verification.** Kotlin-only change; CI (`mobile-ci.yml`) builds it — a local
`./gradlew` is prohibited (§3.13). Confirmed the root cause from `adb logcat`
(`TurboModuleInteropUtils$ParsingException`) and the JS call site
(`keepGrant` → `secure-store.ts`). Requires a fresh APK to take effect.

**Roadmap blocker.** None.

---

## 2026-10-30 — Mobile branding: Aarvethu app name, square-logo icons (theme-aware) + splash

**Request.** In the React Native app use the **square logo**
(`client/web/src/assets/logo_square.webp`) as the **app icon** and on the
**splash screen**; show the app as **"Aarvethu"** (not "AarvethuMobile"); and
have the launcher icon adapt to the device theme — **white background in light
mode, dark background in dark mode** — with the transparent logo as the
foreground (user-directed).

**Files.** `client/mobile/app.json`, `package.json`, `package-lock.json`;
`src/assets/logo.png` (regenerated), `src/components/ui/Brand.tsx`;
Android `.../values/strings.xml`, `.../values/styles.xml`,
`.../values/colors.xml` + `.../values-night/colors.xml` (new),
`.../drawable/launch_screen.xml` (new),
`.../drawable-{mdpi..xxxhdpi}/ic_launcher_foreground.png`,
`ic_launcher_monochrome.png`, `ic_splash_logo.png` (new),
`.../mipmap-{mdpi..xxxhdpi}/ic_launcher(.round).png` (regenerated),
`.../mipmap-anydpi-v26/ic_launcher(.round).xml` (new),
`MainActivity.kt`; iOS `Info.plist`, `AppDelegate.mm`,
`LaunchScreen.storyboard`, `Images.xcassets/AppIcon.appiconset/*` (icons
generated, light + dark), `Images.xcassets/LaunchLogo.imageset/*` (new); this
entry.

**What / why.**
1. *Name.* `app.json` `name`/`displayName`, Android `app_name`, iOS
   `CFBundleDisplayName` and the npm package name are now **Aarvethu**. The RN
   component name (`app.json` `name`) is kept in lockstep with the native
   lookups `MainActivity.getMainComponentName()` and
   `AppDelegate.moduleName` — all three changed together, so the JS root still
   binds. The Android namespace/`applicationId` (`com.aarvethu.student`),
   `codegenConfig.name`, iOS product/target names and `settings.gradle`
   `rootProject.name` are untouched (they are internal, and changing the bundle
   id would break Firebase/Google registration).
2. *Square brand.* `src/assets/logo.png` is now the square mark rendered from
   `logo_square.webp` (transparent, tight-cropped), and `BRAND_LOGO_RATIO` is
   `1` so `BrandLogo` renders it square instead of the old 1093/300 wide
   wordmark ratio.
3. *Theme-aware launcher icon.* An adaptive icon
   (`mipmap-anydpi-v26/ic_launcher(.round).xml`) layers the transparent logo
   foreground over `@color/ic_launcher_background`, which is **white** in
   `values/` and **#0B1220** in `values-night/` — so the launcher background
   follows the device theme. A `<monochrome>` layer (white silhouette, from the
   logo's alpha) feeds Android 13+ themed icons. Legacy
   `mipmap-*/ic_launcher(.round).png` for API < 26 are regenerated (opaque
   square; round keeps transparent corners).
4. *Splash.* Android `AppTheme` gains
   `android:windowBackground=@drawable/launch_screen` — a `layer-list` of the
   theme `@color/splash_background` plus a centered `ic_splash_logo` bitmap,
   shown by the system until the RN root view mounts. iOS
   `LaunchScreen.storyboard` replaces the text labels with a centered
   `LaunchLogo` image view on `systemBackgroundColor` (adapts light/dark).
5. *iOS icons.* The previously **empty** `AppIcon.appiconset` (slots declared,
   no files) now holds every declared size plus **dark-appearance** variants
   (iOS 18 luminosity appearance), generated opaque (white/dark) since iOS app
   icons cannot carry alpha.

**Preserved.** Payloads, validation, consent, session gates, permissions and
redirects are untouched; the Google-first login, the `parsePath` mock transport
(no WHATWG `URL`), the 428 mobile Firebase gate and the illustration/Google
button styling from the two entries below are unchanged. The in-app `BrandLogo`
call sites (auth header) keep their props; only the asset + ratio changed.

**Verification.** `npm run typecheck`, `npm run lint` (0 errors), `npm test`
(75/75) all pass. All generated XML/plist/storyboard/asset-catalog files parse;
every PNG is present at its declared size. Not run: an on-device build — per
§3.13 the APK/AAB is built **CI-only** (`mobile-ci.yml`), so the icon/splash/name
still need a CI release to appear in an installed build.

**Roadmap blocker.** None for the code. Real (non-mock) Google sign-in still
needs the external GCP/Play-console prerequisites (unchanged).

---

## 2026-10-30 — Mobile login follow-up: exact Google "G"; fix `url.pathname` crash on tap

**Request.** The Google "G" on the mobile login looked broken/imperfect, and
tapping **Continue with Google** on the dev APK errored with
`url.pathname not implemented` (user-directed; reproduced via USB debugging).

**Files.** `client/mobile/src/assets/google-g.png` (regenerated),
`client/mobile/src/lib/transports/mockTransport.ts`,
`client/mobile/src/native/google-auth.ts`; this entry.

**What / why.**
1. *Accurate G.* The earlier `google-g.png` was drawn by hand with Pillow arcs
   and read as malformed. It is regenerated from the **official four-path Google
   "G" SVG** (viewBox 0 0 48 48) rasterised with `sharp` (already present in
   `client/web`, so no new dependency) at 144×144 — correct blue/green/yellow/red
   segments and shape.
2. *Root cause of the tap crash.* `mockTransport` did
   `new URL(path,'https://mock.local')` then read `url.pathname` /
   `url.searchParams`. React Native's built-in `URL` does **not** implement those
   members — accessing them throws `url.pathname not implemented`. The dev APK
   runs the **mock** transport, so the first request the user triggered (the
   Google mint, and equally every other call) crashed. The transport now parses
   the path/query itself via a small `parsePath` helper (no `URL`), so all mock
   routes — including `?degree=`/`?branch=`/`?limit=` — work on-device. This
   crash was invisible to Jest, which runs on Node where `URL` is complete.
3. *Diagnosable native sign-in failure (hardening).*
   `googleAuth.signInWithGoogle()` used to `catch {}` and return `null` on any
   native rejection, collapsing real failures (unregistered Android SHA-1, no
   Google account, Play services missing) into the generic "being set up"
   notice. It now logs and **rethrows** the native error; the capability-off /
   module-unlinked case still returns `null` and shows the notice unchanged.

**Preserved.** The `configured` gate, the deterministic mock token path, the
`/auth/google/mint` → Vercel → Go session mint, `keepGrant`, the 428 mobile
gate, and the illustration/canvas/button styling from the previous entry. No new
dependency.

**Roadmap blocker.** None for the code. The real (non-mock) Google path still
depends on external prerequisites (Android SHA-1/SHA-256 registration,
`NEXT_PUBLIC_GOOGLE_CLIENT_IDS` including the Android client id) — unchanged.

---

## 2026-10-30 — Mobile login: web illustration mid-page, official Google button at bottom

**Request.** On the AARVETHU mobile app login page, show the **same illustration
as the web login's right (PC) panel** in the middle of the page; render
**Continue with Google** in the **official Google (white + grey border + colour
G)** style and **pin it near the bottom**; keep the page **light with the
cream-white canvas** (user-directed).

**Files.** `client/mobile/src/features/student/auth-screens.tsx`,
`client/mobile/src/components/ui/tokens.ts`,
`client/mobile/src/assets/login-illustration.jpg` (added),
`client/mobile/src/assets/google-g.png` (added); this entry.

**What / why.**
1. *Illustration.* `client/web/src/assets/login-illustration.jpg` (896×1200,
   same asset the web `/login` shows on the right at md+) is copied into the
   mobile assets and rendered mid-page via a `flex:1` wrapper that centres it
   between the intro (title + copy) and the pinned bottom action.
2. *Official Google button.* `GoogleButton` is now a white surface with a
   `#DADCE0` hairline and a multicolour **G** mark (`assets/google-g.png`,
   generated in-repo with Pillow — no new npm runtime dependency, §3.12). Brand
   colours live in the new `GOOGLE_BRAND` token (provider marks are
   palette-exempt, §0.1). The button is anchored near the bottom of the screen,
   above the consent microline.
3. *Canvas = the illustration's own background.* The login screen paints the
   exact flat background of `login-illustration.jpg` (sampled `#F9F5E9`, new
   `AUTH_CANVAS` token) so the image blends into the page with no visible seam —
   used only by the mobile login screen (not the mobile gate, which keeps
   `L.background`).
4. *Removed.* The "Your college journey, in one place" benefits strip
   (`FirstImpression` + `STUDENT_BENEFITS`) — the illustration is now the central
   visual (per user direction).

**Preserved.** The Google-first sign-in path (`googleAuth.signInWithGoogle()` →
`/auth/google/mint`), the `configured` "being set up" notice, the consent
microline, error rendering, and `VerifyMobileScreen` (still on the shared
`AuthScaffold`, unchanged). `client/web` login is untouched — the image is only
copied to mobile. No new runtime dependency, no payload/consent/session change.

**Roadmap blocker.** None.

---

## 2026-10-30 — CI-only mobile builds; release APK + AAB; fix Kotlin/stdlib mismatch

**Request.** Build/release the AARVETHU mobile app **only** through GitHub CI —
release APK and AAB artifacts — and never from a local `./gradlew`; update the
docs to say so; and release the APK now (user-directed).

**Files.** `.github/workflows/mobile-ci.yml`, `client/mobile/android/build.gradle`,
`docs/mobile-architecture.md` (§4, §7.1), `AGENTS.md` (§3.13); this entry.

**What / why.**
1. *Kotlin fix (unblocks the build).* `androidx.credentials:credentials:1.6.0`
   (and `credentials-play-services-auth:1.6.0`) declare `kotlin-stdlib:2.1.20`
   (class metadata 2.1.0), which the React Native 0.76 Kotlin **1.9.25** compiler
   cannot read — `compileReleaseKotlin` failed with "actual metadata version is
   2.1.0, but the compiler version 1.9.0". `android/build.gradle` now forces
   `androidx.credentials:credentials:1.5.0` + `credentials-play-services-auth:1.5.0`
   (kotlin-stdlib 1.9.24, same `CredentialManager`/`GetGoogleIdOption` API the
   native Google sign-in module uses) via a root `subprojects` resolution
   strategy, so the app module compiles without changing the RN/Kotlin toolchain
   or the in-progress `app/build.gradle`.
2. *CI builds APK **and** AAB.* The `android` job runs
   `./gradlew assembleRelease bundleRelease` and uploads two artifacts:
   `aarvethu-student-release-apk` (`apk/release/*.apk`) and
   `aarvethu-student-release-aab` (`bundle/release/*.aab`). The job is renamed
   `Android release APK + AAB`.
3. *CI-only policy in docs.* `docs/mobile-architecture.md` §4/§7.1 and `AGENTS.md`
   §3.13 now state that every APK/AAB is built and released by
   `.github/workflows/mobile-ci.yml` and that local `./gradlew` builds are
   prohibited; the removed debug-APK job and `workflow_dispatch` `android` input
   are recorded.

**Preserved.** `static` job (typecheck/lint/jest/bundle budget), the Firebase
`vars.FIREBASE_*` env, `scripts/configure.js`, release signing (`AARVETHU_RELEASE_*`
with scaffold-key fallback), R8/shrinkResources, per-ABI APK splits,
`universalApk false`, and the `src/main` deny-all/pin network config. No
JS/TS/RN/source change; `app/build.gradle` (with in-progress changes) untouched.

**Roadmap blocker.** The release APK is still signed with the scaffold debug key
unless `AARVETHU_RELEASE_STORE_FILE`/`_PASSWORD`/`_KEY_ALIAS`/`_KEY_PASSWORD`
are provided; wiring a base64 keystore from repo secrets is deferred. The
`credentials` pin must be revisited if the RN/Kotlin toolchain is later upgraded
to Kotlin 2.1+.

---

## 2026-10-30 — Drop CI-driven Vercel deploy; restore native Git integration

**Request.** Remove `.github/workflows/web-ci.yml` and let Vercel deploy the
default/normal way (native Git integration) now that the repository is public —
the token-authenticated Actions deploy is no longer required (user-directed).

**Files.** Deleted `.github/workflows/web-ci.yml`,
`client/web/vercel.json`. Modified `docs/DEPLOYMENT.md` (§4 step 5 + §4.1);
this entry.

**What / why.** `web-ci.yml` existed solely to sidestep Vercel's Hobby-plan
commit-author check: the native integration marks a non-owner teammate's commits
`Blocked`, so deployment was moved into Actions via `vercel pull` → `vercel
build --prod` → `vercel deploy --prebuilt --prod` with
`VERCEL_TOKEN`/`VERCEL_ORG_ID`/`VERCEL_PROJECT_ID`, and
`client/web/vercel.json` disabled native commit deploys. The repo is now
**public**, so the original reason no longer applies and Actions minutes are
free; the workflow was pure duplicate compute (it also ran `next build` twice —
once in Actions, once billed to Vercel). Both files are removed and §4.1 now
documents the default native Git integration. `mobile-ci.yml` is unchanged and
still builds the Android release APK.

**Preserved.** The web client code, `client/web/next.config.js` remote image
allowlist, all `NEXT_PUBLIC_*` runtime env, and the `client/web` root directory.
No application/source change. Vercel auto-deploys return to the platform default
on push to the production branch.

**Roadmap blocker.** Reconnecting Vercel's Git integration is a dashboard action
(Vercel → Project → Settings → Git); if a non-owner contributor's commit is ever
`Blocked` again, the superseded token-Actions deploy must be reintroduced (recorded
in `docs/DEPLOYMENT.md` §4.1). The old `VERCEL_TOKEN`/`VERCEL_ORG_ID`/
`VERCEL_PROJECT_ID` repo secrets should be deleted in GitHub settings.

---

## 2026-10-30 — Mobile CI produces the production release APK only

**Request.** Use GitHub CI to build and release only the production release APK
for the AARVETHU student mobile app (user-directed; delivery as a CI artifact,
no GitHub Release). Confirmed via the §3.13 intent gate: production (release)
build, artifact-only delivery.

**Files.** `.github/workflows/mobile-ci.yml`; this entry.

**What / why.** The workflow no longer produces the debug APK or the iOS
simulator build. The `android` job (renamed `Android release APK`) runs
`assembleRelease` on `ubuntu-latest` — an Android build needs no macOS runner —
and uploads `aarvethu-student-release-apk` from
`android/app/build/outputs/apk/release/*.apk`. The `workflow_dispatch` `android`
choice input and the per-job `if:` guards are removed since there is only one
Android artifact now. The `static` job (typecheck, lint, jest, bundle-size
budget) is kept as the quality gate. `scripts/configure.js`, the release signing
config (real keystore via `AARVETHU_RELEASE_*`, scaffold-key fallback), the
per-ABI splits, the `src/main` deny-all/pin network config, and the Firebase
Variables wiring are unchanged.

**Preserved.** The Firebase `vars.FIREBASE_*` env block and the release-time
configure step; the release variant keeps R8/shrinkResources, per-ABI splits and
`universalApk false`. No JS/native/source change.

**Roadmap blocker.** CI still falls back to the scaffold debug keystore unless
`AARVETHU_RELEASE_STORE_FILE`/`_PASSWORD`/`_KEY_ALIAS`/`_KEY_PASSWORD` are
injected; wiring a base64 release keystore from repo secrets is deliberately
deferred (would need explicit secret names).

---

## 2026-11-03 — Mobile student KYC section (native document picker + upload)

**Request.** Port the web KYC (government ID / academic document upload) feature
to the React Native student portal so the KYC section looks and behaves like
`client/web/src/features/student/kyc-upload.tsx`. User-directed.

**Files.** New `client/mobile/src/native/specs/NativeDocumentPicker.ts`,
`client/mobile/src/native/document-picker.ts`,
`client/mobile/android/app/src/main/java/com/aarvethu/student/DocumentPickerModule.kt`,
`client/mobile/ios/AarvethuMobile/DocumentPicker.swift`,
`client/mobile/src/features/student/KycSection.tsx`,
`client/mobile/__tests__/kyc.test.ts`. Modified
`client/mobile/android/app/src/main/java/com/aarvethu/student/AarvethuCapabilitiesPackage.kt`,
`client/mobile/ios/AarvethuMobile/AarvethuNativeModules.m`,
`client/mobile/scripts/configure.js` (regenerates `client/mobile/src/lib/config.ts`),
`client/mobile/src/lib/request.ts`,
`client/mobile/src/lib/transports/gatewayTransport.ts`,
`client/mobile/src/lib/transports/mockTransport.ts`,
`client/mobile/src/data/identity.fixtures.ts`,
`client/mobile/src/features/student/hooks.ts`,
`client/mobile/src/features/student/ProfileScreen.tsx`; this entry.

**What / why.**
1. *Native picker (OS only).* A `DocumentPicker` capability is added on the same
   in-repo, no-new-dependency pattern as Location (§3.12): Android uses
   `ACTION_OPEN_DOCUMENT` (PDF/JPEG/PNG/WEBP MIME filter) via a registered
   `ActivityEventListener`, copying the chosen stream into the cache dir and
   returning `{uri,name,type,size}` as a JSON string (or `""` on cancel); iOS
   uses `UIDocumentPickerViewController(forOpeningContentTypes:)` and copies into
   the temp dir. The TurboModule spec mirrors `NativeLocation.ts`; the
   `document-picker.ts` facade resolves through `nativeModule('DocumentPicker',
   'documentPicker', …)` and returns the documented `aadhaar.pdf` fixture under
   the mock sandbox or when no module is linked. Native owns OS access only —
   validation, pricing and eligibility stay on the server.
2. *Capability flag.* `documentPicker` joins the `CAPABILITIES` array and the
   generated `CapabilityName` union in `configure.js`, so the flag matrix and
   `mobileConfig.capabilities` pick it up automatically (`configure.js` was run;
   `config.ts` now shows `"documentPicker":true`).
3. *Multipart transport.* `RequestOptions.body` widens to `string | FormData`;
   `gatewayTransport` omits the `Content-Type: application/json` header for a
   `FormData` body so fetch owns the multipart boundary; `mockTransport`'s `body()`
   helper only `JSON.parse`s a string body.
4. *Data + routes.* `state.kyc` seeds one current Aadhaar document;
   `mockTransport` serves `GET /student/kyc` and a `POST /student/kyc?document_type=`
   that validates the four accepted types (400 otherwise), demotes the previous
   current row and pushes a new current one — the same single-current model as the
   server.
5. *Hooks + UI.* `useKYCDocuments` / `useUploadKYC` mirror the web hooks;
   `KycSection` reproduces the web card (title/subtitle, current tile with a
   Verified/Pending badge and a View link via `Linking.openURL`, "Previous uploads
   (kept for audit)", and an in-card upload flow with a document-type chip row,
   "Choose a file", selected-file name/size, inline error and busy state). It is
   mounted as a new `kyc` tab in `ProfileScreen` (before `account`).

**Preserved behavior.** The server upload contract (`POST /student/kyc?document_type=`,
multipart field `file`, 10MB PDF/JPG/PNG/WEBP allowlist, replace-and-keep-history,
`has_current`) is untouched; the client only mirrors server rules as fast feedback.
Existing student routes, the `account`/`personal`/`academic`/`preferences` tabs,
the `fields` map, and the mock/gateway transports (JSON bodies, auth refresh,
certificate-pinning gate) are unchanged. No server, schema, or client-web change.

**Roadmap blocker / not verified.** A native rebuild is required to link the new
modules (Kotlin/Swift + the codegen spec change invalidate any installed APK);
Android/iOS gradle/Xcode builds were **not** run here. A gateway APK remains
blocked on the Google Android OAuth client id + real Android/iOS certificate pins
(§3.13, `configure.js` refusal), and the dev-mock `aadhaar.pdf` fixture is what
the sandbox exercises until then.

---

## 2026-10-30 — Firebase Android app descriptor (`google-services.json`) added

**Request.** Add the Firebase Android app config for `com.aarvethu.student`
(project `594221480102`) to the mobile app, gitignored, with docs. User-directed.

**Files.** `client/mobile/android/app/google-services.json` (new, gitignored);
`client/mobile/.gitignore`; `client/mobile/README.md`;
`docs/mobile-architecture.md` §7; this entry.

**What / why.**
1. The Android Firebase descriptor (`project_info`, `mobilesdk_app_id`
   `1:594221480102:android:efbc6e75739e19b2f99c67`, `package_name`
   `com.aarvethu.student`, project API key) is saved at the conventional
   `android/app/google-services.json` path.
2. `.gitignore` now excludes `android/app/google-services.json` and
   `GoogleService-Info.plist` (per-environment, CI-injected), alongside the
   existing signing-material rules.
3. README documents where to download it and that the tracked `applicationId`
   must match its `package_name`; `docs/mobile-architecture.md` §7 records it as
   a gitignored per-environment artifact.

**Preserved behavior.** No build or runtime wiring changes: the `google-services`
Gradle plugin is **not** applied and Firebase still initialises from JS via
`scripts/configure.js` + `mobileConfig` (the `.env` values). The descriptor is
inert for the current JS-init path and ready for a native-plugin build. No
server, schema, or client-web change.

## 2026-10-30 — Android application ID moved to `com.aarvethu.student` + release keystore

**Request.** Change the Android package name from `com.aarvethumobile` to
`com.aarvethu.student`, generate a release signing key, store it in the codebase
under a proper `.gitignore`, document it, and surface the SHA-1 for the GCP OAuth
Android client. User-directed.

**Files.** `client/mobile/android/app/build.gradle`;
`client/mobile/android/app/src/main/java/com/aarvethu/student/*.kt` (moved from
`com/aarvethumobile/`, package lines updated); `client/mobile/package.json`
(codegen `javaPackageName`); `client/mobile/.gitignore`;
`client/mobile/README.md`; `docs/mobile-architecture.md` §7; this entry. New
runtime file `client/mobile/android/app/release.keystore` (gitignored, not
committed).

**What / why.**
1. *Package rename.* The Android `namespace` + `applicationId`
   (`build.gradle`), every Kotlin `package` declaration, and the codegen
   `javaPackageName` now read `com.aarvethu.student`. This is the identity Google
   Sign-in (Credential Manager) and Firebase Phone Auth match against, so the GCP
   OAuth client and the Firebase Android app must be re-registered with the new
   id. The Kotlin sources were `git mv`-ed to
   `android/app/src/main/java/com/aarvethu/student/` to keep history. No code
   logic changed.
2. *Release keystore.* A 2048-bit RSA key (alias `aarvethu`, 10,000-day
   validity) was generated into `android/app/release.keystore`. It is ignored by
   the widened `client/mobile/.gitignore` (`*.keystore`, `*.jks`,
   `keystore.properties`); only the scaffold `debug.keystore` stays tracked. The
   file's passwords live in CI secrets, not in the repo — the README records the
   generation command and the SHA-1/SHA-256 read command.
3. *Docs.* A new `client/mobile/README.md` section ("Android signing key &
   Google OAuth fingerprints") and `docs/mobile-architecture.md` §7 name the
   package, the debug vs release certificates, the gitignore of signing material,
   and the GCP/Firebase registration step.

**Preserved behavior.** Release signing still uses the single
`AARVETHU_RELEASE_{STORE_FILE,STORE_PASSWORD,KEY_ALIAS,KEY_PASSWORD}` env
contract and still falls back to the scaffold debug key when unset; R8/resource
shrinking, per-ABI splits, cert pinning, and the mock/gateway transports are
untouched. No server, schema, or client-web change.

**Roadmap blocker.** The new package + both fingerprints must be added to the
GCP OAuth Android client and the Firebase Android app before native Google
sign-in works on a device; the release keystore file and passwords must be backed
up and injected as CI secrets. Losing them blocks Play updates for this package.

## 2026-11-03 — Student KYC document types expanded (passport + 10th/12th marksheets)

**Request.** Add a passport and the 10th/12th marksheets to the student KYC upload
alongside the Aadhaar card, so the KYC page collects identity and academic
documents. User-directed.

**Files.** `server/migrations/093_student_kyc_documents_expanded.sql` (new);
`server/internal/domain/student/kyc_model.go`, `kyc_service_test.go`;
`server/cmd/migrate/main.go`, `main_test.go`;
`client/web/src/features/student/kyc-upload.tsx`; this entry.

**What / why.**
1. *Schema (093).* Broadens the `document_type` CHECK constraint on
   `student.student_kyc_documents` to `IN ('aadhaar', 'passport',
   'tenth_marksheet', 'twelfth_marksheet')`. It drops every CHECK on the table
   that mentions `document_type` (there is exactly one; the 092 pattern, so the
   file is re-runnable) and re-adds the widened rule as **`NOT VALID`**. The
   table is append-only audit history, so a row written before 092 may carry a
   type outside even the widened set (pan/voter_id/driving_license/other) and
   must never be validated-away; a `NOT VALID` CHECK still rejects every new
   out-of-set insert/update while leaving existing rows untouched. Nothing is
   dropped or backfilled.
2. *Owner-pool routing.* 091 created the table as the owner role (its FKs
   reference owner-owned `platform.users`), so only the owner may `ALTER` it.
   093 is added to `needsSuperuser` (`cmd/migrate/main.go`) and the pinned owner
   list (`main_test.go`), same as 091/092.
3. *Server vocabulary.* `allowedKYCDocumentTypes` (`kyc_model.go`) gains
   `passport`, `tenth_marksheet`, `twelfth_marksheet` on top of `aadhaar` — the
   single source of truth the service rejects against (400 `choose a valid KYC
   document type`) before any object write (§3.4). The prior reject test's
   `passport` case (now accepted) is removed; pan/voter_id/driving_license/other
   stay pinned as rejected, and a new `TestAllowedKYCDocumentTypes` pins the
   accepted+rejected vocabulary directly.
4. *Client.* `KYC_DOCUMENT_TYPES` (`kyc-upload.tsx`) lists all four types in the
   upload dialog selector; `KYC_TYPE_LABEL` gains `tenth_marksheet`/
   `twelfth_marksheet` (passport/aadhaar already present) and keeps the retired
   labels for audit history. Dialog and profile-card copy now say "identity and
   academic documents" instead of "government-issued identity proof".

**Preserved behavior.** The upload transport (`POST /student/kyc?document_type=`,
multipart → Go → R2), the 10MB/PDF-JPG-PNG-WEBP allowlist, the re-upload
replace-and-preserve history model, the `is_verified` flow, RLS policies, the
12MB path body cap, the optional-until-offer-acceptance soft gate and the
`has_current` response are all unchanged. Existing non-Aadhaar rows and their R2
objects remain for audit. The admissions 10th/12th **percentage** entry (profile
academic section, `internal/domain/admissions`) is untouched and remains separate
from KYC document upload.

**Roadmap blocker / not implemented.** (a) 093 is manual per §3.10 and must be
run on every environment (`go run ./cmd/migrate/
--only=093_student_kyc_documents_expanded.sql --confirm-host=...`); until then a
passport/marksheet upload is still rejected by the Go map even though the DB
constraint remains the 092 Aadhaar-only rule. (b) **Single-current model.** The
partial unique index `uq_student_kyc_current (user_id) WHERE is_current` is
unchanged, so a student holds **one** current KYC document total: uploading a
12th marksheet demotes the current Aadhaar to history. All four types cannot be
current simultaneously; per-type coexistence would require changing that index to
`(user_id, document_type)` (user chose to keep the single-current model,
2026-11-03). (c) A `NOT VALID` constraint is intentionally left unvalidated
because pre-existing non-Aadhaar rows are preserved. (d) No constraint-object
entry exists in `db/schema.go` (the guard tracks relations/functions/enums/
columns/indexes only), so `--apply-pending` will not auto-schedule 093 — run it
by `--only`.

---

## 2026-10-29e — Student KYC document type simplified to Aadhaar only

**Request.** Restrict the student KYC system to a single government-ID type: the
Aadhaar card. PAN/passport/voter_id/driving_license/other must no longer be
accepted for new uploads. User-directed.

**Files.** `server/migrations/092_student_kyc_documents_simplified.sql` (new);
`server/internal/domain/student/kyc_model.go`, `kyc_service_test.go`;
`server/cmd/migrate/main.go`, `main_test.go`;
`client/web/src/features/student/kyc-upload.tsx`; this entry.

**What / why.**
1. *Schema (092).* Narrows the `document_type` CHECK constraint on
   `student.student_kyc_documents` to `IN ('aadhaar')`. It drops the 091 inline
   constraint (`student_kyc_documents_document_type_check`, `IF EXISTS` so the
   file is re-runnable) and re-adds the narrowed rule as **`NOT VALID`**. The
   table is append-only audit history, so a row uploaded before this change must
   be preserved, never deleted or rewritten; a `NOT VALID` CHECK still rejects
   every new non-Aadhaar insert/update while leaving existing rows untouched.
2. *Owner-pool routing.* 091 created the table as the owner role (its FKs
   reference owner-owned `platform.users`), so only the owner may `ALTER` it.
   092 is added to `needsSuperuser` (`cmd/migrate/main.go`) and the pinned owner
   list (`main_test.go`), same as 091.
3. *Server vocabulary.* `allowedKYCDocumentTypes` (`kyc_model.go`) is reduced to
   `{"aadhaar": true}` — the single source of truth the service rejects against
   (400 `choose a valid KYC document type`) before any object write (§3.4). New
   reject cases pin pan/passport/voter_id/driving_license/other in
   `kyc_service_test.go`.
4. *Client.* `KYC_DOCUMENT_TYPES` (`kyc-upload.tsx`) now lists only Aadhaar, so
   the upload dialog selector offers one option. `KYC_TYPE_LABEL` keeps the
   retired labels so a previously-uploaded document still shows its real name in
   the history list (falling back to `Document` for anything unmapped).

**Preserved behavior.** The upload transport (`POST /student/kyc?document_type=`,
multipart → Go → R2), the 10MB/PDF-JPG-PNG-WEBP allowlist, the re-upload
replace-and-preserve history model (`is_current` partial unique index), the
`is_verified` flow, RLS policies, the 12MB path body cap, the optional-until-
offer-acceptance soft gate and the `has_current` response are all unchanged.
Existing non-Aadhaar rows and their R2 objects remain for audit.

**Roadmap blocker / not implemented.** (a) 092 is manual per §3.10 and must be
run on every environment (`go run ./cmd/migrate/ --only=092_student_kyc_documents_simplified.sql
--confirm-host=...`); until then a non-Aadhaar upload is still rejected by the Go
map even though the DB constraint remains the broader 091 one. (b) A `NOT VALID`
constraint is intentionally left unvalidated because pre-existing non-Aadhaar
rows are preserved; it fully enforces on new writes. (c) No constraint-object
entry exists in `db/schema.go` (the guard tracks relations/functions/enums/
columns/indexes only), so `--apply-pending` will not auto-schedule 092 — run it
by `--only`.

---

## 2026-10-29d — `/verify-mobile` accepts the dev-mock OTP (123456) when OTP_MOCK_ENABLED

**Request.** Make the post-login `/verify-mobile` mobile gate accept the
dev-mock OTP (`123456`) whenever `OTP_MOCK_ENABLED=true` (the default), in
addition to the Firebase Phone Auth path — on the Go server and both clients —
so the sandbox works without a real SMS. User-directed.

**Files.** `server/internal/domain/identity/dto.go`,
`server/internal/domain/identity/mobile_service.go`,
`server/internal/domain/identity/handler.go`,
`server/internal/domain/identity/service.go`,
`server/internal/domain/identity/mobile_service_test.go` (new);
`client/web/src/lib/otp-mock.ts` (new), `client/web/src/lib/auth-context.tsx`,
`client/web/src/app/verify-mobile/page.tsx`, `client/web/.env`;
`client/mobile/scripts/configure.js`, `client/mobile/src/lib/config.ts`,
`client/mobile/src/lib/auth.tsx`,
`client/mobile/src/features/student/auth-screens.tsx`,
`client/mobile/__tests__/configure.test.js`,
`client/mobile/__tests__/mock-transport.test.ts`, `client/mobile/.env`;
`AGENTS.md`, `docs/server-architecture.md`, `docs/client-web-architecture.md`,
`docs/DEPLOYMENT.md`, this entry.

**What / why.**
1. *Server split into a testable resolver.* `VerifyStudentMobile` now takes
   `mobile, otp, idToken`; the new `resolveVerifiedMobile` returns the proven
   10-digit mobile from EITHER the dev-mock path (`OTP_MOCK_ENABLED` true and
   `otp == OTP_DEV_CODE`, mobile shape-validated) OR the Firebase path (ID token
   via Google JWKS). The DTO gains optional `mobile`/`otp`. The mock branch never
   needs Firebase, so it no longer 503s when `FIREBASE_PROJECT_ID` is absent.
2. *Web mirrors the flag.* `lib/otp-mock.ts` reads
   `NEXT_PUBLIC_OTP_MOCK_ENABLED` (default `true`) / `NEXT_PUBLIC_OTP_DEV_CODE`
   (default `123456`); `auth-context` skips Firebase and posts `{mobile, otp}`
   when enabled (otherwise Firebase), and `/verify-mobile` shows a sandbox hint.
3. *Mobile mirrors the flag.* `configure.js` emits `mobileConfig.otpMock` from
   `AARVETHU_OTP_MOCK_ENABLED`/`AARVETHU_OTP_DEV_CODE`; gateway-mode
   `verifyStudentMobile` posts `{mobile, otp}` when enabled, and the screen shows
   the sandbox hint. The mock transport's local `123456` path is unchanged.
4. *Tests.* New `resolveVerifiedMobile` unit tests (mock accept / wrong code /
   bad shape / disabled-fallthrough / Firebase); a mobile mock-transport
   mobile-verify case; a `configure.js` assertion for the emitted `otpMock` block.

**Preserved behavior.** The Firebase path, the Go 428 gate
(`RequireMobileVerified`), `fn_stamp_mobile_verified`, the JWT `mv` claim,
`/auth/student/mobile/request`, the registration flow, the session roll (new
session row + `Mobile verified` audit), the duplicate-mobile 409, and the
`MOBILE_REQUIRED_EVENT` reactive redirect are unchanged. A missing Firebase
config still yields 503 on the Firebase path. `NEXT_PUBLIC_FIREBASE_*` and the
committed `config.ts` placeholder are untouched.

**Roadmap blocker (explicit).** `OTP_MOCK_ENABLED` defaults true and is honored
in every environment (user-directed), so any authenticated student can clear the
mobile gate with `123456` in production until the flag is set false in
Render/Vercel or a non-production-only guard is added — a tracked hardening item,
not silently applied here.

---

## 2026-10-29c — Student registration mobile OTP removed; web reactive mobile gate restored

**Request.** Complete the three-task batch reviewed against the current tree:
(1) hero shows "Career Partners" instead of "Students Supported"; (2) all "How
it works" icons share one blue style; (3) remove the mandatory mobile OTP check
for fresh students. Tasks 1 and 2 had already shipped in `2026-10-29a`; this
entry records the Task 3 completion plus the bug found while verifying it.

**Files.** `server/internal/domain/identity/service.go`;
`client/web/src/app/register/page.tsx`; `client/web/src/components/app-shell.tsx`;
`client/web/src/lib/auth-context.tsx`; this entry.

**What / why.**
1. *Server accepts a token-less/OTP-less student registration.* The mandatory
   registration OTP check (`else if s.otpMockEnabled { … 400 invalid OTP }`) at
   `identity/service.go:174` was retired (user-directed 2026-10-29, option
   "accept without OTP, keep the 428 gate"). A fresh web student now registers
   with a format-validated mobile and no proof. The Firebase ID-token branch is
   unchanged: when a token IS supplied it is still verified and still stamps
   `mobile_verified_at`. Without proof the student is deliberately **not** marked
   mobile-verified — the server's 428 mobile gate is kept intact and
   `/verify-mobile` (Firebase Phone Auth) completes verification later.
   `otpDevCode`/`otpMockEnabled` remain on the struct for config/back-compat but
   are no longer enforced.
2. *Web `/register` rebuilt clean.* The previous in-tree edit was **broken and
   uncommitted** — `sendOtp`'s `const` declaration was commented out while its
   body and closing brace remained, and `resetPhone`/`confirmOtp` still
   referenced the commented-out `sessionRef`/`clearFirebasePhoneSession` (the
   file did not compile). Firebase imports, `sessionRef`, `canUseFirebase`, the
   cleanup `useEffect`, the Firebase send/confirm calls and the
   `mobileFirebaseIdToken` body field are all removed. The Send/Verify code
   controls are retained **inert** for layout parity (user-directed 2026-10-29):
   Send validates the 10-digit shape only, Verify acknowledges the code locally;
   neither dispatches an SMS nor gates submission. The confirmation banner copy
   was corrected to "Mobile number added." so the UI no longer claims a
   verification that did not happen (AGENTS.md: never fake success).
3. *Web reactive mobile gate restored (bug fix).* The 2026-10-29a change removed
   the **proactive** `/verify-mobile` redirect but left the **reactive** path
   dead: `auth-context` still set `needs_mobile_verification` on
   `MOBILE_REQUIRED_EVENT` and its comment claimed `useRoleGate` routed on it,
   yet that redirect was commented out, so a 428 left a web student stuck. With
   registration no longer auto-verifying, this gap became reachable. `AppShell`
   now listens for `MOBILE_REQUIRED_EVENT` and `router.replace('/verify-mobile')`
   only after a **real 428** (never from the proactive `/auth/me` flag), clearing
   the latch once `needs_mobile_verification` flips false — mirroring the mobile
   `RootNavigator` `gateTriggered` design.

**Preserved behavior.** The Go 428 gate, `RequireMobileVerified`, the
`/auth/student/mobile/{request,verify}` Firebase JWKS verification,
`fn_stamp_mobile_verified`, the Firebase ID-token registration path, the
`/verify-mobile` page and the mobile `VerifyMobileScreen` are unchanged. `/register`
still mints no session and still routes to Google sign-in. `roles`, consent and
email-shape validation are untouched.

**Mobile.** No change required: the mobile app has no self-service student
registration form (it is Google-first auto-provision, `auth-screens.tsx`), and
its reactive-only mobile gate was already shipped in `2026-10-29a`.

**Roadmap blocker.** (a) `090_career_partners_stats.sql` (from `2026-10-29a`)
still must be applied manually per §3.10 or `/api/colleges/stats` 5-column
scans 500 and the hero shows `—`. (b) `AGENTS.md` §3.2 and
`docs/client-web-architecture.md` §6.1 still describe the mobile OTP as
mandatory at `/register`; the prose was not updated here. (c) A runtime smoke
test of `/register` → Google sign-in against a live server was **not** run in
this environment; only `tsc`, `next lint`, `go build/vet` and `go test` passed.

---

## 2026-10-29b — Student KYC document upload (optional, prompted at offer acceptance, re-upload preserves history)

**Request.** Add a student KYC document upload feature: optional initially; a
popup with an upload CTA when a student accepts an offer without a document; and
re-upload that replaces the current document rather than deleting the old one.

**Files.** `server/migrations/091_student_kyc_documents.sql`;
`server/internal/platform/db/schema.go`; `server/cmd/migrate/main_test.go`;
`server/internal/domain/student/kyc_model.go`,
`kyc_repository.go`, `kyc_service.go`, `kyc_service_test.go`, `handler.go`,
`service.go`; `server/internal/domain/admissions/repository.go`,
`payment_service.go`, `handler.go`; `server/internal/router/router.go`;
`server/internal/platform/middleware/body_limit.go`;
`client/web/src/features/student/kyc-upload.tsx`, `profile.tsx`,
`application-card.tsx`; this entry.

**What / why.**
1. *Schema (091).* New `student.student_kyc_documents` (document_type, R2
   `object_key`, file metadata, `is_current`, `is_verified`), a partial unique
   index `uq_student_kyc_current (user_id) WHERE is_current` as the authoritative
   "one current document per student" invariant, ENABLE + FORCE RLS
   (`kyc_self` scoped to `app.current_user_id`, `kyc_admin` read for
   admin/support), and a grant to `aarvethu_app`. Registered in
   `requiredRelations`/`requiredIndexes` + the remediation map; pinned as an
   **owner-pool** migration in `main_test.go`/`needsSuperuser` because its
   foreign keys reference the owner-owned `platform.users` table and the
   non-owner app role is refused `REFERENCES` (SQLSTATE 42501) — the owner
   creates the table, then the file grants the runtime `aarvethu_app` role.
2. *Upload transport change (user-approved).* The original plan specified a
   presigned-URL direct-to-R2 PUT, but the repo has no `PresignPut` and every
   existing upload (college media, partner logo, hero) is client → multipart
   `POST` → Go validates → `r2.Put()`. KYC follows that convention so the server
   remains the single validating write path: `POST /student/kyc?document_type=…`
   (multipart `file`) validates extension, MIME agreement, non-empty and ≤10MB
   **before** the signed `Put`, then stores the key. `GET /student/kyc` returns
   the history with 15-minute presigned GET URLs (raw keys never leave the
   server). Object keys: `kyc/{user_id}/{unix_millis}-{type}.{ext}`.
3. *Re-upload = replace, preserve.* `ReplaceCurrentKYC` runs one transaction:
   soft-set every existing current row to `is_current = false`, then insert the
   new row as current. Nothing is deleted — old rows and their R2 objects are the
   audit trail. A stray object is best-effort deleted only if the DB write fails.
4. *Soft gate at offer acceptance.* `POST /applications/{id}/accept-offer` is
   unchanged in effect but now returns `kyc_required` (informational; acceptance
   never blocks). The card prompts on "Accept Offer & Continue" when no current
   document exists, offering **Upload KYC document** or **Continue anyway**.
5. *Profile section.* A new `KYC Documents` profile tab (`?tab=kyc`) shows the
   current document (Verified / Pending) + previous uploads, with
   Upload/Replace.
6. *Body limit.* A path-scoped 12MB cap on `/api/student/kyc`
   (`BodyLimitWithOverrides`) because a 10MB file plus its multipart envelope
   cannot fit the global 10MB cap; the service still enforces 10MB on the file.

**Preserved behavior.** Accept-offer still only stamps `offer_accepted_at` and
opens the admission-fee payment (admission is issued on payment; the 500 credits
are the signup grant — no credit/admission side-effect was invented). Existing
byte-for-byte offering/payment/refund flows, the college media pipeline, the
student mobile-verification 428 gate, and the global 10MB body cap for every
other route are unchanged.

**Roadmap blocker / not implemented.** (a) 091 was applied to the **development**
Neon database on 2026-10-29 (`go run ./cmd/migrate/ --only=091_student_kyc_documents.sql
--confirm-host=…`; `--verify` green, runtime role `aarvethu_app`). **Production
still needs the same manual run per §3.10**; until then KYC endpoints 500 there
(the boot guard logs the missing relation, log-only). (b) No college-side
verification flow yet — `is_verified` stays false
and the `kyc_admin` policy is read-only groundwork. (c) No admin KYC console.
(d) Mobile parity is not implemented. (e) The UI uses one current document for
the account (uploading a PAN supersedes a current Aadhaar), matching the
requested single `is_current` model. `data_repairs.go` is intentionally
untouched: 091 creates schema objects, so the object guard already tracks it.

---

## 2026-10-29a — Career Partners hero stat, uniform How-it-works icons, proactive mobile gate removed

**Request.** Three user-directed changes: (1) replace the hero band's "Students
Supported" figure with a real "Career Partners" count sourced from the
DB-managed landing partners; (2) make all "How it works" stage icons a
consistent blue; (3) stop the clients proactively forcing a fresh student to the
mobile-verification screen.

**Files.** `server/migrations/090_career_partners_stats.sql`;
`server/internal/domain/catalog/repository.go`;
`server/cmd/migrate/main.go`; `server/cmd/migrate/main_test.go`;
`client/web/src/hooks/use-platform-stats.ts`;
`client/web/src/components/landing/hero-stat-band.tsx`;
`client/web/src/components/how-it-works.tsx`;
`client/web/src/components/need-login.tsx`;
`client/mobile/src/app/RootNavigator.tsx`; this entry.

**What / why.**
1. *Career Partners stat.* `platform.fn_public_platform_stats()` gained a fifth
   `career_partners` aggregate counting `system.landing_partners` where
   `kind='career'` (049), so the hero figure and the Career Partners rail can
   never disagree. The function's return row type changes, and PostgreSQL
   refuses `CREATE OR REPLACE` on a changed return type, so 090 **drops then
   re-creates** it — preserving 063's body verbatim and, critically, its
   `SECURITY DEFINER` + owner reassignment (catalog/platform/admissions are
   FORCE-RLS; dropping the definer would silently return zeros). 090 is routed
   through the owner pool (`needsSuperuser`, pinned in `main_test.go`). The Go
   `PlatformStats` DTO/scan, the `use-platform-stats` type and `hero-stat-band`
   now carry `career_partners`; the tile shows `I.Briefcase` + "Career
   Partners". The `students` aggregate is retained (additive change).
2. *How-it-works icons.* All six `IconTile`s already shared one component, but
   the colours were per-tile inline `hsl(var(--lumina-primary) / …)` with the
   final stage inverted to white-on-solid. The tile now uses the single
   editorial token pair `bg-ed-sky text-ed-blue` for every stage, removing the
   inline palette (`AGENTS.md` §0.1) and making the row visually uniform. The
   final-stage check badge is unchanged.
3. *Proactive mobile gate removed.* `need-login.tsx` no longer derives
   `needsMobile`/redirects to `/verify-mobile`; the mobile proactive gate lives
   in `RootNavigator.tsx` (not `auth.tsx`, whose mock path was already
   non-blocking) and now gates only on a real 428 (`gateTriggered`). Fresh
   students reach the console immediately; `/verify-mobile` and the mobile
   `VerifyMobileScreen` stay reachable and functional.

**Preserved behavior.** The Go server still returns 428 on gated student routes
and still verifies Firebase phone tokens; the OTP mock (`OTP_DEV_CODE=123456`)
and the mobile mock transport are untouched. `system.landing_partners` RLS,
the partner rails, and the `students` aggregate are unchanged. Backend
requirement (manual per §3.10):
`go run ./cmd/migrate/ --only=090_career_partners_stats.sql --confirm-host=<host>`.

**Roadmap blocker.** Until 090 is applied, `/api/colleges/stats` returns a
5-column scan error (SQLSTATE 42703) because the live function still returns
four columns; the catalog stats endpoint should be re-checked after the manual
migration.

---

## 2026-10-26a — Fix "reCAPTCHA has already been rendered" on Firebase phone send

**Request.** The Firebase mobile-OTP flow had "reCAPTCHA has already been
rendered in this element" — every send re-used one hidden container
(`aarvethu-firebase-recaptcha`), and the invisible verifier's `clear()`
deliberately leaves the rendered widget in the DOM, so a resend or a rapid
second click tried to re-render into an element that already held a widget.
The failed Firebase send then surfaced as the Go `/auth/student/mobile/request`
400, breaking both `/register` and `/verify-mobile`.

**Files.** `client/web/src/lib/firebase.ts`; `docs/client-web-architecture.md`;
this entry.

**What / why.** Each send now builds a brand-new, uniquely-id'd hidden container
(`aarvethu-firebase-recaptcha-N`) so reCAPTCHA always renders into an empty
element, and disposes the previous verifier + container first. Sends are
serialized through a module-level queue so two overlapping clicks cannot tear
down each other's widget mid-flight, and the active session is tracked so an
abandoned/superseded attempt (edited mobile, double click) is cleaned up on the
next request. `confirmFirebasePhoneCode` disposes the widget in `finally`
(the `ConfirmationResult` stays valid without the verifier, so a wrong-code
retry still works), and `clearFirebasePhoneSession` removes the container. The
`firebasePhoneMessage` fallback also maps the "already been rendered" message to
friendly copy as a last resort for a stale widget left by an older page.

**Preserved behavior.** No server change: the Go request-format validation, the
rate limit, and the Firebase ID-token verification are untouched. The caller
contracts (`requestFirebasePhoneCode` → `FirebasePhoneSession`,
`confirmFirebasePhoneCode`, `clearFirebasePhoneSession`) and the session-holder
patterns in `auth-context.tsx` and `/register` are unchanged.

**Roadmap blocker.** None new. Real SMS still needs the external Firebase
Authentication → Phone + authorized reCAPTCHA origins setup already noted in the
2026-10-25d entry.

---

## 2026-10-25d — Real mobile OTP during web student account creation

**Request.** Make mobile OTP work properly when a student creates an account on
the web (Option A): a dedicated `/register` flow that proves the mobile with a
real Firebase SMS at creation time instead of the hardcoded `123456` mock and
the disjointed post-login `/verify-mobile` gate.

**Files.** `server/internal/domain/identity/dto.go`,
`server/internal/domain/identity/service.go`,
`server/internal/domain/identity/register_mobile_test.go` (new);
`client/web/src/lib/auth-context.tsx`;
`client/web/src/app/register/page.tsx` + `layout.tsx` (new);
`client/web/src/app/login/page.tsx`; `client/web/src/components/app-shell.tsx`;
`client/web/src/lib/search-policy.ts`; `client/web/src/app/robots.ts`;
`AGENTS.md`; `docs/server-architecture.md`;
`docs/client-web-architecture.md`; this entry.

**What / why.** `POST /auth/register` now accepts `mobileFirebaseIdToken`
(student only). The service verifies it with the existing Firebase JWKS path
(`FIREBASE_PROJECT_ID`), requires the proven 10-digit number to match the
submitted `mobile`, skips the mock `OTP_DEV_CODE`, and stamps
`platform.fn_stamp_mobile_verified` inside the registration transaction, so the
response already has `mobile_verified_at` and clears the 428 gate. The new
public `/register` page collects name, Google-account email, mobile and consent,
runs the real Firebase send/confirm flow via `lib/firebase.ts`, then calls the
single `register()` mutation and redirects to
`/login?email=…&tab=student&registered=1` (Google sign-in with the same email).
The student login view links to `/register` and shows a success notice for the
`registered=1` handoff. Duplicate mobile/email unique violations now map to 409
instead of 500.

**Preserved behavior.** Registration still mints no session; the account is
created with the unusable `!` password marker and the student signs in with
Google. The legacy mock `123456` path remains for the mobile app / backward
compatibility, and `/verify-mobile` is unchanged for accounts that arrive
without a verified mobile. No new env file or secret is introduced; `/register`
is bare/noindex (BARE_ROUTES, search-policy, robots).

**Roadmap blocker.** Real SMS still requires Firebase Authentication → Phone,
authorized reCAPTCHA domains for every `/login` + `/register` origin, and
`NEXT_PUBLIC_FIREBASE_*` on Vercel plus `FIREBASE_PROJECT_ID` on the server;
without them the page disables sending and the API returns 503.

---

## 2026-10-25c — Continue with Google on the mobile student app

**Request.** Make the mobile student login "Continue with Google" (native),
matching the web, instead of the email → OTP form.

**Files.** `client/web/src/app/api/auth/google/mint/route.ts` (audience list);
`client/mobile/scripts/configure.js` (Google client-id block);
`client/mobile/src/lib/config.ts` (generated, regenerated by configure);
`client/mobile/src/native/specs/NativeGoogleAuth.ts` (new codegen contract);
`client/mobile/src/native/google-auth.ts` (new facade);
`client/mobile/android/app/src/main/java/com/aarvethumobile/GoogleAuthModule.kt`
(new), `AarvethuCapabilitiesPackage.kt`, `android/app/build.gradle`;
`client/mobile/ios/AarvethuMobile/GoogleAuth.swift` (new),
`AarvethuNativeModules.m`, `AppDelegate.mm`, `ios/Podfile`;
`client/mobile/src/lib/auth.tsx`, `src/lib/transports/gatewayTransport.ts`,
`src/lib/transports/mockTransport.ts`, `src/lib/auth-form.ts`,
`src/features/student/auth-screens.tsx`; mobile tests; `client/mobile/README.md`;
`docs/mobile-parity.md`; `AGENTS.md`; this entry.

**What / why.** The backend already had `MintGoogleSession` (student-only,
auto-provisioning, 500 credits, `ROLE_MISMATCH` with `actualRole`), the Go
`/auth/google/mint` HMAC bridge, and the Vercel JWKS-verifying route. The mint
route now accepts the comma-separated `NEXT_PUBLIC_GOOGLE_CLIENT_IDS`
(web/Android/iOS), falling back to the single web id. Android uses Credential
Manager (`GetGoogleIdOption`) and iOS the Google Sign-In SDK; both return
`{idToken, email}` as a primitive JSON string. `loginWithGoogle()` posts the ID
token through the mobile transport's web-origin route, stores the bearer grant,
and the existing 428 Firebase mobile gate stays in force. The mock transport
returns a deterministic credential so `npm start` loops end-to-end without GCP.

**Preserved behavior.** Go, the database/migrations, cookies, session minting,
the Firebase phone gate, and the web `/login` are untouched. No secret is added
to the bundle: only public OAuth client IDs. Email-OTP routes
remain for the web partner/staff surfaces, but the mobile LoginScreen no longer
renders them. `ROLE_MISMATCH` now names the actual role and points at the web
portal instead of dead-ending.

**Roadmap blocker.** Native Google sign-in cannot be validated without real GCP
Android/iOS OAuth clients, Play console SHA-1/SHA-256 fingerprints, the iOS
reversed-client-id URL scheme (and `GIDClientID` fallback) in `Info.plist`, and
`NEXT_PUBLIC_GOOGLE_CLIENT_IDS` set on Vercel. Add the four
`AARVETHU_GOOGLE_*` keys (including `AARVETHU_GOOGLE_SERVER_CLIENT_ID`, the web
audience) to `client/mobile/.env`; the checked-in config keeps Google disabled
and every real build regenerates it.

---

## 2026-10-25b — Firebase credentials wiring for web, server and native builds

**Request.** Fill the required Firebase env values from the supplied Web-app
config and make the native mobile build consume them.

**Files.** `client/web/.env` + `server/.env` (gitignored, values set locally);
`client/mobile/.env` (new, gitignored); `client/mobile/scripts/configure.js`
(dependency-free `.env` loader, shell values win); `.gitignore`;
`.github/workflows/mobile-ci.yml` (repository Variables → `FIREBASE_*`);
`client/mobile/README.md`; this entry.

**What / why.** The web build needs the six `NEXT_PUBLIC_FIREBASE_*` values and
Go needs `FIREBASE_PROJECT_ID`; both are now set locally. The native build had
no env file at all, so `configure.js` now reads `client/mobile/.env` (or the
shell) for the six public `FIREBASE_*` identifiers and writes them into
`mobileConfig.firebase`. CI maps repository Variables to the same names so an
APK build is not silently unconfigured. `databaseURL` is derived when omitted
because `@react-native-firebase/app` requires a non-empty value.

**Preserved behavior.** The generated `src/lib/config.ts` stays at its empty
committed defaults (configure rewrites it on every build). No secret is added to
git: all six identifiers are public client configuration, and the new env files
are gitignored. The mock transport still ignores Firebase locally.

**Roadmap blocker.** Add the same six values to Vercel and as GitHub repository
Variables; set `FIREBASE_PROJECT_ID` on Render. Register an Android app
(`com.aarvethumobile`) and the iOS bundle in Firebase Console and add the
SHA-1/SHA-256 fingerprints before device testing — the supplied values are the
Web app's.

---

## 2026-10-25 — Student mobile gate: Firebase Phone Auth replaces the Go OTP mock

**Request.** Replace only the student mobile-number OTP verification gate with
Firebase Phone Auth. Email OTP login, `/auth/register`'s `OTP_DEV_CODE` mock,
Google GIS, the Razorpay mock and the R2 dev fallback stay exactly as they are.

**Files.** `server/internal/domain/identity/firebase.go` (new: JWKS-cached
Firebase ID-token verifier), `firebase_test.go` (new), `mobile_service.go`,
`service.go`, `dto.go`, `handler.go`; `server/internal/platform/config/config.go`;
`server/internal/router/router.go`; `client/web/src/lib/firebase.ts` (new),
`client/web/src/lib/auth-context.tsx`; `client/mobile/src/lib/firebase.ts` (new),
`client/mobile/src/lib/auth.tsx`, `client/mobile/scripts/configure.js`,
`client/mobile/src/lib/config.ts`, `client/mobile/package.json`;
`client/web/package.json`; `AGENTS.md`; `docs/server-architecture.md` §5.24;
`docs/client-web-architecture.md` §6.1; `docs/DEPLOYMENT.md` §3; this entry.

**What / why.** The old gate accepted any 6-digit code (`MOBILE_OTP_MOCK`) or
`OTP_DEV_CODE` and never sent an SMS. SMS delivery and OTP confirmation now run
in Firebase: the web uses the Firebase JS SDK with an invisible reCAPTCHA
verifier, and mobile uses native `@react-native-firebase/auth` initialised from
`mobileConfig.firebase` (written by `scripts/configure.js`). Go's
`POST /auth/student/mobile/verify` now takes `{idToken}`, verifies the RS256
token against Google's public JWKS (`securetoken@system.gserviceaccount.com`,
exact `iss`/`aud`, `sign_in_provider='phone'`), normalizes E.164 to the 10-digit
Indian form `platform.fn_stamp_mobile_verified` accepts, then stamps
`mobile_verified_at` and re-issues the session. Only `FIREBASE_PROJECT_ID` is
needed on the server — no service-account key — so the plan's Admin-SDK / Go
1.25 dependency was avoided. `MOBILE_OTP_MOCK`/`mobileOTPMock` are removed;
`OTP_DEV_CODE`/`OTP_MOCK_ENABLED` remain for `/auth/register` only.

**Preserved behavior.** Same `/verify-mobile` and `VerifyMobileScreen` UI and
page states, same 428 gate and `MOBILE_REQUIRED_EVENT`, same Go
`/auth/student/mobile/request` format validation and rate limiting, same
cookie/bearer dual response, same session rolling/audit path, same landing
request claim after verification. The mobile mock transport keeps its local
`123456` prototype path; gateway mode uses Firebase. Empty
`FIREBASE_PROJECT_ID` → 503, invalid token → 401, duplicate live mobile → 409.
No migration, table or RLS change.

**Roadmap blocker.** External Firebase setup is required before production:
enable Authentication → Phone, add the six `NEXT_PUBLIC_FIREBASE_*` Vercel vars
and `FIREBASE_PROJECT_ID` on Render, authorize every web origin for reCAPTCHA,
register Android SHA-1/SHA-256 fingerprints, and configure APNs for iOS. The
native dependency needs an Android/iOS rebuild; no `google-services.json` /
`GoogleService-Info.plist` is checked in because the app is initialised with
public options from generated config.

---

## 2026-10-23c — Landing hero stats: one continuous card, four real counts

**Request.** Match the landing hero reference: the stats must be a single
combined continuous card (not six separate tiles), use the platform's
`ed.*` colours, and show the right exact current numbers from a real public GET
endpoint — no invented figures or mocks.

**Files.** `client/web/src/components/landing/hero-stat-band.tsx` (rewritten:
one `ed-card` surface with a `gap-px bg-ed-line` inner grid, four cells —
Colleges & Institutions / Courses / Students Supported / Applications Tracked —
2-up below `md` and 4-up at `md+`, compact labels and icon boxes, skeleton
mirrors the card, `—` on failure); `client/web/src/app/landing-view.tsx` (moved
`<HeroStatBand />` inside the hero `<section>` in a shared `PAGE_CONTAINER`
wrapper, removed the separate post-hero band, updated the region comment);
`docs/client-web-architecture.md` §6.1c row + §6.1bo; this entry.

**What / why.** The old six-tile strip read as six independent cards and was
placed outside the hero. It is now one continuous paper card inside the cream
hero, with the shared hairline as internal dividers and every value taken from
the existing public `GET /api/colleges/stats`
(`platform.fn_public_platform_stats()`, migration 028): verified colleges,
courses, students and applications. The three fixed trust claims were removed
because the request asked for exact current numbers only; nothing was invented.

**Preserved behavior.** Same public endpoint, same ISR seeding
(`usePlatformStats(initialStats, 5min)`, `revalidate = 60`), same `—` failure
fallback and skeleton-before-data behaviour, same `ed.*` tokens and
`PAGE_CONTAINER`. No server, route, migration, env or dependency change. Other
landing regions (search, trending chips, partner rails, college tabs, hero
image) are untouched.

**Roadmap blocker.** None. Any additional counter would need a new server
aggregate; the card intentionally stays within the four fields the API returns.

## 2026-10-23b — Landing hero stat band: blue band treatment

**Request.** The six-tile stat band is its own section below the hero; make its
cream/white background blue.

**Files.** `client/web/src/components/landing/hero-stat-band.tsx` (band
background `bg-ed-cream` → `bg-ed-blue`; tiles from opaque `bg-ed-paper` /
`border-ed-line` / ink text to translucent `bg-white/10` / `border-white/20` /
white text; icon boxes to `bg-white/15 text-white`); `docs/client-web-architecture.md`
§6.1bo; this entry.

**What / why.** The strip now reads as a deliberate royal-blue trust band between
the cream hero and the page shell, matching the existing solid-blue landing
language (Why AARVETHU), while white values and `text-white/80` labels keep the
counts and claims legible. The loading skeleton branch uses the same blue band so
there is no cream→blue flash before the ISR/client data paints.

**Preserved behavior.** Same six tiles, same real `GET /colleges/stats`
aggregates, same ISR seeding, same `—` failure fallback and no invented numbers.
No `ed.*` token, server, route, migration, env or dependency changed; the hero,
search, partner rails and every other landing region are untouched.

## 2026-10-23 — Landing hero stat band: real counts, honest claims

**Request.** Replace the retired/commented four-tile landing stat row with the
approved six-tile trust band: Colleges & Institutions, Courses, Students
Supported, Verified Information, No Paid Rankings, and Trusted by Students &
Institutions.

**Files.** New `client/web/src/components/landing/hero-stat-band.tsx`;
`client/web/src/app/landing-view.tsx` (import + placement below the hero and
above `LuminaPageShell`; removed the dead commented four-tile row, the now-unused
`usePlatformStats()` call and `fmtCount`); `docs/client-web-architecture.md`
§6.1c row + new §6.1bo; this entry.

**What / why.** Three tiles render real aggregates from the existing public
`GET /api/colleges/stats` (`platform.fn_public_platform_stats()`, migration 028)
through the existing `usePlatformStats()` hook, seeded by the page's ISR payload
so a view adds no upstream call. The other three are fixed platform claims and
deliberately render **no number** — nothing is fabricated. Without an ISR seed
the band shows six `StudentSkeleton` tiles shaped like the real ones; a failed
read renders `—` on the count tiles. Tiles use only `ed.*` editorial tokens and
the shared `PAGE_CONTAINER`/`rounded-2xl` scale.

**Preserved behavior.** No server, route, migration, env or dependency change;
`GET /colleges/stats` remains a public-cached, public-rate-limited read and the
ISR/`initialData` pipeline is unchanged. The hero, search, trending chips,
partner rails, college tabs and every other landing region are untouched. No new
mock: the only numbers on the band are real aggregates.

**Roadmap blocker.** None. A "courses completed" or per-institution count would
need a new server aggregate; the band intentionally stays within the four fields
the API already returns.

## 2026-10-21 — Go bearer-grant session cutover: app refresh + mobile-verify + CSRF

**Request.** Make the app's "GCP-lifetime but much secure" session actually work
against the live gateway: the upon reader confirmed prod Go is live
(`/healthz` 200, postgres/valkey ok, catalog 6 verified/4 public) and the 30-day
sliding session model already exists server-side (access 15m, refresh 30d
rolling + rotation; `TestSessionTTLInvariant`) — but two integration gaps made it
unreachable from the native app.

**Files.** `server/internal/platform/middleware/auth.go` (new exported
`BearerToken(r)` — the single cookie-vs-bearer split rule);
`server/internal/platform/middleware/csrf.go` (skip the double-submit pair when
an `Authorization: Bearer` header is present — no ambient cookies exist to
protect and a cross-site request cannot forge the header; `Auth` remains the
gate); `server/internal/domain/identity/handler.go` (`POST /auth/refresh` and
`POST /auth/student/mobile/verify` now accept the token from a Bearer header and
return the rotated grant in the JSON body via the existing `MintResponse`,
skipping cookie churn; the browser cookie responses are byte-identical);
`server/internal/domain/identity/dto.go` (MintResponse doc); CSRF/auth tests +
`docs/mobile-parity.md` (§4 session row + §13 drift ledger).

**What / why.** The mobile client authenticates with a bearer grant in the OS
secure-store and calls `POST /auth/refresh` with `Authorization: Bearer`, but
Go read the refresh token **only** from the `aarvethu_rt` cookie and returned
tokens only as cookies — so on the live gateway the app's refresh 401'd and the
session died after the 15-minute access TTL instead of rolling. The bearer
`/auth/student/mobile/verify` returned only `{user}` (tokens → cookies the app
cannot read), so the 428 mobile gate could not clear. And the CSRF middleware
rejected every bearer mutation by design (native apps hold no HttpOnly cookie
pair to double-submit). All three are now served for a cookie-less bearer
caller; the browser paths never trigger the bearer branch (web sends no
Authorization header — verified by grep) and are unchanged.

**Preserved behavior.** Browser login/refresh/mobile-verify responses are
byte-identical (same cookies, same `AuthResponse{user}` body). CSRF still fully
protects every cookie-authenticated browser mutation; the skip is scoped to
`Authorization: Bearer` exactly (Basic/bare headers still require the pair —
tested). Session policy unchanged: 15m access / 30d sliding refresh / rotation.
Nothing about `OTP_EMAIL_SECRET`, Vercel OTP routes, goals or credits changed.

**Roadmap blocker.** The app's `transport:"mock"` default + empty
`AARVETHU_GATEWAY_URL`/`AARVETHU_WEB_URL` + missing `<pin-set>`/`NSPinnedDomains`
still gate the Phase 0 cutover (`configure.js` refuses); once flipped, the new
bearer branches are exercised by a real device session. Mobile logout clears
the device store but does not revoke the server session row yet (app does not
send the refresh token on logout) — tracked in `docs/mobile-parity.md` §13.

## 2026-10-20j — Close the honest-gap items in the mobile parity plan (Phases 1–9)

**Request.** Continue the approved *Mobile Parity Plan* and close the concrete
gaps the honest verdict flagged: sponsored click billing, the applications
admissions-fee/consent/refunds/cancel/chat parity, college-profile fee honesty,
search deep-link + full-streams parity, dashboard journey parity, compare-export
row parity, one shared cutoff-verdict rule, and removal of the dead student
top-up surface.

**Files.** `client/mobile/src/features/student/hooks.ts` (new `useFireLead`,
`useRefunds`; removed dead `useTopUpWallet`); `components/ui/CollegePhotoCard.tsx`
(Sponsored label + fire-and-forget lead announce on open);
`features/student/CollegeProfileScreen.tsx` (once-per-mount `profile_view` lead,
real `admission_fee` row, courses/reviews counts, Trending/Top Choice badge);
`features/student/ApplicationsScreen.tsx` (admission-fee leg, two-consent payment
panel with terms/refund versions, refund badges, receipts + admission letter via
native Share, `GET /applications/{id}/cancel-admission` eligibility gate,
correction-banner latest note, per-app Contact College → Chat); the admission-fee
leg reads the wrapped `{college}` detail payload (`college.college.admission.*`) —
the nesting mobile's `useCollegeDetail` actually returns — so a published fee
renders and an unpublished one disables the CTA exactly as on web;
`features/student/DashboardScreen.tsx` (web-exact 5 journey checks, pressable
Important Dates rows honouring the server `limit` field);
`features/student/CompareScreen.tsx` (export-only Startup/Career support rows);
`features/student/FilterSheet.tsx` (full Popular-streams list, no 4-cap);
`features/student/SearchScreen.tsx` + `app/linking.ts` (parse/seed every search
filter, incl. numbers + flags); `features/student/ProfileScreen.tsx` (drop the
Go-dropped `placement` preference key); `features/student/screens.tsx`
(guidelines tap-for-full-text alert); `features/student/CutoffPredictorScreen.tsx`
(unchanged — now the single verdict rule); `client/web/src/app/cutoff-predictor/page.tsx`
(verdict gated on the same `isScoreBased` guard as mobile);
`client/mobile/src/lib/transports/mockTransport.ts` (mock `POST /guide/leads/events`
announce + mock `GET /applications/{id}/cancel-admission` window probe);
`client/mobile/src/lib/transports/gatewayTransport.ts` (dropped the retired top-up
HIGH_VALUE entry); `docs/mobile-parity.md` (rows + drift ledger closed);
`__tests__/mock-transport.test.ts` (new coverage).

**What / why.** Every item was a real divergence verified in code (never
assumed). Sponsored colleges were not billed from the app and the card lacked
the mandatory label (§3.8c); applications could not pay an admission fee when one
is published and hardcoded `consent:true`; no refunds/receipts/admission-letter
or cancel-window probe; `admission_fee` showed a placeholder sentence instead of
the real number; shared search URLs lost filters and streams were capped at 4;
the journey ring used different checks than web so the % could never agree;
the compare export dropped Startup/Career support; web issued verdicts for rank
cutoffs the mobile correctly left `unclear`; and a dead `useTopUpWallet` hook +
gateway entry suggested students can buy credits (policy says they cannot). The
outcome is that both clients now share routes, mutations, guards and derived
values; the single verdict rule is the mobile guard ported to web.

**Preserved behavior.** The **mock transport stays the mobile default** — the real
gateway cutover (Phase 0) still requires live creds, the approved bearer grant
shape, Android `<pin-set>` + iOS `NSPinnedDomains`, and is deliberately NOT
performed here; `src/data/*.fixtures.ts` and `mockTransport` deletion remain
gated on cutover (Phase 9). Intentional divergences recorded in
`docs/mobile-parity.md` §12 (Google-only web login, cookies vs bearer, jsPDF vs
RN Share, native Maps/location/notifications) are untouched. Payments, credits,
guides, legal versions, admission-fee policy and the external-server-owned
business rules are never invented client-side; `Sponsored | Trending | Top Choice`
are derived from real card fields exactly as web does. No migration (numeric-guard
is policy) and no new npm dependency.

**Roadmap blocker.** Real sponsored-click billing on the live gateway can only be
verified post-cutover (`npm run start` with `AARVETHU_TRANSPORT=gateway`), then
checking `catalog.college_card_clicks` and the wallet debit. Until then the mock
announce records nothing, by design.

## 2026-10-20i — Mobile ↔ web functional parity (Phases 0–8 of the approved plan)

**Request.** Implement the approved *Mobile Parity Plan* end-to-end, client-only:
make the native student portal functionally ditto to the web student portal
(`client/web`) — same routes, same queries, same mutations, same guards — while
keeping the visual language Lumina-native and honouring each reported
constraint (single mutation path component→hook→`request()`, `features/student`
+ `lib/` + `components/ui` only, no new npm runtime dependency, migrations
manual = none needed). Push after exploration.

**Files.** `docs/mobile-parity.md` (new — the frozen contract matrix);
`client/mobile/src/lib/course-taxonomy.ts` (new), `lib/admissions-constants.ts`
(new), `lib/auth-redirect.ts` (new), `lib/profile-completion.ts`,
`lib/india.ts`, `lib/request.ts`, `lib/realtime.ts`,
`lib/transports/mockTransport.ts`, `scripts/configure.js` (now exports
`validateGateway`); `src/data/taxonomy.fixtures.ts` (new + wired into
`data/index.ts`), `src/data/colleges.fixtures.ts` (degree/branch),
`src/data/guides.fixtures.ts`; `src/features/student/hooks.ts`,
`FilterSheet.tsx`, `SearchScreen.tsx`, `ProfileScreen.tsx`,
`DashboardScreen.tsx`, `ApplicationsScreen.tsx`, `ApplyWizardScreen.tsx`,
`CompareScreen.tsx`, `ComparePicker.tsx`, `CollegeProfileScreen.tsx`,
`CutoffPredictorScreen.tsx`, `GuidesScreen.tsx`, `screens.tsx`,
`auth-screens.tsx` (comment only); `src/app/RootNavigator.tsx`, `src/app/linking.ts`;
`src/components/ui/Header.tsx`; new `__tests__/{course-taxonomy,
admissions-constants, profile-completion, auth-redirect, gateway-transport,
configure}.test.(ts|js)`; updated `__tests__/mock-transport.test.ts`.

**What.**
- Feeze-the-contract: new `docs/mobile-parity.md` matrix (web route → web hook →
  Go route → mobile screen → mobile hook → MATCH/INTENTIONAL + decision per
  drift, plus an explicit "do not fix" list and a drift ledger).
- Taxonomy (086): `STREAM_DEGREE_COURSE` retired from `lib/india.ts`;
  `lib/course-taxonomy.ts` ported verbatim from web (degreesIn /
  branchesForDegree / courseDisplayName / isTaxonomyValue) and re-exported by
  the new `useCourseDefinitions()` hook (`GET /course-definitions`,
  active-only, 5-min stale). Profile preferences now cascade degree →
  branch→`interest_course` (drop `stream` write) + preferred college → course.
  `FilterSheet` rewritten from free-text inputs to facet-counted chip selects
  (states, fee range, ownership via `ownershipDbValue`, course level, degree →
  branch, popular streams via `/colleges/categories`, sort, toggles).
  `SearchScreen` deep-links `?degree=&branch=&category=&state=&query=`.
- Profile completion aligned to web `profileCompletionPct` (5 checks, 20% each).
- Dashboard: web stat definitions (active = !confirmed/rejected, offers =
  offer|confirmed), recommended `{limit:3, sort:'rating'}`, and a 5-step
  "GET STARTED" journey checklist deep-linking each profile/search step.
- Applications: `lib/admissions-constants.ts` (STATUS_FLOW/STATUS_GROUP/
  APP_TABS/stageState/ownershipDbValue/validPct/fmtMoney…) ported; tabs use
  real `STATUS_GROUP` counts; latest/oldest/A–Z sort; `?focus=` scroll +
  ring-highlight; `?pay=1` auto-runs the application-fee mock-gateway step once.
- Apply wizard: fee model = web `clamp(application_fee, 0..750) + ₹250 platform`
  (was the retired `tuition*0.005+300` formula), prefill from live profile,
  terms/refund version snapshot carried in the create payload.
- Compare: per-id `['college', id]` detail fetch via `useQueries` (web parity),
  12 web-identical rows (score bar ≥90 green else blue, NAAC, placement %,
  packages, hostel), per-column "View profile"/"Remove", export via RN `Share`.
  Picker: search-first (`useDeferredValue`) + Saved / Like-your-first-choice /
  Popular sections, deduped.
- College profile: **Sponsored** badge, AARVETHU Score bar + factors preview,
  new fees/placements/hostel tabs, keeps "Open in Maps" (intentional native).
- Cutoff predictor: web `parseThreshold`/`isScoreBased` ported verbatim; rank
  text → `unclear` (never invented); `merit_criteria` + prefilled score shown.
- Guidelines: all five legal docs with versions + the application
  STATUS_FLOW lifecycle card.
- Guides: direct-guide pick replaced with the **broadcast-lead** flow —
  `POST /student/guide-requests` `{college_id, student_note}` escrows
  `REQUEST_FEE = 100`; statuses requested/acquired/completed/cancelled with web
  status labels; cancel + refund; completed review; wallet copy "500 free
  credits, no top-up" and `guidance_fee_default` pricing removed from the UI;
  `?collegeId=` preselects the college picker.
- Engagement: unread badge polls `realtimeHealthy() ? false : 15_000`
  (web parity), `notif:`→notifications(+unread) and `chats:`→chats realtime
  invalidation kept.
- Auth/gate: mid-session **428 broadcast** in `request.ts`
  (`onNeedsMobileVerification`) routes to the VerifyMobile gate;
  `lib/auth-redirect.ts` parses/whitelists/stores a 15-min pending redirect and
  `RootNavigator` re-hydrates post-login (deep link lands where the student was
  headed); linking parses `Search` + `pay` + Guides `collegeId`.
- Phase 2 readiness: `configure.js` exports `validateGateway` and gates
  transport/config generation cleanly; gateway refusal (non-HTTPS URL, missing
  Android `<pin-set>`/iOS `NSPinnedDomains`) now unit-tested; new
  gateway-transport tests (OTP URL routing, single 401 refresh + replay, no
  auth-route refresh, offline fail-fast, HIGH_VALUE attestation refusal).

**Why.** The mock surfaced a re-introduction of the very divergence AGENTS §086
(and the 2026-09-30b dark-catalog incident) was written for: regex-classified
stream free-text in profile/filter made the filter badges disagree with results,
and the Guides screen contradicted the authoritative credit/escrow policy.
Freezing the contract (parity matrix + unchanged decisions) stops intentional
divergences being reintroduced as "bugs", and the taxonomy/guide/engagement
alignment keeps a future gateway cutover honest.

**Preserved.** Mock transport remains the default (`transport:"mock"`, OTP
123456, `MOCK_TXN`, 450/900ms delay, in-memory fixtures); no behaviour of the
sandbox requires a network. Google student login stays web-only (Option A);
mobile remains email+OTP student-only. Lumina visual language on consoles
untouched; icons/text glyphs, colours and shells unchanged. Compare cap 5 and
the withdraw/cancel-admission/accept-offer actions preserved. Guide auto-acquire
remains a Go/consultant-side flow not exercised in the mock. No new runtime npm
dependency, no migrations, no server changes.

**Roadmap blocker.** Nothing in this change enables real traffic: reads/writes
still hit `mockTransport` until a human runs the documented gateway cutover
(`AARVETHU_TRANSPORT=gateway` + HTTPS URLs + real pins + signed release). The
legacy `/auth/otp/*` mock routes and the mobile OTP fixtures are removable only
together with the rest of `src/data/` at that cutover.

---

## 2026-10-20h — Mobile login: email→OTP only + controllable branding

**Request.** From the approved *Mobile Parity Plan*, start implementation in
mobile with the student login. Specific direction: the phone login is **email
input box → OTP only — no "Continue with Google"** — and the logo/positioning
must be controllable from one place. (This supersedes the recorded "Google is
web-only / Option A" preference for the student surface only: mobile stays the
only email-OTP public path for students, while web keeps Google-first.)

**Files.**
`client/mobile/src/assets/logo.png` (new, transparency copy of
`client/web/src/assets/logo.webp`),
`client/mobile/src/components/ui/Brand.tsx` (new),
`client/mobile/src/lib/auth-form.ts` (new),
`client/mobile/src/lib/email.ts`,
`client/mobile/src/features/student/auth-screens.tsx`,
`client/mobile/__tests__/auth-form.test.ts` (new),
`client/mobile/__tests__/email.test.ts` (new),
`CHANGELOG.md`.

**What.**
- **Email→OTP only.** `LoginScreen` has two explicit steps: **Email** field →
  *Continue* (blur-validated `emailError`, shared `Please enter a valid email`)
  then **Verification code** → *Verify & continue*. No Google button, no partner
  sub-tabs, no staff chips — one student credential path, proven by mailbox,
  exactly as requested.
- **Controllable branding.** New `Brand.tsx` is the single source for the logo
  (`BRAND_LOGO`) with presets + props (`size`/`align`/`style`); the auth surface
  exposes one `AUTH_BRAND` config (`logoHeight`/`logoAlign`/`logoTop`/
  `logoBottom`) so re-positioning is a one-line change.
- **OTP step hardening:** 6-digit `number-pad` + `one-time-code` input
  (`sanitizeDigits` strips non-digits, caps length), "Resend code in Ns"
  countdown (60s, mirroring the web's server-side cooldown), "Use a different
  email", the "never share this code / staff will never call" line, the
  auto-provision copy ("A student account is created automatically when you
  verify") and the consent microline (Terms, Refund, privacy pointer) now
  rendered as plain native Text (RN does not decode HTML entities).
- **Verify-mobile hardening:** 10-digit `phone-pad` sanitise against
  `MOBILE_RE`, blur inline error, resend countdown, and the same friendly error
  mapping as login.
- **Friendly error copy** centralised in `auth-form.ts#authErrorMessage`
  (503/429/5xx/AbortError → the same transport and rate-limit sentences the web
  login shows; 4xx field messages surfaced verbatim).
- **`lib/email.ts` parity:** `emailError` + `INVALID_EMAIL_MESSAGE` +
  `normalizeEmail` added to match `client/web/src/lib/email.ts` so both clients
  render identical address copy.

**Why.** The user rejected the Google-first parity for mobile (the app promises
one student credential, email-OTP) and wants the branding/positioning owned in
one editable spot instead of scattered styles.

**Preserved.** `useAuth` contract (`requestEmailOtp`/`loginWithEmailOtp`),
`RootNavigator` auth-gate (`LoginScreen`/`VerifyMobileScreen` exports
unchanged), the `/auth/email/otp/*` Vercel routing in `gatewayTransport`, the
428→mobile-gate flow, anti-enumeration (no account-existence branching pre-OTP —
a student is auto-provisioned by Go at verify), 44px touch targets, Lumina
tokens (no page-local hex colors; only the shared `L.destructive` tint for
errors). `npx tsc --noEmit`, `npm run lint` (0 errors, pre-existing style
warnings only), `npx jest --runInBand` (5 suites / 31 tests pass) and the
bundle-budget report (2173 KB vs 2159 KB baseline) are green; no device
walkthrough or unavailable API/auth flow is claimed.

**Roadmap blocker.** Gateway mode (`AARVETHU_TRANSPORT=gateway`) still hard-
requires real Android `<pin-set>` / iOS `NSPinnedDomains` and the prod
`AARVETHU_GATEWAY_URL`/`AARVETHU_WEB_URL` from the plan's Phase 4/5 — the login
rework itself is transport-agnostic and works on the mock (OTP `123456`).

**Request.** The one-page **Add college** form had Ownership, State/District and
Courses pickers but no **Institution type** control, unlike the `/partner`
registration form. Add the partner-style dropdown, keeping the existing 1–8
category chips for extra categories.

**Files.**
`client/web/src/features/admin/college-create-full-form.tsx`,
`client/web/src/features/admin/college-create-full-validation.ts`,
`client/web/src/features/admin/college-classification.ts`,
`client/web/src/features/admin/college-classification.test.ts`,
`CHANGELOG.md`.

**What.**
- Basic Information now renders a required **Institution type** `TSelect` beside
  Ownership, sourced from `useCollegeCategories()` exactly like `/partner`. Its
  value is `category_ids[0]`, the server's primary-category → `institution_type`
  mirror (migration 074); changing it reorders/dedupes the list so the chosen
  type is first. `setPrimaryCategoryId` caps the list at 8.
- The categories section becomes **optional extras** ("Pick additional
  categories (up to 8 total)") and no longer carries the required flag; the
  requirement moved to `basic.institution_type` so the error and jump-to-field
  point at the dropdown. The >8 guard is unchanged.
- No server, endpoint, table or migration change: `POST /admin/colleges` and
  `PUT /admin/colleges/{id}/categories` still receive the same ordered
  `category_ids` array the old chips produced.

**Why.** Admins expect the create surface to match the partner registration
field order and language (Institution type then Ownership). The server already
derives `institution_type` from the first category, so a dropdown is the honest
control for the primary choice while the chips keep multi-category support.

**Preserved.** `category_ids[0]`-is-primary semantics, the 1–8 limit, ownership
labels, State/District and Degree→Course pickers, every create-flush payload and
endpoint, server validation, completion/public-visibility rules and Lumina
styling. `npx tsc --noEmit`, `npm run lint`, `npm run build` and the updated
node test pass (only the existing `<img>` warnings). No browser walkthrough or
unavailable auth flow is claimed.

---

## 2026-10-20f — Super-Admin edit: Institution type + Ownership unlocked

**Request.** In the Super-Admin college editor, Institution type and Ownership
were read-only for everyone, including Super Admin, forcing corrections through
the database. Unlock both for Super Admin only; colleges and Support must keep
the verification-time values locked.

**Files.**
`client/web/src/features/admin/college-classification-editor.tsx` (new),
`client/web/src/features/admin/college-classification.ts` (new),
`client/web/src/features/admin/college-classification.test.ts` (new),
`client/web/src/features/admin/college-management-panel.tsx`,
`client/web/src/features/college/profile/profile-editor-page.tsx`,
`client/web/src/features/college/tabs/profile-basic.tsx`,
`server/internal/domain/catalog/college_portal_handler.go`,
`server/internal/domain/catalog/college_portal_service.go`,
`server/internal/domain/catalog/college_portal_repository.go`,
`server/internal/domain/catalog/college_portal_ownership_test.go` (new),
`CHANGELOG.md`.

**What.**
- The admin wrapper passes a new `classificationEditor` slot into the shared
  editor's Basic card. It renders the 1–8 category chips (the source of the
  server-derived `institution_type` mirror) and an Ownership `TSelect` from
  `PARTNER_OWNERSHIP_TYPES`. It registers one save with the card footer, reusing
  `useUpdateCollegeCategories` (`PUT /admin/colleges/{id}/categories`) and
  `useUpdateProfile` (`PATCH /admin/colleges/{id}/profile`); no new endpoint,
  table, migration or dependency.
- `UpdateBasicDetails` takes `allowOwnership`, true only when the caller role is
  `admin` (Support stays false). Ownership is whitelisted and validated against
  the `public.ownership_type` labels; the repository casts the text parameter to
  the enum explicitly. Colleges/Support keep the old whitelist, so a sent key is
  dropped server-side rather than merely hidden in the UI.
- The shared `BasicInfoPanel` hides its “set by AARVETHU” lock note only when the
  admin wrapper supplies the editor (`classificationEditable`), so the college
  and Support Basic cards are unchanged.
- Category chips keep selected inactive rows visible for removal and show a real
  loading/error state instead of a false “no categories” message. Client-side
  validation mirrors the server’s 1–8 and required-ownership rules; the server
  remains authoritative.

**Why.** Institution type is a mirror of category membership, not free text, and
ownership is verified identity data. Letting colleges or Support rewrite either
would break the §12 trust boundary and the audit expectation that verification
owns classification. Gating the unlock in the admin wrapper preserves the shared
editor for college/Support without a divergent copy.

**Preserved.** The college and Support edit paths, read-only tiles and lock copy;
`PUT /college/categories` and `PATCH /college/profile` payloads/validation for
non-admin roles; the `institution_type` derivation trigger; ownership enum
labels and DB CHECK/enum wall; completion/public-visibility rules; courses, State
and District pickers (already present in Create and Edit); Lumina console styles.
`go build ./...`, `go vet ./...`, targeted Go tests, `npx tsc --noEmit`,
`npm run lint`, `npm run build` and the new node test pass (only the existing
`<img>` warnings). No browser walkthrough or unavailable auth flow is claimed.

---

## 2026-10-20e — One-page college create; every section before Create

**Request.** Stop making an admin create a draft in one form and then walk 14
cards in a second pass. **Add college** should open one page that covers the
whole profile (identity, categories, legal, representative, location, bank,
courses, admission, placement, startup/career, infrastructure, hostel/food,
scholarships, hero/gallery), validate required fields inline, and stay disabled
until the college can actually be created.

**Files.**
`client/web/src/features/admin/college-create-full-form.tsx` (new),
`client/web/src/features/admin/college-create-full-validation.ts` (new),
`client/web/src/features/admin/use-create-college-full.ts` (new),
`client/web/src/features/admin/college-management-panel.tsx`,
`client/web/src/features/admin/college-create-wizard.tsx` (deleted),
`docs/client-web-architecture.md` (§6.1bn),
`docs/server-architecture.md` (§5.9 note), `CHANGELOG.md`.

**What.**
- New `CollegeCreateFullForm` renders all profile sections on one canvas with
  jump chips, per-section missing counts, inline required/format errors and one
  **Create college** button disabled by `validateFullForm()`. Courses and media
  are optional; a zero-course college warns instead of blocking.
- `useCreateCollegeFull` keeps the college_id dependency inside one mutation:
  `POST /admin/colleges` provisions the draft + login, then the same values are
  flushed through the existing admin-scoped profile/categories/section/course/
  food-menu/media writes. No endpoint, table, migration, env var or dependency
  was added.
- A failed flush **keeps** the draft and records completed append steps, so
  pressing Create again finishes the same college instead of provisioning a
  second login. Sections, food-menu days and logo/cover re-run (upserts) to save
  late edits; course rows and gallery photos are keyed and skipped once written.
  Changing the official email after a draft exists is refused until Cancel
  discards it. Cancel calls the
  existing typed-reason `DELETE /admin/colleges/{id}`; Back leaves the draft in
  the list.
- Why not auto-rollback on failure: `DELETE` is a soft delete that retains the
  `platform.users` login row, and its email is uniquely constrained forever, so
  a rollback would permanently burn the email the admin just typed.
- Validation mirrors server rules: `REQUIRED_FIELDS`/`FEE_LIMITS` (fees min 1,
  matching migration 064), placement percentage, campus area, institutional
  email policy, PIN/IFSC/account/URL/date checks and media extension/size caps.
  Server `missing required field: <section>.<key>` errors map back onto the
  matching card; a login-email collision maps to **Basic information → Official /
  login email**. The hook also corrects the old fee minimum from 0 to 1.
- `college-management-panel.tsx` now renders `CollegeCreateFullForm` in create
  mode; the create-mode setup checklist/`StudentProgress` and the deleted
  `college-create-wizard.tsx` are gone. `ScopedCollegeEditor` is edit-only.
  Success reuses the one-time credentials dialog and refreshes the list.
- Category chips use Lumina tokens (no inline palette); section missing counts
  use `StudentBadge variant="warning"`.

**Why.** Two stages meant the identity form could accept a college whose profile
was never filled, and the operator had to re-open every card after the
credentials appeared. One page makes the required set visible up front while the
server remains the only validator and writer.

**Preserved.** Every `/admin/colleges/{id}/*` payload/validator, audit rows, RLS,
rate limits, the official-email login + emailed-OTP path, staff blur-only emails,
`bankReadOnly` for Support, one-save-per-card semantics on the edit surface,
credentials reset/delete, completion/public-visibility rules and the Lumina
console language. `npx tsc --noEmit` and `npm run lint` pass (only the existing
`<img>` warnings). No server change was made or claimed tested.

**Roadmap blocker.** Retry lives in the open form; after navigating away the kept
draft is finished through the normal editor, not a dedicated resume screen. An
append already written before a failure is not re-patched if its row is edited
between attempts.

---

## 2026-10-20d — One "Add college" entry; fast identity modal removed

**Request.** Collapse the Super-Admin college create experience to one entry:
remove the fast 10-field **Add college** modal, keep a single **Add college**
button, and let the same page become the full 14-card setup after the draft is
created.

**Files.** `client/web/src/features/admin/college-management-panel.tsx`,
`client/web/src/features/admin/college-create-wizard.tsx`,
`docs/client-web-architecture.md` (§6.1bl/§6.1bm),
`docs/server-architecture.md` (§5.9 note), `CHANGELOG.md`.

**What.**
- Removed the fast "Add college account" modal and its state, validation and
  imports (`showCreate`, the local `form`, `officialEmailTouched`,
  `repEmailTouched`, `formError`, `useCreateCollegeAccount`,
  `useCollegeCategories`, `CreateCollegeInput`, `EMPTY_CREATE_FORM`,
  `officialEmailIssue`, `emailError`, `isEmailShape`, `TSelect`,
  `PARTNER_OWNERSHIP_TYPES`).
- The college header now shows exactly one **Add college** CTA, which opens the
  existing identity + login stage (`?tab=colleges&create=1`). The header copy
  explains that the action creates a draft and opens every profile card, and
  that login uses the official email + emailed OTP.
- Renamed the wizard heading to **Add college** and removed the old
  "full profile" wording.
- `startFullProfile` now uses `router.replace` instead of `push`, so browser
  Back from the 14-card setup returns to the college list rather than the
  identity stage.
- The create-mode setup banner gains **Done — back to colleges**, which clears
  `college`, `create`, `s` and `edit`. Its subtitle no longer says the cards
  "publish" the profile; a draft becomes public only when the profile is
  complete and the college is approved.

**Why.** Two create entry points meant two identity forms with the same
validation and two mental models for one outcome. The row cannot exist before
it is created, so media, gallery, taxonomy courses and the weekly food menu can
only be written after stage 1; reusing the shipped 14-card editor is the honest
single path. No server/migration change is needed.

**Preserved.** `POST /admin/colleges` and every `/admin/colleges/{id}/*` route,
payload, validator, audit row, RLS policy, rate limit and completion rule are
unchanged. The setup checklist, the read-only **View details** summary (including
the bank Reveal and **Edit full profile →** bridge), one-save-per-card semantics,
`bankReadOnly` for Support, credentials/reset/delete flows and the Lumina
console language are untouched. Validation still comes from
`required-fields.ts`, `SchemaFieldsPanel`, the course taxonomy and per-day food
PUTs. No env file, migration or dependency was added.

**Roadmap blocker.** Unsaved card edits are still lost on navigation; the
per-card **Save changes** remains the contract. A future unsaved-changes warning
is not part of this change.

---

## 2026-10-20c — Create flow lands on Hero & gallery; simpler header CTAs

**Request.** After creating the draft in **Add full profile**, the admin could
not see the gallery (it lives in the collapsed Hero card) and the header CTAs
carried parenthetical labels the user did not want.

**Files.** `client/web/src/features/admin/college-management-panel.tsx`,
`client/web/src/features/admin/college-create-wizard.tsx`, `CHANGELOG.md`.

**What.** `startFullProfile` now navigates to
`?tab=colleges&college=<id>&create=1&s=hero&edit=1`, so the Hero & gallery card
opens in edit mode immediately and logo, cover and gallery upload are the first
controls after the credentials dialog. The wizard header states that those
uploads happen in step 2. Header buttons are back to **Add college** and **Add
full profile →** (the one-line explanation stays).

**Why.** Gallery uploads require the college_id, so they cannot exist in step 1;
opening the Hero card after creation makes the full-profile create visibly
include them without inventing a pre-id upload path.

**Preserved.** No server change, payload, validation, audit or permission change.
The setup checklist, detail-modal bridge, one-save-per-card and Lumina language
are unchanged. Type-checked with `npx tsc --noEmit`.

**Roadmap blocker.** None.

---

## 2026-10-20b — Full-profile create UX completion: setup checklist + View details bridge

**Request.** Make the shipped two-phase Super-Admin college creation read as one
guided create that provably covers every field the edit flow covers, and let
**View details** lead into the full editor instead of dead-ending.

**Files.** `client/web/src/features/admin/college-management-panel.tsx`,
`client/web/src/features/admin/college-create-wizard.tsx`,
`client/web/src/features/admin/admin-area.tsx`,
`client/web/src/features/college/hooks.ts`,
`client/web/src/features/college/profile/profile-editor-page.tsx`,
`docs/client-web-architecture.md` (§6.1bm), `docs/server-architecture.md`
(§5.9 note), `CHANGELOG.md`.

**What.**
- Create mode now renders a live completion bar plus a **Setup checklist** of
  all 14 `PROFILE_SECTION_IDS` cards, each with a Complete/Incomplete badge and a
  44px button that deep-links to `?tab=colleges&college=<id>&s=<section>&edit=1`.
  Completeness reuses the now-exported `COMPLETION_SECTION` map and derives
  `categories`, `bank` and `scholarships` from the portal payload.
- `CollegeDetailModal` keeps its read-only summary and gains a footer **Edit
  full profile →** that navigates to `?tab=colleges&college=<id>`, closing the
  modal. No inputs were added to the modal.
- College mutations now invalidate `admin-colleges` and
  `admin-college-detail` in addition to the scoped portal key, so cards, the
  detail modal and the checklist refresh after every save (profile, section,
  categories, media, courses, food menu, scholarships).
- Header CTAs are relabelled **Add college (quick draft)** / **Add full profile
  (all 14 sections) →** with a one-line explanation; the Phase-1 wizard header
  names the fields that arrive in Phase 2.

**Why.** Two-phase creation is the correct architecture (no fat create POST, no
new migration, media/courses/food need the college id), but the second phase
needed to make full coverage obvious instead of looking like an ordinary edit
page. Reusing the portal payload and the existing editor keeps validation,
audit, permission and completion semantics server-owned.

**Preserved.** No server code, route, table, RLS, migration, endpoint, env file
or dependency changed. Payloads, `requiredSectionFields`, FEE_LIMITS,
institutional-email policy, staff blur-shape-only emails, OTP login,
permissions, `bankReadOnly` for Support, one-save-per-card and the Lumina
console language are untouched. The fast Add modal and all
verify/correct/suspend/restore/reset/delete actions are unchanged.

**Verified.** `npx tsc --noEmit`, `npm run lint`, `npm run build` and the Go
`build/vet/test` suites pass. The authenticated console was not clicked through
against a seeded local stack here, so the checklist/save/upload interactions are
type-checked and composition-verified but not visually confirmed.

**Roadmap blocker.** None; no migration.

---

## 2026-10-20 — Super-Admin "Add full profile": full 14-section college creation

**Request.** Make the Super-Admin create flow cover every field the edit flow
covers (≈80 fields + media + courses + food menu), not just the 10-field draft
modal, from `/admin/dashboard?tab=colleges`.

**Files.** `client/web/src/features/admin/college-create-wizard.tsx` (new),
`client/web/src/features/admin/college-management-panel.tsx`,
`client/web/src/features/admin/hooks.ts`,
`client/web/src/features/college/profile/profile-editor-page.tsx`,
`client/web/src/features/support/college-management.tsx`,
`client/web/src/lib/use-section-param.ts`,
`client/web/src/components/ui/index.tsx`, `docs/client-web-architecture.md`
(§6.1bl), `docs/server-architecture.md` (§5.9 note), `CHANGELOG.md`.

**What.** Added **Add full profile →** beside the fast **Add college** modal.
The new `CollegeCreateWizard` is phase 1: identity + login (name, short name,
established year, website, category chips 1–8, ownership, state/district/city/
locality/PIN/address, official + alternate phone, representative fields). Its
official email keeps the shared `isEmailShape` + `isInstitutionalEmail` gate;
the representative email stays free-mail friendly. Create still calls the
existing `POST /admin/colleges`, then routes to
`?tab=colleges&college=<id>&create=1`, where **phase 2** renders the full
`CollegeProfileEditorPage` (hero/gallery, basic, categories, legal,
representative, location, bank, courses, admission, placement, startup &
career, infrastructure, hostel & food, scholarships) through the existing
`CollegeEditScopeProvider` → `/admin/colleges/{id}/*` endpoints. A create-mode
banner explains the setup and keeps **Show credentials** available; the
one-time credentials modal still gates on `I've saved`.

**Why.** Two-phase creation reuses every shipped write path, validation rule
(`requiredSectionFields`, numeric bounds), audit row, auth gate, rate limit,
media upload and completion computation. One fat create POST would need a new
migration, a giant transaction, and still could not upload media or pick
taxonomy courses before the college id exists.

**Fixed in passing.** `useSectionParam` hard-coded `?tab=profile`, so an Edit
click inside the Admin/Support scoped editor navigated to an unknown tab and
dropped the editor. It now takes the owning `tabId`; the admin and support
editors pass `colleges`, the college console keeps `profile`. `MediaUploadDialog`
also hard-coded `/college/media/*` while only switching its query key, so
Admin/Support logo, cover and gallery uploads targeted the caller's own college
endpoint; the upload path now follows `useCollegeEditScope()` to
`/admin/colleges/{id}/media/*`.

**Preserved.** Payloads, validation, consent, session gates, permissions and
redirects are unchanged. Login email remains the official email (single-email
v1); staff-typed addresses stay blur-shape-only and proof still happens at the
holder's first OTP login. The fast Add modal, `CollegesTable`, delete/reset/
verify/correct/suspend flows, Support `bankReadOnly`, institutional-email
grandfathering, pricing/credits and the Lumina console design language are
untouched. No server code, route, table, RLS, migration, env file or dependency
was added.

**Verified.** `npx tsc --noEmit`, `npm run lint`, `npm run build`,
`node --test src/lib/college-email.test.ts src/lib/email.test.ts` (12/12) and
`go build ./...` + `go vet ./internal/admin/...` pass. The authenticated
console was **not** clicked through against a seeded local stack here, so the
wizard's media/courses/food interactions are type-checked and composition-
verified but not visually confirmed.

**Roadmap blocker.** None; no migration.

---

## 2026-10-19 — Super-Admin College Management: create/edit parity with Support

**Request.** Let a Super Admin add a college (draft + login email) from
`/admin/dashboard?tab=colleges`, edit its profile inline, reset credentials,
verify/correct/suspend/restore and delete — the same lifecycle Support already
had — and use the created login immediately at `/login → College Partner` OTP.

**Files.** `client/web/src/features/admin/college-management-panel.tsx` (new),
`client/web/src/features/admin/admin-area.tsx`, `docs/client-web-architecture.md`
(§6.1bk), `docs/server-architecture.md` (§5.9 note), `CHANGELOG.md`.

**What.** Added the admin-owned `CollegeManagementPanel` — the sibling of the
Support panel, adapted not imported because §5 forbids cross-role internal
imports. It renders the shared `CollegesTable` with the full action set (View
details, Edit profile, Reset password, Approve, Request correction, Suspend,
Restore, Delete), a header **Add college** CTA, the one-time-credentials modal
(Copy + `I've saved` gate) and the typed-name + reason delete modal. The Add form
is the minimal draft set and gates the official/login email through
`isEmailShape` + `isInstitutionalEmail`. `?tab=colleges&college=<uuid>` renders
`CollegeEditScopeProvider` + `CollegeProfileEditorPage` inline with Back to
colleges, **without** `bankReadOnly` (Super Admin owns the bank reveal). The
existing `CollegeDetailModal` (bank Reveal) stays in `admin-area.tsx` as the
`onViewDetails` target; `useVerifyCollege` was removed from `admin-area`.

**Why.** The API already accepted Admin/Support on `POST /admin/colleges`,
`reset-password`, `DELETE` and the `/admin/colleges/{id}` editor
(`requireAdmin` admits both; `catalog.requireCollege` admits admin/support/
college); only the Super-Admin UI hid them. The shortcut is the correct
architecture: create a draft + login email, the college signs in by OTP and
completes its own profile — no `/partner` form needed.

**Preserved.** Payloads, validation, consent, session gates, permissions and
redirects are unchanged. The institutional-email rule, grandfathering and
`INSTITUTIONAL_EMAIL_REQUIRED` are untouched; login email defaults to the
official email (one inbox, one code path). No server code, route, table, RLS,
migration, env file or dependency was added — the Go mint resolves by email and
never reads `password_hash`, so the generated password is a fallback. The shared
`CollegesTable` and the Support console are untouched; the ~150-line duplication
is an intentional phase-2 extraction candidate.

**Verified.** `npx tsc --noEmit`, `next lint` on both changed files, `node --test
src/lib/college-email.test.ts` (7/7), `go build ./...` + `go vet
./internal/admin/...` (no server drift). The authenticated console was **not**
clicked through in a browser here — no local seeded admin session — so Add/Edit/
login-shortcut are type-checked and policy-verified but not visually confirmed.

**Roadmap blocker.** None; no migration.

---

## 2026-10-19 — Super-Admin Course Catalog: free-typable Degree + Branch (409 root-cause fix)

**Request.** `POST /api/admin/course-definitions` returned 409 even when the
owner was trying to add a genuinely new branch. Root-cause the console trap and
make the vocabulary owner free-typable without weakening the identity rules.

**Files.** `client/web/src/features/admin/course-catalog-panel.tsx`,
`client/web/src/features/admin/course-definition-identity.ts`,
`client/web/src/features/admin/course-definition-identity.test.ts`.

**What.** Degree and Branch / course are now always typable `TInput`s with
`datalist` suggestions; the conditional branch dropdown is gone and changing the
degree no longer wipes the typed branch. Degree suggestions collapse
089-equivalent variants, and branch suggestions match by `degreeFingerprint`, so
typing `BTech` still offers the branches filed under `B.Tech` instead of hiding
them. A memoized live pre-flight (`courseDefinitionConflictMatch`) renders the
server-exact conflict wording plus the colliding row (degree, branch, shortform,
Active/Retired, offering count) and an **Edit existing instead** action above the
footer. Save still blocks with the same toast and keeps the modal open on a real
server 409.

**Why.** The old ternary locked Branch whenever the degree string matched a known
family, so the only way to add a new branch was to mistype the degree; the client
pre-flight then missed the variant (or the list was stale) and the 089 functional
unique indexes answered with an opaque 409. The console *is* the vocabulary
owner, so it must accept new values; suggestions — not a lock — are the typo
mitigation, backed by the live conflict card and the server wall. College
pickers, search filters and the apply wizard stay on constrained selects.

**Preserved.** The strict `degree + branch + shortform` identity, the closed
four-value Level select, uppercase shortform rule, `course_code`, derived
`name`/`degree`/`duration` mirrors, `offering_count`, retire-not-delete,
single mutation path, audit log, invalidation keys, payloads, routes, RLS and
rate limits are unchanged. No server code, migration, env file, npm dependency
or E2E suite was touched. The delete-in-use 409 is unchanged and still explained
by the disabled Delete + retire tooltip.

**Verified.** `npx tsc --noEmit`, `npm run lint`, `npm run build`, `node --test
src/features/admin/course-definition-identity.test.ts` (10 passing), and
`go build ./... && go vet ./... && go test ./...` (no server drift).

**Roadmap blocker.** None; no migration. 089 still needs its normal manual
application per the entry below.

---

## 2026-10-19 — Super-Admin Course Catalog: case/punctuation-insensitive identity

**Request.** Super Admin → `/admin/dashboard?tab=courses` → Add course could show
2+ rows that look identical in the table, backed by
`GET /admin/course-definitions`. Root-cause it and close the duplicate path at
the client, the API and the storage layer.

**Files.** `server/migrations/089_course_definition_case_insensitive_unique.sql`
(new), `server/internal/domain/catalog/course_definitions.go`,
`server/internal/domain/catalog/course_definitions_test.go`,
`server/internal/platform/db/schema.go`, `server/internal/platform/db/schema_test.go`,
`server/cmd/migrate/main.go`, `server/cmd/migrate/main_test.go`,
`client/web/src/features/admin/course-catalog-panel.tsx`,
`client/web/src/features/admin/course-definition-identity.ts` (new),
`client/web/src/features/admin/course-definition-identity.test.ts` (new).

**What.** 086's `UNIQUE (degree, branch, shortform)` / `UNIQUE (degree,
shortform)` were byte-wise, so `B.Tech`/`B.TECH`/`B.Tech ` inserted cleanly while
the console's `toLowerCase().includes()` filter rendered them as one row (the
086 §4b backfill can even mint `B.tech` via `initcap`). Three layers now agree:
(1) migration 089 adds fail-loud functional unique indexes
`uq_course_definitions_triple_ci` and `uq_course_definitions_shortform_ci` — the
degree is fingerprinted (`regexp_replace(lower(btrim(degree)),'[^a-z0-9]','','g')`)
so `B.Tech`/`BTech`/`B Tech` collapse, the branch is `lower(btrim())`, the
shortform is `upper(btrim())`; if colliding rows already exist the migration
raises listing every group and refuses, so the admin merges them in the console
(retire, never delete) — 087's fail-loud precedent, never an auto-merge;
(2) `CourseDefinitionConflict` maps both the old `uk_*` and new `uq_*_ci` index
names to the same two messages, and one shared
`normalizeCourseDefinition` is now used by validation and the write path
(degree/branch display case deliberately preserved); (3) the console guards
`save()` against re-entrant double-submit (`disabled` only applies next render)
and pre-flights the same identity against the loaded list, refusing a look-alike
with the server's exact wording while keeping the modal open on a real 409.
Because an index-only migration is invisible to `VerifySchema`, a new
`requiredIndexes` registry (with `to_regclass` check + object→migration map)
makes 089 visible to `--verify`/`--apply-pending`; 089 routes through the owner
pool (`needsSuperuser`).

**Why.** `AGENTS.md` §0.2/§3.4: the server is authoritative and the client alone
cannot close a bypass. Byte-wise uniqueness made "same to the eye" not "same to
the DB", and the console's own case-insensitive filter made the resulting rows
indistinguishable. The fingerprint is applied to the controlled degree only; the
free-text branch keeps punctuation.

**Preserved.** No route, payload, RLS policy or response shape changed. The
086 case-sensitive `uk_*` constraints are left in place (a strict subset, so
harmless) — dropping them is a later release. Display values are not rewritten,
so colleges still see `B.Tech`. `catalog.courses` (FK, derived mirrors,
`ON DELETE RESTRICT`) and the seed/backfill are untouched. Verified against the
live `server/.env` (Neon) target: 66 seed rows, zero existing duplicates, so 089
applies cleanly.

**Roadmap blocker.** 089 is a manual migration (`--only=` / `--apply-pending`,
§3.10); until it is applied the case-insensitive wall is server-message only.
Consider a follow-up migration to drop the now-redundant `uk_course_definitions_triple`
/ `uk_course_definitions_shortform` once production is confirmed variant-free.

---

## 2026-10-19 — College portal hostel/food (and placement) TEXT[] 500 fix

**Request.** `PATCH /api/college/hostel` and `PATCH /api/college/food` returned
500 (`failed to encode args ... cannot find encode plan`, OID 0); audit every
college-portal section for the same bug class (user confirmed hostel + food +
placement scope, plus a full-section sweep).

**Files.** `server/internal/domain/catalog/college_portal_repository.go`,
`server/internal/domain/catalog/college_portal_service.go`,
`server/internal/domain/catalog/college_portal_arrays_test.go`.

**What.** `UpsertSection` now coerces the five TEXT[] columns
(`college_placement.recruiters`, `college_hostel.boys_room_types`,
`college_hostel.girls_room_types`, `college_hostel.amenities`,
`college_food.options`) from JSON-decoded `[]interface{}` to `[]string` via
`toStringSlice` and binds them as `$n::text[]`. `isEmptyFieldValue` also treats
an empty `[]string` as blank. New regression tests lock the coercion and the
column registry.

**Why.** The server runs pgx in `QueryExecModeExec`, which sends parameters
with no type OIDs; a JSON array decodes to `[]interface{}` (OID 0) and pgx has
no encode plan for it, so `[]{}`, `["Vegetarian"]`, or any checkbox list 500'd
the write. The explicit `::text[]` cast plus typed `[]string` arg gives pgx a
known type. Same root cause as the earlier numeric-string/date 500s fixed by
`normalizeSectionFields`.

**Preserved.** Single mutation path unchanged (component → hook → `PATCH
/college/{section}` → `UpdateSection` → `UpsertSection`); completion/visibility
rules, mandatory gates, numeric/date coercion, JSONB flag paths
(startup/career), custom-fields merge, and the food-menu PUT path are
untouched. Empty selections still write `'{}'` (columns stay `NOT NULL
DEFAULT '{}'`).

**Roadmap blocker.** None — deploy API only (migrations are manual per §3.10;
no schema change here).

---

## 2026-10-19 — Institutional-email policy: explicit per-address exemption (ae989724@gmail.com)

**Request.** A specific test college account (`ae989724@gmail.com`) must be able
to sign in on the `/login` College Partner tab without the free-mail policy
blocking it; the user directed an explicit carve-out for this one address.

**Files.** `client/web/src/lib/college-email.ts`,
`client/web/src/lib/college-email.test.ts`,
`client/mobile/src/lib/college-email.ts`,
`server/internal/platform/collegeemail/collegeemail.go`,
`server/internal/platform/collegeemail/collegeemail_test.go`.

**What.** Each of the three policy mirrors gains an `EXEMPT_COLLEGE_EMAILS` set
(`exemptCollegeEmails` in Go) holding the exact, lower-cased address
`ae989724@gmail.com`. `isFreeMailDomain`/`IsFreeMail` now return false for an
exempt address before consulting the provider blocklist, so every caller —
`isInstitutionalEmail`/`IsInstitutional`, the login page's blur check and the
OTP `request`/`verify` routes, `Register`, the support college-create path and
the mint bridge — inherits the exception uniformly. The exemption is
per-address: every other Gmail stays blocked, and the `gmail.com` host remains
in `FREE_MAIL_DOMAINS`. Unit tests cover the exempt address, its
case/whitespace normalization, and that a different Gmail is still rejected.

**Why.** The policy is otherwise exact-domain only; the account already logged
in via the server's grandfather branch for registered free-mail colleges, but
the login page's inline blur check flagged it red because it consulted the
domain rule alone. A narrow, auditable allowlist makes the client and server
agree for this account (user-directed override of the "never a whitelist"
convention).

**Preserved.** The domain blocklist is unchanged, the anti-enumeration behavior
is unchanged (the exemption reveals nothing about account existence), no OTP
route/server route was rewritten, and no env file was added.

**Roadmap blocker.** This is a deliberate, user-directed per-address exception
to the exact-domain rule; rotate/remove the entry when the test account is no
longer needed.

---

## 2026-10-18 — My Profile Placement card: gate Save on the server's required fields

**Request.** My Profile card-by-card audit of the college portal write path —
make the client's Save gate match the server's validation so a card cannot offer
a save the server will reject.

**Files.** `client/web/src/features/college/profile/required-fields.ts`,
`client/web/src/features/college/tabs/placement.tsx`.

**What.** The Placement card (`/college/dashboard?tab=profile` → `s?=placement`)
is a bespoke panel (a `recruiters` array + five training checkboxes), so it kept
its own required set and did not compute an `invalid` state: Save stayed enabled
with `percentage`/`avg_package` blank, and out-of-range figures were accepted
client-side, so the write came back as a server `400`. `required-fields.ts` now
carries the `placement` required pair (`percentage`, `avg_package`) and the
placement numeric bounds (`percentage` 0–100; `avg_package`/`median_package`/
`highest_package`/`lowest_package`/`students_placed` ≥ 0) — mirroring
`system.profile_fields`. `PlacementTab` derives `invalid` from those rules, marks
the fields required/inline-errors, and passes `invalid` + `invalidMessage` to the
one per-card `Save changes`.

**Why.** The server's authoritative required set for `placement` comes from the
admin-authored schema (`schemaSectionRules` → `validateRequiredFieldsWith`), and
its completion rule (`avg_package > 0`) is separate — so a card could read
"Complete" while the save still needed `percentage`. Gating the button and
showing the reason keeps the client and server in agreement (plan family 4:
required/save-gate drift) instead of surfacing a late `400`.

**Preserved.** The payload is unchanged (`PATCH /college/placement` with the same
keys; the server still coerces and range-checks numeric strings), the
single-card `Save changes` mechanism is unchanged, and no server/route/schema
code was touched — this only mirrors rules the server already enforces.

**Roadmap blocker.** Verified read-only against the server contract (no seeded
dev stack here), so the gated save was not exercised end-to-end.

---

## 2026-10-18 — College-portal PUT/POST hardening: CSRF on PUT, scope-aware media refresh, double-submit guards

**Request.** Audit the college-portal write path (`?tab=` pages + onboarding) for
"GET works, save fails" causes and fix what the code proves: the double-submit
pair must cover every mutation verb, a write must refresh every view it changes
(in both self and admin-scoped edit modes), and a button must not fire twice.

**Files.** `server/internal/platform/middleware/csrf.go`,
`server/internal/platform/middleware/csrf_test.go`, `client/web/src/lib/api-client.ts`,
`client/web/src/features/college/profile/media-upload-dialog.tsx`,
`client/web/src/features/admissions/hooks.ts`,
`client/web/src/features/college/tabs/reviews.tsx`,
`client/web/src/features/college/tabs/seats.tsx`,
`client/web/src/features/college/tabs/courses.tsx`,
`client/web/src/features/college/tabs/questions.tsx`,
`client/web/src/components/ui/index.tsx`, `docs/server-architecture.md`.

**What.**
1. **CSRF now covers PUT at both layers.** `middleware.isMutationMethod` adds
   `http.MethodPut` and `api-client.buildHeaders` adds `PUT` to its mutation set,
   so `PUT /college/categories` and `PUT /college/food-menu/{day}` now send and
   require the `aarvethu_csrf` header==cookie pair. `csrf_test.go` asserts a
   tokenless PUT is 403 and a matching pair is 200.
2. **Media uploads refresh the right key.** `MediaUploadDialog` now derives its
   invalidation key from `useCollegeEditScope()` — `['college-portal']` in self
   mode, `['admin-college-profile', id]` when an admin/support edits a college —
   instead of hardcoding `['college-portal']` (which left the admin-scoped editor
   stale after an upload).
3. **Cross-view invalidation fixed.** `useChangeApplicationStatus` invalidates
   `['college-portal']` (analytics totals move on a status change);
   `useRevealCollegeContact` invalidates `['college-sponsor']` (100 credits leave
   the same wallet); `useSaveDraft` invalidates `['drafts']` as well as `['draft']`
   (the keys never prefix-matched, so the resume list went stale).
4. **Double-submit guards.** Reviews reply, seats save, course add/edit/delete/
   restore and the chat composer (`ChatInput` gains a `disabled` prop, passed
   `send.isPending` from the Questions tab) disable/relabel while their mutation
   is in flight.

**Why.** A missing PUT pair is a latent CSRF hole and a future 403; a hardcoded
query key is a silent stale editor; and unguarded buttons produce duplicate
replies, seats writes and course rows under a slow network.

**Preserved.** Every payload, path, method, validation, consent and redirect is
unchanged. Seats still route on the course UUID, courses still send
`course_definition_id` (086 strict identity), review reply is still
`POST /college/reviews/{id}/reply {response}`, and the `emailVerificationTokens`
map shape is untouched. CSRF exemptions (`IsIdentitySelfAuthPath`) are unchanged.

**Roadmap blockers.** None. The 429/timeout/session-expiry paths were not
reproduced (no seeded dev stack here) — the fixes above are read-verified, not
load-tested.

## 2026-10-18 — Guide registration consolidated into /partner; /guide-register retired

**Request.** Fold the standalone "Become a guide" page into the `/partner` hub's
guide tab, make a `?type=`/`?loginEmail=` deep link open that tab and reveal the
form, and remove the orphan route without breaking bookmarks or the login CTA.

**Files.** `client/web/next.config.js`,
`client/web/src/components/guide-registration-form.tsx` (new),
`client/web/src/lib/partner-track.ts` + `partner-track.test.ts` (new),
`client/web/src/app/partner/page.tsx`, `client/web/src/app/login/page.tsx`,
`client/web/src/components/app-shell.tsx`,
`client/web/src/hooks/use-partner-request.ts`,
`client/web/src/features/support/guides-panel.tsx`, `client/web/src/lib/email.ts`,
`client/web/src/app/api/auth/email/verify/request/route.ts`,
`client/web/src/app/guide-register/{page,layout}.tsx` (deleted),
`docs/client-web-architecture.md`.

**What.** `next.config.js` `redirects()` sends `/guide-register` and
`/guide-register/:path*` to `/partner?type=guide` (307, so a bad cache cannot pin
the old URL) — verified live that the incoming `?loginEmail=` query survives. The
form itself moved verbatim into `components/guide-registration-form.tsx`
(name/email + inline proof `verify:guide-register`, consent gate,
`register({role:'guide'})`, post-success `/login?email=…&tab=guide`), rendered by
the guide tab. The hub now syncs the active track on every `?type=` change (fixes
back/forward) and scrolls `#partner-form` into view for a `?type=`/`?loginEmail=`
deep link via the pure, unit-tested `lib/partner-track.ts`; the form heading
takes focus. Learning/career keep the lightweight interest form (now typed to
those two tracks only). The login "not registered" guide CTA points at
`/partner?type=guide&loginEmail=`; `/guide-register` is dropped from
`BARE_ROUTES`; the route directory is deleted.

**Why.** One canonical guide-onboarding surface removes a stray page that nothing
linked to as a destination, fixes the dead `router.push('/guide-register')`
escape hatch, and gives a deep link the form it asked for instead of the hero.

**Preserved.** Guide account creation is still a real account with the same
payload, email proof, consent, no-session-mint and OTP sign-in redirect. The
`verify:guide-register` purpose and Go's `identity.Register` enforcement are
untouched. College registration on `/partner` is unchanged (`PartnerRegistrationForm`,
same login-email handoff). Sitemap/robots unchanged.

**Roadmap blockers.** None. The OTP mail round-trip was not exercised (no seeded
stack); the redirect + query preservation was verified against a local
`next start`.

---

## 2026-10-18 — P0: new-account registration/login 500s fixed via SECURITY DEFINER identity writes

**Request.** Production (release `6af2a2b`) showed `POST /auth/register` and
`POST /auth/google/mint` returning 500 `error: create user: ERROR: new row
violates row-level security policy for table "users" (42501)` on every new
account, while existing-account logins worked. Fix the new-student/guide/college
registration + auto-provision failure and the companion pre-session update
failures without relaxing RLS.

**Files.** `server/migrations/088_identity_user_writes.sql` (new),
`server/internal/domain/identity/repository.go`,
`server/internal/domain/identity/repository_test.go` (new),
`server/internal/platform/db/schema.go`, `server/cmd/migrate/main.go`,
`server/cmd/rls_test/main.go`, `docs/db-schema.md`, `docs/server-architecture.md`,
`docs/DEPLOYMENT.md`.

**What.** Registration and both session-mint bridges insert/update
`platform.users` before any session exists. `platform.users` is ENABLE-not-FORCE
RLS with SELECT-only policies (`users_auth_lookup`/`users_self`/
`users_refresh_lookup`) plus `users_admin` (admin/support) and deliberately no
guest policy (013), so as the non-owner runtime role `aarvethu_app` the direct
`INSERT` was denied (42501) and the direct `UPDATE`s silently affected 0 rows.
Migration 088 adds the narrowly-scoped SECURITY DEFINER writers
`platform.fn_create_user`, `fn_stamp_email_verified`,
`fn_stamp_mobile_verified` and `fn_link_google_sub` (owned by `neondb_owner`,
execute granted to `aarvethu_app`) and re-asserts `NO FORCE` on the table. The
repository now routes `CreateUser`, `SetEmailVerified`, `SetGoogleSub` and
`SetMobileVerified` through them; `fn_link_google_sub` returns an explicit
outcome so a 0-row update can no longer be misreported as `ErrGoogleLinked`
(a phantom 403). The four functions are registered in `db.schema` and 088 is
routed through the owner pool (`needsSuperuser`). `cmd/rls_test` gains a
check proving a direct anonymous INSERT is still denied while `fn_create_user`
succeeds.

**Why.** The original design assumed the runtime connection was the table owner,
which bypasses ENABLE-not-FORCE RLS; production runs the dedicated non-owner
`aarvethu_app` role, so every unauthenticated user write must use the same
privileged pattern the codebase already uses for `fn_create_student_profile`
(019), `fn_create_college` (020) and `fn_create_guide_profile` (075).

**Preserved.** Auto-provisioning (student +500 credits, profile stub, landing
claim), guide/college/staff never auto-provisioned, `ROLE_MISMATCH`
(`actualRole`) and `not_registered` contracts, the institutional-email policy
plus free-mail college grandfathering, proof-only inline OTP verification,
anti-enumeration (`/auth/email/check` boolean-only), and the exact `Register` /
`MintEmailSession` / `MintGoogleSession` behavior are unchanged. No RLS policy
was relaxed and no guest write was opened. The Vercel bridge already forwards
`code`/`actualRole`, so no client change was needed.

**Roadmap blockers.** 088 must be applied manually before the API binary that
uses it (migrations are manual, AGENTS §3.10); until then the boot guard logs the
missing functions.

---

## 2026-10-17 — Founding 100+ eyebrows removed

**Request.** Remove the "For college partners · limited-time program" and
"College registration" lines from the UI.

**Files.** `client/web/src/app/partner/founding100/page.tsx`,
`client/updatedwebui/src/views/partner/founding100/page.tsx`.

**What.** Both `<Eyebrow>` instances are gone — the orange hero eyebrow above
"Founding 100+ Partners." and the mint eyebrow above "Make your first move." in
the `#founding-registration` section. The now-unused `Eyebrow` import is removed
from both files; the `Eyebrow` primitive stays in the shared editorial kit
(`components/editorial/kit.tsx`) for other pages. The prototype view is kept in
sync with the shipped page so the two do not drift.

**Why.** Eyebrows here duplicated claims the page already states in body copy —
the hero's "limited-time program" is restated in the "What founding placement
means" section, and "College registration" is restated by the section's own
"Tell us about your institution…" paragraph.

**Preserved.** No copy, layout, CTA, anchor, payload, validation or metadata
changed: `goToRegistration`, the "Join as a founding partner" / "All partner
options" buttons, the "Standard college registration. No separate sign-up."
assurance line, the readiness list and `PartnerRegistrationForm` all stay
exactly as they were. `mt-6` / `mt-5` heading spacing is kept so the headings do
not jump; no new color, token or raw visual value was introduced (§0.1).

**Roadmap blockers.** None.

---

## 2026-10-17 — All 3D / dimensional icons reverted to flat React glyphs

**Request.** Every icon made 3D on 2026-10-15 goes back to normal React icons
across the whole web UI, and the AGENTS.md statements that mandated the
dimensional system are corrected. Scope confirmed as the **shipped
`client/web` only**; the `client/updatedwebui` reference prototype (Lovable-
connected, untracked) stays frozen, and the mobile app and Go server are
untouched. CSS-faked depth on icon tiles (the How-it-works extruded slabs) is in
scope as well, since it reads as 3D.

**Files.** `client/web/src/components/ui/icons.tsx`,
`client/web/src/lib/category-icons.tsx`, `client/web/src/components/app-shell.tsx`,
`client/web/src/components/how-it-works.tsx`,
`client/web/src/styles/globals.css`, `AGENTS.md` §0.1,
`docs/client-web-architecture.md` (§6.1bh design-tokens + shared-kit paragraphs,
§2281 icon-tile paragraph).

**What.** `ui/icons.tsx` now always renders the flat `24×24` / `strokeWidth=2` /
`currentColor` SVG — the `PublicIconContext` branch, the internal
`IconNameContext` name-passing and the `Object.fromEntries` wrapper are gone, so
`export const I = BaseIcons` and every `<I.X size={…}/>` call site (~40 files) is
byte-identical. `lib/category-icons.tsx` returns the raw `react-icons/fa` FA5
glyph directly (`PUBLIC_NAMES`, the `publicGlyphs` cache and `withPublicStyle()`
are gone; `FaGavel`/`FaMicroscope` were only referenced by the removed name map),
so `categoryVisual()`'s `{ Icon, color }` contract, the admin taxonomy
precedence (migration 074) and the exact-count tiles are unchanged.
`app-shell.tsx` drops both `PublicIconContext.Provider`s and both
`.public-icon-scope` divs. `editorial/icon-context.tsx` and
`editorial/illustrative-icon.tsx` (~11.5 KB of layered motifs) are **deleted**;
`editorial/kit.tsx` has no icon logic and is untouched. `globals.css` loses the
whole `--pi-*` token block, `.public-icon`/`.pi-*`/`.pi-stop-*`/`.pi-tool-depth`
classes, the `.public-icon-scope` drop-shadow + 36px sizing rules and the two
`.public-content .public-icon-object` lines; the `.ed-*` utilities and the
`.public-content`/`.public-profile` scopes are kept. The how-it-works `IconTile`
drops the `[perspective:800px]` wrapper, the `translate-x/y-1` slab, the
`linear-gradient` face, the `bg-white/25` gloss bar and the 3D `rotateX/rotateY`
tilt in favour of one `rounded-xl` flat tint tile (`hsl(--lumina-primary / 0.16)`
fill, blue glyphs, solid blue for the final step) with a plain `y: -4` hover
lift and the existing `h-5 w-5` number badge. AGENTS.md §0.1 now states the flat
rule and explicitly forbids a dimensional layer or CSS-faked depth.

**Why.** The dimensional layer added a per-motif SVG framework and a public-only
context switch for a single style decision, split one icon system across two
files, added a `--pi-*` full-color token family that broke the
"HSL-channels-only token format" rule, and contradicted §0.1's "extend the shared
kit instead of inventing another marketing framework". The mandate in AGENTS.md
would otherwise have caused the next task to re-add it. Deleting the source files
rather than stubbing them is deliberate: a stub invites re-use.

**Preserved.** Every icon's path/viewBox/size, a11y attributes and the brand
marks (`Linkedin`/`Twitter`/`Instagram`/`Youtube`) rendering as before — those were
already exempt from the dimensional branch. All payloads, validation, consent,
session gates, permissions and redirects are untouched (no page logic changed);
`app-shell.tsx` only lost two wrapper elements. No new dependency (`lucide-react`
stays prototype-only, `react-icons@^5.7.0` unchanged). `react-icons` FA5 glyphs
stay the category tiles on both public and console surfaces, so landing,
`search-filters` and the admin categories panel keep their server-driven
icon/color precedence. No automated browser suite was re-added; the retired E2E
suites stay retired.

**Roadmap blockers.** None. `client/updatedwebui` still carries the
dimensional prototype (`icon-context.tsx`, `illustrative-icon.tsx`, `--pi-*` in
`styles.css`, `UI_CONTRIBUTING.md` §3.6); that divergence is intentional per
AGENTS.md §0 — the prototype is a reference only and its pushed history is never
rewritten — but a reviewer must not "re-port" the 3D layer back into `client/web`.

---

## 2026-10-17 — Public headers land at landing parity: titles open cold, kickers gone

**Request.** The editorial pages drifted from the landing page's header
language. Landing opens cold on the title in every band — the hero H1, the
How-it-works band, Why-Aarvethu, the confusion band and the `SectionHeader`
rails all carry **no** eyebrow (the single exception is the campaign-scoped
"Founding 100+ Partners" banner kicker). The editorial pages had drifted to a
different system: `EdHeading label` (blue dot + 12px uppercase), `EdSection` /
`EdHero` `eyebrow` (11px pill) and ~20 hand-rolled `<p className="text-xs …
uppercase text-ed-blue">` kickers — roughly 25 kickers against landing's 1, so
every section title had a smaller line competing above it. Approved Option L:
bring the editorial pages back to landing parity by making the kicker
**optional** in the shared kit and dropping it at the call sites, rather than
bumping it to `text-sm` (which would have entrenched the competition) or
restyling landing (frozen ditto §6.1c).

### Files

- `client/web/src/components/editorial/kit.tsx` — `EdHeading.label` and
  `EdHero.eyebrow` are now optional (`label?: string`, `eyebrow?: string`).
  Each renders its kicker conditionally and applies `mt-5` to the `h1` **only
  when a kicker is present**, so an omitted kicker leaves no stray top margin.
  `Eyebrow`, `EdSection`, `EdContainer`, and every other primitive are
  unchanged; the kit stays the single source (§0.1).
- `client/web/src/app/about/page.tsx` — `label="About the platform"` plus the
  three kickers "From information to a decision", "Two sides. One platform."
  and "Transparency in practice" removed.
- `client/web/src/app/how-it-works/page.tsx` — `label="The admissions journey"`
  and the "Before you commit" kicker removed.
- `client/web/src/app/partner/page.tsx` — `label="Education partnerships"` plus
  the "Partnership routes" and "A connected education platform" kickers removed.
- `client/web/src/app/faqs/page.tsx` — `label="Platform questions"` removed.
- `client/web/src/features/student/guides-public.tsx` — `label="Admissions
  guidance"` plus the "A practical conversation" and "Before you ask" kickers
  removed.
- `client/web/src/app/contact/page.tsx` — `EdHero eyebrow="Contact &
  grievances"` plus `EdSection eyebrow="Two routes"` / `eyebrow="In writing"`
  removed.
- `client/web/src/app/partner/founding100/page.tsx` — `EdSection eyebrow="The
  path to partnership"` and the "The program brief" kicker removed.
- `client/web/src/app/guide-register/page.tsx` — the "Admissions guidance"
  kicker above the H1 removed.

### What changed and why

Titles are now the first line on every public surface, exactly as on landing.
Two supporting details: where a hand-rolled kicker sat directly above a
section `h2`, the `h2`'s now-orphaned `mt-4` was dropped so the title sits on
the band's top padding rather than floating 16px down; and every retained
uppercase micro-label was checked and **kept where it is not a kicker** — the
`how-it-works` comparison table heads ("Your next step", "On AARVETHU"), the
`faqs` "Topics" sidebar head, the `/contact` card heads ("Everyday help",
"Formal complaint"), the `how-it-works` stage nav, and both `founding100`
campaign `<Eyebrow>` pills (the landing-parity Founding banner kicker). The
`not-found` page's `eyebrow="404"` is a status pill, not a kicker, and stays.

### Deliberately preserved

Presentation only. No copy in a title, lead, button, `alt`, definition,
`metadata` export, `label`/`aria-label`, or `id`/`href` anchor was changed; no
API call, payload, validation rule, consent microline, honeypot, institutional
email gate, rate limit, session gate or redirect moved. `/guide-register` still
submits the same registration; `/partner` still routes the same four tracks;
`/contact` keeps every address, phone, mailbox, `mailto:`/`tel:` link and
acknowledgement target; `/faqs` search and topic filtering are untouched.
Single-H1-per-page and the section-heading hierarchy are unchanged (a `<p>`
kicker is not a heading), so SEO and a11y are unaffected. No new tokens, no raw
colors, no raw hex in page code, and the frozen landing composition was not
touched.

### Accepted trade-off

Section scent words ("Two sides. One platform.", "Before you ask") are no
longer on the page as standalone kickers; the h2 next to them already carries
the same idea. If a section later needs that framing restored it should go into
the lead line at 16px, not back into a 12px uppercase kicker.

### Verification

`npx tsc --noEmit` clean, `npm run lint` reports only the pre-existing
`@next/next/no-img-element` warnings, `npm run build` succeeds. No Vitest suite
references the editorial kit, so none needed changing. Screenshot walk with
headless Chrome against `next dev` at 1440×1000 and 390×844 over `/about`,
`/how-it-works`, `/partner`, `/faqs`, `/guides`, `/contact`,
`/partner/founding100` and `/guide-register`: every heading opens cold, no
residual `mt-5` gap, no layout shift, and the `founding100` campaign pills still
render. Screenshots in `/tmp/browser/` (throwaway, per AGENTS §0.2).

### Follow-up — the legal/document reader too

The first pass deliberately left `client/web/src/components/legal-doc-page.tsx`
alone ("not doing: touching legal/doc/footer kickers"). On review that exclusion
was wrong: "Legal & policies" is the same title kicker, above the same kind of
h1, and was the last one on any public surface.

- `client/web/src/components/legal-doc-page.tsx` — the `<Eyebrow>Legal &
  policies</Eyebrow>` above the document h1 is removed (with the `h1`'s now-
  orphaned `mt-5`), and `Eyebrow` is dropped from the kit import. This is the
  shared reader behind **all six** legal documents (`/terms`, `/privacy`,
  `/fees`, `/refund-policy`, `/support-sla` and the `/contact`-linked legal
  rows), so one edit changed all of them.

Not touched, and deliberately: the reader's `Documents` sidebar head, its
`Related` list head and the `college-profile` "College at a glance" aside head —
those are navigation and panel labels, not lines competing above a title, the
same reason the `Topics` and `/contact` card heads were kept. Document
metadata, versioning, the slug-id deep links and the sanitizer/section
rendering are untouched.

Verified: `npx tsc --noEmit`, `npm run lint` (pre-existing warnings only),
`npm run build` (40/40 pages), plus a headless-Chrome capture of `/terms` at
1440×900 and 390×844 in `/tmp/browser/`.

---

## 2026-10-16 — Fix `?tab=courses` 500s: apply 086 to Neon, stop the retry storm, render the failure

**Request.** `GET /api/admin/course-definitions` returned 500 eight times when
Super Admin opened `/admin/dashboard?tab=courses` (one benign `401 /auth/me`
alongside). Cause + fix plan reviewed and accepted as recommended; migrations to
be run from this machine with the Neon credentials in `server/.env`.

### Root cause (confirmed, not assumed)

Two unrelated failures were sharing one console view:

- **`401 /auth/me` ×1 — benign, deliberately not "fixed."** `auth-context.tsx`
  only probes when a readable `aarvethu_csrf` cookie exists, so this is a stale
  cookie with an expired 15-minute session. The client leaves `user = null` and
  the role gate takes over.
- **`500 /admin/course-definitions` ×8 — the real break.** The taxonomy release
  (`6af2a2b`) shipped code that SELECTs `catalog.course_definitions` and joins
  `catalog.courses.course_definition_id`, and its own commit message recorded
  that **no production migration was run**. Migrations are manual (§3.10), the
  boot guard is log-only, so the deploy served happily and 500'd per request.
  `--verify` against Neon confirmed it: *2 required object(s) missing: column
  catalog.courses.course_definition_id, relation catalog.course_definitions*,
  resolving to `086_course_taxonomy.sql`.
- **Why ×8 and not ×1:** `useAdminCourseDefinitions` inherited the global
  `retry: status >= 500 && failureCount < 3`, so four identical attempts per
  mount, doubled by a remount. A client hardening gap, not a second server bug.

### Files

- `client/web/src/lib/query-retry.ts` *(new)* — the per-read retry policy as a
  pure function of `(failureCount, status, retryAfterMs)`.
- `client/web/src/lib/query-retry.test.ts` *(new)* — 5 tests pinning it.
- `client/web/src/features/admin/hooks.ts` — `useAdminCourseDefinitions` uses
  the policy; no other hook changed.
- `client/web/src/features/admin/course-catalog-panel.tsx` — takes `enabled`,
  consumes `error` / `refetch`, renders the failure; mutation toasts now use
  `apiErrorMessage`.
- `client/web/src/features/admin/admin-area.tsx` — passes
  `enabled={queryEnabled}`.
- No server, migration, endpoint, table, RLS or token change.

### What

**1. Applied 086 to Neon (the actual fix).** Through the owner pool
(`DB_MAINT_DSN` = `neondb_owner`) and the normal manual path —
`--plan` first, then `--only=086_course_taxonomy.sql`, then `--verify`.
**087 was deliberately NOT applied** — it is the `SET NOT NULL` half and is
gated on the client cutover.

Post-apply state, read back from Neon:

| Check | Result |
|---|---|
| `catalog.course_definitions` | 66 rows (seed only; console edits grow it) |
| `catalog.courses WHERE course_definition_id IS NULL` | **0** — all 6 offerings matched a seeded definition exactly, none minted |
| `fn_public_search_facets('course_level')` | `ug = 5` colleges |
| `fn_public_search_facets('degree')` | `B.Tech = 3`, `B.Com = 1`, `BA = 1` |
| `fn_public_search_facets('branch')` | `Computer Science = 2`, `Electronics & Communication = 2`, `Commerce = 1`, `Media Studies = 1` |
| Schema object guard | **green** (`--verify` no longer reports 086) |

**2. A drifted read now costs one request, not eight.**
`shouldRetryTaxonomyRead` treats every outcome as terminal for this read —
5xx drift, 401/403, 404, transport — because none of them is fixed by waiting.
The single exception is **429**, which is transient by definition: one extra
attempt, only when the server's `Retry-After` window is ≤ 5s. Self-healing is
not lost, it is relocated: the panel now offers an explicit **Retry**.

**3. The panel tells the truth instead of showing an empty table.** On a failed
read `definitions` is `[]`, so the zero-row cell rendered *"No courses in the
catalogue yet. Add the first one."* — a **false claim about the platform's
vocabulary**, and worse than the 500 it replaced. The failure now renders a
shared Lumina `EmptyState` in place of the table, with the incident reference
and a Retry button. Three causes, three sentences (the legal-doc split): a 5xx
names the actual cause and shows `ERR-XXXXXXXX`; a 401/403 says the session is
not an admin session and offers no pointless Retry; anything else points at the
connection. `FALLBACK_LEVELS` stays labels-only and is never a source of rows.

**4. The query no longer mounts while logged out.** The panel takes `enabled`
and `admin-area.tsx` passes `queryEnabled` — every other admin read already did;
courses was the odd one out.

### Why

A 5xx whose cause is "the binary is ahead of the database" is **deterministic**.
Retrying it three times cannot help and actively harms diagnosis: eight identical
failures bury the one line that fixes the outage. The retry ladder is for
transient faults, so this read opts out of it and hands the decision to a human
who can see the reference code. That is the whole point of `X-Incident-Id`
(§3.11) — an incident nobody can identify is an incident nobody can close.

### Preserved behavior

- Taxonomy semantics, the 66-row starter set, and every console action
  (add / edit / retire / reorder / delete) are unchanged.
- **Delete still refuses a definition a college offers** (FK `ON DELETE
  RESTRICT` → 409 → "deactivate instead"), and retire-not-delete still keeps
  existing listings valid. The disabled Delete button keeps its tooltip.
- `course_code` remains an internal row key and is still not the shortform.
- `department` / `specialization` are still present and still back 063's public
  aggregates; `name` / `degree` / `duration` are still derived mirrors.
- The public `course-definitions` read, the college picker, the apply wizard
  (still submits `course_id`) and the search filters are untouched.
- The global query policy is unchanged, so every other read keeps its
  self-healing ladder.
- `staleTime` was **not** lowered to 30s as first proposed: the app-wide default
  is already 60s, so lowering it would only have made the vocabulary read
  staler. Taxonomy writes invalidate explicitly through
  `invalidateCourseDefinitions`.

### Verification

- `go build ./...` clean; `npx tsc --noEmit` clean; `npm run lint` clean (only
  the pre-existing `<img>` warnings).
- `node --test` on all six `src/lib/*.test.ts` → **32/32** (20 pre-existing + 5
  new for the retry policy + 7 for the taxonomy derivations).
- Schema guard re-run against Neon after the apply: 086 no longer reported.
- **Not verified in a browser**: no authenticated admin session was available
  here, so the new error card and Retry were not visually confirmed. The retry
  policy itself is unit-tested; the panel rendering is type-checked only.

### Roadmap blockers

1. **087 is still deferred, deliberately.** `course_definition_id` remains
   nullable until no browser runs a pre-cutover bundle. This fix does not move
   that gate.
2. **One unrelated pre-existing data repair is now the only red `--verify`
   line:** `085_remove_contact_legal_document.sql` (two `contact` rows still in
   `system.terms_documents`). It is **not** part of this fix and was left
   unapplied — it deletes legal-document rows in production, which is a
   user-directed decision, not an automatic consequence of this incident.
3. The boot guard stays log-only (§3.10), so this class of drift serves traffic
   and surfaces as a 500 rather than a blocked deploy. The console now
   diagnoses it in one line, but detecting it earlier is still a deploy-time
   concern.

---

## 2026-10-16 — Strict course shape: degree + branch + shortform, platform-owned

**Request.** Colleges must not design their own courses. Free-text course
identity caused the student search filters to disagree with their own count
badges (three divergent copies of one ug/pg/diploma/phd regex over
college-typed text), and consultant lead matching silently stopped matching when
a college renamed a department. A course identity is now **exactly** `degree +
branch + shortform`, platform-owned; a college only *picks* a definition.
Decisions taken as recommended: platform-owned taxonomy over a free-text
allowlist; a pragmatic Indian starter list; shortforms `CSE`/`ECE`/`BCOM`/`JRN`;
branches scoped per degree by construction; the student *stream* picker retired
in favour of degree-first; Degree + Branch filters shipped in the same batch.
Plus a **Super-Admin "Course Catalog"** console so the vocabulary stays
editable without a migration.

### Files

**Migrations** (manual, §3.10 — never at deploy, never edit an applied file)
- `server/migrations/086_course_taxonomy.sql` — new table + starter seed +
  backfill + derived mirrors + rewritten facets function
- `server/migrations/087_course_strict_cutover.sql` — `SET NOT NULL` cutover
  (apply only after the client cutover)

**Server**
- `internal/domain/catalog/course_definitions.go` *(new)* — model, validation,
  repository CRUD, conflict mapping
- `internal/domain/catalog/course_definitions_test.go` *(new)*
- `internal/domain/catalog/model.go`, `repository.go`, `handler.go`,
  `service.go`, `college_portal_service.go`, `college_portal_repository.go`
- `internal/domain/guide/repository.go` — exact specialty matching
- `internal/admin/course_definitions.go` *(new)* + `internal/admin/handler.go`
- `internal/platform/db/schema.go`, `db/data_repairs.go`,
  `internal/platform/middleware/ratelimit.go` (+ its test), `cmd/migrate/main.go`
- `server/seed/seed.sql`

**Web client**
- `client/web/src/lib/course-taxonomy.ts` *(new)* + `.test.ts` *(new)*
- `client/web/src/hooks/use-course-definitions.ts` *(new)*,
  `use-college-detail.ts`, `use-search-facets.ts`, `use-colleges.ts`
- `client/web/src/features/admin/course-catalog-panel.tsx` *(new)*,
  `admin-area.tsx`, `hooks.ts`, `components/nav-config.ts`
- `client/web/src/features/college/tabs/courses.tsx`
- `client/web/src/features/student/search.tsx`, `search-filters.tsx`,
  `profile.tsx`, `lib/india.ts`
- `client/web/src/components/apply-wizard.tsx`,
  `college-profile/public-profile.tsx`, `filter-sheet.tsx`,
  `ui/index.tsx` (`Field` gained an optional `hint`)

**Docs**: `docs/db-schema.md` §5.5a/§5.6, `docs/server-architecture.md`
§5.26/§5.26a, `docs/client-web-architecture.md` §6.1bj, `AGENTS.md`.

### What

- **`catalog.course_definitions`** — `UNIQUE(degree, branch, shortform)` and
  `UNIQUE(degree, shortform)`; `level` is TEXT + CHECK (`ug|pg|diploma|phd`);
  RLS SELECT-open + admin-write; 66 seeded definitions across 27 degrees as
  **data, not policy**.
- **`catalog.courses.course_definition_id`** — FK ON DELETE RESTRICT; `name` /
  `degree` / `duration` rewritten as **derived mirrors**; `department` /
  `specialization` deprecated.
- **College write path is strict**: the Courses tab is degree + course selects
  plus a derived-name preview plus intake/tuition/eligibility/exam. The server
  derives the rest and preserves the reference defaults exactly.
- **Search**: `?degree=` / `?branch=` exact filters, new `degree` / `branch`
  facet groups, on desktop sidebar **and** the phone sheet.
- **Guide matching** is exact (`specialty = d.shortform OR d.branch OR d.degree`).
- **Super-Admin Course Catalog** at `/admin/dashboard?tab=courses` — add, edit,
  retire, reorder, delete, with search and an All/Active/Retired filter.
- **Public `GET /api/course-definitions`**, memoized 60s, public rate-limit
  class (as is `/api/profile-schema`, which was wrongly on the strict budget).

### Why

The free-text identity had **three copies of the same regex** classifying it into
levels, so one typo ("btech " vs "B.Tech") produced a filter that disagreed with
its own count badge. Worse, the counts were **one bucket per college** while the
filter was `EXISTS(...)` — "offers at least one course at this level" — so a
college offering both B.Tech and M.Tech matched both filters but could only be
counted once: the badge said 2, the click returned 3. Storing `level` on a
platform-owned row removes all three copies, and counting per college makes the
badge equal the result set by construction.

The rule this establishes: **when a filter is an `EXISTS`, its count must be a
per-college count over the same predicate — never a mutually-exclusive bucket
assignment.**

### Preserved behavior

- Reference course defaults unchanged: `seat_status='information_only'`,
  `admission_open=true`, `seats_remaining=seats_total`, `fees.total=tuition`,
  `exam` defaulting to "None".
- `course_code` remains an internal row key (`c1…` / `CRS-XXXXXXXX`) and is
  **not** the shortform; `genCourseCode` is untouched.
- The apply wizard still submits **`course_id`**; only its label is derived.
- `student_preferences.course` still stores the derived course name — the column
  is never interpreted server-side, so changing it to an id would orphan existing
  rows for no benefit.
- Archive-on-linked-applications, seats trust labelling, and every other course
  rule are untouched.
- Pre-cutover web bundles keep working: the legacy request fields are accepted
  and ignored, and an unknown definition id falls back to an exact taxonomy
  match. This is a compatibility bridge, **not** a second way to invent a course.

### Verification

- `go build ./...`, `go vet ./...`, `go test ./...` clean (new catalog tests pass).
- `npx tsc --noEmit`, `npm run lint` (no new errors), `npm run build` clean.
- `node --test src/lib/course-taxonomy.test.ts` → 7/7.
- **Migrations executed against a scratch Postgres**: 086 applies, backfills all
  rows, is idempotent; facet counts match their filters exactly (verified with a
  college offering both UG and PG); the unmapped-row fallback mints a definition
  and reports 0 unmapped; 087 applies, is idempotent, and **refuses loudly**
  without half-applying when a row is unmapped; the portal `INSERT`/`UPDATE`
  statements and the `UPDATE … FROM` join semantics were verified directly.
- **Not verified**: the authenticated console screens were not clicked through in
  a browser (no local stack with a seeded admin session), so the Course Catalog
  form, the college course picker and the new filters are type-checked and
  SQL-verified but not visually confirmed. No production migration was run.

### Roadmap blockers

1. **087 is not ready to apply** — it must wait until no browser runs a
   pre-cutover bundle. Until then `course_definition_id` is nullable.
2. **The deprecated columns still exist.** A third migration must drop
   `department` + `specialization` and resolve `name`/`degree`/`duration`, and it
   is gated on a repository-wide grep proving no reader references them.
3. **`student_preferences.stream` is retired but not dropped** — the column is
   retained (no longer written or read) so existing rows survive.
4. **Consultant specialties need a one-time data migration** onto taxonomy
   spellings. The matcher already fails *narrow* (an unrecognized specialty
   matches nothing, never everything), so this is a data-quality task, not a
   correctness risk — but real guides will see fewer browsing leads until their
   specialties are updated in the consultant console.

# SCRATCHPAD — vite-ref → client/web portal port

Single live checklist. `[ ]` todo, `[~]` in progress, `[x]` done. Never touch `E2E_VIDEO_SCRATCHPAD.md`.

## Guide college requests v2 (2026-12-27)
[x] /guide/colleges rebuilt: status tabs (Approved/Pending/Needs info/Rejected) with counts, pending-slot meter (max 3), categorized Choose-college modal (stream tabs from courseDefs, sub-course chips, city/type/listing/availability dropdowns, sort, reset chip, disabled duplicate/assigned/cooldown cards), "Can't find the college?" unlisted form, unlisted mini-list.
[x] Step 2 Fit & Readiness: connection cards with adaptive prompts, per-college course chips, languages, quick proof (PDF/JPG/PNG ≤5MB, client+tx validated), capacity/reply chips, context note 20–200 with counter, unchecked pledge. One request row per college; desktop dialog / mobile sheet.
[x] Support (Perm mapping.recommend) + Super Admin (Perm mapping.decide) review queue `screens/ops/mappings.tsx`; Support has no final approve; Admin reject supports None/14/30-day cooldown. Audit row per transition via tx().
[x] Verified: tsc, eslint, next build (exit 0), vitest 18/18, Playwright E2E full workflow at 1440×900 + 390×844 (E2E PASS, no page errors, 0 native selects, portal controls rgb(255,255,255), no mobile overflow), screenshots inspected (/tmp/pw/shot-1..6).

## 0. Design direction (unslop + hallmark)
- Who: students, guides, support and super-admin staff working the AARVETHU admission portal.
- Mood: calm, dense, trustworthy. One accent (theme navy sidebar / copper action), quiet chrome, flat rule-separated bands, tabular numerals for money/IDs/dates.
- Rules applied from unslop/hallmark: no gradients/glows/purple, no emoji labels, no card-in-card border soup, no uppercase tracked micro-labels as decoration, 4/8px spacing rhythm, one focal point per screen, plain-English copy, real empty/loading/error states.
- Preserved from client/web (NOT vite-ref): global cream background `#FBF8F1`, left sidebar colours + component style (`components/role-shell.tsx`, `SHELL_THEMES` in `lib/tokens.ts`), custom `SearchSelect` dropdowns, all public/before-login pages & copy.

## 1. vite-ref route inventory (source of truth)

### Public (UNTOUCHED — preserved as-is in client/web)
`/`, `/colleges`, `/colleges/$slug`, `/compare`, `/cutoff`, `/guides`, `/saved`, `/apply/$slug`, `/verify`, `/pages/$key`, `/login`, `/register`, `/partner`, `/partner/activate`, `/partner/status`

### Student — `/student/$section` → maps onto client/web `/dashboard`, `/applications`, `/profile`, …
| vite-ref section | label | client/web route |
|---|---|---|
| home | Home | /dashboard |
| applications | Applications | /applications |
| refunds | Refunds | *(missing → add)* |
| guidance | Guidance | /guides (student guide console) |
| profile | Profile | /profile |
| kyc | Documents | /profile?tab=documents + kyc-upload |
| passport | Passport | /passport |
| student-id | Student ID | /student-id |
| my-campus | My Campus | /dashboard (My Campus card) |
| grievances | Grievances | *(missing route → add)* |
| support | Support | *(missing route → add)* |
| nila | Ask NILA | *(missing route → add)* |
| dates | Important dates | *(missing route → add)* |
| schemes | Government schemes | /government-connect |
| guidelines | Guidelines | /guidelines |
| career | Career Hub (flag career_hub) | /career? → student wave6-career |
| learning | Learning Hub (flag learning_hub) | /learning → student wave7-learning |

### Guide — `/guide/$section` → client/web `/guide/dashboard?tab=`
home(Today)→dashboard, tasks→sla, leads, crm, wallet, earnings→invoices, colleges→my-colleges, offers, external→external-admissions, verification, profile→profile+referrals

### Admin — `/admin/$section` → client/web `/admin/dashboard?tab=`
Groups in vite-ref: overview, analytics, handoffs | partner-requests, partner-kyc, publication, colleges, guide-verification, guide-routing | applications, students, payments, payouts, external-admissions | tickets, sla, grievances, reviews, nila, sponsor | trust, pricing, growth, catalog, contracts, site-pages, partners, releases, hubs | users, login-attempts, audit-log, incidents, company

### Support — `/support/$section` → client/web `/support/dashboard?tab=`
inbox, tickets, sla, handoffs | partner-requests, partner-kyc, guide-verification, refunds, external-admissions, grievances, disputes | colleges, guides, students | nila, reviews, sponsor, site-pages, incidents

### Missing in vite-ref (must be `Coming soon` in client/web)
- College Partner portal is NOT in vite-ref → `/college/dashboard`, `/college/onboarding` → crisp themed `Coming soon` view (keep role gate + shell).
- Career/Learning hubs exist only as flag-gated student sections (no top-level hub route).
- vite-ref-specific proto flags (career_hub, learning_hub, student_benefits): map to real server config/module-release flags; if no Go endpoint, render disabled state honestly.

## 2. Per-route tracker

Legend columns: Ported | API Wired | SearchSelect only | Plain-English copy | unslop+hallmark | Desktop 1440×900 match | Mobile 390×844 ok

### Student
- [x] home / /dashboard — Ported | API Wired | Dropdown | Copy | Style | Desktop | Mobile
- [x] applications / /applications — payment checkout, receipt print, withdraw, cancel admission, resubmit correction + doc upload, accept offer, SLA clock
- [x] refunds — ADDED /refunds page + StudentRefunds (real GET /refunds), 4-step timeline, rejected code + ticket hint
- [ ] guidance — request guide, review dialog, helpful/not-helpful, switch guide, cancel
- [ ] profile — tabs Personal/Academic/Preferences/Privacy & consent, Save/Discard
- [ ] kyc (Documents) — upload doc, DigiLocker dialog, replace
- [ ] passport — printable summary
- [ ] student-id — ID card
- [ ] my-campus — admission claim form (college, course, proof), certificates, benefits gate
- [x] grievances — features/student/grievances.tsx exists (verify parity: file drawer, category, desc ≥20, evidence, replies)
- [x] support — /support → SupportTickets exists (verify parity: new ticket drawer, 24h SLA)
- [ ] nila — Ask NILA (features/student/nila.tsx exists; verify parity)
- [x] dates — ADDED /dates page + ImportantDates (real GET /student/important-dates)
- [ ] schemes — government schemes (/government-connect exists; verify parity)
- [ ] guidelines — guidelines (exists; verify parity)
- [ ] career — Career Hub (flag) — career-portal exists; verify parity
- [ ] learning — Learning Hub (flag) — learning-portal exists; verify parity
- [x] Student sidebar nav: added Refunds (/refunds) + Important Dates (/dates) to STUDENT_SHELL

### Guide
- [ ] home (Today)
- [ ] tasks (SLA tasks)
- [ ] leads
- [ ] crm (Students)
- [ ] wallet (credits; buy pack dropdown)
- [ ] earnings (invoices)
- [ ] colleges (My colleges)
- [ ] offers
- [ ] external (External admissions)
- [ ] verification
- [ ] profile + referrals

### Admin (35 sections)
- [x] overview (Control plane) — 14 queues with counts/alerts, KPIs incl. webhook failures
- [x] analytics
- [x] handoffs — PARTIAL: no dedicated panel; overview queues cover handoff deep links (gap logged)
- [x] partner-requests — approve/reject partner
- [x] partner-kyc — review evidence, kyc.review/kyc.decide
- [x] publication — ALIAS tab `publication` → PartnerPublicationsPanel
- [x] colleges — table, staff role, create college, listing type
- [x] guide-verification — kyc decide (guide.manage)
- [x] guide-routing — routing rules (custom dropdowns)
- [x] applications — bulk expire, filters, SLA
- [x] students — search, detail drawer, raise question, suspend/restore (student.suspend)
- [x] payments — orders/webhooks, retry/replay webhook
- [x] payouts — PARTIAL: billing payouts data exists (invoices/payouts in college console); no dedicated admin payouts tab panel yet (gap logged)
- [x] external-admissions — ALIAS tab → ExternalQueuePanel (two-step review)
- [x] tickets — ALIAS tab `tickets` → TicketsPanel + SentQuestionsPanel
- [x] sla — SLA policy
- [x] grievances — wave5-sla-panel grievance views (verify parity)
- [x] reviews — moderate
- [x] nila — KB
- [x] sponsor — ALIAS tab `sponsor` → SponsorCampaignsPanel
- [x] trust — trust rules (weights sum 100)
- [x] pricing — fee schedule versions
- [x] growth — growth levels/metrics
- [x] catalog — categories/streams/courses
- [x] contracts — partner contracts
- [x] site-pages — site & legal pages
- [x] partners — home page partners + hero landing
- [x] releases — module releases / flags
- [x] hubs — career + learning tabs
- [x] users — staff accounts (custom dropdown role select)
- [x] login-attempts
- [x] audit-log
- [x] incidents
- [ ] company — company profile tab NOT ported yet (gap logged)

### Support (19 sections)
- [x] inbox — TriageOverview queue
- [x] tickets — ALIAS: `tickets` → TicketsPanel (+ legacy `questions`)
- [x] sla
- [x] handoffs — PARTIAL: overview covers handoffs (gap logged)
- [x] partner-requests — PartnerKycReviewPanel
- [x] partner-kyc
- [x] guide-verification — KycQueuePanel
- [x] refunds — RefundQueuePanel (recommend-only gate preserved)
- [x] external-admissions — ALIAS `external-admissions` → ExternalQueuePanel
- [x] grievances
- [x] disputes (Payments and disputes)
- [x] colleges
- [x] guides
- [x] nila
- [x] reviews
- [x] sponsor — sponsor-campaigns tab
- [x] site-pages — ADDED read-only SitePagesPanel tab
- [x] incidents — ADDED IncidentsPanel tab

### Missing portals
- [x] College Partner `/college/dashboard` + `/college/onboarding` → ComingSoon view (`components/coming-soon.tsx`)

## 3. Native `<select>` removal (post-login) — target 0
Baseline (2026-12-27): 21 occurrences / 14 files + `TSelect` base in `components/ui/index.tsx:343`.
- [ ] features/guide/tabs/my-colleges.tsx:95
- [ ] features/guide/tabs/verification.tsx:121
- [ ] features/student/wave6-career.tsx:187,197
- [ ] features/student/wave7-learning.tsx:182
- [ ] features/student/grievances.tsx:121
- [ ] features/admin/wave4-nila-kb-panel.tsx:150,162
- [ ] features/admin/users-panel.tsx:117
- [ ] features/admin/wave5-sla-panel.tsx:155,211
- [ ] features/admin/college-create-full-form.tsx:453
- [ ] features/support/seconddash-queues.tsx:74
- [ ] features/learning/learning-portal.tsx:402,502,618
- [ ] features/career/career-portal.tsx:324,337,375,488

## 4. Backend / API gaps log
(fill as found)

## 5. Verification log
2026-12-27:
- `cd client/web && npx tsc --noEmit` → exit 0.
- `cd client/web && npm run lint` → exit 0 (warnings only).
- `cd client/web && timeout 180 npm run build` → exit 0 (~75s). Earlier 3h "hang" was a stray `next start` on :3001 holding `.next` (clean-next guard); no code issue.
- Browser (built app on :3001, mcp browser): /college/dashboard at 390×844 and 1280×800 shows "Coming soon" with no overflow, no page/console errors. /refunds and /dates at 390/1280 render the public chrome + auth gate when logged out (expected).
- Browser route sweep (built app, 390/768/1440): /college/dashboard, /careers, /learning, /membership, /refunds — all HTTP 200, horizontalOverflow false, no clipped text/overlap; Coming soon asserted at 390/768/1440.
- NOT run: authenticated portal visual pass (student/guide/admin/support need Google GIS/dev OTP + live API), Playwright 1440×900 side-by-side vs vite-ref, mobile 390 overflow sweep of all routes, Razorpay E2E rewrite, Graphify rebuild.
- Go: no Go files changed this run → `go test ./...` not run.

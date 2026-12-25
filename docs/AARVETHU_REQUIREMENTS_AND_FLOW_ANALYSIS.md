# AARVETHU — Complete User Experience, User Journey & System Flow Discovery

Read-only investigation. No repository, configuration or data file was modified.
Method: source-first. Direct code reads are cited `file:line`; claims that come
only from the dated repo docs are marked **DOCUMENTED**; claims that cannot be
established from the repo are in §I (unknowns). Nothing was executed.

---

## 0. Method and evidence rules

- Verified directly in this pass: `server/internal/router/router.go` (full), all
  domain route registrations (grep over `r.Get/Post/…` across `server/internal`),
  `middleware/{auth,csrf}.go`, `cmd/server/main.go`, `cmd/cleanup/*`,
  `platform/config/config.go` env matrix, migrations `002/007/040/041/068/075…123`
  (entity/enums), the identity OTP/mobile service, admissions `status_service.go`
  and `lifecycle_service.go`, the Vercel OTP routes
  (`client/web/src/app/api/auth/email/otp/{request,verify}`,
  `/auth/email/verify/request`), web shell/nav/roles/gates
  (`app-shell.tsx`, `nav-config.ts`, `roles.ts`, `need-login.tsx`,
  `api-client.ts`, `auth-context.tsx`, `next.config.js`), student screens
  (`apply-wizard.tsx`, `passport.tsx`, `kyc-upload.tsx`, `profile.tsx`,
  `dashboard.tsx`), the whole mobile navigation/transport stack
  (`RootNavigator.tsx`, `gatewayTransport.ts`, `screens.tsx`), test inventories
  and `client/web/package.json`.
- Everything else carries its source: the dated docs in `docs/` (which the repo
  keeps in same-session sync with code), `AGENTS.md`, and the finalized
  decisions in `docs/decisions/` (superseded snapshots are kept out of the
  repo; Git history preserves them).
- No execution was possible (no shell, no database); `graphify-out/` is a
  grep-built module graph, not a symbol graph, and was used only as an index.

---

## A. Application and role overview

### A.1 Application inventory

| # | Surface | Stack | Status | Role in the system |
|---|---|---|---|---|
| 1 | **Go API** `server/` | Go 1.22, chi v5, pgx/v5, Valkey | **Shipped** (Render, Docker image ships only `/bin/server`; `server/Dockerfile`) | The single backend for every client; owns all business logic |
| 2 | **Next.js web client** `client/web/` | Next 14.2 App Router, React 18, TanStack Query 5 | **Shipped** (Vercel root `client/web`; `/api/*` rewrite proxy to the Go API, plus Vercel-owned `/api/auth/*` handlers) | Primary client for all five roles; also hosts the email-OTP and Google-mint session lifecycle on Vercel |
| 3 | **React Native app** `client/mobile/` | RN + native Swift/Kotlin modules | **Shipped, student-only, Android-only** (CI builds release APK/AAB + debug APK in `.github/workflows/mobile-ci.yml`; no iOS job exists) | Student console on Android; no guide/college/admin/support screens |
| 4 | **TanStack Start web UI** `client/updatedwebui/` | TanStack Start + Vite, Bun | **Prototype only — not shipped** (AGENTS.md §0, §0.1; excluded from `verify.yml`; Lovable-connected; `legacy-next-server/` holds archived OTP handlers) | Editorial reference whose public design was ported into `client/web` |
| 5 | **Static HTML prototype** `reference/aarvethu-app-v8.html` | HTML | Reference only | Source of legacy parity (referenced by code comments throughout) |
| 6 | **`docs/assets/reference/`** | Docs + CSV dataset | Reference data | College dataset consumed by `server/cmd/importcolleges`; historical diagrams/workflows |
| 7 | CLI tools | `server/cmd/{migrate,cleanup,seeddev,diag,dbfetch,rls_test,importcolleges}` | Ops | Migrations (manual, developer machine), nightly cleanup, seed, diagnostics |

Which app is the source of truth per feature:
- **Everything server-side**: `client/web` + Go API are authoritative. The
  mobile app re-implements the **student subset only** (its `src/data/*` +
  `mockTransport.ts` prototype fixtures remain in-tree, deletable, unused in the
  gateway mode). `updatedwebui` duplicates web features with **drift** (its
  admin area lacks pricing/contracts/course-catalog/guide-verifications/
  guide-routing/sponsor-campaigns/college-create-full panels; its routes lack
  `/register`, `/passport`, `/learning`, `/careers`, `/membership`, `/verify`,
  `/fees`, `/contact`, `/faqs`, `/how-it-works`, `/superadmin`, `/supportadmin`;
  it keeps a `/guide-register` route the shipped client redirects away).

Functionality implemented but not exposed in the shipped UI (selected):
- `GET /student/digilocker/issuer` — consumed by `/passport` only to render a
  "DigiLocker not enabled" notice (`passport.tsx:32-43`); the issuer hook is
  intentionally dormant (V4 §02/§03).
- `POST /student/guide/requests/{id}/switch`, `/crm/{id}/notify-payment`,
  `PUT /college/compliance/{code}` and several v4ops endpoints exist without a
  dedicated visible control in some tabs (see §H).
- `POST /api/incidents` — client crash reporter; UI-visible only as friendly
  error copy + reference code.

### A.2 Role inventory

Role key travels in the JWT; DB enum `user_role` = `('student','college',
'support','admin')` (`migrations/002_enums.sql:6`) + `'guide'` added
(`040_guide_role.sql:5`). UI map: `client/web/src/lib/roles.ts:8-23`.

| Role | Label | Home | How an account comes into existence |
|---|---|---|---|
| anonymous | — (zero-user RLS context, `middleware/auth.go:27-36`) | public pages | No account; public catalog + legal + landing captures |
| `student` | Student | `/dashboard` | Google GIS mint (auto-provision, unusable password marker, **0 credits** per V4 — `identity/service.go:296`), `/register` (Firebase phone token), or email-OTP mint (mobile app path) |
| `guide` | Student Guide | `/guide/dashboard` | `/partner?type=guide` form → proof-OTP email → `POST /auth/register role=guide`; staff can also create guides (`POST /support/guides`, `support/handler.go:35`) |
| `college` | College Partner | `/college/dashboard` | `/partner` or `/partner/founding100` form (institutional email + proof tokens) → `POST /auth/register role=college`; admin can create (`POST /admin/colleges`); **mobile gate exempt** |
| `support` | Support / Admin | `/support/dashboard` | Admin-only staff create (`POST /admin/users`); login only via isolated `/supportadmin` email-OTP portal |
| `admin` | Super Admin | `/admin/dashboard` | Seeded staff; login only via isolated `/superadmin` email-OTP portal; `requireSuperAdmin` on destructive writes |

No subroles or permission groups exist; authorization is exactly
role ∈ {student, guide, college, support, admin} + ownership (RLS) +
`requireSuperAdmin` for a small write set + student `mobile_verified` flag
(`csrf.go:197-202`). Suspended accounts are refused at login with 403
(`identity/service.go:418-419`).

### A.3 Production vs prototype distinction (summary)

Production: Go API, `client/web`, Android student app. Prototypes:
`updatedwebui`, `reference/*.html`, the mobile `src/data`/`mockTransport`
fixtures, `server/seed/seed.sql` (dev-only, TRUNCATE-first, never on Neon),
`cmd/seeddev`. Finalized decisions live in `docs/decisions/`; historical
snapshots are not behaviour.

---

## B. Visual UI catalogue (shipped surfaces)

### B.1 Web routes (`client/web/src/app/**`, verified from tree + reads)

| Route | Role | Purpose & behaviour |
|---|---|---|
| `/` | anonymous + all | ISR (revalidate 60) landing: admin-managed hero (`GET /api/landing/hero`, fallback `/images/hero-campus.webp`), hero stat band (migration 028 aggregates), partner rails (`GET /api/partners`), "How it works" 6-step band, confusion band, college tabs, Ask-a-Guide capture, CTA band (`landing-view.tsx`) |
| `/about`, `/how-it-works`, `/faqs`, `/contact`, `/fees`, `/terms`, `/privacy`, `/refund-policy`, `/support-sla` | public | Editorial pages; the five legal docs render via `GET /api/legal/terms?type=<doc_type>` (allowlist of 6: terms, privacy, refund_policy, fee_schedule, service_levels, guide_agreement) with version + slug-id anchors (`legal-doc-page.tsx`, `system/legal.go:64-70`) |
| `/login` | public, **bare route** | Student view (default): official GIS "Continue with Google" + email→Continue (login_hint). "Continue as partner →" reveals Guide | College Partner sub-tabs: email → Continue (existence probe `POST /auth/email/check`, unregistered still proceeds to OTP) → `POST /api/auth/email/otp/request` → `verify` → Go mint bridge. Institutional-email policy inline on the College tab; `?email=&tab=` prefill; `registered=1` notice from `/register` (`login/page.tsx:1-63`) |
| `/register` | public, **bare route**, noindex | Student registration: name + Google email + 10-digit mobile + Firebase Phone-Auth SMS proof + consent → `POST /auth/register` (mints **no** session; redirects to `/login?email=…&tab=student&registered=1`) (`register/page.tsx`) |
| `/verify-mobile` | student, **bare route** | Reactive-only mobile gate (428-driven; `app-shell.tsx:79-100`): request code (`POST /auth/student/mobile/request`), Firebase confirm or `OTP_MOCK_ENABLED` dev code, then `verify` re-issues session |
| `/search` | student shell + public | College search: hero search pill, filter sheet (`dual-range` fee, degree/branch/course-definitions facets), CollegePhotoCard grid, save/compare toggles, pagination, empty/error skeletons |
| `/colleges/[id]` | public + student | Public profile: hero, stat strip, tabs (overview/courses/placements/gallery/…), reviews, questions, **student-guides tab**, Apply CTA (student only), "Ask a Guide"; logged-out branch uses public chrome with footer |
| `/compare` | student | Comparison builder: picker of verified colleges, selection tray (max 5), section comparison table |
| `/saved-colleges` | student | Saved list; save/compare toggles |
| `/cutoff-predictor` | student | Cutoff predictor over recorded data (`GET /colleges/cutoffs`) |
| `/dashboard` | student | Hero band, stats, applications, recommended, My Campus card, certificate tracker, important dates |
| `/applications` | student | Tracker: tabs by status, search/sort, application cards with per-status actions (pay fee modal, accept offer, withdraw, cancel-admission eligibility, refund state, timeline) |
| `/apply` | student | 5-step wizard **Course → Eligibility → Your details → Application fee → Review & finish**; draft autosave/resume (`GET/POST/DELETE /applications/draft`); step 1 runs the real server eligibility check; step 3 creates the application + mock payment (`MOCK_TXN`) + terms/refund consent snapshots; step 4 is the review of the already-submitted app (`apply-wizard.tsx:2-30, 268-360`) |
| `/passport` | student | Admission Passport: identity, KYC documents card, application/admission records; DigiLocker issuer notice; deep links to `/profile?tab=kyc` (`passport.tsx`) |
| `/profile` | student | Sections personal / academic / preferences / KYC / account (`profile.tsx:48`); KYC dialog upload (12MB cap, `POST /student/kyc?document_type=`) |
| `/guides` | public + student | Guide directory: public offer profiles (`GET /guide-offers`), guide cards, Ask-a-Guide; logged-in students see their own request state |
| `/guidelines` | public + student | Application lifecycle explainer + legal doc links |
| `/partner` | public | Partner hub with guide/learning/career tracks; reusable `PartnerRegistrationForm` (19 fields, T&C consent, proof-OTP emails) |
| `/partner/founding100` | public | Founding 100+ campaign variant of the same form |
| `/learning`, `/careers` | public | V4 learning-partner catalogue (V18–V19) and career-partner hub (V20–V21) — lightweight capture forms feeding `POST /partner-requests` |
| `/membership` | public | Confirmed-student membership & partner plans (V4 §14) — marketing + interest capture |
| `/verify` | public | Certificate authenticity check (v4 §28, sandbox; backed by v4ops certificates reads) |
| `/guide-agreement` | guide | Guide agreement doc (doc_type `guide_agreement`, migration 101) |
| `/college/dashboard`, `/college/onboarding` | college | 17 tabs (below); onboarding renders the same overview view |
| `/admin/dashboard` | admin | 31 tabs (below) |
| `/support/dashboard` | support | 11 tabs (below) |
| `/superadmin`, `/supportadmin` | admin / support, **bare routes** | Isolated staff portals: `StaffLogin` email-OTP, role-checked, noindex (`superadmin/page.tsx`) |
| `error.tsx`, `global-error.tsx`, `not-found.tsx` | all | Friendly 5xx with `X-Incident-Id` reference; Lumina 404 with home CTA |

Shell dispatch (`app-shell.tsx:43-257`): student routes render the student
RoleShell (route mode + bottom tab bar); `/guide|/college|/admin|/support/*`
render the matching role's navy shell in tab mode (wrong role → RoleGate denial
with "Go to my dashboard"); everything else is public TopBar + footer; five bare
routes render no chrome. Mobile web: `MobileNav` drawer + `MobileTabBar`
(student bottom tabs Home/Search/Compare/Applications/Profile).

### B.2 Console tab inventories

- **Student shell** (`nav-config.ts:34-63`): Dashboard, Search, Compare,
  Applications, Admission Passport, Cutoff Predictor, Saved Colleges, Student
  Guide, Support Guidelines, Profile (+ bottom tabs).
- **Guide console** — 12 tabs: dashboard, leads, offers, my-colleges, wallet,
  crm, assist, verification, profile, referrals (Student Connect), invoices
  (Payable), external-admissions (`guide-area.tsx:11-24`, `guide-area tabs/*`).
- **College console** — 17 tabs: analytics (default), sponsor, billing, growth |
  overview, profile | applications, admissions, seats, reviews, questions,
  guide-offers, guide-requests | compliance, certificate-returns, refund-centre,
  waiting-list (`college-area.tsx:44-46`, `nav-config.ts:93-117`). Unverified
  status shows a submit-verification banner; suspended state handled.
- **Super Admin console** — 31 tabs: overview, analytics | students, colleges,
  applications, payments, trust, pricing, guide-routing | growth,
  sponsor-campaigns, schema, categories, courses, guideverification, partners,
  requests | reviews, questions | incidents, auditlogs | users, loginattempts |
  six + one Site Pages canvases (contact, terms, privacy, refund, fees, sla,
  guide-agreement) (`admin-area.tsx:54`, `nav-config.ts:122-173`). Pending
  partner-request count badges the sidebar (`app-shell.tsx:74-77`).
- **Support console** — 11 tabs: colleges, guides, sponsor-campaigns, questions,
  reviews, kyc, sla, refunds, creatives, disputes, external
  (`support-area.tsx:18`).

Notable in-console interactions: one Save-per-card college profile editor
(section-save registry, required-field gates mirrored server-side); media
upload dialogs (WEBP constraints, R2 progress); sponsor campaign create/pause/
resume/cancel; billing top-up with printable sandbox invoice (jspdf); admin
modals (suspend w/ reason, raise question, correction note, college detail,
bank badge); audit detail dialogs; incident trend chart + detail dialog; Word-like
contentEditable site-page canvas with version publish (409 on duplicate version).

### B.3 Mobile screens (student only)

Bottom tabs: Home (Dashboard), Search, Compare, Applications, Profile. Drawer:
Cutoff Predictor, Saved Colleges, Student Guide, Notifications, Chats,
Support Guidelines, Log out. Stack: College profile, Apply wizard, Chat thread.
Auth stack: `LoginScreen` (Google-first GIS + email-OTP partner path),
`VerifyMobileScreen` (shown reactively on 428). Deep links (`linking.ts`)
stash pending redirects when unauthenticated (`RootNavigator.tsx:70-108`).
Realtime connects when a session is live and the gate is not tripped
(`RootNavigator.tsx:109`). Native capability modules (location, notifications,
network, device, integrity, permissions, secure store, document picker, Google
auth) are logic-free facades with mock fallbacks when
`mobileConfig.capabilities` is off (`AGENTS.md` §3.12). Chats/Guidelines screens
render legal docs from the 5 published doc types (`screens.tsx:41-56`).

---

## C. Complete user journey catalogue

### C.1 Anonymous visitor
1. Land on `/` (ISR payload: hero, partners, stats; empty-ISR no longer latched).
2. Explore-by-category tiles → `/search`; search + facets + filters → results.
3. Open `/colleges/[id]` public profile (works even when the college is not a
   partner, per the two-listing-type model: `college_listing_type` =
   `verified_partner | information_listing`, migration 097).
4. Ask a Guide: dialog → email (proof-OTP inline) + mobile → `POST /api/landing/
   guide-request` (CSRF-exempt, 4KB cap, honeypot) → `crm.guidance_requests`
   row with `student_id NULL`, `source='landing_request'` (`guide/handler.go:28`).
5. Submit partner enquiry: `/partner` (guide/college/learning/career tracks) →
   `POST /partner-requests` (public, CSRF-exempt, honeypot) →
   `system.partner_requests` (migration 080); admin triages later.
6. Register as guide: `/partner?type=guide` → proof-OTP email → `POST /auth/
   register role=guide` (no session mint) → `/login` Guide tab → OTP → session
   → guide console with onboarding + KYC + agreement steps.
7. Student path: `/register` (Firebase SMS proof) → `/login` Google → session.
8. Dead-end control: institutional free-mail on a college login is blocked
   pre-send (registered free-mail colleges grandfathered via the fail-open
   `/auth/email/check` probe — `college-guard.ts`).

### C.2 Student
Sign in (Google GIS → Vercel JWKS verify → Go mint → cookies; or `/register`
then Google) → optional `/verify-mobile` (only when a 428 arrives) → dashboard.
Discovery: search / facets / college profile / save (`POST /student/saved-
colleges`) / compare (max 5). Application: `/apply` wizard (draft autosave;
eligibility check `POST /applications/eligibility-check`; create `POST
/applications`; fee payment `POST /applications/payments` with terms+refund
consent versions; payment modal is the internal mock gateway) → tracker with
timeline; offer accept (`POST /applications/{id}/accept-offer`), withdraw
(60% application-fee refund request auto-created), cancel-admission window
check → refund request; guidance: `/guides` broadcast request (free under V4;
escrow removed by migration 095); chats (`GET/POST /chats…`), notifications
(bell + realtime `notif:*` topics), KYC vault (optional until offer acceptance;
12MB; R2), passport view; profile sections with V4 preference questionnaire
(migration 110). Failure paths: 429 (Retry-After honoured), 401 → one
single-flight silent refresh then `/login`, 428 → `/verify-mobile`, 5xx →
friendly copy + incident reference.

### C.3 Guide / Consultant
`/partner?type=guide` → OTP-verified email → register → `/login` Guide tab →
session → `/guide/dashboard`. Onboarding tab (`GET /guide/onboarding`) →
profile patch; verification tab: KYC upload (`POST /guide/kyc`, 12MB), GPS
location + photo (`migrations 098/100`), agreement accept (`POST /guide/
agreement`, doc published by 102), `POST /guide/verification/submit` → admin
`/admin/guide-verifications/{id}/decision` approve/reject (migration 098
statuses). Leads: marketplace list of open leads (`GET /guide/leads`), acquire
(`POST /guide/leads/{id}/acquire` — V4: free acquisition, no 100-credit hold;
`FireLead` is the same-transaction hook for sponsored per-click billing),
contact (`POST /guide/leads/{id}/contact`, consent-governed), CRM pipeline
(9 stages `new→…→won/lost`, notes, stage log), assist workspace (grant-checked
act-as profile/application/eligibility/submit — `guide/handler.go:55-59`),
wallet (top-up via mock gateway; V4 billing model migration 115 + credit lots),
offers (`POST /guide/offers` to a college; college verdict; proof upload;
withdraw), my-colleges (mapping requests both directions:
`/guide/college-mappings` + `/college/guide-mappings/{id}/verdict`),
referrals (Student Connect), payable invoices, external admissions (evidence
captured; support reviews). If KYC/agreement incomplete the console surfaces
the blockers; the marketplace/lead write paths are the ones a fresh guide
cannot complete without verification (per migration 098 policy).

### C.4 College partner
`/partner` form (institutional email, proof tokens for login+official+optional
rep email) → `POST /auth/register role=college` → `/login` College tab → OTP
→ `/college/dashboard` (or `/college/onboarding` first). Build profile:
profile tab's per-card saves ride `PATCH /college/profile`, `PATCH /college/
{section}` (admission, placement, startup, career, infrastructure, hostel, food,
scholarships via dedicated routes), media uploads (`/college/media/logo|image|
photos`, reorder, delete), courses CRUD against the platform vocabulary
(`POST /college/courses` referencing `catalog.course_definitions`; strict
degree+branch+shortform identity), categories (`PUT /college/categories`),
food menu per day, seats. Completion is computed by
`catalog.fn_profile_completion_row` over admin-authored schema
(`system.profile_sections/fields`, migration 064) — a save with a blank
required field is refused; `admission_fee` gates the payment CTA only.
Submit verification (`POST /college/submit-verification`) →
`draft/submitted → under_verification → (verified | correction_required |
suspended)`; admin verify/publish/correct/suspend/reset-password/delete
(`/admin/colleges/{id}/*`). Operations: applications review grid (3/4-up,
lazy `GET /college/applications/{id}/student`, status transitions with SLA and
trust events), admissions trends, seats, reviews (reply), questions,
guide offers + guide requests, growth (tiers + benefits; `POST /college/
growth/unlock` mock-billed), sponsor (top-up + campaigns `catalog.
sponsor_campaigns`, per-click billing `fn_record_college_card_click`, 1
credit/day eligible click, auto-pause at zero), billing (ledger, invoices,
earnings, payouts, monthly view), compliance (set per-code items), refund
centre, waiting list, certificate returns.

### C.5 Support
`/supportadmin` → OTP → `/support/dashboard` (11 tabs): college management
(create with institutional email + staff-typed exempt), guides create/update/
delete, sponsor campaigns moderation view, questions (TicketsPanel), reviews
moderation, KYC queue (verify), SLA queue, refund queue (recommend), creatives
queue (review), credit disputes, external admissions review. Support shares
admin reads for moderation; it cannot publish site pages.

### C.6 Super Admin
`/superadmin` → OTP → `/admin/dashboard` (31 tabs). Lifecycle: colleges
list → detail → verify/publish/correct/suspend/reset/delete; partner requests
triage (`PATCH /admin/partner-requests/{id}`); guide verification decisions;
course catalog CRUD (409 on delete when offered — retire instead); categories
CRUD; profile schema (sections/fields; custom fields as JSONB); growth levels
& metrics; trust rules (`PUT /admin/trust-rules`, weights must sum to 100);
pricing master; partner contracts; payouts approve/settle; payments/refunds
decision (`PATCH /applications/admin/refunds/{id}`); staff users CRUD +
login attempts; incidents console; audit log (append-only, retention-pruned);
site pages (read + publish, super-admin only, one transaction per publish);
sponsor campaign moderation; guide routing rules; rescore-all hook
(`router.go:264-281`).

---

## D. Non-visual system flow catalogue

### D.1 Authentication & security
- **JWT**: HS256, `aarvethu_at` httpOnly cookie (15 min) + `aarvethu_rt`
  (720 h) + `aarvethu_csrf` (JS-readable, tracks refresh TTL). Bearer
  `Authorization` is the mobile path and also disables the CSRF pair
  (`csrf.go:37-47`). Claims: user_id, email, role, college_id, mv
  (`auth.go:77-85`). Invalid access cookie → cleared + 401 (`auth.go:38-43`).
- **Auth exemptions** (`csrf.go:89-103`, `auth.go:27-30`): register,
  email/check, email/otp/mint, google/mint, refresh, logout,
  landing/guide-request, partner-requests, incidents. These run in a zero-user
  RLS context.
- **CSRF**: double-submit on all non-exempt mutations; mobile bearer skips it.
- **OTP (email)**: Vercel-owned lifecycle. `request` route: shape validation,
  per-IP(20/min) ∧ per-email(5/min; strike-stepped to 3/10min) ∧ per-device
  buckets; institutional-email policy for role=college (grandfathering via
  fail-open probe); dev-mode fixed code in non-production; QA allowlist stores
  fixed code and never mails; store in Valkey or `platform.email_otps` via
  `fn_email_otp_store`; Nodemailer over Gmail SMTP. `verify` route: strike
  increments, consume `fn_email_otp_consume`, then Go `POST /auth/email/otp/
  mint` authenticated by HMAC-SHA256 over the raw body (`OTP_EMAIL_SECRET`
  shared Vercel↔Render; `identity/handler.go:345-353`). Go mints the session,
  auto-provisions unknown emails as students (unusable `!` password marker),
  claims landing requests, writes the `Login` audit row + `platform.sessions`.
- **Proof-only email verification**: `/api/auth/email/verify/{request,confirm}`
  purpose-scoped (`verify:guide-register|college-login|college-official|
  college-rep|landing|staff-create|partner-request|college-profile-edit`),
  returns `<exp>.<hmac>` token; Go enforces via `platform/emailverify` on
  register, landing request, partner-requests, landing capture and college
  profile email changes.
- **Google student sign-in**: GIS button (FedCM-ready) → Vercel
  `/api/auth/google/mint` (RS256 verify against Google JWKS, exact aud match
  across web/Android/iOS client ids, iss/exp/email_verified/sub, optional
  nonce) → Go `/auth/google/mint` (same HMAC bridge) → `MintGoogleSession`
  (student-only; 403 for a Google-verified guide/college/staff email; resolves
  by `platform.users.google_sub` first).
- **Mobile gate**: `POST /auth/student/mobile/request` (10-digit shape) +
  `verify` accepting either a Firebase Phone-Auth ID token (verified against
  Google's securetoken JWKS; provider must be `phone`) or the dev mock
  `{mobile, otp}` when `OTP_MOCK_ENABLED` (default true but **forced off when
  ENV=production** — `config.go:351`) with `OTP_DEV_CODE` (default 123456).
  Verified mobile stamps `platform.fn_stamp_mobile_verified` and re-issues the
  session. Student routes answer **428** until verified
  (`GetMobileVerified`, `csrf.go:194-202`). QA test phone allowlist skips SMS.
- **Passwords**: no password login anywhere for browser users; argon2id
  hashing exists; `POST /admin/colleges/{id}/reset-password` for colleges;
  Google students carry an unusable password marker.
- **RLS**: one pgx transaction per request
  (`middleware/rls.go`); `SET LOCAL app.current_user_id/email/role`;
  commit on 2xx/3xx, rollback on 4xx/5xx. Tables are RLS `ENABLE`+`FORCE`
  (migration 013) under a non-owner runtime role with no `BYPASSRLS`;
  cross-domain reads go through SECURITY DEFINER functions (migrations
  017-028, 042-043, 047, 058...). `platform.users/sessions` are ENABLE-not-
  FORCE so login works without a user context.
- **Rate limiting**: classes public (GET/HEAD on `/api/colleges*`, `/api/
  partners`, `/api/legal/*`, `/api/ws`) / strict (everything else) / internal
  (never limited). Keys `u:`/`c:`/`ip:` identity→cookie→IP; credential IP
  ceiling 100/min; burst adds to the limit; 429 logs class/key/reason, rolls
  back the token and carries `RateLimit-*` headers. Client IP is read from the
  right of the forwarded chain skipping `TRUSTED_PROXY_HOPS` (production 4).
- **Security headers**: HSTS/CSP/nosniff/DENY (`middleware/security_headers.go`).
- **CORS**: explicit origin allowlist; WS has its own origins config.

### D.2 Backend processes
- **Request lifecycle**: Recover → RequestID → Logger → CORS → CSRF → Auth →
  RateLimit → RLS → SecurityHeaders → BodyLimit (10MB; 12MB on the two KYC
  routes) (`router.go:104-119`).
- **Realtime**: one-time ticket (`POST /api/ws/ticket`) → `GET /api/ws`
  upgrade with zero DB connections; Valkey pub/sub publisher; per-topic RLS
  re-check in short transactions; `PublishAfterCommit` used by services so
  events fire only after the request transaction commits
  (`router.go:62-65`, admissions/guide/engagement services).
- **Incident capture**: async bounded queue on its own pool connection;
  WARN+ and panics; 5xx mints public `ERR-XXXXXXXX` and `X-Incident-Id`;
  sanitisation of emails/mobiles/JWTs/DSNs; partitioned
  `system.incident_log` with month partitions + DEFAULT; `cmd/cleanup`
  archives whole partitions to R2 (gzip JSONL, verified by re-read,
  idempotent) then prunes via SECURITY DEFINER `system.fn_prune_incidents`.
- **Audit log**: append-only (`UPDATE` rejected by trigger, migration 071);
  nightly 00:00 IST prune of non-sensitive rows older than
  `AUDIT_LOG_RETENTION_DAYS` (default 365), financial/consent/credit/
  moderation rows retained permanently and rejected by the guard
  (`db.StartAuditRetention` in `cmd/server/main.go:90-109`; migration 096).
- **Cleanup job** (`cmd/cleanup/main.go:94-106`): expired+revoked sessions;
  drafts older than 30 days; read notifications older than 90 days; plus
  incident archive/prune.
- **Trust score engine**: rule store primed at boot and refreshed after rule
  writes (`router.go:154-159`); events recorded inside business transactions
  (SLA breach/fast response, paid-application rejection, admission-cancellation
  penalty + suspension ladder); admin "rescore all" closure.
- **Boot guards (log-only, never fatal)**: schema drift
  (`db.VerifySchema`), dark public catalog (`VisibilityCounts` +
  `ShouldWarnPublicCatalog`), incident partition health, R2 ProbeWrite
  preflight, missing `OTP_EMAIL_SECRET` (`cmd/server/main.go:48-189`).
- **Keepalive**: a pool ping keeps scale-to-zero Neon awake
  (`DB_KEEPALIVE_INTERVAL`).

### D.3 External integrations
| Integration | Used for | Where |
|---|---|---|
| Neon Postgres | primary data | `DB_DSN`; owner pool `DB_MAINT_DSN` for migrations/seeds |
| Valkey (Aiven TLS in prod) | rate limit, CSRF, realtime pub/sub, OTP store, cache | `VALKEY_*` |
| Cloudflare R2 | KYC docs, college logo/cover/gallery, partner logos, landing hero, incident archives | `integration/r2/service.go` (SigV4 Put + PresignGet, endpoint override) |
| Gmail SMTP (Nodemailer) | OTP + verification emails | Vercel handlers (`lib/otp/mailer.ts`) |
| Firebase Phone Auth | student mobile SMS proof | web JS SDK (invisible reCAPTCHA), mobile `@react-native-firebase/auth`; Go verifies ID tokens against JWKS |
| Google Identity Services | student sign-in | `google-student-auth.tsx` |
| Internal mock payment gateway | application fee, admission fee, wallet top-ups, growth unlock, sponsor top-up | `integration/payment/service.go` (`MOCK_TXN`, 900ms delay, no money; Razorpay config commented out) |
| Render | Go API hosting | `render.yaml` (region singapore, `/healthz`) |
| Vercel | web hosting + OTP/Google route handlers | `client/web` |
| GitHub Actions | verify gate, migrations preflight, mobile builds, model-e2e, graphify | `.github/workflows/*` |

### D.4 Database behaviour
- Schemas: `platform`, `catalog`, `student`, `admissions`, `engagement`,
  `system`, `crm`, `public` helpers. 123 migrations, append-only, manually
  applied via `cmd/migrate --apply-pending --confirm-host=<host>`; object→file
  registry + column-aware guard + data-repair registry
  (`db/schema.go`, `db/data_repairs.go`); FORCE toggled off around seeds only
  (`cmd/migrate/rls_unforce.go`).
- Core tables (from migrations read): `platform.users/sessions/email_otps/
  login_attempts`; `catalog.colleges(+legal, representative, bank_details,
  infra, admission, placement, hostel, food(_menu), courses, course_fees,
  reviews, college_photos, profile_views, cutoffs(027), earnings, payouts,
  invoices, growth_unlocks, card_clicks, contact_reveals, sponsor_campaigns(+clicks),
  college_category_links, course_definitions, compliance_items/_status,
  waiting_list, contract_terms, score_events)`; `student.student_profiles/
  personal/academic/preferences/saved_colleges/compare_list/
  student_kyc_documents`; `admissions.applications/application_documents/
  application_timeline/payments/refund_requests/application_drafts/
  certificate_returns/credit_disputes`; `engagement.chats/chat_messages/
  notifications/support_tickets/questions/question_responses`;
  `crm.guide_profiles/wallets/wallet_txns/leads/lead_acquisitions/
  contact_unlocks/guidance_requests/crm_students/crm_notes/crm_stage_log/
  access_grants/lead_events/credit_holds/credit_lots/guide_reviews/
  guide_kyc_documents/guide_agreements/guide_review_verdicts/guide_fee_offers
  (+decisions)/guide_college_mappings/guide_referrals/guide_payable_invoices/
  guide_external_admissions/guide_routing_rules`;` `system.audit_log/
  terms_documents(site pages)/app_config/reference_states/
  reference_districts/important_dates/landing_partners/landing_assets/
  partner_requests/college_categories/growth_levels/growth_metrics/
  profile_sections/profile_fields/incident_log(13 partitions)`;
  `platform.college_card_clicks` (057) etc.
- Write-policy and RLS layers: migrations 011, 013 (FORCE), 014-016
  (fixes + write policies), 042-043 (CRM + cross-domain SECURITY DEFINER),
  088 (identity user writes), 104 (batch1 reads/grants), 121-123 (insert
  grants for earnings/score events/clicks).
- Soft deletion: college courses are soft-deleted with a restore endpoint
  (`POST /college/courses/{id}/restore`); most other deletes are hard with
  cascades (`ON DELETE CASCADE` from applications/documents/users).
- Auditing: `system.audit_log` written by identity + admin + portal writes;
  trigger-enforced append-only; retention prune guarded.

---

## E. UI → backend → database traceability (principal chains)

| # | UI action | Component → API | Middleware/permission | Service → repository → tables | Result in UI |
|---|---|---|---|---|---|
| 1 | Student clicks Apply | `/apply` wizard (`apply-wizard.tsx`) → draft autosave `GET/POST/DELETE /api/applications/draft`; eligibility `POST /api/applications/eligibility-check`; create `POST /api/applications`; pay `POST /api/applications/payments` | cookie JWT + role student + `mobile_verified` (428 gate) + CSRF + strict limiter + RLS student scope | `admissions.Service` → `applications` row (`uk_apps_active` one active per college/course, migration 039), `application_drafts` (step 0-5), eligibility vs `catalog.colleges/courses`; payment: row lock, seat decrement `WHERE seats_remaining>0`, duplicate-precheck 409, `admissions.payments` with `MOCK_TXN` + consent terms/refund versions, timeline rows, audit, AfterCommit events | Wizard advances; tracker card shows status `submitted`; payment modal shows sandbox txn id |
| 2 | College reviews application | `/college/dashboard?tab=applications` → `PATCH /api/applications/{id}/status` | role college + RLS own-college | `StatusService.ChangeStatus` (`status_service.go:93-175`): FOR UPDATE lock, transition table (submitted→under_review→shortlisted|correction_required→under_review→offer; rejected from any non-terminal), timeline note, trust events, notification insert + `notif:*` publish | Card status chip changes; student bell updates in realtime |
| 3 | Student withdraws | application card → `POST /api/applications/{id}/withdraw` | student + RLS | `LifecycleService.Withdraw`: forbidden in confirmed/rejected/withdrawn/offer_unavailable; status→withdrawn; timeline; 60% refund request iff application_fee payment | Card → Withdrawn; refund card appears |
| 4 | Admin decides refund | `/admin/dashboard?tab=payments` → `PATCH /api/applications/admin/refunds/{id}` | role admin | refund row → approved/rejected + decided_by/at + notification | Refund list updates |
| 5 | College saves profile card | one Save per card (`section-save.tsx`) → `PATCH /api/college/profile` or `PATCH /api/college/{section}` | role college; proof-token when official/rep/schema email changes | portal service validates required fields (mirrored `required-fields.ts`), merges custom JSONB fields, recomputes completion via `fn_profile_completion_row`, audit row | Card collapses to read view; completion ring updates |
| 6 | Admin verifies college | `POST /api/admin/colleges/{id}/verify` (+ `/publish`) | role admin | `college_status` transition; audit; notification to college email | Status banner clears; college becomes publicly visible once completion gate passes |
| 7 | Student saves college | `/search` or profile → `POST /api/student/saved-colleges` | student + RLS | `student.saved_colleges` upsert | Heart toggles; `/saved-colleges` list refreshes |
| 8 | Guide acquires lead | `/guide/dashboard?tab=leads` → `POST /api/guide/leads/{id}/acquire` | role guide; V4: free | `crm.lead_acquisitions` insert, lead `open→acquired`, `FireLead` same-tx hook bills sponsor 1 credit/day if campaign active (`catalog.college_card_clicks`) | Lead moves to acquired; CRM student created |
| 9 | Sponsor top-up | `/college/dashboard?tab=sponsor` → `POST /api/college/sponsor/topup` | role college | mock gateway → `crm.wallets`/credits grant + invoice (`catalog.college_invoices`) + audit | Balance chip updates; invoice printable |
| 10 | Student KYC upload | profile/passport KYC dialog → `POST /api/student/kyc?document_type=` (XHR progress) | student + 12MB body cap + RLS | R2 put object + `student.student_kyc_documents` row (status uploaded) | Document card appears with status |
| 11 | Landing Ask a Guide | dialog → `POST /api/landing/guide-request` | CSRF-exempt, strict/IP limiter, 4KB, honeypot | `guide` service → `crm.guidance_requests` (student_id NULL) → announced as open lead `source='landing_request'` | Success toast; lead later claimed silently on login by mobile match (`identitySvc.SetClaimer`) |
| 12 | Student chats college | profile questions/chat → `POST /api/chats/{id}/messages` | student/college + RLS chat membership authorizer | `engagement.chat_messages`; realtime topic push | Thread updates both sides live |
| 13 | Incident report | any 5xx / window.onerror → `POST /api/incidents` | unauthenticated by design; strict/IP, 8KB, fingerprint dedupe | `system.incident_log` (partitioned) via recorder queue | UI shows friendly copy + `ERR-XXXXXXXX` |

Endpoints with no known shipped UI consumer (checked against the client trees):
`GET /colleges/sitemap`, `POST /colleges/{id}/reviews` has a consumer
(profile page), `POST /guide/leads/events` (server-internal hook also callable),
`PUT /college/compliance/{code}` (support/admin sets; college tab reads),
`POST /student/guides/{id}/switch`/`verdict`/`access` (V4 consent actions —
present in code; the student Guides screen exposes request/cancel/review),
`GET /college/portal/motivation` (used for portal nudges), diag route
`/api/diag/otp` (ops-only). UI actions with no functioning backend were **not
found**; every checked CTA resolves to a mounted route.

---

## F. Permission matrix (role × resource × action)

Enforcement layers: **F** frontend gate (`need-login.tsx` RoleGate, role-shell,
app-shell route→role map), **B** backend `phttp.RequireRole` (401/403), **D**
RLS policies (forced), **SD** SECURITY DEFINER function, **SA**
`requireSuperAdmin`.

| Resource | Anonymous | Student | Guide | College | Support | Admin |
|---|---|---|---|---|---|---|
| Public catalog read (`GET /colleges*`, facets, stats, categories, profile) | Yes (public limiter) | Yes | Yes | Yes | Yes | Yes |
| College review post | — | Yes | No | No | No | No |
| Legal docs / company profile | Yes | Yes | Yes | Yes | Yes | Yes |
| Landing hero / partners read | Yes | Yes | Yes | Yes | Yes | Yes |
| Landing guide capture / partner requests | Yes (write own) | Yes | Yes | Yes | Yes | Yes |
| Student profile CRUD | — | Yes (own, RLS) | — | — | — | — |
| Saved/compare | — | Yes (max 5 compare) | — | — | — | — |
| Applications create/pay/accept/withdraw | — | Yes (own) | — | — | — | — |
| Application status transitions | — | — | — | Yes (own college) | No | Read |
| KYC student | — | Yes (own) | — | — | view (queue) | view |
| Guide leads/CRM/wallet/offers/mappings | — | request-side only | Yes (own) | mapping verdicts | create/update guides | verify decisions |
| College portal (profile, media, courses, seats, verification) | — | — | — | Yes (own) | No | via `/admin/colleges/{id}` same handlers |
| Sponsor campaigns | — | — | — | Yes (own) | view/moderate view | moderate |
| Billing/invoices | — | — | — | Yes (own) | No | payouts approve/settle |
| Admin overview/funnel/applications/payments | — | — | — | — | No | Yes |
| Reviews/questions moderation | — | — | — | — | Yes (shared panels) | Yes |
| Staff users / login attempts / audit log | — | — | — | — | No | Yes |
| Site pages publish | — | — | — | — | read | Yes (**SA**) |
| Profile schema / growth / categories / course definitions | — | — | — | — | read | Yes |
| Incidents | report (public) | report | report | report | view? | Yes (console) |
| v4ops queues (kyc/sla/refunds/creatives/disputes/external) | — | — | — | college-facing subsets (refunds, waiting-list, certificates) | Yes | Yes |

Known layer-mismatch observations: the frontend gate is explicitly declared
"visibility, not security" (`docs/AUTH_AND_AUTHORIZATION.md`); the RLS
transaction is the real gate; a repository method opening its own pool
connection would bypass RLS — the code review found the repositories taking
`pgx.Tx` from context as the norm (flagged in docs as the discipline to keep).
`/api/incidents` is the one intentionally unauthenticated mutation.
The mock-gateway financial paths and `OTP_MOCK_ENABLED` are the standing
security exceptions (R-01/R-02).

---

## G. Entity lifecycle catalogue

| Entity | States | Transitions (who) | DB representation | Notifications |
|---|---|---|---|---|
| **User account** | active / suspended | suspend via admin (`POST /admin/students/{id}/suspend`, `/admin/colleges/{id}/suspend`); login blocked while suspended (`identity/service.go:418`) | `platform.users.suspended` | — |
| **Student mobile verification** | unverified / verified | request + verify (student; Firebase or dev mock) | `users.mobile_verified_at` + `fn_stamp_mobile_verified`; gate = 428 | re-issued session |
| **College** | draft → submitted → under_verification → verified | correction_required ⇄ under_verification; suspended; rejected | `catalog.colleges.partner_status` (`college_status` enum) + `submit-verification`, admin verify/correct/suspend/publish/delete | college notification |
| **College publication** | private / public | publish (admin) once completion gate (`completion_percent=100`, fn 063) passes | `colleges.is_public` (+`listing_type` 097) | — |
| **Application** | submitted → under_review → shortlisted → offer → confirmed | correction_required ⇄ under_review; rejected from any non-terminal (college); withdrawn (student); offer_unavailable (payment service when another admission wins) | `admissions.applications.status` + append-only `application_timeline` | student notification per transition |
| **Payment** | pending → paid | failed | `admissions.payments.status` (`MOCK_TXN` gateway) | audit row |
| **Refund** | requested → approved / rejected | student withdraw / cancel-admission creates; admin decides | `admissions.refund_requests` (pct 60 withdraw, 50/70 check, migration 094) | student notification |
| **KYC document (student)** | uploaded | (verification statuses reserved; manual review via support queue) | `student.student_kyc_documents` | — |
| **Guide verification** | submitted → (approved / rejected / needs-info per 098) | guide submit; admin decision | `crm.guide_kyc_documents`, `guide_review_verdicts` | guide notification |
| **Guide offer** | created → (approved / rejected) ; withdrawn | guide create/withdraw; college verdict | `crm.guide_fee_offers` + `guide_offer_decisions` | both sides |
| **Lead** | open → acquired | open → expired (7 days) | `crm.leads` (+acquisitions) | realtime |
| **Guidance request** | requested → accepted/rejected/cancelled/completed | student create/cancel; guide decide; V4: no escrow (095 removed holds) | `crm.guidance_requests` | realtime |
| **CRM student** | 9-stage pipeline new→contacted→profile→forms→submitted→payment_pending→locked→won/lost | guide stage change | `crm.crm_students` + `crm_stage_log` | — |
| **Sponsor campaign** | active ⇄ paused ; cancelled | college create/pause/resume/cancel; auto-pause at zero balance; staff moderate | `catalog.sponsor_campaigns` (+clicks ledger) | — |
| **Wallet / credits** | balance ≥ 0 | topup / purchase / refund / adjustment txns (mock gateway) | `crm.wallets`, `wallet_txns`, `credit_lots` (115) | — |
| **Invoice** | issued | written same-tx as top-up | `catalog.college_invoices` (ARV-INV-YYYY-NNNNNN) | — |
| **Support ticket / question** | open → closed | student create; support/admin resolve | `engagement.support_tickets`, `questions` | — |
| **Incident** | unresolved → resolved / ignored | admin console patch | `system.incident_log` (partitioned) | — |
| **Site page** | versioned current / history | publish only (super admin; one tx; duplicate version 409) | `system.terms_documents` (`doc_type` ×6+guide_agreement) | — |
| **Partner request** | pending → decided | admin triage `PATCH /admin/partner-requests/{id}` | `system.partner_requests` | — |
| **Certificate return** | set by college | `PUT /college/certificates/{applicationId}` | `admissions.certificate_returns` | student view via `/student/certificates` |
| **Legal doc** | published version immutable | publish new version | `system.terms_documents` | — |

Status inconsistencies observed: `document_verification` remains in the
application_status enum and in old labels although the integration was removed
(migration 036/037 dropped documents; V4 restored the enum value as a lifecycle
placeholder); `fee_pending` exists in labels/enum but no transition sets it in
the read transition table; `crm_wallet_kind` still carries
`guidance_escrow`/`guidance_payout` though migration 095 removed the escrow
model; stale comments still say "auto-provisioned … + 500 credits" in
`identity/otp_service.go:53,147-148` while the actual code grants 0 credits
(`otp_service.go:239`, `service.go:296`).

---

## H. Flow health report

| Item | Classification | Evidence |
|---|---|---|
| Public catalog/search/profiles, facets, categories, stats | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `catalog/handler.go:31-51` mounted; historically suffered the dark-catalog outage now guarded |
| Google student login | IMPLEMENTED_NOT_EXECUTION_VERIFIED | full chain read; depends on `NEXT_PUBLIC_GOOGLE_CLIENT_IDS` + `OTP_EMAIL_SECRET` in both dashboards |
| Email OTP (guide/college/mobile-app login) | IMPLEMENTED_NOT_EXECUTION_VERIFIED | Vercel routes + Go bridge read end-to-end |
| Student registration w/ real Firebase SMS | IMPLEMENTED_NOT_EXECUTION_VERIFIED; **degrades to dev-mock when `NEXT_PUBLIC_FIREBASE_*` missing** | `register/page.tsx`; `identity/mobile_service.go` |
| Mobile-gate dev OTP (`123456`) | DISABLED in production env by code (`config.go:351` forces off when ENV=production) but DOCUMENTED as active everywhere (AGENTS.md) — **doc/code conflict to verify against the Render dashboard** | flagged R-01 |
| Payments (all money paths) | BROKEN-by-design: mock gateway only, `MOCK_TXN`, no real money; Razorpay disabled | `integration/payment/service.go`, R-02 |
| Application status machine | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `status_service.go:43-70` |
| Withdraw / cancel-admission / refunds | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `lifecycle_service.go` |
| Guide lead marketplace + CRM + wallet + offers | IMPLEMENTED_NOT_EXECUTION_VERIFIED (escrow legacy remnants) | `guide/*`, migrations 095/115 |
| Guide KYC / agreement / verification | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `guide/kyc_*`, migrations 098/100/101/102 |
| College portal profile editor (one-save, schema-driven) | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `college/profile/*`, migration 064 |
| Course taxonomy (strict degree+branch+shortform) | IMPLEMENTED_NOT_EXECUTION_VERIFIED | migrations 086-089, `course_definitions.go` |
| Sponsor campaigns + per-click billing | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `sponsor/*`, migrations 056/057/116/117 |
| Billing/invoices/earnings/payouts | IMPLEMENTED_NOT_EXECUTION_VERIFIED (sandbox, tax ₹0) | `billing/*`, migration 059 |
| Growth tiers/schema builder | IMPLEMENTED_NOT_EXECUTION_VERIFIED | migrations 060/061/064/066 |
| Site pages + legal docs | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `admin/sitepages.go`, migrations 081-085, 101/102 |
| Incidents pipeline | IMPLEMENTED_NOT_EXECUTION_VERIFIED | `incident/*`, migration 068, `cmd/cleanup` |
| Realtime WS | IMPLEMENTED_NOT_EXECUTION_VERIFIED (single-instance risk R-12) | `realtime/*` |
| DigiLocker | DISABLED (issuer hook returns enabled:false; manual vault ships) | `v4ops/handler.go:444`, `passport.tsx:32` |
| Mobile app | PARTIALLY_IMPLEMENTED: student-only, Android CI only, no iOS job; native push deferred (local notifications only) | `mobile-ci.yml`, AGENTS §3.12 |
| `client/updatedwebui` | PROTOTYPE_ONLY + DUPLICATED (drifted behind `client/web`) | AGENTS §0; tree comparison |
| `client/web` unit tests | BROKEN-as-infrastructure: 14 `*.test.ts(x)` files exist but package.json has **no test script** and `make verify` does not run them (R-05) | `client/web/package.json:9-17`, R-05 |
| Go unit tests | IMPLEMENTED_NOT_EXECUTION_VERIFIED here: 52 `*_test.go` files; run in `verify.yml`/`make verify`, not run in this pass | test list; Makefile |
| E2E commercial model test | IMPLEMENTED_NOT_EXECUTION_VERIFIED: `e2e` build tag, only `model-e2e.yml` runs it against disposable CI DB | `internal/e2e/doc.go` |
| Web `/learning`, `/careers`, `/membership`, `/verify` | PARTIALLY_IMPLEMENTED: V4 target surfaces implemented as public pages + `partner-requests` capture / certificate check; full membership & learning back-ends are V4-intent | pages + `partnerreq` |
| Practice/trial OTP, welcome credits, 100-credit escrow/reveal | DEPRECATED / removed (migrations 095; code grants 0 credits) but stale comments remain | §G inconsistency list |
| Document verification integration | DEPRECATED (enum value retained) | migrations 036/037 |
| Dead routes / unreachable pages | none found in `client/web`; every enumerated route renders a real view; the shipped client's `/guide-register` is a 307 redirect to `/partner?type=guide` | `next.config.js:48-60` |

---

## I. Unknowns and evidence gaps

1. **Live environment configuration** — whether Render `ENV=production`,
   `OTP_MOCK_ENABLED`, `QA_TEST_ACCOUNTS_ENABLED`, `OTP_EMAIL_SECRET`,
   `FIREBASE_PROJECT_ID`, R2 credentials are actually set in the dashboards;
   all mock/dev behaviour depends on them.
2. **Production schema state** — migrations are manual; the code cannot prove
   which of 123 migrations are applied in Neon right now (`--verify` is the
   manual preflight).
3. **RLS policy text per table** — read from dated docs, not from a live DB;
   `cmd/rls_test` and `cmd/dbfetch` exist for a manual check that was not run.
4. **Execution behaviour of every flow** — nothing was run; all
   IMPLEMENTED_NOT_EXECUTION_VERIFIED labels reflect this.
5. **`client/web` test outcomes** — tests have no runner; whether they ever
   passed is unknowable from the repo.
6. **updatedwebui runtime** — not built here; its route list is from the tree
   and its docs.
7. **Real payment / real money behaviour** — intentionally absent (mock only).
8. **iOS app** — native modules exist; no CI build; App Store readiness unknown.
9. **`make gen-types` drift** — the target exists with no generator (R-03);
   client/server payload types may drift silently.
10. **Seed/demo data vs production** — `seed.sql` is dev-only; production
    repairs ship as migrations; current production row state unknown.

---

## J. Major architectural and product observations

1. **Three clients, one router, no shared package.** `api-client`,
   `auth-context`, OTP libs (five implementations), the UI kit and feature
   components are duplicated across `client/web`, `client/updatedwebui` and
   `client/mobile` (R-07/R-08; graphify duplicates edges). Any contract change
   lands in three codebases by hand — the repo's own biggest maintenance risk.
2. **The prototype is a fork, not a dead branch.** `updatedwebui` still carries
   a full admin area, its own OTP lib and an archived `legacy-next-server`,
   drifting behind the shipped client. Decide its fate (archive or delete)
   before the redesign.
3. **Money is entirely mock.** Every financial action (application fee,
   admission fee, wallet top-ups, growth unlock, sponsor top-up, payouts) runs
   the internal `MOCK_TXN` gateway. A real-gateway cutover touches
   `integration/payment`, all consoles' top-up UX, invoice rendering and the
   e2e test — plan it as one workstream.
4. **OTP/identity is split across two hosts.** The session lifecycle lives on
   Vercel (Nodemailer + Valkey/DB store + JWKS verifies) while session minting
   lives in Go behind an HMAC bridge. It works, but debugging an auth failure
   spans two dashboards, two env files and one shared secret; a failure in
   either half strands the user at the last step.
5. **V4.0 intent vs code drift is small but real.** 0-credit students are
   implemented, yet stale comments claim 500 credits; escrow enums/tables
   remain; `fee_pending` and `document_verification` are labelled but not
   reachable states. These are safe clean-up items after the redesign.
6. **Migrations are powerful but manual.** The guard tooling is unusually good
   (object registry, column checks, data-repair registry, dark-catalog gate),
   yet the apply step depends on one developer machine and a `--confirm-host`
   conversation; a CI-assisted read-only preflight exists, the apply does not.
7. **Consoles are tab-count heavy.** Admin = 31 tabs, college = 17, support =
   11, guide = 12. Navigation is a flat `?tab=` param; the redesign should
   consider grouping or progressive disclosure rather than adding tabs.
8. **Student mobile gate is reactive.** Removing the proactive gate improved
   onboarding friction but means a student can hit 428 deep in a flow; the
   recovery is well-handled (event → `/verify-mobile`) but worth preserving
   in any redesign.
9. **Single-instance stateful components.** The realtime hub and incident
   recorder run in-process; Render scaling or crash-restart loses WS state and
   buffered incidents (R-12). Vertical scaling only.
10. **The catalog gate is data-dependent.** Colleges stay hidden until
    completion_percent = 100; the tooling warns loudly, but the product rule
    itself is a recurring source of "the catalog looks empty" incidents — a
    redesign candidate.
11. **Search taxonomy is now strict and platform-owned** (degree+branch+
    shortform; admin is the only writer). This removed a whole class of filter
    bugs but makes admin's Course Catalog a first-class operational surface.
12. **Testing gaps**: web unit tests unwired, no browser automation (explicitly
    retired), RLS checks manual — the fastest wins for the next phase are (a)
    wiring the existing web tests into `make verify`, and (b) a contract pin
    on route+payload pairs.

---

*Report compiled from source reads on this device; no repository file was
modified, no migration applied, no graph regenerated.*

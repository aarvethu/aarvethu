# AARVETHU — Unified AI Contribution Rules

Read this file and **`client/updatedwebui/UI_CONTRIBUTING.md`** before UI work.
Every feature, user flow, business action, API, database, permission or UI
behaviour change follows the **Mandatory Engineering Change Protocol (§8)** —
investigate, plan, wait for approval, then implement.
This file owns architectural rules and their rationale; the companion holds the
detailed design recipes.

This file is the **single merged guide** for the monorepo. It absorbs
`client/updatedwebui/AGENTS.md`; where the two guides described the same fact,
the **editorial (updatedwebui) wording wins**. The shipped architecture is still
Next.js + Go + React Native (see below).

## Shell check — before every shell command (mandatory)

Before running **any** shell command, check whether a shell is available. If
there is none (a phone/web chat, an agent with no terminal), this codebase
tells you what to do instead: **use CI**.

- **Probe first, every time.** `make verify-probe` prints `TERMINAL` when
  `go`/`node`/`npx` are here and `REMOTE` when the harness has no shell
  (§7). With no shell to run even the probe from, assume **REMOTE** and say so.
- **No shell → use CI, never a faked local pass.** Push the branch
  (`ai/<task-name>`, §7) and read the `Verify` run with the GitHub checks
  (status, then the failing job's logs); a skipped, cancelled, queued or
  still-running job is never green. `.github/workflows/verify.yml` is the same
  gate as `make verify`, so a green CI run is the evidence a terminal would
  have given.
- **Pick the right CI workflow:** `verify.yml` for verification,
  `mobile-ci.yml` for native builds (never `./gradlew` locally, §3.13),
  `migrations.yml` for a read-only migration preflight (it never applies,
  §3.10), `graphify.yml` for the graph/wiki (§6).
- **Read the map, not a terminal.** The `Makefile` names every gate command
  and `.github/workflows/*.yml` name every CI job; `graphify-out/` is
  pre-built in CI (§6), so read `graphify-out/GRAPH_REPORT.md` and
  `graphify-out/wiki/index.md` first instead of running the `graphify` CLI.

## Behavioral guidelines (shared with `CLAUDE.md`)

Behavioral guidelines to reduce common LLM coding mistakes. Merge with the
project-specific instructions below as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial
tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes,
simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it
work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer
rewrites due to overcomplication, and clarifying questions come before
implementation rather than after mistakes.

## 0.0 V4.0 is the single source of truth

**Effective 2026-12-05 (user-directed).** The target specification is
`aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md` (workflows V01–V39)
with `aarvethu-changes/AARVETHU_Developer_Update_Checklist.pdf` (§01–§16,
including the §13 legacy-removal list); the V1.10 flow guide is baseline
reference only. Where any V1.10 deviation recorded below conflicts with V4.0,
**V4.0 wins and the deviation is superseded** — the paragraphs in §3.2, §3.4,
§3.7a and §3.8c that describe them are retained only as a record of the code
until each remediation step lands, and must not be cited as permission.

Superseded V1.10 deviations (all removed by V4.0 §13):

- **No student welcome credits.** A new student starts at **0 AARVETHU Credits**
  and never tops up. Guidance is **100% free** to students: no 100-credit escrow
  hold, no 100-credit student-paid guidance.
- **No paid contact reveal.** Phone/email disclosure is governed by **student
  consent** (a guidance request or an explicit access grant), never by a
  100-credit charge.
- **No AARVETHU → guide commission payout.** AARVETHU never pays guide
  commissions. A college-authorised guide **concession** is funded by the
  guide's own separate permitted remuneration (the guide charges the college or
  family directly under its own agreement); AARVETHU is not a party to it.
  **Dedicated Guides** instead pay AARVETHU agreed **admission invoices** — the
  inverse direction — and that invoice is a partner receivable, not a guide
  payout.
- **No mock money or dev OTP in production paths.** The internal mock payment
  gateway and `OTP_DEV_CODE=123456` / `OTP_MOCK_ENABLED` are dev-only and must
  not exist on a production path (V4 §13; remediation tracked per module).
- **No partner-only search restriction.** Both `Verified College Partner` and
  `AARVETHU Information Listing` records are public and searchable; the
  Information Listing is labeled and offers guidance only (no online
  admission).
- **No 7-day audit purge.** Financial, consent, credit and moderation audit
  records are **retained permanently**; only non-sensitive operational rows may
  expire, and only at the configured retention window (migration
  `096_v4_audit_log_retention.sql`).

Two precision corrections to the V4 record:

- **DigiLocker is restored** per V4 §02/§03 (the 2026-09-15 removal is
  superseded): manual document-vault upload ships first, with the DigiLocker
  issuer hook ready behind it. `document_verification` is an active lifecycle
  value again when the issuer hook is enabled.
- **`fee_schedule` needs a new published version.** The current published fee
  document predates the ₹15 student platform fee and the flat 60% cancellation
  refund (migration `094`); republishing is a **new version** through the Site
  Pages console, never an in-place edit of the published row.

Migrations stay **strictly append-only**: remediation lands as forward
migrations (`095_v4_remove_legacy_guidance_escrow.sql`,
`096_v4_audit_log_retention.sql`, …), never as edits to an applied file
(§3.10).

## 0. Scope and precedence

- **One repo, four surfaces:** the Go API (`server/`), the **shipped** Next.js 14
  App Router web client (`client/web/`), the React Native mobile app
  (`client/mobile/`), and the standalone **editorial reference prototype**
  (`client/updatedwebui/`, TanStack Start + Vite — **reference only, no runtime
  shipped**; see `docs/client-web-architecture.md` §6.1bh). The prototype
  documents the design intent ported into `client/web`; its TanStack-specific
  file layout (`src/views/**`, `src/routes/**`, `@/compat/next-*`) applies to
  `client/updatedwebui` only, never to the shipped client.
- **The approved public editorial redesign supersedes legacy pixel-fidelity,
  Inter-only headings, all-Lumina public content, grey/white canvas and
  orange-for-every-control instructions** on public surfaces; preserve current
  work.
- **UI requests preserve payloads, validation, consent, session gates,
  permissions and redirects**; appearance is not authorization to change policy.
- **Authenticated consoles retain Lumina and role-shell patterns** unless
  requested; public editorial rules must not leak into them.
- `client/updatedwebui` is connected to **Lovable**: never force-push, rebase,
  amend or squash commits already pushed to its branch, and keep that branch in a
  working state — history rewrites there lose the user's project history.
- Legacy mocks, migrations and mobile runbooks are historical context, **not
  permission to add bypasses** or to claim production settings were verified
  here.

### 0.1 Web UI — public editorial design system

- Public pages use `client/web/src/components/editorial/kit.tsx` (EdPage/
  EdHeading/EdHero/EdSection/EdFeatureGrid/EdTrustSlab/EdCta/EdButton/Eyebrow/
  EdDefinitions/EdClosing) and the `ed.*` tokens; extend the shared kit instead
  of inventing another marketing framework.
- Content-led platform compositions opt into the `public-content` scope and the
  shared heading/definition/closing primitives; scope college-profile
  presentation to the signed-out branch so shared changes cannot restyle
  excluded pages or authenticated consoles.
- Keep the single Tailwind `@config` bridge; imports first, no remote CSS
  imports.
- Centralize new color/shadow/gradient roles globally; **no raw visual colors or
  inline palettes in page code**. Read the format first: Lumina uses HSL
  channels, illustration variables use full colors.
- Use the shared/public containers on public pages and the existing Lumina
  containers in consoles; consistent widths prevent drift.
- Use the existing buttons, fields, feedback and cards; sections are bands/
  unframed layouts, never nested decorative cards.
- Public headings use `font-display`, body uses the existing sans stack; fonts
  load **self-hosted through `next/font`** (`--font-display` / `--font-sans`),
  never the prototype's Google `<link>` (§3.3).
- Shared icons are **flat React glyphs on every surface** — public pages and
  authenticated consoles alike: the hand-drawn stroke SVGs in
  `components/ui/icons.tsx` (`I.*`, 24×24, `strokeWidth=2`, `currentColor`) and
  the `react-icons/fa` FA5 glyphs in `lib/category-icons.tsx`. No dimensional/3D
  icon layer: there is no `PublicIconContext`, `illustrative-icon.tsx`,
  `public-icon-scope` wrapper, or `--pi-*` token family (all removed 2026-10-17).
  Provider/social brand marks stay unchanged, and stable icon dimensions
  preserve interaction meaning. Depth must not be faked with CSS either — no
  extruded slabs, gradient faces or gloss bars on icon tiles.
- Decorative art uses ES module imports from `src/assets/` with intrinsic sizes
  (eager hero, lazy supporting) so there is no layout shift.
- See `docs/client-web-architecture.md` §6.1bh for the full port record.

### 0.2 Web UI — ownership, content and safety

- Feature code lives in `client/web/src/features/<role>` and consumes shared/
  exported contracts, never cross-role internals. Page bodies live in
  `client/web/src/app/**`; the prototype's `src/views/**` + `src/routes/**`
  split is not the shipped layout.
- Mutations follow component → hook → API; reuse existing hooks to avoid
  divergent writes. Business logic stays in the Go server behind `/api/*` —
  preserve the unset/self-loop/unreachable safeguards on the client proxy.
- Partner and Founding 100+ reuse `PartnerRegistrationForm`; preserve the single
  registration/verification/redirect path.
- Legal/contact versions, catalog categories and partner rails stay
  data-driven; never invent content or fake success to hide missing data.
- Pricing, credits, sponsorship, scores, permissions and masked identity remain
  external-server-owned; presentation must not invent policy.
- Secrets stay outside code/logs/browser bundles; browser config uses
  `NEXT_PUBLIC_*` only, and new env files need explicit permission (§3.14).
- Leaf routes own unique title/description/OG metadata, Twitter card and
  self-canonical/OG URLs; the root owns defaults, never canonical/share images.
  The account-search metadata helper owns existing private-page exclusions;
  `noindex` is **not** authentication — never hide public pages by guessed
  patterns. With no public domain recorded, retain relative URLs and defer new
  sitemap work; share images need real absolute HTTPS page-image renditions on
  leaves, and `lastmod` needs page-specific content evidence.
- Every edit adds a newest-first `CHANGELOG.md` entry: request, files, what, why
  and preserved behavior; keep roadmap blockers explicit.
- Read affected files first, test changed rules concretely and verify UI
  interactions at desktop/phone sizes; never claim unavailable API/auth flows
  were tested. Use targeted Vitest and temporary browser scripts under
  `/tmp/browser/` — never reintroduce the retired monorepo E2E suites.

---

 **Dev-only mock fallback (SUPERSEDED for money, credits, OTP and DigiLocker by V4.0 §13 — see §0.0; this paragraph is retained only as a description of code that remediation removes step by step):** The former **DigiLocker** document-verification integration and all `/api/digilocker/*` routes, client hooks, badges, and configuration were removed by the 2026-09-15 deviation and are **restored per V4 §02/§03**: manual vault upload ships first, with the DigiLocker issuer hook ready behind it. The `document_verification` application-status enum value is retained; once the issuer hook is enabled it is an active lifecycle value again, otherwise the lifecycle stays `submitted → under_review → (shortlisted | correction_required | rejected)`, with `correction_required → under_review` on re-submission. The **Razorpay** payment gateway is **disabled** — the admissions payment *step* stays functional through the **internal mock gateway** (900ms delay, fake `MOCK_TXN` id, no money) until the V4 real-gateway step replaces it. **Governance update (user-directed 2026-12-06):** the internal mock gateway (`MOCK_TXN`) is explicitly permitted for checkout, wallet top-up and settlement flows until a live gateway cutover is requested; no other mock money path is permitted, and every mock response must keep the `MOCK_TXN` marker so production can never mistake it for a real charge. **Consultants** (guide role) top up AARVETHU Credits to buy consented qualified leads at the V4 tiers (500/1000/1500/2000 credits, after 10/month). **Students start at 0 credits and can never top up.** Guidance is a broadcast lead and is **100% free to students**: a student submits one guide-agnostic request with **no escrow hold**, the first consultant to acquire it is assigned + enrolled (**no 100-credit acquisition charge, no phone-reveal charge**), contact disclosure is governed by **student consent** (the guidance request or an explicit access grant), and completion moves **no money to the guide**; cancellation refunds nothing because nothing was held. These money rules are enforced by V4.0, not by this paragraph. Guide reviews are real DB rows and are not mocked. Student identity uses a **Mobile + OTP** dev-mock entry for the registration surface (the public *login* is email OTP — see the next paragraph): `OTP_DEV_CODE` (default `123456`) is the accepted OTP; **V4.0 §13 supersedes its production activation** — the mock is dev-only and must be off on every production path (`OTP_MOCK_ENABLED` defaults to true in dev code today; disabling it in production is part of the remediation). These are the only allowed mock surfaces and do not apply to DB, Valkey, or R2. See `docs/client-web-architecture.md` §6.1.

 **Email OTP lives in the web client + mobile (user-directed 2026-10-11, restructured 2026-10-11b):** web `/login` is student-default Google-first with a gated partner sub-view — Guide | College Partner — that keeps the **email → Continue → OTP → Verify** flow; the mobile `LoginScreen` is also Google-first (user-directed 2026-10-25, superseding the 2026-10-12 Option A email-OTP-only decision — see the Google paragraph below). The OTP **lifecycle — generate, store, mail, verify — now runs in the web client on Vercel**, not the Go server: `client/web/src/lib/otp/*` + App Router handlers `POST /api/auth/email/otp/{request,verify}` (Nodemailer over Gmail SMTP, `SMTP_SENDER` = AARVETHU; state in `platform.email_otps` via the retained `platform.fn_email_otp_store`/`fn_email_otp_consume`; `OTP_STORE_DSN`). The **Go server no longer sends email or generates/consumes OTP**; its SMTP mailer, `EmailConfig`, `/auth/otp/*` legacy mobile login, and `/auth/email/otp/{request,verify}` were removed. Go keeps only the trusted **session-mint bridge** `POST /auth/email/otp/mint`, authenticated by an HMAC-SHA256 signature over the raw body using `OTP_EMAIL_SECRET` (set in BOTH Vercel and Render): the Vercel verify handler proves email ownership, then Go auto-provisions a student (500 credits), stamps `email_verified_at`, claims landing requests, writes the `Login` audit row + `platform.sessions`, issues `aarvethu_at`/`aarvethu_rt`/`aarvethu_csrf` and returns the user (+ bearer tokens for mobile). Migration `075_auth_otp_and_attempts.sql` is **unchanged and retained**: `platform.email_otps` + `platform.login_attempts` + the `users.email_verified_at`/`mobile_verified_at` columns and the email-OTP functions are now shared with the Vercel handlers (no retirement migration; `078_google_student_identity.sql` adds the Google student link, below). `/auth/email/check` stays on Go, so the silent unregistered `guide`/`college` login-attempt feed and `platform.login_attempts` (+ `/admin/login-attempts`) are preserved. Staff (admin/support) authenticate ONLY at the unlinked, noindex **`/superadmin`** and **`/supportadmin`** portals (never the public login) and **by emailed OTP only — there is no staff password** (user-directed 2026-10-12): `OTP_ROLES`/`emailOTPRoles` extend to admin/support, the portals reuse `POST /api/auth/email/otp/{request,verify}` + the Go `/auth/email/otp/mint` bridge (never auto-provisioned; cross-portal mismatch 403), the former `POST /auth/staff/login`, `StaffLoginRequest`, `Service.StaffLogin`, `SetStaffPassword` and the console password/reset UI are deleted, and migration `077_staff_email_otp.sql` widens the `platform.email_otps` role CHECK and writes every existing staff row the unusable `!` marker. The first superadmin is still bootstrapped by a direct `platform.users` INSERT (the documented chicken-and-egg exception); every later one via the console `POST /admin/users`. A new student is auto-provisioned at email verify, then gated by **mobile verification** (Firebase Phone Auth, see the dedicated paragraph below): gated student routes return **428** until `mobile_verified_at` is set and the client routes to `web /verify-mobile` or the mobile `VerifyMobileScreen`. Unregistered guide/college login CTAs continue to `/partner` and `/guide-register`. The Go mint bridge sets the browser cookies; the same JSON response's `access_token`/`refresh_token` are stored by the mobile app, which calls the Vercel handlers directly (its transport routes `/auth/email/otp/*` and `/auth/google/mint` to `AARVETHU_WEB_URL`). Vercel env: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_SENDER`, `OTP_EMAIL_SECRET`, `OTP_STORE_DSN`, `API_INTERNAL_URL` (see `client/web/.env`, §3.14). See `docs/server-architecture.md` §5.24, `docs/client-web-architecture.md` §6.1.

 **Student login is Google GIS; Guide/College keep email OTP (user-directed 2026-10-12):** the `/login` **Student** view (the default, no visible tabs) renders Google Identity Services — the official `google.accounts.id.renderButton({text:"continue_with", theme:"outline", size:"large", shape:"pill"})` `Continue with Google` button (plus an email → Continue path that opens the Google account chooser with the typed email as `login_hint`) — instead of the AARVETHU email-code form; the **Guide** and **College Partner** sub-tabs (revealed behind a `Continue as partner →` link, same `/login` route) keep the email → Continue → OTP → Verify flow unchanged. GIS is initialized FedCM-ready (`use_fedcm_for_button:true`, `auto_select:false`, `cancel_on_tap_outside:true`; the deprecated `use_fedcm_for_prompt` is omitted) and injects `https://accounts.google.com/gsi/client` once (`client/web/src/components/google-student-auth.tsx`). Google owns the student credential only; the AARVETHU session is still minted by Go: Google ID-token JWT → Vercel `POST /api/auth/google/mint` (verifies the RS256 signature against Google JWKS `https://www.googleapis.com/oauth2/v3/certs`, then exact `aud` match against one of `NEXT_PUBLIC_GOOGLE_CLIENT_IDS` (web/Android/iOS; falls back to `NEXT_PUBLIC_GOOGLE_CLIENT_ID`), `iss ∈ {accounts.google.com, https://accounts.google.com}`, `exp`, `email_verified === true`, `sub` present, optional `nonce`) → HMAC bridge `POST /auth/google/mint` (same `OTP_EMAIL_SECRET` raw-body signature as the OTP mint) → Go `Service.MintGoogleSession`, which is **student-only** (a Google-verified email resolving to guide/college/staff is rejected 403), resolves by `platform.users.google_sub` (the stable ID-token `sub`; email is only the first-link join key) then the verified email, auto-provisions a student (unusable `!` password marker + 500 credits), links `google_sub`, stamps `email_verified_at`, claims landing requests, writes the `Login` audit row (resource `google`) + `platform.sessions`, and issues the same cookies/bearer tokens — so the **428 mobile gate is unchanged** (`/verify-mobile`). Migration `078_google_student_identity.sql` adds `platform.users.google_sub` (nullable + partial unique index, registered in `db/schema.go` and routed through the owner pool) and drops the retired `clerk_id`/`uq_users_clerk_id`; `password_hash` stays NOT NULL. Clerk is fully removed: the `clerk-student-auth.tsx` widget, the `/api/auth/clerk/mint` route, the root `client/web/src/middleware.ts`, and the `@clerk/nextjs` dependency are gone (the one new dep is `jose`, server-only, for local JWKS verification); `/api/auth/google/mint` is in the CSRF/Auth self-auth list and the credential rate-limit path list on both Vercel and Go, and the Student tab shows a "being set up" notice when the client id is absent. **Mobile now uses Google too (user-directed 2026-10-25, superseding the 2026-10-12 "Option A"):** the student `LoginScreen` renders native Google sign-in (Android Credential Manager / iOS Google Sign-In SDK) and posts the ID token to the same Vercel `/api/auth/google/mint` bridge, storing the returned bearer tokens; the 428 mobile gate (`/verify-mobile`, Firebase phone) is unchanged. The native modules live in `client/mobile/android/.../GoogleAuthModule.kt` + `client/mobile/ios/AarvethuMobile/GoogleAuth.swift` behind the `googleAuth` capability; `client/mobile/scripts/configure.js` writes `mobileConfig.googleAuth` from `AARVETHU_GOOGLE_AUTH_ENABLED` / `AARVETHU_GOOGLE_SERVER_CLIENT_ID` (web audience) / `AARVETHU_GOOGLE_ANDROID_CLIENT_ID` / `AARVETHU_GOOGLE_IOS_CLIENT_ID`. The mock transport still returns a deterministic Google credential so the dev sandbox works without GCP. Vercel env: `NEXT_PUBLIC_GOOGLE_CLIENT_IDS` (comma-separated web/Android/iOS audiences; falls back to `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, GCP Web OAuth client; no secret; add every `/login` origin to Authorized JavaScript origins). See `docs/server-architecture.md` §5.24, `docs/client-web-architecture.md` §6.1.

 **Student mobile gate uses Firebase Phone Auth (user-directed 2026-10-25):** the post-login gate (`/verify-mobile` and mobile `VerifyMobileScreen`) is unchanged in UI, but SMS delivery and OTP confirmation are owned by Firebase. The web uses the Firebase JS SDK with an invisible reCAPTCHA verifier (`client/web/src/lib/firebase.ts`); mobile uses native `@react-native-firebase/auth` (`client/mobile/src/lib/firebase.ts`, initialized from `mobileConfig.firebase` written by `scripts/configure.js`). `POST /auth/student/mobile/request {mobile}` still validates the 10-digit Indian shape; `POST /auth/student/mobile/verify` accepts EITHER the Firebase ID token (primary) OR a dev-mock `{mobile, otp}` body: when `OTP_MOCK_ENABLED=true` (default, active in ALL environments — user-directed 2026-10-29) and the OTP equals `OTP_DEV_CODE` (default `123456`), the supplied shape-valid mobile is stamped directly; otherwise Go verifies the Firebase ID token against Google's public JWKS (`securetoken@system.gserviceaccount.com`, RS256, exact `iss`/`aud`, `sign_in_provider='phone'`), normalizes the E.164 phone to 10 digits, then calls `platform.fn_stamp_mobile_verified` and re-issues the session. `FIREBASE_PROJECT_ID` is the only Go credential (no service-account key is needed for ID-token verification); empty → 503, invalid token → 401, a mobile already linked to another live account → 409. `MOBILE_OTP_MOCK`/`mobileOTPMock` remain removed; `OTP_DEV_CODE`/`OTP_MOCK_ENABLED` now drive the mobile-gate dev mock (student registration no longer requires an OTP, 2026-10-29). A 503 is the documented degradation until the project id and public web config exist. External prerequisites (not code): enable Authentication → Phone, authorize every `/login` + `/register` origin for reCAPTCHA, register the Android SHA-1/SHA-256 fingerprints, and (iOS) configure APNs. The web client mirrors the flag via `NEXT_PUBLIC_OTP_MOCK_ENABLED`/`NEXT_PUBLIC_OTP_DEV_CODE` (`lib/otp-mock.ts`; the browser cannot read server env), and the mobile app mirrors it via `AARVETHU_OTP_MOCK_ENABLED`/`AARVETHU_OTP_DEV_CODE` → `mobileConfig.otpMock` (written by `scripts/configure.js`). The mobile mock transport keeps its local `123456` prototype path; in gateway mode it now also POSTs `{mobile, otp}` when the flag is on and otherwise uses Firebase. See `docs/server-architecture.md` §5.24, `docs/DEPLOYMENT.md` §3.

 **Web student registration with real mobile OTP (user-directed 2026-10-25):** the public, bare/noindex **`/register`** page creates a student account through the single mutation path `register()` → `POST /auth/register`. The student enters name + the Google-account email they will sign in with + a 10-digit mobile + consent; `lib/firebase.ts` sends/confirms a REAL Firebase Phone Auth SMS before submit, and `RegisterInput.mobileFirebaseIdToken` carries the resulting ID token. Go verifies it with the SAME Firebase verifier/JWKS path as `/auth/student/mobile/verify`, requires the proven 10-digit number to equal the submitted mobile, skips the `OTP_DEV_CODE` check, and calls `platform.fn_stamp_mobile_verified` inside the registration transaction — so the new student's `mobile_verified_at` is set before first sign-in and `/verify-mobile` is never shown. Registration still mints NO session; success routes to `/login?email=…&tab=student&registered=1` and the student continues with Google using the same email. The mock `123456` registration path remains for the mobile app / backward compatibility, and duplicate mobile/email unique violations now map to 409 rather than 500. `/register` is in `app-shell.tsx` BARE_ROUTES, `search-policy.ts` (noindex) and `robots.ts`; a missing `NEXT_PUBLIC_FIREBASE_*` config disables the send button with a clear notice. See `docs/client-web-architecture.md` §6.1, `docs/server-architecture.md` §5.24.
 
 **Blur-validated emails + proof-only inline OTP (user-directed 2026-10-13):** every email input now validates its shape on `onBlur` with one shared rule (`client/web/src/lib/email.ts` `isEmailShape`/`emailError`, mirrored in `client/mobile/src/lib/email.ts`; error copy `Please enter a valid email`), replacing six divergent `/^[^@]+@[^@]+\.[^@]+$/` copies. Where the email is an identity/contact we act on, a reusable `EmailOtpField` (`client/web/src/components/email-otp-field.tsx` + `hooks/use-inline-email-otp.ts`) also proves mailbox ownership inline and locks the form until Verified. This is **proof-only**: the new session-less routes `POST /api/auth/email/verify/{request,confirm}` are purpose-scoped (`verify:guide-register|college-login|college-official|college-rep|landing|staff-create|partner-request|college-profile-edit`, `lib/otp/purposes.ts`) and return a short-lived signed `verificationToken` (`<exp>.<hmac>` over `email|purpose|exp`, `OTP_EMAIL_SECRET`). The login OTP routes (`/api/auth/email/otp/*`, session-minting) are unchanged. Go **enforces** the token server-side via `internal/platform/emailverify` on `/auth/register` (guide: `verify:guide-register`; college: `verify:college-login` + `verify:college-official` + `verify:college-rep` for the optional representative email), `/landing/guide-request` (`verify:landing`), `/partner-requests` (`verify:partner-request`), and the college portal (`PATCH /college/profile` + `PATCH /college/{section}`, `verify:college-profile-edit` for a changed official/representative/schema email), closing the "client said verified" hole; enforcement follows `OTP_EMAIL_SECRET` presence. Wired forms: guide-register email, partner-registration official+login+representative email, Ask-a-Guide email, the lightweight `/partner` guide/learning/career capture email, and a changed logged-in college email (basic official / representative / schema `input_type='email'`). Staff-typed addresses (admin staff-create, support college-create) are **blur-shape-only by design (Option A)** — the typist does not own the mailbox, so proof happens at that holder's first OTP login; login/staff-login are blur-validate only (student `/login` stays Google-only). **The OTP store also moved DB → Valkey** (`client/web/src/lib/otp/valkey-store.ts`, atomic Lua, native 10-minute TTL + expiry tombstone; shared rate-limit/strike counters via `lib/otp/rate-limit.ts`), selected by `OTP_STORE_BACKEND=valkey` / `OTP_VALKEY_URL` with the `platform.email_otps` adapter retained for rollback and local dev; migration `079_otp_valkey_cutover.sql` is an intentional no-op record. See `docs/server-architecture.md` §5.24, `docs/client-web-architecture.md` §6.1, `docs/DEPLOYMENT.md` §3.

 **Institutional-email policy for college/organisation identities (user-directed 2026-10-16):** free-mail providers (Gmail, Googlemail, Yahoo, Outlook, Hotmail, Live, MSN, iCloud/me/mac, Rediffmail, Zoho/Zohomail, Proton, Tutanota, Yandex, AOL, GMX, mail.com, inbox.com, yeah.net) are **blocked for college login/official email AND for the learning/career partner tracks**; the representative email and the guide track stay free-mail friendly (they name a person). One exact-domain policy, never DNS/MX, so a college on Google Workspace/Zoho Mail (`user@sasc.edu.in`) is allowed while `user@gmail.com.evil.com` is not a false match. Sources: `client/web/src/lib/college-email.ts` (+ `client/mobile/src/lib/college-email.ts`, `server/internal/platform/collegeemail`, all unit-tested). Enforced pre-send on `/login` College tab (blur + `continueEmail`/`resend`) and on `/partner` learning/career, on `EmailOtpField` via an `institutional` prop (official + login email; rep exempt) and `PartnerRegistrationForm`; at the Vercel routes (`otp/{request,verify}` and the `verify:college-official|college-login|college-profile-edit` purposes); and authoritatively in Go — `identity.Register` (unconditional 400), `MintEmailSession` (unknown free-mail college → `403 {code: INSTITUTIONAL_EMAIL_REQUIRED}`, registered free-mail college **grandfathered** so the fix is never a lockout), `admin.CreateCollegeAccount` (shared list replaces the old 6-entry map), the college portal's changed official/schema email, and `partnerreq.Capture` for learning/career. A pre-send gate that must not lock out an existing Gmail college uses the `/auth/email/check` probe **only for a college free-mail address** (`lib/otp/college-guard.ts`): registered → grandfathered, unknown → blocked, probe error → fail-open (Go mint stays authoritative). Anti-enumeration is preserved for every other address; the policy message discloses policy, not existence. No migration (policy only); see `docs/client-web-architecture.md` §6.1bi, `docs/server-architecture.md` §5.24b.

 **Standalone legal, contact and help surfaces (user-directed 2026-10-13):** `legal_doc_type` was widened by migration `081_legal_document_types.sql` with **`privacy`** (the DPDP Act 2023 §5 notice), **`fee_schedule`** and **`service_levels`**, published as current rows by `082_legal_document_publication.sql`. Each is its own public URL: **`/privacy`, `/fees`, `/support-sla`** (thin `LegalDocPage` wrappers, same layout/version/EmptyState treatment as `/terms` + `/refund-policy`). This **supersedes** the 2026-10-13 "option A" arrangement where the DPDP notice existed only as a `## Privacy Notice` section inside the Terms row at `/terms#privacy-notice`: an anchor inside another document has no URL of its own, no sitemap entry, and nothing a consent checkbox can cite. The slug-id heading + hash-scroll rendering in `legal-doc-page.tsx` is **kept** (every section of every document stays deep-linkable, e.g. `/privacy#your-rights`), and the Terms row now carries a short pointer instead of the duplicated text. Three code-owned public pages join them: **`/contact`** (operator, registered office, Support, refund mailbox, the named Grievance Officer + 2-working-day/30-day targets, the internal escalation ladder, and the Data Protection Board / National Consumer Helpline / DoCA as statutory escalation), **`/faqs`** (native `<details>` accordion, no JS/dependency), and **`/how-it-works`** (the six-step journey given an indexable URL). **`lib/company.ts` is the single source** for every printed address/phone/mailbox/escalation body, so `/contact`, the footer and the documents cannot drift; because a legal document is versioned, a change there must land in the document content as a **new version**, never an in-place edit. Go keeps one public route `GET /legal/terms?type=<doc_type>` with a `legalDocTypes` allowlist (6 entries, trim+lowercase, unknown → 400; `internal/domain/system/legal_test.go`); `CurrentVersions` is **deliberately unchanged**, so the payment consent snapshot still records only terms + refund versions and republishing a notice can never break an admission. 081's labels are in the boot guard (`requiredEnumValues`) and 082 is a tracked **data repair** in `db/data_repairs.go` (082 inserts rows and creates no object — the 2026-09-30b lesson), with a parse-safe predicate (`pg_enum` + `doc_type::text`, never enum literals, or `--verify` would abort instead of reporting pending) that requires **all three** of labels and rows — a bare `EXISTS` would report the repair applied while two of the three pages still render empty — and no false-alarm on counsel-reviewed production copy. The student `/guidelines` "Authoritative rules" card now lists **all five** documents (routes from `LEGAL_DOC_ROUTES`, versions when published) instead of Terms + Refund. Both migrations run through the owner pool; **migrations are manual** (`go run ./cmd/migrate/ --apply-pending --confirm-host=…`), per §3.10. Footer + `sitemap.ts` carry all six; the `/login` consent microline's "How we protect your data" link now points at `/privacy`. `robots.ts` unchanged (allow-by-default). See `docs/client-web-architecture.md` §6.1bf, `docs/server-architecture.md` §5.10, `docs/db-schema.md` §3.

 **Site Pages console — editable Contact + five legal docs (user-directed 2026-10-13):** the **Site Pages** group in the Super-Admin sidebar (`nav-config.ts`; six rows `site-contact/terms/privacy/refund/fees/sla`, ids exactly matching `admin-area.tsx` TABS, each mounting its own `SitePagesPanel` canvas) edits every public document. `/contact` is no longer code-only: `083_site_page_contact_type.sql` adds `doc_type='contact'` and `084_site_page_contact_publish.sql` publishes the floor row plus the structured facts under `system.app_config('company_profile')`; `lib/company.ts` is retained as the documented fallback defaults the page renders when a field or the key is absent. Go's public reads stay one route `GET /legal/terms?type=<doc_type>` (allowlist now 6) plus `GET /legal/company-profile` (both under `/api/legal/*`, public class + `PublicCache`). The write path is new (`internal/admin/sitepages.go`, all writes `requireSuperAdmin`, reads admin/support): `GET /admin/site-pages`, `GET/POST /admin/site-pages/{key}` + `/history` + `/publish`, `GET/PUT /admin/company-profile`. A publish sanitizes (`internal/platform/htmlsanitize`, x/net tokenizer allowlist) then validates (`internal/domain/system/validate.go`) then writes **one transaction** — flip `is_current` false, insert the new version, append the audit row — so a version is **never edited in place**, a duplicate `(doc_type, version)` is a 409, and Support can read but not publish. `Repository.CurrentVersions` is **unchanged** (payments snapshot still terms + refund only). Content renders through `components/rich-text.tsx` (HTML branch with slug ids, legacy `##` fallback); the zero-dependency Word-like canvas is `contentEditable` + `document.execCommand` (no TipTap/Quill), forced semantic so output matches the sanitiser allowlist; images/tables/track-changes are a named v2. 083's label is in `requiredEnumValues` and 084 is a tracked **data repair** in `db/data_repairs.go` (parse-safe: `pg_enum` + `doc_type::text`, requires the contact row **and** the `company_profile` key). `docs/client-web-architecture.md` §6.1bg, `docs/server-architecture.md` §5.10, `docs/db-schema.md` §3; migrations run through the owner pool and are manual per §3.10.

 **Strict course shape: degree + branch + shortform, platform-owned (user-directed 2026-10-16):** a course identity is **exactly** `degree + branch + shortform` and the platform owns the vocabulary — a college **picks** a definition from `catalog.course_definitions` (migration `086_course_taxonomy.sql`, owner pool, manual per §3.10) and never designs a course. Nothing else is identity: `duration`/`eligibility`/`exam`/`admission_route`/`seats_*`/fees stay **per-course operational** fields the college genuinely owns. This removes the root cause of the search-filter conflict: three divergent copies of one regex (`catalog.SearchColleges`, `platform.fn_public_search_facets` in 030, and 063's aggregates) classified college-typed `degree`/`department` free text into ug/pg/diploma/phd, so one typo ("btech ") made the filter disagree with its own count badge; guide matching had the same bug as `department ILIKE '%specialty||%'`. Consequences to preserve: `course_code` (c1/CRS-XXXXXXXX) is an **internal row key, not the shortform**, and stays untouched; `name`/`degree`/`duration` are now **derived mirrors** written from the definition while `department`/`specialization` are **deprecated** (dropped only by a later migration, gated on a grep proving no reader references them); `student_preferences.stream` is **retired** (column retained, no longer written/read) and `lib/india.ts`'s `STREAM_DEGREE_COURSE` is deleted. The **Super-Admin Course Catalog** console (`/admin/dashboard?tab=courses`, `features/admin/course-catalog-panel.tsx`, `GET/POST/PATCH/DELETE /admin/course-definitions`) is the **only** writer of the vocabulary — keep it current there, never by a migration; delete is refused with a 409 when a college offers the course, and **retire** instead. Search gained `?degree=`/`?branch=` exact filters with new `degree`/`branch` facet groups. **The count/filter parity rule this establishes:** when a filter is an `EXISTS`, its badge must be a **per-college count over the same predicate**, never a mutually-exclusive bucket assignment (an institution offering several levels belongs to several buckets). Cutover is two-step by design — **086 additive, 087 (`SET NOT NULL`) only after the client cutover**, and 087 must refuse loudly rather than half-apply. See `docs/server-architecture.md` §5.26/§5.26a, `docs/db-schema.md` §5.5a, `docs/client-web-architecture.md` §6.1bj.

 ### 3.3 Fidelity
 - **Superseded on public surfaces (§0):** the approved public editorial
   redesign is the current reference for public pages — legacy pixel-fidelity,
   Inter-only headings, all-Lumina public content, grey/white canvas and
   orange-for-every-control no longer govern there. Preserve the shipped work.
 - On any surface not yet on the editorial language, the Next.js client must
   render pixel-identical to the reference HTML.
 - Every `className` string and every `style` object from the reference must be preserved verbatim.
 - The 5 design tokens (`T = { midnight, copper, jade, sand, charcoal }`) and the 14 raw hex colors must match exactly.
 - Fonts: **Inter**, self-hosted via `next/font` (`--font-sans`), platform-wide
  (user-directed deviation 2026-09-24; supersedes the former "system-ui, no
  Inter" rule). system-ui remains the webfont fallback. See
  `docs/client-web-architecture.md` §6.1aa.
 - The token aliases map to the real names (midnight→trust, jade→growth, copper→action, sand→bg, charcoal→ink) and the role folders (`features/college|admin|support|shared`) use the real names — value-identical, zero visual change.
 
 ### 3.4 Trust rules
 - The 10 trust rules in `ARCHITECTURE.md` §12 must be enforced server-side, not just in the UI.
 - RLS policies in `db-schema.md` §11 are the enforcement mechanism.
 - The audit log is append-only for UPDATE — a row is never edited. DELETE is
   permitted only for **non-sensitive operational** rows, only after the
   configured retention window, only by the nightly 00:00 IST scheduler, and
   only through `system.fn_prune_audit_log`. **Financial, consent, credit and
   moderation records are retained permanently** and are rejected by the guard
   (V4.0 §13 supersedes the 7-day §12.8 narrowing of 2026-10-01; migration
   `096_v4_audit_log_retention.sql`).
 - On Neon (no superuser, owner role has no `BYPASSRLS`), the migrate tool toggles RLS
   `FORCE` off around each seed file so the table-owning Neon role can seed, then re-applies
   it (`cmd/migrate/rls_unforce.go`). This touches only the FORCE flag — never a policy or
   a row in the audit log.
 
 ### 3.5 Single mutation path
 - The reference uses one `update()` function for all mutations (§1.2).
 - The Go server uses the service layer as the single mutation path: handler → service (validate) → repository (persist) → derived state update.
 - The Next.js client uses TanStack Query mutations as the single mutation path: component → hook → `api()` → server.
 
 ### 3.6 Traceability
 - Every file should trace to a requirement in `ARCHITECTURE.md` or `db-schema.md`.
 - Every API endpoint should trace to a workflow in `ARCHITECTURE.md` §14.
 - Every table should trace to a data entity in `ARCHITECTURE.md` §3.
 - If you can't answer "why does this exist?", don't write it.

 ### 3.7 Role shells (user-directed deviation)
 - All five roles (student/guide/college/admin/support) render through ONE themable
   `components/role-shell.tsx` (themes in `lib/tokens.ts` `SHELL_THEMES`, config in
   `components/nav-config.ts`); `app-shell.tsx` dispatches by logged-in role +
   route. Console areas use `?tab=` deep links via `lib/use-tab-param.ts`.
 - See `docs/client-web-architecture.md` §6.1a for the full deviation record.

 ### 3.7a Landing partners (user-directed deviation, 2026-09-24)
 - The two home-page partner rails are DB-managed (`system.landing_partners`,
   migration 049) and Super-Admin controlled via `/admin/dashboard?tab=partners`;
   the public `GET /api/partners` read is public and tiles link out to each
   partner's website. See `docs/client-web-architecture.md` §6.1y.
 - **Landing hero image (user-directed 2026-10-04):** the home-page hero
   background is also DB-managed (`system.landing_assets`, migration 072, one
   slot `'hero'`) and Super-Admin controlled in the same **Landing Page** tab.
   Public `GET /api/landing/hero`; admin `POST/DELETE
   /api/admin/landing/hero/image`. WEBP only, ≤ 10 MB, **no** dimension/ratio
   gate (portrait 9:16 is valid; the hero cover-crops any ratio); `object_key
   IS NULL` → the client falls back to `/images/hero-campus.webp`. See
   `docs/server-architecture.md` §5.21.
 - **"Ask a Guide" landing capture (user-directed deviation, 2026-10-04):** an
   anonymous landing enquiry is a real unbound guidance request
   (`crm.guidance_requests.student_id IS NULL`, `student_mobile` captured,
   `fee_credits = 0`, `claimed_at` when bound) announced as an open lead with
   `source='landing_request'` and acquired through the existing marketplace. It
   holds **no escrow**; **V4.0 makes acquisition and contact disclosure free**
   (no 100-credit acquisition, no 100-credit reveal — consent governs contact).
   When the visitor registers/logs in with that mobile,
   `crm.fn_claim_landing_requests` binds it (silent, server-side; login announces
   nothing pre-OTP). Route `POST /api/landing/guide-request` (unauthenticated,
   CSRF-exempt, strict/IP rate limited, 4 KB cap, honeypot). The `Track admission`
   landing CTA was removed the same day. See `docs/server-architecture.md` §5.22,
   `docs/db-schema.md` §13, `docs/client-web-architecture.md` §6.1ap.

 ### 3.8 UI build system — Lumina, platform-wide (user-directed amendment 2026-09-19)
 - **Superseded for public surfaces (2026-10-15, §0.1):** public pages now use
   the editorial kit + `ed.*` tokens and the `.public-content` scope. Lumina
   governs authenticated consoles and non-public content; the rest of this
   section applies to those surfaces and to any page not yet on the editorial
   language.
 - **Lumina Learning is the content design language for every console page**:
   student content, college content, admin/support panels, and future console
   pages. Role shell chrome (sidebar, top bar, bottom dock, footer, role
   gradients) keeps `SHELL_THEMES`; Lumina governs content canvases, cards,
   stats, badges, forms, and states.
 - **Tokens:** `globals.css` `--lumina-*` HSL channels and
   `tailwind.config.ts`'s `lumina` namespace are the only palette for content
   surfaces. `T`/`C` inline tokens are restricted to role-brand moments
   (trust links/focus, action conversion CTAs, shell chrome). Do not introduce
   new hex values in page code.
 - **Containers:** content wraps in `LuminaPageShell`
   (`components/ui/student-page-shell.tsx`). Consoles default to
   `max-w-[1600px]` plus dock clearance; public pages pass `maxWidth="page"`
   (`max-w-7xl`) and `dock={false}`. Do not hand-roll `mx-auto px-*` containers.
 - **Cards:** outer content cards use `StudentCard` (32px, borderless,
   `--lumina-card-shadow`); inner/stat tiles use `rounded-2xl`, icon boxes
   `rounded-xl`, and pills `rounded-full`. College browse cards use
   `CollegePhotoCard` only: 270px reference width, 4:3 photo at `sm+`, 16:9
   below `sm`, approximately 340px tall, and 44px CTAs. Dense lists use
   `CollegeCardRow`. Browse grids use `.aur-college-grid`; fixed-count previews
   cap width so cards remain at most approximately 320px.
 - **Stat colors:** use `student-stats.tsx` recipes and `SUBJECT_VISUALS`.
   Status text uses `StudentBadge` tinted/solid variants. Never invent
   per-page status colors.
 - **Typography:** Inter platform-wide via `--font-sans` (§3.3). Card titles are
   `text-2xl font-semibold`, section headers `text-sm font-bold uppercase
   tracking-wide`, stat values `text-3xl font-bold`, and micro-labels
   `text-[10px]`/`text-[11px]`.
 - **States:** loading uses `StudentSkeleton` laid out like real content; empty
   uses the shared Lumina `EmptyState`; inline errors use
   `border border-red-200 bg-red-50 text-red-700` inside a card. The shell owns
   150ms color transitions and card-hover lift.
 - **Console loading + media:** new console routes provide a layout-shaped
   `loading.tsx`; authenticated reads should start in parallel with session
   restoration when a safe session heuristic exists. College media selection
   goes through the shared constraints/progress dialog—never a hidden-input
   fire-and-forget upload.
 - **Traceability:** each page must identify its shell and primitives and
   justify every non-Lumina content color. Hand-styled cards, badges, or
   skeletons in new page code are review failures.
 - **Public college profile (§6.1u):** profile composition lives in
   `components/college-profile/`, renders through `LuminaPageShell maxWidth="page"
   dock={false}`, and uses the shared Lumina card/stat/badge/state primitives.
   College media keys use stable UUID folders (`logo/`, `cover/`, `gallery/`);
   canonical profile URLs use name-only slugs with numeric collision suffixes.

 ### 3.8a Portal visual system (user-directed deviation, 2026-09-25)
 - **Superseded on public surfaces (§0.1):** public pages use the editorial
   cream canvas (`#FBF8F1`) and the `ed.*` tokens; the grey/white canvas and
   orange-for-every-control guidance below no longer govern there.
 - **One background — Option B:** every `SHELL_THEMES[theme].backdrop`,
   `.aur-shell-backdrop`, `body`, and `T.bg`/`T.sand` is the single neutral
   `#F7F9FC` (`CANVAS_BG`). Only the **sidebar** keeps the portal color. Content
   cards stay **white** (`--lumina-card` / `T.surface`) on that surface.
 - **Green-led progress:** `lib/progress-status.ts` is the single status palette —
   `positive` and `active` are both green `#10B981`, `warning` amber `#D97706`,
   `stalled` red. No dark/black bar fills; `StudentProgress` track is
   `bg-lumina-muted`. `score-gauge.tsx` `protected` and `stable` are both
   `#10B981` (the dark `#047857` protected fill is gone).
 - **Stat tiles:** `PrimaryStatTile` is a neutral white card with a green icon
   box (no canvas-primary dependency); `PASTELS`/`SUBJECT_VISUALS` are green-led.
   `.college-canvas` no longer pins `--lumina-primary`/`--lumina-info` to navy —
   content inherits Lumina green; navy lives only in `SHELL_THEMES.navy` sidebar
   chrome.
 - **Buttons:** `Btn` defaults to `trust` blue `#0052CC` for every non-conversion
   action. Orange `tone="action"` `#FF6600` is allowed **only** on three value
   CTAs: **Apply Now**, **Check Eligibility**, **Top Up Credits**.
 - **Buttons (superseded 2026-10-04, user request):** every non-destructive
   `Btn` is orange `#FF6600` across the web client — `toneMap` maps `trust`,
   `jade`, `copper`, `midnight`, `growth` and `action` all to `T.action`;
   `danger` stays red as the destructive signal. Raw solid buttons
   (`search.tsx` search + view toggles, `ChatInput`) follow. Links, focus
   rings, verified badges and nav chrome still use `T.trust`.
   **Superseded on public surfaces (§0.1):** the editorial language uses a
   single-action orange `#FF6600` — orange is not applied to every control on
   public pages.
 - **Widths (superseded 2026-10-04):** public pages `max-w-7xl` (1280px) →
   `max-w-[1536px]`; console shells `max-w-[1600px]` → `max-w-[1760px]`
   (`LuminaPageShell` + `PAGE_CONTAINER`/`SHELL_CONTAINER`).
 - **OC / Analytics score card:** `ScoreFactors` has a horizontal `preview` mode
   (first 4 factor chips + `+N more` + active-deduction count + "Read more"
   dialog showing all points); the Analytics tab lays factors full-width left and
   a shrunk square score card (`lg:w-[260px]`) right. Factors stay visible at
   every score level.
 - **Typography:** `.type-h1/.type-h2` head the guide/admin/support/student and
   college/admin tab pages (`globals.css` scale ≈ 34/26/21px).
  - See `docs/client-web-architecture.md` §6.1ac.

 ### 3.8b Corner-radius scale (user-directed clarification, 2026-09-25)
 - One corner scale for every content surface (mirrored in
   `docs/client-web-architecture.md` §6.1ad). Use only these radii:
 
   | Surface | Class | px |
   |---|---|---|
   | Page-level / floating content card | `StudentCard` → `rounded-[32px]` | 32 |
   | Dialog, section `Card`, inset tile/panel inside a card, inline error | `rounded-2xl` | 16 |
   | Icon box, `Btn`/input/segmented control, media chip | `rounded-xl` | 12 |
   | Badge, pill, progress track and fill | `rounded-full` | 9999 |
   | List-row thumbnail | `rounded-lg` | 8 |
   | Skeleton | `rounded-md` | 6 |
 
 - New console page code uses `StudentCard` for outer content cards and
   `rounded-2xl` only for inner tiles. `Card` (16px bordered) is reserved for
   dialogs and landing sections. `rounded-md`/`rounded-lg` are never outer
   content surfaces. See `docs/client-web-architecture.md` §6.1ad.

 ### 3.8c Sponsored college placements (user-directed deviation, 2026-09-25)
 - Sponsored colleges are **always labeled** "Sponsored" (action-orange) wherever
   their card renders (`CollegePhotoCard`, `CollegeCardRow`) and **may appear
   first** in Search and Recommended as paid placements. This supersedes the
   former "never ranked higher" claims in `app/about/page.tsx` and
   `docs/db-schema.md`; the truthful rule is "labeled and disclosed, may appear
   first as paid placements". Sponsorship **never affects the AARVETHU Score**.
 - Billing is server-side and single-path: the college tops up AARVETHU Credits
   on the sponsor console (`/college/dashboard?tab=sponsor`), and the first click
   by a student on that college each day bills 1 credit inside the SAME
   transaction as the existing `guide.Service.FireLead` lead event (no new client
   call). At zero balance the placement auto-pauses. Organic clicks are free and
   unlimited. The click ledger never exposes student identity to colleges.
- Backend: `internal/domain/sponsor` + migrations `056_sponsor_enums.sql` /
  `057_college_sponsorship.sql` (`catalog.college_card_clicks`,
  `catalog.fn_record_college_card_click`, `sponsor_config`).
  See `docs/server-architecture.md` §5.14 and `docs/client-web-architecture.md`
  §6.1ae.
- **Billing + applicant review (user-directed 2026-09-26):** the college console
  gains a **Billing** tab (`/college/dashboard?tab=billing`,
  `internal/domain/billing`, migration `059_college_invoices.sql`) — one invoice
  per credits top-up (`ARV-INV-YYYY-NNNNNN`, sandbox/tax-₹0, written in the same
  tx as the grant), plus the credits ledger, application-fee earnings and weekly
  payouts. The Applications/Admissions grids are 3-up ≥1280px / 4-up ≥1536px with
  a lazy `StudentDetailsDialog` (`058_college_applicant_profile.sql`,
  `GET /college/applications/{id}/student`). **No API returns a student PK to
  another tenant** — college surfaces use `student_code` (`ARV-STU-…`). See
  `docs/server-architecture.md` §5.15/§5.16 and
   `docs/client-web-architecture.md` §6.1af.

 ### 3.8d One save per college-profile card (user-directed, 2026-09-28)
 - `/college/dashboard?tab=profile` shows **exactly one `Save changes` at the
   bottom-right of every card that holds inputs** (basic, legal, representative,
   location, bank, admission, placement, startup, infrastructure, hostel,
   scholarships). One click persists everything typed in the card and then
   collapses it back to the read view. The single mechanism lives in
   `features/college/profile/section-save.tsx` (`SectionSaveContext` +
   `useSectionSaveAction` + `useSectionSaveRegistry` + `SectionSaveFooter` +
   `useSectionDraft`); a card may hold two panels (Hostel & food, Startup &
   career) and its one footer runs all registered writes in one `Promise.all`.
 - The header **Done** button is gone: while editing a card with actions the
   header shows an `Editing` badge; action-less cards (`Hero & gallery`,
   `Courses`) show `Close`; the support-role `Admin role only` bank badge is
   unchanged. `Cancel` discards drafts via unmount.
 - **Scope exclusions (recorded):** Hero & gallery (uploads already auto-persist
   through `MediaUploadDialog`), Courses (per-row entity endpoints), and
   `MediaPanel`/`SocialPanel` (only reachable from the dead `tabs/profile.tsx`).
 - **food.tsx bug fix:** the weekly menu draft is per-day, so switching the Day
   select preserves edits instead of writing Monday's text into another day.
 - **Zero server change:** no new endpoints, tables, RLS, or tokens; every save
   still rides the existing hooks → `PATCH /college/{section}`,
   `PATCH /college/profile`, `PUT /college/food-menu/{day}`,
   `PATCH /college/scholarships` (§3.5 single mutation path). See
   `docs/client-web-architecture.md` §6.1ai.
 - **Mandatory gate on the basic → bank cards (same date):** every input in
   `basic`, `legal`, `representative`, `location`, and `bank` is required while
   editing — the one `Save changes` stays disabled and each blank field shows an
   inline `Required`. The list lives in
   `features/college/profile/required-fields.ts` and is mirrored server-side
   (`requiredSectionFields`, plus a card-scoped merged-row check in
   `UpdateBasicDetails` because Basic and Location share
   `PATCH /college/profile`). The later cards keep their existing mandatory sets
   unchanged. The one-save mechanism above is unchanged.

 ### 3.8e Admin-authored Growth engine + Profile Form Builder (user-directed, 2026-09-28)
 - **Definition is data.** Four tables (migration `064_admin_config_tables.sql`)
   are the single source for the Growth tab and the college profile form:
   `system.growth_levels` (2–6 tiers), `system.growth_metrics` (free-form rows
   wired to a code `SourceRegistry`), `system.profile_sections` and
   `system.profile_fields` (type/required/min/max/source). Seeded to reproduce
   today's 4 tiers, 5 metrics and 13 completion checks exactly. Definitions are
   SELECT-open (the public profile reads them) and admin-write-only.
 - **Admission fee = the college's listed `admission_fee`.** The
   `round(tuition × 0.1)` formula is retired; the listed fee is charged and
   credited **100%** to the college (a `catalog.college_earnings` row with
   `platform_amount = 0`). Fee bounds come from `system.profile_fields`
   (defaults ₹1–₹750 application, ₹1–₹10,000 admission; the DB CHECKs remain
   the outer wall). An unset admission fee leaves the offer CTA disabled; the
   API rejects payment with a clear message. **Correction (2026-09-30):**
   `admission_fee` is `required = true` but `completion = false` in the 064
   seed (`system.profile_fields`, migration 064 line ~306), so it gates the
   profile *save* and the payment CTA only — it does **not** affect
   `completion_percent` or the public visibility gate. The earlier
   "unpriced = incomplete = hidden" claim was false and actively misdirected
   the 2026-09-30b triage; the completion score is 13 fixed checks in
   `catalog.fn_profile_completion_row` (063), none of which read
   `admission_fee`.
 - **Completion is schema-driven.** `catalog.fn_profile_completion_row` loops
   `system.profile_sections` (completion_kind `all_required`/`any_required`/
   `custom`/`none`); a `completion` flag on `profile_fields` separates the
   *save* gate (`required`) from the *completion* score, preserving seed parity.
   Changing a field's completion flag changes `completion_percent` and the
   public visibility gate; changing `required` changes the save gate.
 - **Custom fields never DDL.** Admin-created fields persist as JSONB
   `custom_fields` on the owning section table (`source='custom'`); code columns
   use `source='column'`.
 - **Code-provided data sources.** Admin metrics may only wire to
   `confirmed_admissions`, `total_leads`, `aarvethu_score`, `profile_completion`,
   `admission_conversion`, `rating`, `reviews_count`, `courses_count` — the
   honest limit of the builder ("admin composes, code computes").
 - **Endpoints:** `GET/PUT /admin/growth-levels`, `GET/PUT /admin/growth-metrics`,
   `GET/POST/PATCH/DELETE /admin/profile-schema/{sections,fields}`, public
   `GET /profile-schema`; the schema is embedded in `GET /college/portal`. The
   Trust tab keeps score rules only. `PUT /admin/trust-rules` now requires the
   four `score_bonus_config` weights to sum to 100 (they were previously
   persisted but ignored — `ComputeARV` now consumes them and returns
   `breakdown_max`).
 - **Schema-driven renderer (Phase 5, user-directed 2026-09-28):**
   `features/college/profile/schema-fields.tsx` reads the definition from
   `GET /profile-schema` and renders the **legal, representative, bank,
   admission and infrastructure** sections in edit (`SchemaFieldsPanel`) and
   read (`SchemaTiles`) modes, so admin edits to a field's label/required/type/
   bounds show without a client release. `catalog.MergeCustomFields` persists
   `source='custom'` values as JSONB; `ComputeCompletionWithSchema` derives the
   missing labels from `system.profile_sections`.
 - **Recorded gap:** sections with unmodelled array/composite state (courses,
   recruiters, hostel room types, the weekly food menu, startup/career flags,
   gallery, scholarships) and the public `components/college-profile/*` read
   tabs keep their bespoke panels; the mobile mock is untouched by design.
 - **Level benefits (migration `066_growth_level_benefits.sql`, 2026-09-30).**
   The single `system.growth_levels.unlock_text` line is replaced by a
   `benefits JSONB` array (admin-authored chips, ≤8 × ≤160 chars, no blanks/
   duplicates, validated in Go with the array-shape DB CHECK as the outer wall).
   It rides the existing `PUT /admin/growth-levels` (no new route) and reaches
   colleges via `growth.tiers[].benefits` + `growth.next.benefits`; the admin
   Growth panel edits chips and the college Growth tab renders a "Level benefits"
   card plus a next-level "Includes:" row. `unlock_text` is backfilled then
   dropped in 066 (never edit an applied migration).

 ### 3.9 Rate limiting, public reads & client IP (user-directed, 2026-09-28)
 - **Public reads never consume the strict budget.** The limiter has three
   classes — `public` (GET/HEAD `/api/colleges*`, `/api/partners`, `/api/legal/*`,
   `/api/ws`), `strict` (all other `/api`), and `internal` (`/healthz` + non-API:
   **never** limited, so a health probe can never read as unhealthy).
 - **Every 429 is logged with its class, key, method, path and reason**
   (`rate limited`), every response carries `RateLimit-Limit/-Remaining/-Reset`,
   and rejection is rolled back with `DECR`. `middleware.Logger` records the
   resolved `ip` and raw `xff`.
 - **Strict keys are identity → signed client cookie → IP (`u:`/`c:`/`ip:`).**
   The `aarvethu_cid` cookie is minted only on credential bootstrap routes
   (`login`/`register`/`otp/*`/`email/check`) and the public class, so
   login/refresh/tokenless-`/auth/me` bucket per browser and cannot collapse on
   a shared proxy node. Coarse per-IP ceilings still bound abuse
   (`RATE_LIMIT_CREDENTIAL_IP_CEILING_PER_MINUTE`, default 100/min on credential
   routes; `RATE_LIMIT_IP_CEILING_PER_MINUTE` on strict `c:`/`ip:` keys, never
   `u:`).
 - **Burst extends the limit; the ceiling is `limit + burst`** — never `max()`.
   `config.validate()` rejects a strict ceiling larger than the public one.
 - **Client IP is counted from the RIGHT of the forwarded chain**, skipping
   `TRUSTED_PROXY_HOPS` (production = 4: browser → Vercel → Cloudflare → Render
   edge → Render internal LB; dev = 1). The env var wins; when unset the default
   is environment-derived (`production` = 4, otherwise 1). A client-supplied
   prefix cannot move its bucket. A wrong hop count collapses users into one
   bucket — the limiter warns once if the resolved key is private/loopback with
   a forwarded header present, and once if the chain is shorter than the hop
   count. See `docs/DEPLOYMENT.md` §3 (429 triage) and
   `docs/server-architecture.md` §4.
 - **Landing data is ISR, not per-visitor.** `/` is a server component
   (`revalidate = 60`) that seeds the client hooks with `initialData`; do not add
   new uncached landing fetches. Identity-free public reads send `phttp.PublicCache`.

 ### 3.10 Migrations are manual; never run at deploy time (user-directed, 2026-09-30)
 - **"Run migrations locally" targets the configured `server/.env` database, not Docker (user-directed 2026-12-05).** When the user says "run/apply migrations locally" or any near-synonym ("migrate", "run the pending migrations", "apply pending migrations", "push the migrations", "run the migration scripts", "apply the migration files"), the target is the **production/configured Neon database in `server/.env`**, run from this developer machine:
   `cd server && go run ./cmd/migrate/ --apply-pending --confirm-host=<host parsed from the `server/.env` DSN>`.
   "Locally" here means **from the local terminal**, not **on the local database**. The migration scripts run through the shared `runFiles`/`needsSuperuser` routing; `--apply-pending` applies every pending migration + tracked data repair in numeric order and then re-verifies.
   **Do not** use `--local` (which force-overrides the DSNs to the local Docker `localhost:5432/aarvethu` Postgres) unless the user explicitly says "Docker", "local Postgres", "`--local`", or names the local database. Always log the resolved `target_host` and set `--confirm-host` to exactly that host; if the `server/.env` DSN and the intended deployment disagree, stop and ask rather than guessing. A one-off `--verify` / `--plan` read is fine and touches nothing.
 - **No deploy-time migration path.** `render.yaml` has **no**
   `preDeployCommand` (removed 2026-09-30) and migrations **never** run from
   server startup. Every schema change is applied manually from a developer
   machine with `go run ./cmd/migrate/ --only=NNN_….sql --confirm-host=…` (or
   `--apply-pending`); `docs/DEPLOYMENT.md` §5 is the runbook. A full
   `--migrations-only` replay is intentionally **not** used: 037 drops a table
   that 010/013/015/016 still reference, so replaying from 001 hard-fails on an
   already-migrated database (`--apply-pending` touches only missing objects).
 - **Boot check is a warning, not a gate.** `cmd/server` still calls
   `db.VerifySchema` (so drift is reported loudly with a copy-pasteable fix
   command) but on failure it logs and **continues booting** — it no longer
   `os.Exit(1)`. A deploy is therefore never blocked by schema drift; the
   accepted trade-off is that an endpoint whose columns have not shipped can 500
   until the migration is run.
  - **Server image ships ONLY the API (user-directed amendment, 2026-09-30c):**
    `server/Dockerfile` builds and copies just `/bin/server`; it does **not**
    build `/bin/migrate` or copy `migrations/`, so no Render command can run a
    migration even if one is configured in the dashboard. Migrations run from a
    developer machine with the local `cmd/migrate` tool against `server/.env`
    (or an explicit owner DSN), per the manual checklist above.
 - **One-command remediation:** `cmd/migrate --apply-pending` reads
   `db.MissingSchemaObjects` **and** `db.MissingDataRepairs`, unions the two file
   sets (`db.MergePendingMigrations`, numeric order), applies exactly the
   migrations the object→file registry and the data-repair registry resolve
   (refusing an unmapped object) through the shared
   `runFiles`/`needsSuperuser` routing, then re-verifies both. The guard's
   failure hints (`db.RemediationHint`, `db.DataRepairRemediationHint`) are
   executable: `cd server`, `--confirm-host=<host>`, per-file `--only=` in order,
   `--apply-pending`, and `--verify`.
  - **Data-repair registry (2026-09-30b fix):** `db/data_repairs.go` tracks
    data-only, idempotent repairs that create no schema object. Each entry names
    the migration file and an `Applied` SQL predicate; `MissingDataRepairs`
    returns the pending files and `--verify` now exits non-zero on one instead of
    passing green. The entries are 067
    (`067_public_college_profile_backfill.sql`) and 070
    (`070_repair_sasc_placement.sql`); each predicate is scoped to the demo rows
    those migrations write, so a real deployment with no demo data (or a genuinely
    incomplete real college) never false-alarms. Keep the registry in sync when a
    new data backfill is written; `data_repairs_test.go` enforces that every
    `File` exists under `server/migrations`.
  - **Incident (2026-09-29):** binary required 063/064, production was behind by
    number (063/064 missing); the guard failed the deploy as designed. See
    `docs/DEPLOYMENT.md` §5 and `docs/server-architecture.md` §5.17/§5.17a.
  - **Column-aware guard (2026-09-29b):** `db.requiredColumns` +
    a `pg_attribute` check close the blind spot where a column-only migration
    (`ALTER TABLE ADD COLUMN`, e.g. 062's `admission_fee`) was invisible to the
    relation/function/enum guard, so `--verify` passed while
    `GET /college/portal` 500'd with SQLSTATE 42703. 062 now also routes through
    the owner pool (`needsSuperuser`). `065_recreate_missing_indexes.sql`
    recreates the 14 indexes lost to in-place edits of already-applied files,
    and the rule is now explicit: **never edit an applied migration; append a
    new one.** See `docs/DEPLOYMENT.md` §5 and `docs/server-architecture.md`
    §5.17.
   - **Incident (2026-09-30):** the 062 column and the 14 `065` indexes were still
     absent in production and the guard (then fatal) blocked a healthy deploy.
     Both were applied manually (`applied=1 skipped=0`), the `preDeployCommand`
     was deleted, and the guard was demoted to log-only. The earlier "production
     was at 062" wording was false and is corrected in `docs/DEPLOYMENT.md` §5.
     Out of scope: the latent `configschema` tagline allowlist entry (column
     dropped in 032).
   - **Incident (2026-09-30b) — public catalog dark, no error:** the 063/064
     `completion_percent = 100` gate hid every verified college because
     production was seeded before dd26925 and `seed/seed.sql` (dev-only, starts
     with `TRUNCATE`) could never repair Neon. All gated list endpoints returned
     HTTP 200 with empty arrays; detail pages still worked; nothing logged it.
     `067_public_college_profile_backfill.sql` is the production-safe, idempotent
     data repair (now tracked by the `db/data_repairs.go` registry, so `--verify`
     exits non-zero until it is applied and `--apply-pending` schedules it
     alongside 068). To end
     the silence: `printSummary` prints `verified_colleges` vs `public_colleges`,
     `cmd/server` logs a boot warning via `db.VisibilityCounts` /
     `ShouldWarnPublicCatalog` (log-only), `cmd/server` also derives the warning's
     remediation from `db.MissingDataRepairs`, the request path logs a throttled
     WARN when a public read returns zero rows (`catalog.Service.noteEmptyPublicRead`),
     `/healthz` carries an additive `catalog:{verified,public,dark}` block
     (`db.ProbeDependencies`, memoized 60s, never degrades `status`), the Vercel
     server console warns once per ISR refresh on an empty rail
     (`lib/public-catalog.ts`), and `landing-view.tsx` no longer
     latches an empty ISR payload as `initialData`. **Rule: `seed/seed.sql` is
     dev-only — never run it against Neon; production data repairs ship as a
     numbered migration.** See `docs/DEPLOYMENT.md` §5.
   - **Dark-catalog `--verify` gate (2026-09-30c fix):** `--verify` is the
     release preflight, but it could only see schema objects and a demo-scoped
     data repair — no expression for "the public catalog returns zero colleges",
     which is how the 2026-09-30b outage survived two remediations. It now also
     calls `db.VisibilityCounts` + the pure `db.ShouldWarnPublicCatalog` and, on
     `verified > 0 && public == 0`, logs the hidden colleges
     (`db.HiddenVerifiedColleges`), prints `db.DarkCatalogRemediationHint`
     (triage SQL, `--apply-pending` runbook, cache caveat) and exits non-zero.
     `(0,0)` and a legitimately incomplete single college never trip it;
     `--verify` is manual, so a non-zero exit does not gate deploys (§3.10
     intact). `db/data_repairs.go` schedules specific repairs only — the general
     catalog invariant lives in `catalog_visibility.go` and must not move into
     the registry. `069_recompute_profile_completion.sql` (owner-pool via
     `needsSuperuser`) removes 067 §9's latent FORCE-RLS no-op with a correct
     un-force → UPDATE → re-force window, and `070_repair_sasc_placement.sql`
     (same routing, also a tracked data repair) heals SASC's placeholder
     placement row that 067 §6's insert-only guard skipped — the reason
     production was still partially dark (verified 4, public 3) after 067. See
     `docs/DEPLOYMENT.md` §5 and `docs/server-architecture.md` §5.17/§5.17a.

 ### 3.11 Incident capture & user-facing error references (user-directed, 2026-09-30)
 - **`system.incident_log` is not `system.audit_log`.** The audit log stays the
   never-UPDATEd user-action trail (trust rule §12.8), with DELETE narrowed to
   the 7-day retention prune (see §3.4); incidents are a separate,
   mutable investigation store (status `unresolved → resolved|ignored`) with
   severity, request metadata, sanitisation, retention and an admin console.
 - **One write path.** Middleware builds an `incident.Entry`; the single
   `incident.Recorder` enqueues on a bounded channel and a background writer
   batches to `system.incident_log` on its own pool connection. Capture must
   never block or crash a response: the queue drops-on-full with a counter and
   write failures are warned and swallowed. Capture happens off the request
   transaction because RLS rolls that transaction back on exactly the 4xx/5xx
   failures we record (`middleware/rls.go`).
 - **What is written.** `WARN`/`ERROR`/`CRITICAL`, panics (`Recover`) and
   deduplicated client crashes. `INFO`/`DEBUG` are never written; 4xx (except a
   sampled WARN) are counters only — 4xx bodies carry validation text and
   user-typed values, so they are PII risk and noise.
 - **Correlation + public code.** `RequestID` validates an inbound
   `X-Request-ID` (`^[A-Za-z0-9._:-]{8,64}$`) and regenerates otherwise. A 5xx
   mints a stable, fingerprint-derived public code `ERR-XXXXXXXX` in the
   `statusWriter.WriteHeader` hook, returns it as `X-Incident-Id`, and the
   client renders friendly copy plus that reference (§3.2-friendly errors). The
   server sanitises every message authoritatively (emails, mobiles, JWTs,
   bearer tokens, `?token=`, cookies, DSNs, long digit runs) and never stores
   request bodies, email, or card data.
 - **Storage is blueprint-faithful:** migration `068_incident_log.sql` creates
   the enums + a `RANGE (logged_at)`-partitioned table with 13 pre-created
   month partitions plus a DEFAULT, zstd compression guarded by a fallback,
   partial/BRIN indexes, RLS (ENABLE, deliberately not FORCE so the
   SECURITY DEFINER prune owner can DELETE), and `system.fn_prune_incidents` /
   `system.fn_split_incident_default`. Because migrations are manual (§3.10),
   `cmd/server` logs a log-only warning when the newest partition is < 30 days
   from its horizon or the DEFAULT has rows; a new month partition is an
   appended migration.
 - **Retention:** `cmd/cleanup` archives every whole partition older than
   `INCIDENT_ARCHIVE_AFTER_DAYS` (gzip JSONL to R2 `incidents/YYYY/MM/…`,
   verified by re-read, idempotent) and prunes older than
   `INCIDENT_RETENTION_DAYS` via the definer function (expired partitions are
   DROPped). Env: `LOG_LEVEL`, `INCIDENT_CAPTURE_ENABLED`,
   `INCIDENT_SAMPLE_RATE_PCT`, `INCIDENT_QUEUE_SIZE`,
   `INCIDENT_FLUSH_INTERVAL`, `INCIDENT_MAX_BATCH`,
   `INCIDENT_MAX_BODY_BYTES`, `INCIDENT_RETENTION_DAYS`,
   `INCIDENT_ARCHIVE_AFTER_DAYS` (topology lives in `render.yaml`).
 - **Client:** every `api()` call sends `X-Request-ID`; `ApiError` carries
   `incidentId`/`requestId`; a 5xx body message is replaced with friendly copy
   before it reaches the UI; `app/error.tsx` + `app/global-error.tsx`,
   `lib/incident-bridge.tsx` (window `onerror`/`unhandledrejection`) and the
   TanStack caches report once per fingerprint via `lib/incident.ts`. The admin
   console gains an **Incidents** tab (`features/admin/incidents-panel.tsx` +
   inline-SVG trend + detail dialog). `POST /api/incidents` is the one
   intentionally unauthenticated mutation: it is added to
   `IsIdentitySelfAuthPath` (CSRF/Auth exempt) and bounded by the strict/IP
   limiter, an 8KB body cap and fingerprint dedupe. Logging is one JSON object
   per line on `slog.Default` (`platform/observability`). See
   `docs/server-architecture.md` §5.19 and
   `docs/client-web-architecture.md` §6.1ag.

 ### 3.12 Mobile native boundary (user-directed, 2026-10-02)
 - **UI is 100% React Native; native owns OS capabilities only.** Native reads/writes
   OS state and returns primitives — it never decides eligibility, pricing, credits or
   trust. JS never touches secrets or OS APIs directly. The server stays the single
   source of truth; capabilities are inputs, never verdicts. See
   `docs/mobile-architecture.md` §5–§8.
 - **One in-repo module per capability, no new npm runtime dependency.** Android is
   Kotlin on OS APIs (`LocationManager`+`Geocoder`, `NotificationCompat`,
   `ConnectivityManager`, `PackageManager`); iOS is Swift on
   `CLLocationManager`+`CLGeocoder`, `UNUserNotificationCenter`, `AVFoundation`,
   `NWPathMonitor`, `DeviceCheck`. The two former ObjC security modules are now Swift,
   registered through one `RCT_EXTERN_MODULE` shim + bridging header.
 - **Logic-free facades** live in `client/mobile/src/native/*.ts`, contracts (primitive
   only; complex values cross as JSON strings) in `src/native/specs/Native*.ts`.
   `src/native/capability.ts` resolves a module only when the generated
   `mobileConfig.capabilities` flag is on and the module is linked, otherwise the
   facade returns a documented mock/no-op (Coimbatore location fixture, granted
   permission, reachable network, `0.1.0/1/false` device). `scripts/configure.js`
   writes the flag matrix (default all-on; `AARVETHU_DISABLE_CAPABILITIES=…`); the
   `src/data` + `mockTransport.ts` prototype stays untouched and deletable.
 - **Wiring:** WS `notif:*` also raises a best-effort local notification; WS reconnect
   and the gateway transport fail fast offline; Profile has native location autofill;
   college profiles open in Maps. Certificate pinning is still the only gateway-mode
   gate (`configure.js` refuses without Android `<pin-set>` + iOS `NSPinnedDomains`).
   Release signing reads `AARVETHU_RELEASE_*` env vars with a debug-key fallback; the
   App Attest entitlement needs the DeviceCheck capability (external prerequisite);
   push (FCM/APNs) is deferred. Bundle size is guarded by
   `client/mobile/scripts/bundle-budget.js` (baseline 2159 KB).

 ### 3.13 APK build-intent gate (user-directed, 2026-10-02)
 - **Never assume which APK.** When the user asks for an APK / "release" build,
   ask first whether it is for **development** or **production**. The two are
   mutually exclusive and are built differently.
 - **Development APK → `assembleDebug`, must reach Metro.** A debug APK ships the
   native shell but **no JS bundle**; it asks Metro for the JS at launch, so a
   CI-built `app-debug.apk` behaves exactly like a local one. It must be a debug
   build (`MainApplication.kt` `getUseDeveloperSupport() = BuildConfig.DEBUG`; a
   release APK ignores Metro) and cleartext to Metro must be allowed.
   `android/app/src/debug/res/xml/network_security_config.xml` is the debug-only
   override (`cleartextTrafficPermitted="true"`); the debug source set wins for
   debug builds, so the `src/main` deny-all/pin config is untouched. The
   `android-debug` job (`assembleDebug` → `aarvethu-student-debug-apk`) is
   present (restored 2026-10-30). No keystore is committed: CI decodes
   `android/app/debug.keystore` from the `AARVETHU_DEBUG_KEYSTORE_BASE64`
   repository Secret before any Android build (the debug key also backs the
   release fallback). Local loop: install the CI-produced APK, run
   `npm run start` (its `prestart` → `scripts/configure.js` writes the Metro-bundled
   config), then `adb reverse tcp:8081 tcp:8081` (USB) or set the debug server host
   (Wi-Fi). Edit-and-save rides Fast Refresh. **Native changes** (Kotlin modules,
   manifest, gradle deps, `src/native/specs/`) invalidate the installed APK and
   require a new CI build + reinstall; JS/TS/TSX changes never do.
 - **Production APK → `assembleRelease`, no Metro, no cleartext.** A release build
   ignores Metro entirely and embeds the JS bundle from `configure.js`; it keeps the
   `src/main` deny-all/pin network config and R8/per-ABI splits. The `android` CI
   job produces the release **APK** (`assembleRelease` → artifact
   `aarvethu-student-release-apk`) and **AAB** (`bundleRelease` → artifact
   `aarvethu-student-release-aab`). Never add the debug cleartext override to a
   production build.
 - **CI-only builds (user-directed, 2026-10-30).** Every APK/AAB is built and
   released by GitHub Actions (`.github/workflows/mobile-ci.yml`); producing a
   build by running `./gradlew` locally is prohibited. The workflow runs `static`
   + `android` (release APK + AAB) + `android-debug` (debug APK), triggers on
   push/PR under `client/mobile/**` and on manual `workflow_dispatch`, and has no
   iOS job. Both Android jobs require the `AARVETHU_DEBUG_KEYSTORE_BASE64` Secret
   and read the Google client ids from repository Variables.

 ### 3.14 Env files are asked for, never assumed (user-directed, 2026-10-12)
 - **One env file per app.** The web client uses the single gitignored
   `client/web/.env`; the API uses `server/.env`. Do **not** create
   `.env.local`, `.env.example`, `.env.production`, `.env.development`, or any
   other env file on your own initiative — consolidate the vars into the
   existing file instead. `client/web/.env.example` and `client/web/.env.local`
   were removed in favour of this single file.
 - **Ask first with a strict Yes/No prompt.** Before creating ANY new env file,
   ask the user with the `question` tool whose options are exactly **Yes** and
   **No**. Create the new file ONLY when the user selects **Yes**; on **No**,
   keep the vars in the existing env file (or stop). Never create it silently.
 - **The question must state (1) the purpose of the new file and (2) why the
   vars cannot be stored in the existing env file.** If there is no concrete
   reason (e.g. a separate secret scope, or a tool that refuses the existing
   path), the answer is to use the existing file — never a new one.
 - **Never commit env files.** `.env` and `.env*.local` stay gitignored; real
   secrets belong in the Vercel/Render dashboards, not the repo.

 ### 3.15 CI boundaries, end-to-end type safety, scope and the test-before-fix loop (user-directed 2026-12-06)
 - **The `Makefile` is the only way a command reaches CI.** Never create,
   modify or delete a file in `.github/workflows/`, and never add an ad-hoc CI
   script or a helper `.sh` file. `verify.yml` is a minimal wrapper that
   installs the toolchain and runs `make deps` + `make verify` (§7); a new check
   is added to the `Makefile` and reached through `make verify`, never to one
   only and never to a workflow step. `migrations.yml` and `mobile-ci.yml` are
   read-only to an agent: they own the migration preflight and the only native
   build path (§3.10, §3.13). Changing `.github/workflows/` needs an explicit
   user request.
 - **Type safety is end-to-end.** A backend model, DTO or API payload change
   updates the consuming client types in the same commit — the web client's
   `client/web/src/lib/api-client.ts` and hooks, the mobile app's
   `client/mobile/src/lib/*` (+ `src/data/*.fixtures.ts`) — and never leaves a
   caller reading a field the server no longer sends.
 - **Never change an API response shape or a DB column type** without updating
   every consumer in the same change: the Go DTO and handler, both clients, and
   any SQL that selects the column. A schema change is a forward migration,
   never an edit to an applied file (§3.10); the TypeScript `*_` payload types
   mirror the JSON, so a renamed field is a client change, not a server-only one.
 - **Generated files are never hand-edited.** Regenerate them instead:
   `client/mobile/src/lib/config.ts` and `activeTransport.ts` come from
   `scripts/configure.js`, and `client/updatedwebui/src/routeTree.gen.ts` from
   its Vite build. `make gen-types` is the drift gate for generated API types;
   no generator is wired in this repo yet, so the target only says so and is
   **never quoted as evidence that types are in sync**.
 - **Scope discipline.** A targeted bug fix or feature touches only the files it
   needs: no refactors, renames, reformatting, dependency changes or deletions
   of unrelated code in the same change, and no "while I am here" cleanup. An
   unrelated improvement is a separate request and a separate branch.
 - **Test-before-fix: two commits on `ai/<task-name>`.** (1) Commit a failing
   reproduction test first, push it, and confirm the `Verify` run is red **on
   that test** — a red run for another reason proves nothing. (2) Commit the
   minimal fix and confirm every check in `verify.yml` is green. Open the PR
   after the first run (draft is fine) and merge only when the user asked and
   the run is green (§7). `feat/*` and `fix/*` stay valid branch names for a
   change that is not this loop; `main` is never pushed by an agent.

 ### 4. Verification
 - **Run the gate:** `make verify` from the repo root is the one command that
   means "done" — it runs `gen-types` → `test-backend` → `test-frontend`, i.e.
   the generated-artifact check, the migration-prefix check, and every check
   listed below. `make verify-all` is the same chain under its older name.
   `make verify-probe` says whether this harness can run it at all (TERMINAL) or
   must push and read the `Verify` run (REMOTE), §7.
 - **Server (`make test-backend`):** `go build ./...`, `go vet ./...`,
   `go test ./...`.
 - **Client (`make test-frontend`):** `npx tsc --noEmit`, `npm run lint`,
   `npm run build` for `client/web`; `tsc`, `eslint`, `jest` and the release
   bundle budget for `client/mobile`.
 - **Web UI changes:** read the affected files first, test the changed rule
   concretely with targeted Vitest, and verify interactions at desktop/phone
   sizes with temporary browser scripts under `/tmp/browser/`. Never claim an
   unavailable API/auth flow was tested.
 - **Browser suite:** the retired monorepo E2E specs stay retired. The one
   automated browser suite is the Playwright project in `e2e/` (verification
   constitution §9.5), scoped to public journeys and run with
   `make verify-e2e` against a throwaway database — never against a shared or
   production stack. Ad-hoc UI checks still use temporary scripts under
   `/tmp/browser/`. Never claim an unavailable API/auth flow was tested.
 - **Restart after source/schema changes:** the Go API does not hot-reload, so a
   running dev stack keeps executing pre-fix code until restarted. Restart the API
   (and run migrations) before validating server changes.

 ---

 ### 5. Client folder structure (role-aligned, user-directed)
 - `client/web/src/features/<role>/` holds each role's console + hooks. College code
   is `features/college` (NOT hidden in `catalog`); `catalog` keeps only public
   student-facing hooks.
 - `client/web/src/features/shared/` holds panels shared across roles
   (`shared-panels.tsx` — Tickets/Reviews, consumed by admin + support).
 - A role module imports only its own folder + `lib/` + `components/ui/` +
   exported hooks of other features — never cross-feature internals (§6.4).
 - `client/updatedwebui/` is the **editorial reference prototype** (TanStack
   Start + Vite) whose public design was ported into `client/web`. Its
   `src/views/**` + `src/routes/**` layout, `@/compat/next-*` shims and
   `legacy-next-server/` archived handlers are **prototype-only** — never
   imported by, or copied verbatim into, the shipped client (§0, §0.1). The
   prototype stays connected to Lovable: never rewrite its pushed history.

 ### 6. Graphify knowledge graph (pre-built in CI; read it first)
 - **Mandatory — read the graph before any raw scan.** Every agent working in
   this repo opens `graphify-out/GRAPH_REPORT.md` and
   `graphify-out/wiki/index.md` **first**, before any directory listing, any
   `search_files` sweep or any full-file read. Then traverse the relevant
   community Markdown files under `graphify-out/wiki/` to trace dependencies,
   architecture and key functions, and only then open the specific source files
   the graph points to (`file:line`). The graph is a cache, not the source of
   truth — the source wins on any conflict.
 - **No shell, no CLI.** A shell-less agent cannot run `graphify` commands, so it
   relies strictly on the pre-built files in `graphify-out/`.
   `.github/workflows/graphify.yml` rebuilds them on every push to `main`
   (`graphify extract . --code-only` → `graphify cluster-only .` →
   `graphify . --wiki`) and pushes `graphify-out/` back to `main` with
   `[skip ci]`; it is AST-only, key-free, and force-adds the gitignored folder.
   `graphify-out/` stays gitignored locally, so a fresh clone has no graph until
   that workflow has run on `main`.
 - **Build and ignore policy.** `graphify . --code-only` builds the graph
   from local tree-sitter ASTs at zero LLM cost; `.graphifyignore` excludes
   dependencies, build output, media, machine-local agent state and the
   reference-only `client/updatedwebui/` prototype. A change to that ignore
   policy or the shipped code scope must be a deliberate edit, not a silent
   rebuild.
 - **Route structural questions through the `explore` subagent.** Both the
   OpenCode (`.opencode/agents/explore.md`) and mlai (`.mlai/agents/explore.md`)
   subagents own Graphify access: they query the graph, verify `file:line`
   results with Read, and return a short report. The main agent must not paste
   `graphify-out/graph.json`, `GRAPH_REPORT.md` or `.graphify_*` sidecars into
   its own context; a broad or god-node query is budgeted by `.graphifyrc`
   (`query_budget=1500`, `query_depth=2`) and must stay at or below those caps.
 - **Prefer terse queries over broad traversal.** Use `graphify def`,
   `callers`, `callees`, `chain`, `importers`, `tests`, `outline` or `affected`
   first. Use `graphify query "<question>" --budget 1500 --depth 2` only for
   "how does this feature span files" questions.
 - **Verify and supplement.** AST extraction misses dynamic dispatch,
   reflection, dependency injection, string events and route strings; the
   explorer must Grep those. Cross-language edges (web `fetch('/api/...')` to
   Go routes, mobile gateway paths, SQL reached only through strings) are
   never assumed from the graph alone.
 - **Refresh after refactors.** Renames, file splits, new callers or deleted
   code make the snapshot stale. Re-run `graphify . --code-only` (or
   `graphify update . --force` when code was deleted) after a major refactor,
   or keep the optional git post-commit hook installed
   (`graphify hook install`, local only, never committed) so code changes
   refresh the graph without a full LLM pass.
 - **Per-machine setup.** `graphify install --platform opencode` adds the
   OpenCode skill and the first-command reminder plugin; `graphify hook
   install` adds the local refresh hooks. Neither is committed. A local graph
   before the CI workflow has run needs `graphify . --code-only`; after that,
   `graphify-out/` is read from `main` as CI publishes it.


 ### 7. CI/CD gate and shell-less agent operation (user-directed, 2026-12-06)
 - **Check for a shell before every shell command.** Run `make verify-probe`
   first; no shell (or no probe possible) means **use CI** — push the branch
   and read the workflow run (§7 top rule). Never report a command you could
   not run as passing, and never fake a local result.
 - **One gate: `make verify`** (root `Makefile`) = `gen-types` →
   `test-backend` (`verify-migrations` → `verify-go`) → `test-frontend`
   (`verify-web` → `verify-mobile`), i.e. §4's list plus the generated-artifact
   and migration-prefix rules. `make verify-all` is the same chain under its
   older name. `.github/workflows/verify.yml` is the same gate in CI (one
   `verify` job: `make deps` → `make verify`), so a green run there and a local
   pass are the same evidence. Never let the two drift: a new check is added to
   the `Makefile` and reached through `make verify`, never to a workflow step
   only (§3.15).
 - **Probe the runner before claiming "done": `make verify-probe`.** It prints
   `TERMINAL` when `go`/`node`/`npx` are here — then run `make verify`. It
   prints `REMOTE` in a shell-less harness (a phone/web chat, an agent with no
   shell): push the branch and read the `Verify` run instead. Never delegate a
   check this shell can run to CI, and never report a skipped or unavailable
   check as green.
 - **Agents branch as `ai/<task-name>`** (also `feat/*` or `fix/*`). Never push
   `main`, never force-push, never approve or merge your own PR. `Verify`
   triggers on a push to `ai/**`, `feat/**`, `fix/**` and `main` (and on
   `workflow_dispatch`, so no empty commit is needed to start it), so the first
   push is already gated. Open the PR after that first run (draft is fine) and
   merge only when the user asked **and** the `verify` job is green. `main` is
   the only permanent branch; creating or deleting any other branch needs an
   explicit request.
 - **Report format:** `verified in CI: Verify green — run <run-id/link>`. A
   cancelled, skipped, queued or still-running job is never "green"; a red job is
   reported with the failing step, not summarized away.
 - **Workflows (`.github/workflows/`):**

   | File | Trigger | Concurrency | What it does |
   |---|---|---|---|
   | `verify.yml` | `pull_request`, `push` branches `['ai/**', 'feat/**', 'fix/**', main]`, `workflow_dispatch` | `${{ github.workflow }}-${{ github.ref }}`, cancel **true** | The gate, as one `verify` job: `setup-go` (`server/go.mod` + `server/go.sum` cache) → `setup-node` 20 (npm cache for both lockfiles) → `make deps` → `make verify` = `gen-types` → `test-backend` (migration prefixes → `go build` → `go vet` → `go test`) → `test-frontend` (`next build` → `tsc --noEmit` → `lint`, because the build writes the gitignored `next-env.d.ts` that declares asset imports; then mobile `tsc` → `eslint` → `jest` → release JS bundle budget) |
   | `migrations.yml` | `push` `main` and `pull_request` on paths `server/migrations/**` + self; `workflow_dispatch` (`mode` plan/verify, `confirm_host`) | `migrations-${{ github.ref }}`, cancel **false** | Append-only + unique-prefix check on a push/PR; read-only `--plan`/`--verify` preflight on dispatch. **It never applies a migration** (§3.10) |
   | `mobile-ci.yml` | `push`/`pull_request` paths `client/mobile/**` + self; `workflow_dispatch` (`target` all/debug/release) | `mobile-ci-${{ github.ref }}`, cancel **false** | The native builds only: `android` release APK + AAB, `android-debug` debug APK |
   | `graphify.yml` | `push` `main` (paths-ignore `graphify-out/**`), `workflow_dispatch` | `graphify-${{ github.ref }}`, cancel **false** | Rebuilds the pre-built graph an agent reads first (§6): `checkout` `fetch-depth: 0` → `setup-python` 3.11 → `pip install graphifyy` → `graphify extract . --code-only` → `graphify cluster-only .` → `graphify . --wiki` → force-add `graphify-out/` and push it to `main` with `[skip ci]`. Needs no secret (`contents: write` built-in token) |
 - **Migrations never reach a database from CI.** `migrations.yml` only checks
   the files and runs the read-only preflight; the apply stays the manual
   developer-machine step of §3.10
   (`cd server && go run ./cmd/migrate/ --apply-pending --confirm-host=<host>`).
   Never add `--apply-pending`, `--reset` or `--migrations-only` to a workflow,
   and never re-add a Render `preDeployCommand`: a CI apply would break the
   "one manual, confirmed target" rule and the "append-only, applied files are
   never edited" rule in the same stroke.
 - **Native builds stay CI-only** (§3.13): `./gradlew` locally is prohibited.
   The gate's `mobile` job is TypeScript/eslint/jest only — no Xcode, no Android
   SDK — so a native change is proven by the `mobile-ci.yml` build, and an iOS
   change has no CI job on purpose (`codemagic.yaml`-style external Apple
   tooling would be needed; do not invent Apple credentials in a workflow).
 - **Secrets and variables (repository settings, never the repo — §3.14):**

   | Name | Kind | Used by | Notes |
   |---|---|---|---|
   | `AARVETHU_DEBUG_KEYSTORE_BASE64` | Secret | `mobile-ci.yml` | Base64 of `android/app/debug.keystore`; both Android jobs fail with `::error::` when it is unset. The release fallback also signs with it |
   | `DB_DSN` | Secret | `migrations.yml` (dispatch only) | Read-capable DSN for the read-only `--plan`/`--verify` preflight; the run refuses to start without it |
   | `DB_MAINT_DSN` | Secret | `migrations.yml` (dispatch only) | Optional owner DSN for the same preflight |
   | `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID` | Variable | `mobile-ci.yml`, `verify.yml` | Public Web-app identifiers, not secrets; unset means a build without the Firebase mobile gate |
   | `AARVETHU_GOOGLE_AUTH_ENABLED`, `AARVETHU_GOOGLE_SERVER_CLIENT_ID`, `AARVETHU_GOOGLE_ANDROID_CLIENT_ID`, `AARVETHU_GOOGLE_IOS_CLIENT_ID` | Variable | `mobile-ci.yml`, `verify.yml` | Public OAuth client ids; the real flow needs `AARVETHU_GOOGLE_AUTH_ENABLED=true` |
   | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` | Variable | `verify.yml` | Public build inputs for `client/web`; they default to the local dev hosts |
 - **Configuration travels as `env:` in a workflow, never as a committed
   `.env`** — no workflow writes, decodes or restores an env file (§3.14). The
   gate needs no secret of its own: Postgres/Valkey containers are not used
   because `go test` needs no database, and the public web payloads fall back to
   null when the API host is unreachable.
 - **The gate must stay runnable in a fresh clone:** `client/web` and
   `client/mobile` install from their committed lockfiles, and
   `client/mobile/scripts/configure.js` writes the generated config from the
   workflow `env:`. A check that needs a keystore, a phone, an emulator or a
   live database belongs in a build workflow or stays manual.
 - **`client/updatedwebui` is not in the gate.** It is the reference-only
   prototype (§0) with its own bun lockfile and no shipped runtime; a change
   there is verified with its own `bun run lint` / `bun run test`, and it is
   never wired into `verify.yml` or the `Makefile` without a user request.



---

 ### 8. Mandatory Engineering Change Protocol (user-directed, 2026-12-06)
 - **Applies to every change** — a feature, user flow, business action, API
   change, database/schema change, permission change or UI behaviour change. A
   change with no approved plan (Phase 2) is never implemented.
 - **Six phases, in order, never skipped:**
   Investigation → Change plan (no code) → Controlled implementation (after
   approval) → Validation → Knowledge synchronization → Release readiness.

 #### Phase 1 — Investigation (read only, no edits)
 1. **Read the relevant project documentation:** `docs/README.md`,
    `docs/USER_FLOWS.md` (role journeys), `docs/SYSTEM_FLOWS.md` (operation
    traces), `docs/API_CONTRACTS.md`, `docs/AUTH_AND_AUTHORIZATION.md`,
    `docs/RISKS.md`, `docs/decisions/` (ADRs),
    `docs/client-web-architecture.md`, `docs/server-architecture.md`,
    `docs/db-schema.md`, `docs/DEPLOYMENT.md`, `docs/TREE.md`,
    `AARVETHU_USER_FLOW_GUIDE.md` and the V4 guide
    (`aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md`). V4.0 wins
    over a V1.10 deviation (§0.0).
 2. **Explore the existing implementation:** the Go domain package
    (`server/internal/domain/<domain>/{handler,service,repository}.go`), its
    migrations in `server/migrations/`, the web feature folder
    (`client/web/src/features/<role>/`) and the mobile screens
    (`client/mobile/src/features/student/`). `client/updatedwebui` is the
    reference prototype only (§0) — never a shipped runtime.
 3. **Query the Graphify knowledge graph through the `explore` subagent**
    (§6). `def`, `callers`, `callees`, `importers`, `chain`, `outline`,
    `tests` or `affected` first; `graphify query … --budget 1500 --depth 2`
    only for "how does this span files". Verify every `file:line` with Read.
    Route strings, SQL strings, reflection and dynamic dispatch are not in
    the graph — Grep those (§6).
 4. **Identify what the change touches:** frontend components and hooks,
    backend services, handlers and DTOs, API routes, database tables,
    relationships, constraints, functions and RLS policies
    (`server/migrations/`), and the cross-feature dependants of each.
 5. **Identify the existing user journeys that depend on it** for every role
    (student, guide, college partner, support, admin) and say which of them
    it breaks or changes.
 6. **Identify breaking changes and backward compatibility:** a changed DTO
    shape, column type, enum value, route, error code or permission is a
    change in all three clients in the same commit (§3.15).
 - **Output:** a short findings list of `file:line` facts. No file is edited
   in this phase.

 #### Phase 2 — Change planning (no code; approval required)
 - Produce an implementation specification covering **every** item:
 1. Requirement and expected behaviour.
 2. Existing functionality affected.
 3. Proposed frontend modifications (files, components, hooks).
 4. Proposed backend modifications (handler, service, repository, DTO).
 5. Database schema and migration requirements: a new forward migration
    with the next free numbered prefix, a `db/data_repairs.go` entry if a
    row repair is needed, and no edit to an applied file (§3.10).
 6. Authentication and authorization requirements: JWT role, `RequireRole`
    gate, RLS policy, ownership, and which layer enforces each (§3.6, §3.7).
 7. API contract changes, including the consumer types updated with it
    (§3.15).
 8. Error and edge-case handling (status codes, empty/unknown states).
 9. Regression tests required.
 10. Documentation updates (which `docs/` file and which paragraph).
 11. Deployment and rollback considerations (migrations are manual and
     never run at deploy time, §3.10).
 - **Do not implement until the user approves the plan.** Present the plan
   and wait.
 - Report the phase itself honestly: Phase 4 names only the checks that
   actually ran, and Phase 5 names only the docs and graph work that was
   actually completed. Never claim a check, a doc update or a graph refresh
   that was not done.

 #### Phase 3 — Controlled implementation (approved scope only)
 1. **Implement only the approved scope** — no extra files, no extra behaviour.
 2. **Preserve existing business logic** unless explicitly authorized to change it.
 3. **Version-controlled migrations only:** a new forward file in
    `server/migrations/` (append-only, never an edit to an applied file,
    §3.10). A shell-less agent never runs `--apply-pending` (§3.10, §7).
 4. **Maintain backward compatibility** where the plan requires it.
 5. **Never bypass or weaken a security policy** (RLS, role gate, ownership,
    CSRF, rate limit) to resolve an error — fix the cause, not the guard.
 6. **No unrelated refactoring** (§3.15 scope discipline); a "while I am
    here" cleanup is a separate request and a separate branch.
 7. Branch as `ai/<task-name>`; commit, push and open a PR only as §7
    allows; keep the client types in the same commit (§3.15).
 8. Add a newest-first `CHANGELOG.md` entry (§0.2) recording request,
   files, what, why and the preserved behaviour.

 #### Phase 4 — Validation (run what this harness can run; report honestly)
 1. **Probe the runner first:** `make verify-probe` (§7). `TERMINAL` → run
    `make verify`; `REMOTE` → push the branch and read the `Verify` run.
 2. **Unit tests:** `make test-backend` (`go build`, `go vet`,
    `go test`); mobile jest and tsc/eslint through `make test-frontend`.
    The `client/web/src/**/*.test.ts` files have **no runner wired** into
    the gate — never report them as run.
 3. **Integration and API tests:** `server/internal/e2e` (build tag `e2e`,
    `internal/e2e/commercial_model_e2e_test.go`), exercised by
    `model-e2e.yml` against real Postgres + Valkey.
 4. **Verify role-based permissions at all three levels:** the frontend route
    gate, the Go `RequireRole` handler, and the RLS policy. `cmd/rls_test`
    is manual and not in the gate — say "unverified" when it did not run.
 5. **Run the affected end-to-end user journeys.** The Playwright specs are
    retired (§4) — a journey is a manual walkthrough against the seeded local
    dev stack, or the HTTP suite in `model-e2e.yml`.
 6. **Validate database migrations:** `cd server && go run ./cmd/migrate/
    --plan` or `--verify`. The apply is the manual, confirmed developer
    step of §3.10.
 7. **Check existing functionality for regressions.**
 8. **Report every failed, skipped and successful check honestly** in the §7
    format; a skipped, cancelled or unavailable check is never green.

 #### Phase 5 — Knowledge synchronization (only what was actually done)
 - Update all affected, in the same change — the knowledge base is
   `docs/USER_FLOWS.md` (role journey rows and their status label),
   `docs/SYSTEM_FLOWS.md`, `docs/API_CONTRACTS.md`,
   `docs/AUTH_AND_AUTHORIZATION.md`, `docs/RISKS.md` and
   `docs/decisions/` (a new ADR supersedes, never edits an old one):
  - **User flow documentation:** `AARVETHU_USER_FLOW_GUIDE.md` and the V4
    flow guide when a journey changed.
  - **System flow documentation:** `docs/server-architecture.md`.
  - **Database documentation:** `docs/db-schema.md` (tables, columns,
    policies, functions).
  - **API contracts:** the same commit as the DTO and the client types
    (§3.15).
  - **Role and permission documentation:** `AGENTS.md` §3.6/§3.7 paragraphs
    and the role-shell/role notes.
  - **Architecture Decision Records:** the §0.0 dated-deviation style — a
    date, what superseded what.
  - **Regression tests:** added in the same change.
  - **Graphify knowledge graph:** `.github/workflows/graphify.yml`
    rebuilds and commits `graphify-out/` on the push to `main` (§6); that
    committed graph is what the next agent reads first. A shell-less agent
    never runs `graphify update .`, so state that the CI refresh has not run
    yet rather than claiming it did.
 - **Never claim documentation or graph synchronization succeeded unless it
   was actually completed.**

 #### Phase 6 — Release readiness
 - **Never declare a change production-ready when:** a critical test fails,
   authorization is unverified, a database migration is unsafe, required
   documentation is outdated, or a known critical regression remains open.
 - **Final change report:** what changed, what was tested (and what failed,
   was skipped or was unavailable), what remains unverified, and any
   deployment risk.

---

### 9. Verification constitution (user-directed, 2026-12-14)

These six rules are non-negotiable on every task. A change that breaks one is
**not done**, however green the rest of the suite is.

 1. **Zero mocks at persistence and media seams.** `platform/db`,
    `internal/domain/*` repositories, `middleware.RLS`, and
    `internal/integration/{payment,r2}` are never exercised through fake pools,
    in-memory maps, `fakePhotos`-style slices or fabricated SQL rows. Their
    integration tests live in `server/internal/integration/**` behind
    `//go:build integration`, build the **real router** (`internal/router`)
    against a real PostgreSQL with **every** `server/migrations/*.sql` applied,
    and use a real Valkey wherever the route under test does (CSRF, rate limit,
    realtime). A repository test that returns canned rows is a review failure,
    not a test.
 2. **Four mandatory scenarios per mutation endpoint.** Every mutation test
    covers all four: (a) first-time clean happy path (`200`/`201`); (b)
    concurrent double-submit — two identical requests in flight at the same
    time, exactly one winner, never a `500`; (c) retry after a failed attempt
    **and** the byte-identical re-submission (same SHA-256 / `r2_key` /
    unique-key payload) after each lifecycle state, which must return the
    documented conflict instead of a second row; (d) stale client replay (an
    expired token, a consumed claim, a draft resent from
    `localStorage`/`AsyncStorage`) — the server refuses it with the documented
    status and the client parses that envelope. A missing scenario is named as
    open work, never silently skipped.
 3. **Contract parity is generated, not asserted.** Every error response goes
    through `phttp.Error` / `phttp.Fail` in
    `server/internal/platform/http/response.go` and carries the stable envelope
    `{"error": <message>, "code": <STABLE_CODE>, "message": <message>}`.
    `server/cmd/contractgen` derives `shared/contracts/gateway-contracts.ts`
    from those Go declarations; `client/web/src/lib/api-client.ts` imports it,
    so `tsc --noEmit` fails when a Go code outruns the generated union, and
    `make contracts-check` fails when the committed file is stale. A response
    shape change without the regenerated contract in the same change is not
    done (§3.15).
 4. **Forensic trace before fix.** A bug fix starts with the read-only
    four-layer trace in `.opencode/skill/forensic-audit/SKILL.md` — client
    state/`localStorage` draft (`file:line`) → route middleware + `phttp.Decode`
    → repository SQL/`ON CONFLICT` → migration constraints — and the cited
    `file:line` are written down before a line of production code changes.
 5. **Proof of execution, in the same turn.** `make verify` is the local gate
    (§7); `make contracts-check` and `make verify-integration` are its
    DB-backed companions, and `make verify-e2e` is the Playwright journey suite
    in `e2e/` (public journeys only — Google sign-in, SMS OTP and paid
    gateways are **never** automated with real accounts or secrets; they stay
    "not verified" and are named as such). A check that could not run here is
    reported as **not run**, never as green, and never as "passed in CI" unless
    a real run link is in hand (§7).
 6. **Scope of "zero mocks".** This constitution governs **test seams**. The
    documented V4 dev-only surfaces — the internal `MOCK_TXN` payment gateway
    and `OTP_DEV_CODE`/`OTP_MOCK_ENABLED` — stay until the V4 cutover lands
    (§0.0) and are never treated as a licence to mock a repository, a
    migration, or a media upload in a test. `seed/seed.sql` stays dev-only and
    is never run against a shared database (§3.10).

# Client Architecture

## §1 Scope
This document describes the Next.js (App Router) client for AARVETHU. It is the
reference for how the client is organized (tree, §2/§6), how role shells and
route/role dispatch work (§6.1a), and the trust/fidelity rules that govern it
(§3, §6.3). Every file traces to a requirement here or in `ARCHITECTURE.md` /
`db-schema.md` (AGENTS.md §3.6).

## §2 File tree (current, role-aligned)

 ```
 client/web/src/
├── app/                          # Thin pages only: RoleGate → area
│   ├── layout.tsx                # Renders <AppShell> around every route
│   ├── page.tsx                  # Landing
│   ├── login/                    # Bare login (no shell chrome)
│   ├── dashboard|search|compare|applications|apply|profile|saved-colleges|
│   │   cutoff-predictor|guidelines/   # Student-domain pages
│   ├── colleges/[id]/            # Public college profile (student view)
│   ├── college/dashboard|onboarding/  # College partner portal
│   ├── admin/dashboard/          # Super Admin console
│   ├── support/dashboard/        # Support / Admin console
│   └── about|partner|terms|refund-policy/  # Public marketing routes
├── components/
│   ├── app-shell.tsx             # Route+role dispatch → RoleShell / TopBar
│   ├── role-shell.tsx            # ONE themable sidebar+card shell (all roles)
│   ├── nav-config.ts             # Per-role shell configs (theme, nav, homePath)
│   ├── top-bar.tsx               # Public fixed transparent pill TopBar
│   ├── mobile-nav.tsx            # Public-route hamburger drawer
│   ├── notification-bell.tsx     # Bell pill/dropdown — shell + TopBar (accent)
│   ├── need-login.tsx            # RoleGate + login-capture/denial card
│   ├── ui/full-screen-loader.tsx # Shared headerless session loader animation
│   ├── site-footer.tsx           # Public-route footer
│   ├── auth-modals.tsx           # RegisterModal (retained) + PartnerRegisterModal (on /login partner flow)
│   ├── payment-modal.tsx         # Application-fee demo payment via internal mock gateway (Razorpay disabled — AGENTS.md §3.2)
│   ├── college-card.tsx          # Reused in search/landing/saved
│   ├── filter-sheet.tsx          # Mobile search filter drawer
│   └── ui/                       # Shared primitives (§3.3) — domain-agnostic
│       ├── index.tsx             # Card, Btn, Pill, TInput, Modal, StatCard…
│       └── icons.tsx             # All SVGs (§3.4)
├── features/                     # Role-aligned feature modules
│   ├── catalog/                  # ← public catalog domain (student-facing)
│   │   └── hooks.ts              # usePostReview, useCollegeCutoffs
│   ├── college/                  # ← college partner portal (moved out of catalog)
│   │   ├── college-area.tsx      # Unified profile + operational tab switch
│   │   ├── hooks.ts              # Portal hooks + college-side admissions re-exports
│   │   ├── profile/              # Stacked profile orchestrator + editable media
│   │   └── tabs/                 # Preserved editor/operation modules
│   ├── admin/                    # ← Super Admin console
│   │   ├── admin-area.tsx        # 10 tabs + modals
│   │   └── hooks.ts              # /admin/* endpoints
│   ├── support/                  # ← Support / Admin console
│   │   ├── support-area.tsx      # 3 tabs: colleges/questions/reviews
│   │   ├── college-management.tsx # Account CRUD + scoped profile editor
│   │   └── hooks.ts              # /support/tickets
│   ├── shared/                   # Shared across role consoles (§6.3a)
│   │   └── shared-panels.tsx     # TicketsPanel, ReviewModerationPanel
│   ├── student/                  # ← student domain hooks + console pages
│   │   ├── hooks.ts
│   │   ├── dashboard.tsx         # Student dashboard (§6.1e)
│   │   ├── search.tsx            # Search page body (§6.1f)
│   │   ├── compare.tsx           # Comparison builder + table (§6.1s / §6.1g)
│   │   ├── compare-picker.tsx    # Verified-college picker (§6.1s)
│   │   ├── compare-tray.tsx      # Selection tray + mobile bar (§6.1s)
│   │   ├── profile.tsx           # Profile page body (§6.1h)
│   │   ├── applications.tsx      # Applications tracker body (§6.1i)
│   │   └── application-card.tsx  # Redesigned application card (§6.1i)
│   ├── admissions/               # ← admissions domain hooks
│   │   └── hooks.ts
│   └── engagement/               # ← engagement domain hooks (chats)
│       └── hooks.ts
├── hooks/                        # Shared domain-agnostic queries
│   ├── use-college-detail.ts     # CollegeDetail types + public profile query
│   ├── use-colleges.ts
│   └── use-legal-doc.ts
├── lib/
│   ├── tokens.ts                 # Design tokens (§3.1) + SHELL_THEMES (§6.1a)
│   ├── use-tab-param.ts          # useTabParam — console ?tab= state (§6.1a)
│   ├── use-section-param.ts      # College profile ?s= + ?edit= state (§6.1j-a)
│   ├── auth-context.tsx          # /auth/me session provider + requestEmailOtp / loginWithEmailOtp / loginWithGoogle / register / checkEmailRegistered / logout
│   ├── api-client.ts             # Fetch wrapper: base URL, auth header
│   ├── realtime.ts               # Singleton WS manager + realtimeHealthy() (§5.6a)
│   ├── realtime-bridge.tsx       # Renders nothing; maps WS events → QueryClient (§5.6a)
│   ├── admissions-constants.ts   # Status labels/colors, fmtMoney, college constants
│   ├── query-provider.tsx        # TanStack QueryClient provider
│   ├── toast-context.tsx         # Toast notifications
│   ├── ui-context.tsx            # UIContext (openLogin/openRegister)
│   ├── india.ts                  # States/districts
│   ├── profile-completion.ts
│   ├── pdf.ts                    # Document/PDF helpers
│   └── auth-redirect.ts          # Pending post-login redirect store (§6.1)
└── styles/
    └── globals.css               # Design system + .aur-shell-backdrop + .aur-input
```

> **Realtime (server-architecture §5.6a):** `lib/realtime.ts` is the singleton WebSocket
> manager (one conn/tab, ticket auth, reconnection, `realtimeHealthy()` for the polling
> fallback). `lib/realtime-bridge.tsx` (mounted in `layout.tsx` inside `AuthProvider`)
> maps server-pushed events to TanStack invalidations: `notif:<email>` →
> `['notifications','notifications-unread']`; `chats:student|college:*` → `['chats']`.
> `features/engagement/hooks.ts` subscribes to the open `chat:<id>` topic and appends
> incoming `Message` payloads via `setQueryData`. The polled hooks use function-form
> `refetchInterval` — `realtimeHealthy() ? false : <old>` — so today's short-interval
> polling resumes automatically if the socket can't connect. An HTTP success prompts
> an immediate authenticated WS reconnect; recovery invalidates affected caches once
> so events missed while degraded are refetched.

## §3 Design tokens

### §3.1 Color roles (user-directed amendment over Phase 0 §0.10)
Single source of truth: `lib/tokens.ts` → `T` (design roles) and `C` (extended).
New roles: `trust` #0052CC, `action` #FF6600, `growth` #10B981, `bg` #F9FAFB,
`surface` #FFFFFF, `ink` #0F172A, `body` #475569, `muted` #94A3B8, `border` #E2E8F0.
Old names (`midnight/copper/jade/sand/charcoal`) are deprecated aliases pointing at
the new values; the role folders (college/admin/support/shared) use the real names.

### §6.1 Login page + internal redirect control (user-directed deviation)
The login **modal** (`LoginModal` in `auth-modals.tsx`, previously triggered from
TopBar + RoleGate) is replaced by a dedicated `/login` page. It renders **bare**
(no TopBar/shell chrome — see app-shell dispatch §6.1a). Post-login redirection
moves from a hardcoded role home to a **validated internal redirect intent**:

- **`lib/auth-redirect.ts`** is the single store: `setPendingRedirect` /
  `consumePendingRedirect(fallback)` / `clearPendingRedirect` /
  `peekPendingRedirect`, plus `sanitizeRedirectPath` (same-origin-only: rejects
  `//`, `\`, control chars, `/login` loops; 15-min expiry). Backed by
  `sessionStorage` — the intent **never** appears in a URL parameter, so an open
  redirect is structurally impossible.
- **RoleGate** (`need-login.tsx`) captures `pathname + search` as the intent →
  the user returns exactly where they were headed (fixes the lost-deep-link flaw).
- **TopBar** login → `/login` with **no** intent (fresh-entry policy → role home).
- **`/login` page**: student-default with a partner sub-view — **Student**
  signs in with Google Identity Services; **Guide**/**College** are revealed
  behind a "Continue as partner →" link (same `/login` route, inline 2-tab
  sub-view) and use email → `POST /auth/email/check` probe → OTP → Verify
  (see §6.1ay/§6.1ba). Registration mints no session, so a new account completes
  the OTP/Google sign-in. Success →
  `consumePendingRedirect(roleHome)`; already-authed visitors bounce to their role
  home; suspended accounts show the 403 inline.
- **Sessions are always-long**: there is no remember-me checkbox. Every login
  (student GIS, guide/college OTP, isolated staff OTP, mobile) mints the full
  configured refresh TTL — default 720h / 30 days, rolling on each refresh. The
  server keeps the refresh cookie `MaxAge`, the CSRF heuristic `MaxAge`, and the
  session row's `expires_at` on the same TTL, and the access cookie stays short
  (15m) (`server-architecture.md` §5.1). Use Sign out on shared devices.
- **Silent session recovery (`lib/api-client.ts`)** is single-flight: when a
  request 401s (expired 15-min `aarvethu_at`), `api()` shares ONE in-flight
  `POST /auth/refresh` across all concurrent 401s (`refreshOnce()`) — the server
  rotates the refresh token on use, so racing refreshes would otherwise
  invalidate each other. It never re-refreshes the refresh call itself (nested
  guard), and it attaches `X-CSRF-Token` defensively. `logout()` in
  `auth-context.tsx` always clears the local user even if the request fails, so a
  dead session never leaves ghost UI. This recovery depends on a server invariant
  (2026-09-28): role-gated routes answer **401** when no identity is present and
  **403** only for a present-but-wrong role (`phttp.RequireRole`), so an expired
  15-min `aarvethu_at` reaches `refreshOnce()` instead of surfacing an
  authorization error the client never refreshes. `apiUpload()` (XHR file
  uploads) shares the same `recoverFrom401()` path (2026-10-14): a non-self-auth
  401 runs the one single-flight refresh and retries the upload exactly once, so
  a recoverable upload can never trigger a global logout.
- **Transport recovery (`lib/api-client.ts`)** bounds every request at 10 seconds,
  except the self-auth bootstrap POSTs (`AUTH_SELF_401`), which get a 15-second
  deadline (`AUTH_TIMEOUT_MS`) so a scale-to-zero database cold wake cannot
  abort a valid login. GET/HEAD retries at most twice with jittered backoff;
  login, OTP, refresh, and every other mutation never retry automatically — with
  one exception: a self-auth POST retries **once, on a timeout only** (~500 ms
  backoff), because the aborted first attempt still warms the dependency
  server-side, exactly reproducing the "second try works" case automatically. A
  hard network error is never retried; users explicitly retry an ambiguous
  mutation. A terminal network/timeout result marks the API unavailable for auth
  UI messaging; any HTTP response marks it reachable again.
- **Query retry policy (`lib/query-provider.tsx`, §5.1)** is deliberately narrow:
  TanStack never retries an `ApiError` 4xx (429/401/403 included) — a 4xx is
  deterministic within its window, and retrying a 429 only burns rate-limit quota
  and can keep a saturated window saturated. Only 5xx `ApiError`s (and non-HTTP
  transport errors, already retried once inside `api()`) are retried, up to 3
  attempts. This pairs with the server's rollback-on-429 so a burst cannot
  self-sustain on either end.
- **Self-auth 401s surface the server's real error (2026-09-21, user-directed
  deviation §6.1):** a 401 from a self-authenticating bootstrap route
  (`/auth/register`, `/auth/email/check`, `/auth/email/otp/request`,
  `/auth/email/otp/verify`, `/auth/google/mint`) is a credential outcome — invalid OTP,
  suspended account — not a dead session. `api()` routes those 401s directly to
  the caller as the server's parsed body (`ApiError.status, body.error`), with
  **no** refresh attempt and **no** `markAuthFailure()` side effect, so the login
  card shows the real message and the user isn't spuriously cleared. The list is
  `AUTH_SELF_401` in `lib/api-client.ts`, mirroring the server's
  `IsIdentitySelfAuthPath`. Regular authed 401s keep the single-flight refresh.
- **Dead-session request gating (user-directed deviation §6.1, 2026-09-27):** a
  burst of dead-session 401s must not amplify into repeated
  `POST /auth/refresh` 401s or a `ws/ticket` retry storm.
  `lib/api-client.ts` sets a `refreshDefinitivelyFailed` latch on a 401/403
  refresh response (never on a transport error) so every later 401 fails fast
  with one `markAuthFailure()` and no extra request, until a successful refresh
  or a successful `AUTH_SELF_401` login/register/OTP clears it.
  `lib/realtime.ts` refuses to request a ticket when the readable
  `aarvethu_csrf` cookie is absent (the server clears it when it invalidates the
  session), disconnects synchronously on the shared `markAuthFailure()` signal,
  and pauses reconnect backoff while `navigator.onLine` is false — resuming on
  `online` or a successful REST response via the previously-unused
  `subscribeApiSuccess`. `lib/realtime-bridge.tsx` repeats the session-cookie
  guard, and `CollegeScoreBadge`/`CollegeArea` gate `GET /college/portal` on the
  same heuristic. A fresh anonymous `/login` load therefore emits zero
  `ws/ticket`, `auth/refresh`, or `college/portal` requests.
- **Student Mobile + OTP entry (2026-09-15, user-directed deviation §6.1; mobile
  gate dev mock restored 2026-10-29):** the student registration requires a valid
  10-digit Indian mobile (Aadhaar removed) but **no OTP** (the mandatory
  registration OTP was removed 2026-10-29). The post-login `/verify-mobile` gate
  is primarily Firebase Phone Auth; when `OTP_MOCK_ENABLED` is true (default
  in non-production; production forces it off, with an optional
  `QA_TEST_ACCOUNTS_ENABLED` allowlist for five seeded QA accounts) it also
  accepts the configured `OTP_DEV_CODE` (default `123456`). The web mirrors the flag via
  `NEXT_PUBLIC_OTP_MOCK_ENABLED`/`NEXT_PUBLIC_OTP_DEV_CODE` (`lib/otp-mock.ts`,
  because the browser cannot read server env). The former document-verification
  integration is fully removed; only the historical `document_verification` enum
  value remains for append-only timeline rows. **Razorpay is disabled** (mock-only
  payments). Same time-boxed dev-mock surface (AGENTS.md §3.2). Other roles are
  unaffected — staff sign in with an emailed OTP (no password; migration 077).
- The `/login` right panel is static brand copy (same non-functional precedent as
  the landing marketing copy — no data, no state).

### §6.1a Role shells (user-directed deviation)
All five roles render through ONE themable shell, `components/role-shell.tsx`
(generalized from the original student shell — same geometry/logic, parameterized
colors + nav). Config lives in `components/nav-config.ts`; themes in
`SHELL_THEMES` (`lib/tokens.ts`).

- **One `<aside>`** serves both the ≥md sidebar AND the <md overlay drawer
  (pure-CSS transform slide, sticky Menu hamburger, backdrop/X/Escape close).
  Collapse (224px↔72px) applies on desktop only and persists per-role in
  `localStorage['sidebar-collapsed:<role>']`.
- **Continuous backdrop**: the shell paints `SHELL_THEMES[theme].backdrop`
  inline; the sidebar is transparent so the gradient shows through with zero seam.
  **Updated by §6.1ac (Option B, 2026-09-25):** every theme's `backdrop` is the
  single neutral `#F7F9FC`; only the sidebar keeps the portal color.
- **Themes**: `blue` (student) · `navy` (guide, college, admin + support; dark
  sidebar chrome). Active labels use contrast-safe
  `activeText`; active pills use 14% `soft` bg + 28%-style `border`.
  - **(user-directed, 2026-09-30):** all four consoles (guide, college, admin,
    support) share the navy dark-sidebar chrome; the student shell stays blue.
    The former per-role `green` (guide) and `purple` (admin/support) theme
    entries were retired. No server/client-logic change — `nav-config.ts` theme
    assignment only.
- **navMode**: `route` (student: active by pathname, pushes routes) vs `tab`
  (consoles: active by `?tab=` search param, pushes `?tab=<id>` with scroll:false —
  deep-linkable). `lib/use-tab-param.ts` reads/pushes the same param.
- **Dispatch** (`app-shell.tsx`): if the logged-in user's role matches a console
  prefix (`/guide`, `/college`, `/admin`, `/support`) or the student area, render that role's
  shell; the area renders inside. While `/auth/me` restores a possible session,
  auth-gated console and student routes render the headerless `FullScreenLoader`.
  Logged-out / wrong-role console visitors render RoleGate's login-capture or denial
  card bare, without a TopBar. Public routes keep the pill TopBar + SiteFooter;
  `/login` stays bare.
- **Headerless restore loader (2026-09-22, user-directed deviation):** full-page
  session restoration intentionally uses a centered spinner rather than the
  layout-shaped `StudentSkeleton` required for content loading by AGENTS.md §3.8,
  because no authenticated shell/layout is known yet. `ui/full-screen-loader.tsx`
  is the single animation swap point and also supplies RoleGate's inline checking
  state. Its Lumina-token background and motion-reduced pulse contain no role chrome.
- **Bell**: `notification-bell.tsx` accepts an `accent` prop (theme primary) so the
  floating pill matches each role; defaults to `T.trust` in the TopBar.
- **Header band split (user-directed, 2026-10-08):** `role-shell.tsx` gains
  `headerMode: 'band' | 'floating'` and `headerSearch`. On `<md` every role keeps
  the sticky row (Menu | `headerSearch` | bell). On `≥md`, `'band'` (student)
  fills the left dead space with `headerSearch` (`components/header-search.tsx`,
  `h-10` so the row stays exactly 60px — preserving `profile.tsx`'s
  `top: calc(3.75rem + SAFE_TOP)` strip), left-aligned (`max-w-md`), and the
  right bell. `app-shell.tsx` omits `headerSearch` on `/search` because that page
  owns its own hero search pill. `'floating'` (guide/college/admin/support)
  drops the band entirely and renders `headerExtra` + the bell in an
  absolutely-positioned top-right cluster over the card. Because the header zone
  alone did **not** remove the top gap, `role-content-flush` (`globals.css`)
  zeroes the `LuminaPageShell` top padding for **all** role content — floating
  consoles **and** the student band (user-directed 2026-10-08) — so the first
  content block starts at the card edge and the extra space below the student
  header search / above the `/search` hero pill is gone. The header zone still
  reserves its own sticky-row height. `app-shell.tsx` is the only dispatcher
  that picks the mode.
- **Honest deferral**: sidebar count badges are not implemented; the same live
  pending-verification banner on the Overview tab remains the signal.

### §6.1b Landing hero (user-directed deviation, 2026-09-11)
The landing hero (`app/page.tsx`) is a **DITTO redesign** of an uploaded image,
deviating from `reference/aarvethu-app-v8.html`: it adds an announcement pill
(→ `/applications`), a location + stream **select pair** (native `<select>`
overlaid invisibly over a custom-styled control — accessible, no fake dropdowns),
4 trending search chips, and a 4-column stats band. All hero copy — the pill text,
H1 (the word "Future." rendered as an orange gradient via text-clip), subtext,
placeholder, CTA labels, and the
`98.4% / 1.2M+ / ₹48 Cr+ / 0 Hidden` stats — is **static brand copy** (no fake
APIs, no pretend-computed values). Every clickable element still routes to a REAL
route: `/search?query=`, `/search?state=` (existing `GET /api/colleges` filters;
location options derive from real verified colleges, same pattern as `/search`),
or `/applications` (anon hits the real RoleGate login prompt). The server has no
stream facet, so a stream selection routes as a query term and may honestly return
zero results. The popular-colleges section below the hero is untouched.

> **Stats band status (2026-09-11):** the 4-column stats band (`98.4% Claim
> verification rate · 1.2M+ Admissions guided · ₹48 Cr+ Scholarships unlocked ·
> 0 Hidden fees`) is **commented out in `app/page.tsx`** (both the `STATS` const
> and the JSX block) at the user's request. It remains intact in source for future
> re-use — uncomment to restore. Values are static brand copy, not computed.


On the home page only (`pathname === '/'`), the shared TopBar renders in a new
**`pill` variant** (`components/top-bar.tsx`, selected in `components/app-shell.tsx`):
the `<header>` is **`position: fixed` and transparent**, floating **over** the hero,
which is extended to the very top of the page (its top padding `pt-28/pt-32` clears
the ~68px fixed header). Because the header is transparent, the hero's royal-blue
gradient + dot grid shows through behind the white blurred pill, giving a seamless
blend with no color seam. The header content sits in a **white blurred pill**
(`rgba(255,255,255,0.85)` + `backdrop-filter: blur(12px)`, `rounded-full`, shadow)
with **dark elements** (ink/body text + icons). At that point, other public routes
kept the `glass` variant. As of the 2026-09-22 deviation in §6.1a, the pill is the
only TopBar treatment and the glass/strap branches no longer exist. This is a
further user-directed deviation from the reference's flat navy strap
(`reference/aarvethu-app-v8.html` lines 683–690).

### §6.1c Landing home ditto redesign #2 (user-directed deviation, 2026-09-11)
A second DITTO redesign of the home page (`app/page.tsx`), superseding the §6.1b
hero. The §6.1b hero copy was replaced; the §6.1b stats band and fixed floating
pill header were retired at that point in favor of a solid white sticky treatment.
The later 2026-09-22 deviation in §6.1a supersedes that header state: all public
routes share the fixed transparent pill, while auth-gated routes render no TopBar.

**Image storage (user-directed):** the hero and promo use static files in the
canonical Next.js public dir, `client/web/public/images/` (created — zero static assets
existed before):
- `hero-campus.webp` — landscape ≥1920×900, campus on the right, ≤400KB
- `future-starts.webp` — landscape 1889×832 (~2.27:1) text-bearing banner
  (headline + feature icons left, student + campus right), rendered `fill` in an
  `aspect-[1889/832]` box with `object-center` — uncropped at its intrinsic
  ratio at every breakpoint, ≤200KB
- `landingpage-confused.webp` — 2045×769 landscape illustration for the
  Confusion band (§6.1ao), rendered `h-auto w-full` at its intrinsic ratio
  (never cropped); the band also hosts the §6.1ap Ask a Guide capture

R2 is NOT used for these — R2 is used for college profile media only
(`server/internal/integration/r2`, admissions domain), not a static-site CDN. The
hero background is `url('/images/hero-campus.webp')` — the **navy gradient is baked
into the webp**, so no CSS overlay is layered on top; if the file is missing the
browser drops the background layer and the section still renders (CSS ignores a
failed background layer). The **cursive "Better Colleges · Brighter Futures" script
is rendered as a styled text layer** (Georgia/serif italic) rather than baked into
the hero file; flip to a baked-in script if the hero is re-exported with it.

**Region → implementation → data-source mapping:**

| Image region | Implementation | Data source |
|---|---|---|
| Hero bg | right-anchored campus image only (navy gradient baked into the webp), no overlay | static asset |
| Cursive script | styled text layer (not baked-in) | static copy |
| H1 "Find the Right College for a **Brighter You.**" | left-aligned; trailing words amber (`#FFB347`) | static copy |
| White search pill | input + location (**shared Lumina `SelectMenu`**, full 28 states + UTs from `lib/india.ts`; superseded the invisible native `<select>` + `useSearchFacets` on 2026-10-11, §6.1ax) + orange `Search →` | real `/search?query=/?state=`; static list, no per-view facets fetch |
| Trending chips ×6 | static labels → `/search?query=<chip>` (honest zero-results possible) | real links |
| Hero stats card ×4 | `components/landing/hero-stat-band.tsx` (2026-10-23c, §6.1bo): **one continuous card inside the hero** (not separate tiles), hairline `gap-px` dividers, all four **real** aggregates (colleges / courses / students / applications); `StudentSkeleton` while loading, `—` on a failed read | `usePlatformStats()` (`/colleges/stats`, migration 028) |
| "Trusted by N students" | CSS-initials avatars (no fake photos) + **real** students count | `usePlatformStats()` |
| Quick actions ×6 | Find→`/search` · Compare→`/compare` · Courses→`/search` · Fees→`/search?sort=fees_low` · Trends→`/cutoff-predictor` · Verify→`/about` | real routes |
| Popular Colleges | **tabbed card** (user-directed deviation 2026-10-10, §6.1as): title **"Popular Colleges"** `text-2xl font-bold` + blue **"View all colleges →"** → `/search`; segmented `LandingCollegeTabs` strip (`components/landing-college-tabs.tsx`) — leading **All** + one tab per verified category (`categoryDisplayName()` of `GET /api/colleges/categories`) — sits on top of one `StudentCard` (`-mt-4`, active tab = solid action-orange `rounded-t-xl` segment that tucks behind the card face — no tail, no orange on white; inactive = `C.bubble` pills, `.aur-hide-scrollbar` horizontal scroll); picking a tab filters in place via `useColleges({limit:8, sort:'rating', category})` with `placeholderData` on the public limiter class, the **All** query key byte-identical to the ISR-seeded key; rail cards are strict `w-[270px] shrink-0` (count/viewport-independent, §3.8); **floating white circular arrows** now inside the card; skeleton/empty/error live inside the card; card = `h-40` photo + white **badge pill overlaid top-left ON the photo** (colored icon + label), bold name, blue-pin location, ownership pill + **real NAAC pill**, two-column **stat grid** (Courses + Reviews), **orange** outline `View Details →` → `/colleges/:id` | real `GET /api/colleges` (+ `GET /api/colleges/categories` for the tabs) |
| Card photo slot | the college's **own uploaded building image** (`image_url`, migration 032, presigned R2/MinIO URL) via `collegeImage()` — falls back to representative stock Unsplash campus photos when not uploaded (deterministic by college id hash — same college → same photo; §6.1c precedent). Uploaded photos propagate to every card + public profile at once. Requires `images.unsplash.com` + MinIO/R2 hostnames in `next.config.js` `images.remotePatterns` (dev `localhost:9000`, prod `**.r2.cloudflarestorage.com` — the real R2 presigned URL host, not `cloudflaredomain.com`) | real upload + honest stock fallback |
| Explore by Category | title **"Explore by Category"** + blue **"View all categories →"** → `/search`; **floating white circular arrows** anchored to the `max-w-6xl` rail (image ditto, same as Popular Colleges); tiles `useCollegeCategories()` (**only categories present in verified data, exact real counts — no `+`, no fabricated figures**) → `/search?institutionType=…`; per-category **react-icons** FA5 glyph in a soft-tint square + accent color + short display name (trailing `College` stripped) via `lib/category-icons.tsx` (`categoryVisual`/`categoryDisplayName`). **Documented deviation:** the image's static emoji glyphs and fabricated 600+/800+/200+ counts are replaced with real react-icons and exact real counts (`lib/category-icons.tsx`). The same `GET /api/colleges/categories` payload now also feeds the Popular Colleges tab strip (§6.1as) — one payload, two sections, no new endpoint | real `GET /api/colleges/categories` |
| Founding 100+ Partners | campaign banner now leading the content column **above How it works** (moved 2026-10-09, §6.1aq; gradient `#F5B041→#D4880F`, "Founding 100+ Partners" eyebrow, "Be among the first 100+ institutions…" + orange `Partner With Us` → `/partner/founding100`) | static copy + real route |
| Learning Partners rail | `SectionHeader` + `ImageMarquee` (`showIcon={false}`, image-only `next/image` tiles); wrapper carries `id="learning-partners"` + `scroll-mt-24`. Empty kind hides the header + marquee but keeps the anchor wrapper (§6.1y). Superseded the former hardcoded 2-tile `CardRail` (2026-09-24) | DB `system.landing_partners` via `GET /api/partners` (§6.1y) |
| Career Partners rail | `SectionHeader` + `ImageMarquee` (`showIcon={false}`, image-only `next/image` tiles); wrapper carries `id="career-partners"` + `scroll-mt-24` (added 2026-10-09, §6.1aq). Empty kind hides the header + marquee but keeps the anchor wrapper (§6.1y). Superseded the former hardcoded 5-tile `CardRail` (2026-09-24) | DB `system.landing_partners` via `GET /api/partners` (§6.1y) |
| How it works band | 6-step royal-blue student-journey band (`components/how-it-works.tsx`, §6.1am) directly below the Founding 100+ banner: Explore · Compare · Submit Application · Offer Letter in 24 Hours · Pay Admission Fee · Admission Secured (authored copy; 24h = review SLA). Header is a 2-line `type-h1` "How it works" + lead (2026-10-11, §6.1ax) | no fetch (static copy) |
| Why AARVETHU? | four-card **solid royal-blue** (`.hiw-trust`) `StudentCard` value grid (`components/why-aarvethu.tsx`, §6.1aq; blue + no-hover 2026-10-11, §6.1ax) directly below How it works: Paperless admission · Hassle-free admission · Learning Partners · Career Partners. One `type-h1` header + lead, left icon tiles `h-14 w-14`, no card is interactive | no fetch (static copy) |
| Confusion band | "Choosing the right college can **be confusing**" reassurance band (`components/landing-confusion-band.tsx`, §6.1ao) directly below Why AARVETHU: action-tint `rounded-[32px]` card, copy left, full-bleed never-cropped `landingpage-confused.webp` right, plus the anonymous **Ask a Guide** capture (`components/landing-ask-a-guide.tsx`, §6.1ap) | static copy + static asset (no fetch) + `POST /api/landing/guide-request` (§5.22) |
| Why Choose AARVETHU? | **REPLACED** by the two partner rails (§6.1f); the feature columns, `future-starts.webp` promo card and `Get Started → /login` were removed | — |
| CTA band | navy rounded band + orange `Explore Colleges → /search` | real route |

**Badges** are derived from real card fields (not static) and render as a
**white pill overlaid on the photo** with a colored icon: sponsored→**Popular**
(trust blue, GraduationCap), `has_open_drive`→**Trending** (violet `#7C3AED`,
Trend), `score===0`→**Top Rated** (action orange, Star), else **Top Choice**
(action orange, Star). The card's second stat is **reviews** (no enrollment data
exists for "15K+ Students" — honesty first; a real `students_count` column would
be required before labeling it "Students"). The rating/fee row is removed in
favor of a two-column stat grid. **NAAC pills** show the real grade from
`catalog.college_legal` joined onto `CollegeCard`. **Server endpoints:**
`GET /colleges/stats` and
`GET /colleges/categories` (both public, registered before `/colleges/{id}` — same
literal-before-param rule as `/colleges/cutoffs`), backed by migration 028
`platform.fn_public_platform_stats()` (aggregates-only SECURITY DEFINER, supersedes
026's "no landing aggregates" rationale). The `CollegeCard` DTO gains `naac`.

**Search deep-link:** `/search` now reads `institutionType` from the URL so
category tiles pre-filter correctly (`sp.get('institutionType')`).

### §6.1d Public + student-page polish (user-directed deviation, 2026-09-11)
Bring every non-console page up to the home-page standard, using the shared
primitives only and retiring the deprecated token aliases in every touched file
(value-identical per §3.3 — the redesign is the only visual change). Zero server
changes; every hook already existed.

> **Superseded / corrected 2026-10-10 (§6.1ar).** The `HERO_BG` gradient-band
> `components/page-hero.tsx`, the `PageHeroStat` export and the About stat row /
> Partner benefits strip described below never actually shipped — the file did not
> exist and the stat row went unbuilt. The public page system was rebuilt as a
> flat-canvas block library in `components/marketing/` (§6.1ar), which now owns
> `PageHero`, the real stat row (`StatRow`) and the Partner benefits strip. The
> header spec is flat canvas (no gradient band), not the `HERO_BG` band claimed
> here.

**New shared foundations (Phase 0):**
- `components/page-hero.tsx` — `PageHero` (eyebrow + title + subtitle + optional
  slot) on the shared `HERO_BG` royal-blue gradient band (same as the home pill
  band + landing hero) so the header blends seamlessly — replaces each page's
  hand-rolled flat header and About's brittle `pt-[152px] -mt-[88px]` hack. Also
  exports `PageHeroStat` for a real platform-stat row. Public pages originally used
  the glass sticky TopBar; the 2026-09-22 §6.1a deviation standardizes them on the
  fixed transparent pill, with route content retaining its header clearance.
  **(Never implemented — see superseded note above.)**
- `components/legal-doc-page.tsx` — shared `LegalDocPage` for Terms + Refund:
  `PageHero`, version/effective meta as `Pill`s, `Skeleton` shimmer while loading,
  `EmptyState` + Retry on error, body typography, and a "Related document"
  cross-link card (Terms ↔ Refund).
- `lib/tokens.ts` `PAGE_CONTAINER` — single `max-w-6xl mx-auto px-4 sm:px-5 lg:px-6`
  constant to end container drift.

**Public pages (Phase 1):** About → `PageHero` + **real stat row**
(`usePlatformStats`, migration 028 — no fabricated figures) + feature-group icon
cards + trust section + CTA band. Terms/Refund → thin wrappers around
`LegalDocPage`. Partner → `PageHero` + benefits strip + the 19-field form split
into sectioned `Card`s (Institution / Representative / Location / Portal login);
**form logic, validation and the `register` mutation path are untouched** (single
mutation path §3.5).

**Student-shell pages (Phase 2, chrome provided by RoleShell — no hero band):**
Search → header with live count + sort, filter row wrapped in a labeled `Card`,
`Skeleton` result grid. Compare → image-fidelity redesign in
`features/student/compare.tsx` (rich header cards, score bars, recommendation banner —
see §6.1g), per-college `Skeleton`, `EmptyState`. Cutoff Predictor → `Field` + `SearchSelect` for the exam
picker; parsing/verdict honesty rules unchanged. Guidelines → `SectionHeader` cards
+ connected-stepper status chips (`Pill` + arrow separators). College Profile →
`Skeleton` hero + `EmptyState` on error (the page was already restructured as a
hero card + metric tiles).

**Cross-cutting (Phase 3):** migrated `C.faint`/`T.midnight`/etc. → real tokens
in all nine files; `C.navdark`/`C.footerdark` no longer used in this scope.

### §6.1e Student dashboard redesign (user-directed deviation, 2026-09-11)
The student dashboard (`app/dashboard/page.tsx` → `features/student/dashboard.tsx`)
is a DITTO of the reference dashboard image. The old ported view (flat heading,
draft banner, plain stat cards, quick links, saved-colleges grid) is replaced by a
hero band + 4 stat cards + a two-column layout (Applications / Recommended on the
left; Journey / Important Dates / Quote on the right). **Every number is a REAL
count or REAL data from a traced endpoint — no fabricated figures**, and the draft
banner logic moves into the hero ("Continue Application", shown only when a real
draft exists via `GET /applications/drafts`; else the honest "Browse Categories").

**Hero asset (user-directed):** `client/web/public/images/dashboard-hero.webp` — a
right-anchored navy gradient matching the shell's trust tones. Rendered as a CSS
background with a navy gradient overlay layered in front (the image file itself is
a plain gradient; the text-overlay gradient is CSS so a missing file still renders
a readable hero — the same graceful-fallback pattern as §6.1c). Swap the file any
time; the component needs no changes.

**Region → implementation → data-source mapping:**

| Image region | Implementation | Data source |
|---|---|---|
| Hero band | navy gradient + `url('/images/dashboard-hero.webp')`; time-of-day eyebrow ("Good morning/afternoon/evening") + "Welcome back, {first name} 👋" + subtitle | real `useAuth().user.name` |
| Hero CTA 1 | `Explore Colleges →` (white pill) → `/search` | real route |
| Hero CTA 2 | `Continue Application` (outline, only when a draft exists) → `/apply?collegeId=…&courseId=…`; else `Browse Categories` → `/search` | real `GET /api/applications/drafts` (latest draft) |
| Stat card 1 — Active Applications | real count `myApps.filter(!['confirmed','rejected'])` | `useApplications()` |
| Stat card 2 — Saved Colleges | real count `saved_colleges.length` | `useStudentProfile()` |
| Stat card 3 — Offers Received | real count `status ∈ {offer, confirmed}` | `useApplications()` |
| Stat card 4 — Profile Completeness | real `profileCompletionPct()` (5 checks × 20%) → `/profile?tab=personal` | `lib/profile-completion.ts` |
| Your Applications | rows `college_name` / `course_name` / `created_at` + real status pill + chevron → `/applications?focus={id}` | `useApplications()` |
| Recommended For You | 3 cards `useColleges({limit:3, sort:'rating'})`; `h-32` stock campus photo + heart-save (`useToggleSave`) + real NAAC pill + city/state + real courses_count & reviews_count → `/colleges/{id}` | real `GET /api/colleges` |
| Card photo slot | **representative stock Unsplash campus photos** via `lib/campus-photo.ts` (`campusPhoto(id)`, deterministic by college id — same college, same photo). **Not the real campus** — same §6.1c precedent; upgrades when a real `image_url` column lands. | honest stock placeholder |
| Your Journey | SVG progress ring (% = real steps/5) + 5-step checklist with check/circle markers; clicking a step routes to its page | **derived from real data** (profile exists, academic tenth+twelfth, saved>0, apps>0, any app past `submitted`) — no DB table |
| Important Dates | colored category dot + title + formatted date → external `link`; "View all →" `/guidelines`; honest empty state | **real** `system.important_dates` via `useImportantDates()` → `GET /api/student/important-dates` (migration 029) |
| Quote card | static brand copy (Mandela quote, `I.Quote`) | static copy |

**Data added for the panel (only the Important Dates slot had no source):** a
`system.important_dates` table + `GET /student/important-dates` (student domain,
RLS-scoped public SELECT — migration 029). The Journey ring is intentionally
*derived*, not stored, so it can never drift from the real data. No student count
("15K+ Students") is fabricated anywhere — cards show real `courses_count` +
`reviews_count`.

### §6.1f Student search redesign (user-directed deviation, 2026-09-12)
The student search page (`app/search/page.tsx` → `features/student/search.tsx`) is a
DITTO of the reference search image: a hero band (campus photo + white search pill +
"100% Verified" card), a left filter sidebar with the image's five groups, and a
results header with a live count, sort, and a **Grid/List toggle**. **The college
cards are reused verbatim** — Grid = `CollegePhotoCard`, List = `CollegeCardRow` —
neither is modified (the card is the one visual element held fixed).

**Region → implementation → data-source mapping:**

| Image region | Implementation | Data source |
|---|---|---|
| Hero band | `rounded-2xl` band + `url('/images/hero-campus.webp')` right-anchored with a navy gradient overlay (same graceful-fallback pattern as §6.1c) | static asset |
| White search pill | input + invisible overlay `<select>` (real states) + trust-blue `Search →` (search is not a conversion CTA → trust blue per tokens.ts) | real `/search?query=/?state=` |
| "100% Verified" card | white card + green circle-check + bold "100%" + "Verified information" | **static claim** — honest: the server only ever returns `partner_status='verified'` rows (defense-in-depth WHERE + RLS, §12.2) |
| Location | select "All India / states" → `state` filter | real states from the verified set |
| Fee range (per year) | `DualRange` ₹0 ↔ ₹10,00,000+ → **new `minFee`** + existing `maxFee` | `min_tuition` denormalized column |
| Institution type | `OWNERSHIP_TYPES` labels (Government / Private / Deemed University / Autonomous), single-select radio-like → `ownership` filter; labels normalized to DB values (`Deemed University`→`Deemed`, `Autonomous`→`Autonomous College`, mirroring server `normalizeOwnership`) | counts from `GET /colleges/facets` (migration 030) |
| Course level | UG / PG / Diploma / PhD, single-select → **new `courseLevel` filter** | counts from `GET /colleges/facets` |
| Popular streams | institution-type buckets with `categoryVisual`/`categoryDisplayName` icons + counts, active = soft blue pill, "Show more" expands past 4 (auto-expands if a deep-linked type is hidden) → `institutionType` filter | `useCollegeCategories()` — already real (§6.1c) |
| "4,283 colleges found" | bold `results.length.toLocaleString('en-IN')` + muted "colleges found" | real result count |
| Sort by Relevance | `TSelect`, same 6 backend `sort` options | existing |
| Grid / List toggle | segmented control; Grid = `CollegePhotoCard` grid, List = `CollegeCardRow` single column | same results |
| College cards | **UNCHANGED** (`CollegePhotoCard` / `CollegeCardRow` verbatim) | existing |

**New client files:** `features/student/search.tsx` (page), `features/student/search-filters.tsx`
(desktop sidebar, role-local per §6), `hooks/use-search-facets.ts` (→ `GET /colleges/facets`),
`components/ui/dual-range.tsx` (accessible dual-range slider — lives in `components/ui/` because
both the sidebar and `FilterSheet` need it, and `components/` must never import from `features/`
per §6.4). `components/filter-sheet.tsx` gains **additive** `minFee`/`courseLevel` props so mobile
reaches feature parity. The old flat
"Refine results" card and desktop checkbox row are retired; Hostel / Admission-open / Seats
remain reachable on desktop via active chips and on mobile via the sheet (deviation D4), and the
"Back to dashboard" link is removed (the RoleShell sidebar already provides Dashboard) (D5).

**Server addition (read-only, single mutation path preserved §3.5):** `SearchFilters` gains
`MinFee` + `CourseLevel` (the `CourseLevel` WHERE uses the same `EXISTS` + CASE classification
as the facets aggregate, so filter and counts can never disagree); `GET /colleges/facets` returns
real ownership + course-level counts over **verified colleges only** via migration 030's
SECURITY DEFINER aggregate `platform.fn_public_search_facets(p_group)`. All counts are real —
no fabricated figures (AGENTS.md §3.4). Nothing in the server mutation paths changes.

**Behavior notes (manual verification, per §6.1o the E2E suite was retired):**
hero + five sidebar groups render, institution-type single-select drives results, course-level
facet counts render and honest zero-count filters empty results, Grid/List toggle switches,
hero pill search navigates. Two adjustments made during development:
- the results-header sort select is `hidden sm:flex` — on mobile, sort stays in the FilterSheet;
- sidebar rows wrap a full-size visually-hidden checkbox over the row (not `sr-only`) so the
  custom checkbox is genuinely clickable/keyboard-focusable;
- **(2026-10-08)** filter-group order is Location → Fee range → Institution type → Course level
  → Popular streams in both `search-filters.tsx` and `filter-sheet.tsx` (mobile parity);
- **(2026-10-08)** the student shell header hosts `HeaderSearch` on every student route **except
  `/search`** (§6.1a): pressing Enter prefetches the search-page query key (`collegesQueryOptions`,
  `hooks/use-colleges.ts`) and pushes `/search?query=…` in parallel. The search page keeps its own
  sidebar `sticky top-6` / compare tray `top-4` and its first-mount `?query=` deep-link.

### §6.1g Compare page image-fidelity redesign (user-directed deviation, 2026-09-12)
**Superseded in part by §6.1s:** §6.1s replaces this section's empty state,
Add-another routing, and recommendation banner; this section remains authoritative
for the comparison table DITTO region and downloadable report rows.

The student compare page (`app/compare/page.tsx` → `features/student/compare.tsx`) is a
DITTO of the reference compare image: a "← Back to search" link + "Compare Colleges"
title header with "Add another college" / "Download Report" actions, per-college header
cards (campus photo + name + trust verified badge + ownership/NAAC pills + ✕ remove),
a parameter column of muted-icon rows, rich cells (amber rating star, AARVETHU Score
progress bar, green NAAC / Hostel pills), per-column "View College Profile →" +
"Remove from comparison" CTAs, and a bottom "Get Recommendation" banner. The single
mutation path (§3.5) is preserved — removing a college goes through `useToggleCompare`.

**Region → implementation → data-source mapping:**

| Image region | Implementation | Data source |
|---|---|---|
| Back link | `ArrowL` + "Back to search" → `/search` | — |
| Title header | "Compare Colleges" (`text-3xl font-extrabold`) + subtitle + "{n} of 5 colleges" | real `compare_list` length |
| Add another college | `Btn outline trust` + `Plus` → `/search` | — |
| Download Report | `Btn solid trust` + `Download` → existing `downloadPDF` from `PDF_ROWS` | real details |
| College header card | 88×64 `campusPhoto(id)` (rounded-lg) + name + `BadgeCheck` (trust) **only when `partner_status==='verified'`** + "City, State" + `Pill` trust **ownership** + `Pill` growth **NAAC {grade}** + ✕ remove (top-right) → `toggleCompare.mutate(id)` | `CollegeDetail` |
| Parameter column | sticky-left gray `C.bubble` panel, "Parameter" header, 18px muted icon + 13px medium label per row | — |
| Fees (per year) | `min_tuition` (DB trigger) → fallback `min(courses[].fees.tuition)` → `NA` (fixes latent `₹Infinity` when `courses` empty); no `/yr` suffix (label says "per year") | `min_tuition` + `courses[].fees` |
| Rating | bold value + amber `#F59E0B` filled star + "(N reviews)" | `rating`, `reviews_count` |
| AARVETHU Score | "N / 100" + track (`C.bubble`, h-1.5) fill `width: score%`; fill color **`score>=90 ? growth : trust`** (documented deterministic rule) | `score` |
| Accreditation | green `Pill` "NAAC A++" / `NA` | `legal.naac` |
| Hostel | `CheckCircle` growth + "Available" / muted `X` + "Not available" | `infra.hostel_boys`/`hostel_girls` |
| Placement rate / packages | bold values / `NA` | `placement.percentage`/`avg_package`/`highest_package` |
| Location | `MapPin` + "City, State" | `city`, `state` |
| Per-column CTAs | stacked full `Btn solid trust` "View College Profile →" (`/colleges/{id}`) + `Btn outline danger` "🗑 Remove from comparison" (`Trash2`, `toggleCompare.mutate`) | real routes / mutation |
| Recommendation banner | rounded-2xl trust-tint `rgba(0,82,204,0.06)` + hairline border + `Lightbulb` trust icon + "Get Recommendation →" → `/dashboard` | — |

**Deliberate deviations from the image (and why):**
1. **Startup/Career support rows** — dropped from the *screen* per the image, but kept in the
   downloadable PDF (`PDF_ROWS`), so no data is lost on export.
2. **"Autonomous" pill** — the image shows a 3rd tag, but `CollegeDetail` has no such field and
   ownership already says the type; pills render only real fields (ownership + NAAC), so an
   "Autonomous" pill appears naturally only when a college's ownership is literally `Autonomous`
   (AGENTS.md §3.4 — no invented data).
3. **Verified badge / photo** — real `partner_status` gates the badge; photo uses the honest stock
   `campusPhoto(id)` (§6.1c precedent — no `image_url` column yet).
4. **"Get Recommendation"** — routes to the student **Dashboard** where the real "Recommended For
   You" personalization lives (honest routing, no fake action).
5. **Score bar color** — deterministic `≥90 → growth, else trust` (no per-column randomness).

**New client files:** `features/student/compare.tsx` (page, role-local per §6). `app/compare/page.tsx`
is now a thin orchestrator (`RoleGate role="student"` + `<StudentCompare />`), byte-pattern of
`app/dashboard/page.tsx` — completing the last student page migration out of `app/`. Additive icons
(`Trash2`, `Lightbulb`, `BadgeCheck`, `Award`) were added to `components/ui/icons.tsx` (§6.1g group);
no server, API, token, or shared-layout changes.

### §6.1h Student profile redesign (user-directed deviation, 2026-09-12)
The student profile page (`app/profile/page.tsx` → `features/student/profile.tsx`) is a
DITTO of the reference profile image: a header band, a **left rail** (avatar + completion
ring + section nav), a **center panel** (the active section), and a **right rail**
(location / "why this matters" / data-safety / support). The existing cascade logic
(state→district→city, stream→degree→course, college→course), the Nominatim
`GeoLocateButton`, `profileCompletionPct`, and the single mutation path (§3.5) are all
preserved. Sections are deep-linkable via `?tab=` using the shared `useTabParam`
(§6.1a) — the old fragile `useState(params.get('tab'))` is retired.

**Region → implementation → data-source mapping:**

| Image region | Implementation | Data source |
|---|---|---|
| Avatar | 80px circle, `HERO_BG` gradient + white initials from `user.name` | `useAuth` |
| Completion ring | SVG ring (green `T.growth`) showing `profileCompletionPct(profile)` (5 checks × 20%) + dynamic sub-line ("Add academic details…" when tenth/twelfth missing) | `lib/profile-completion.ts` (existing) |
| Section nav | Personal / Academic / Preferences / Account Settings; active = soft trust pill + trust text (matches RoleShell) | `useTabParam` |
| Full name | **read-only** prefilled from `users.name` (no name-update endpoint exists — honest) | `useAuth` |
| Email address | read-only, `C.bubble` bg | `useAuth` |
| State / District / City | `SearchSelect` cascades via `INDIA_STATES` / `DISTRICTS_BY_STATE` | real, **district now persists server-side** (fix A) |
| Last updated | "{date}, {time}" from `student_personal.updated_at` | `personal_updated_at` (fix B) |
| Detect my location | right-rail card reusing Nominatim reverse-geocode, merges into the personal draft | `GeoLocateButton` logic |
| Why important / Data safe / Need help | informational right-rail cards; "Learn more →" `/terms`, "Contact Support ↗" `/guidelines` | real routes |

**Server fixes (small, required for the image to be honest — AGENTS §3.4):**
1. **District** — `PersonalInfo` gains `District`; `GetProfile` now scans `district`, and
   `UpdatePersonal` upserts it. The column already existed in `006_student.sql`; previously the
   client sent it but the server silently dropped it (the UI would have lied about persistence).
2. **updated_at** — `GetProfile` returns the personal row's `updated_at` as
   `personal_updated_at` (drives the image's "Last updated" line). No new migration.

**Deliberate deviations from the image (and why):**
1. **"Account Settings" replaces "Applications"** in the section list — Applications has its own
   full page at `/applications`; Account Settings is **honest-minimal**: email, role, student ID,
   suspended status, and a Log out action. No invented features (§3.4).
2. **Full name is read-only** — no server endpoint updates `users.name`; editing client-side
   without persistence would violate the trust rules. Editing ships when a name-change endpoint
   is specced.
3. **No camera/upload badge on the avatar** — no photo storage exists; a dead button is a fake
   action. Omitted until avatar upload is specced.
4. **Academic / Preferences tabs** keep their existing field logic verbatim — only
   the surrounding chrome changed.

**New client files:** `features/student/profile.tsx` (page, role-local per §6). `app/profile/page.tsx`
is now a thin orchestrator (`RoleGate role="student"` + `<StudentProfile />`), byte-pattern of
`app/dashboard/page.tsx`. Additive icons (`Mail`, `Globe`, `Settings`, `Sliders`, `Headphones`,
`Camera`, `LocateFixed`, `Hash`, `UserRound`) were added to `components/ui/icons.tsx` (§6.1h group).

### §6.1i Student applications tracker redesign (user-directed deviation, 2026-09-12)
The student applications page (`app/applications/page.tsx` → `features/student/applications.tsx`)
is a DITTO of the reference tracker image ("Track your progress"). The old flat
"My applications" heading + retired `components/application-card.tsx` (progress
bar, stacked ghost buttons) are replaced by a header + toolbar (tabs / search /
sort) and the redesigned `features/student/application-card.tsx`: campus photo,
status + institution-type pills, college name/location/course/app-id, a deadline
mini-card (or "Offer issued on {date}"), a congratulations chip, a 5-stage
stepper with real per-stage dates, and footer chips + status CTA + kebab.
**Every visible value is REAL — status, city/state/pin, course, app number,
deadline, timeline dates, offer date — no invented figures**
(AGENTS.md §3.4). All prior behavior (withdraw, receipts + admission letter,
cancel-admission window, chat, PaymentModal, offer-review modal)
is preserved verbatim via the same handlers.

**Region → implementation → data-source mapping:**

| Image region | Implementation | Data source |
|---|---|---|
| Header | eyebrow "MY APPLICATIONS" + H1 "Track your progress" + subtitle | — |
| Tabs | All / In Progress / Offers / Withdrawn via `useTabParam` (`?tab=` deep link); live counts = real filtered lengths | `useApplications()` + `STATUS_GROUP` |
| Search / Sort | client-side filter (college/course/app-number) + Latest/Oldest/A–Z | — |
| Card photo | 112×84 `campusPhoto(id)` (stock, §6.1c precedent) | `lib/campus-photo.ts` |
| Status pill | "In Progress" (amber) / "Offer Received" / "Admission Confirmed" / "Fee Pending" / "Rejected" / "Withdrawn" | real `app.status` via `CARD_STATUS_PILL` |
| Institution-type pill | `categoryDisplayName(college.institution_type)` | real `college.institution_type` |
| Name / location / course | `college_name` + `MapPin` "City, State — pin" + `course_name` + "Application ID: {app_number}" | `ApplicationListItem` + `useCollegeDetail` |
| Deadline mini-card | Lumina secondary `Calendar` card for `submitted` / `under_review` / `correction_required` / `shortlisted`; a passed deadline explains that review may continue; confirmed apps show admission number instead | `course.app_deadline` → fallback `college.admission.deadline`; `daysUntil()` |
| "Offer issued on {date}" | growth-tinted card replacing the deadline card for offer/fee_pending apps | `useTimeline` entry `status='offer'` |
| Congratulations chip | green-soft `PartyPopper` chip — **only when `status==='offer'`** | real status |
| 5-stage stepper | 5 nodes (done = green fill + check, current = trust ring / amber ring for `correction_required`, pending = grey) + per-node label/date | `stageState(app.status, timelineDates)` from `useTimeline` |
| Correction guidance | amber Lumina banner with the college's required correction and honest "Contact College" response path (no retired document-resubmit action) | latest `correction_required` timeline note |
| Footer chips | `Mail` "Contact College ›" opens an existing thread or creates it with the first message; hidden for closed terminal applications | `useChats` / `useOpenChat` / `useSendChat` |
| Status CTA | "Review & Accept Offer" / "Pay admission fee" → offer modal → `PaymentModal` (verbatim) | existing `useAcceptOffer` / `usePay` |
| View Details | expandable panel: full real timeline (status + note + date), payments, refund pills | `useTimeline`, `usePayments`, `useRefunds` |
| Kebab "…" | withdraw & refund / view+download receipts / view+download admission letter / request cancellation; destructive actions use shared confirmation modals | existing handlers |

**Stepper derivation (display-only, no data change):** the active statuses map to 5
display stages — `submitted`→1; `under_review`/`correction_required`→2
("Under Review"); `shortlisted`→3 ("Interview / Counselling"); `offer`/`fee_pending`→4
("Offer Received"); `confirmed`→5 ("Admission Confirmation"). A stage is *done* once a real
`useTimeline` entry for any of its statuses exists; the earliest non-done stage is *current*
(amber ring when `app.status==='correction_required'`). Dates come from the real
`TimelineEntry.created_at`. The `useTimeline` hook already existed — only `useWithdraw` /
`useCancelAdmission` / `useAcceptOffer` now invalidate `['timeline']` on success so the stepper
and offer date refresh after a mutation (single mutation path §3.5 preserved).

**Honesty rules (AGENTS §3.4):** seed deadlines (Meridian 2026-08-30, GCE 2026-08-15) are in the
past relative to today, so the card honestly shows "Deadline passed" (never a fabricated "N days
left"; the "days left" branch only renders for future dates). `rejected` / `offer_unavailable`
appear under **All** with their real pills and are never misfiled. Withdrawn/rejected cards still
render; their stepper preserves stages backed by real timeline rows and a terminal line uses the
latest append-only timeline note. Timeline/payment queries are gated until a state or expanded
panel needs them, and the page passes `hasConfirmedElsewhere` into each card instead of subscribing
to the full applications query once per card.
Tab counts are always real.

The application-fee step is the real commit point: the accuracy and legal acknowledgements gate
payment before `POST /applications` + `POST /payments`. Step 5 is therefore labelled **Review &
finish** and explains that it only clears the draft; draft-delete failure reports that narrow
failure without pretending submission failed. The wizard's UPI-only mock path is an intentional
demo simplification; the reusable payment modal retains all three method labels.

The college Applications tab is rendered inside the parent college console's single
`LuminaPageShell` and uses `PastelStatTile`, `StudentCard`, `StudentBadge`, `StudentSkeleton`,
`EmptyState`, and `StudentInlineError`. Correction requests require a reason, sent as the optional
status-transition `note`; that exact reason becomes the student timeline/banner content.

**New client files:** `features/student/applications.tsx` (tracker body, role-local per §6),
`features/student/application-card.tsx` (redesigned card). `app/applications/page.tsx` is now a
thin orchestrator (`RoleGate role="student"` + `<ApplicationsTracker />`). `components/application-card.tsx`
is **retired** (its only consumer was the old page; all logic ported — §3.6). Additive icons
(`ChevronRight`, `MoreHorizontal`, `PartyPopper`) added to `components/ui/icons.tsx` (§6.1i group);
pure helpers added to `lib/admissions-constants.ts`.

### §6.1j College portal Profile tab rebuild (user-directed deviation, 2026-09-12)
The college portal Profile tab (`features/college/tabs/profile.tsx` — previously a flat stack of
five always-editable form cards) is a DITTO of a new profile mockup: a gradient hero card with
campus photo + pills + quote, a left sub-nav, and section panels behind it. The image's demo
college is seed #1 (Meridian Institute of Technology, `ARV-CLG-00000001`), so the demo row is
seeded to mirror the mockup. The reference-derived primitives (`Pill`/`Card`/`Btn`/tokens) are
the fidelity *mechanism*; the image is the fidelity *source* (not in `reference/aarvethu-app-v8.html`).

**Data gaps → additive migration `031_college_profile_content.sql` (D1).** The mockup shows
four content types with no backing column: `description` (About), `tagline` (hero quote),
`students_count` (Quick-info tile), and social links (`linkedin_url`/`twitter_url`/`instagram_url`/
`youtube_url`/`facebook_url`). These are added as flat, nullable columns (D2 — five TEXT URL
columns, not JSONB, so the generic `UpdateCollegeFields` whitelist handles them with no casting)
with server-side CHECK constraints (description ≤ 500, tagline ≤ 120, students_count ≥ 0, socials
empty-or-http(s)). The existing `colleges_own` FOR ALL policy (migration 011) already binds UPDATE
to the owning college — **no new RLS policy** (§3.4 server-side enforcement). Read side: both
`GetCollegeByID` and `GetCollegeByIDAnyStatus` scans + `CollegeDetail` DTO are extended in lockstep;
write side: `UpdateBasicDetails` whitelist + validation (server-side trust rules). Single mutation
path (§3.5) preserved: component → `useUpdateProfile` → `PATCH /college/profile`; sections →
`useUpdateSection` → `PATCH /college/{section}`.

**Decisions recorded:**
- **D3 — Bank Details survives as a 7th sub-nav item** (`Wallet`). The mockup shows 6 sections;
  the previous profile also edits bank details (a working, traced feature). Deleting it to match a
  mockup would violate §3.6 traceability, so it joins after "Social & Online Presence".
- **D4 — "Media" is honest, not fake.** The panel renders the stock campus photo + real
  `panorama_scenes` and the real college-media upload control; application document uploads are
  not part of this build.
- **D5 — "All changes saved" is made truthful.** Pixel-similar green ✓ status line, but the copy
  is driven by a real dirty flag: "All changes saved" (green) ↔ "Unsaved changes" (amber), and the
  About panel has an explicit Save button (matching the mockup's real behavior) disabled until
  dirty and ≤ 500. A static "saved automatically" label would be a lie under §3.4.
- **D6 — Quick-info numbers are real, not the mockup's.** `courses.length` (exact), `students_count`
  (only when set), `Math.round(placement.percentage)%`, `infra.campus_area` (e.g. Meridian's real
  "42 acres", not the mockup's "120"). Hero quote renders only when `tagline` is set — seeded for
  Meridian so the demo matches; otherwise the quote block is absent (never fabricated). Same §6.1c
  honest-count precedent.
- **D7 — Sub-section state is local `useState`, not URL.** Top-level `?tab=profile` deep link and
  the college sidebar stay unchanged; the profile's inner section is local state (extending
  `useTabParam` for a second param is deferred).

**New client files:** `features/college/tabs/profile-basic.tsx` (`BasicInfoPanel` — read/edit grid,
QuickInfo tiles, About textarea + n/500 counter), `features/college/tabs/profile-sections.tsx`
(`LegalPanel`/`RepresentativePanel`/`ContactPanel`/`BankPanel`/`SocialPanel`/`MediaPanel`), and the
rewritten `features/college/tabs/profile.tsx` orchestrator (`ProfileHero` + sub-nav + section
switch). `features/college/tabs/profile.tsx` previously held all five form cards; its form logic is
preserved verbatim (only presentation changed). Additive icons (`Phone`, `Bookmark`, `Pencil`,
`ExternalLink`, `Share2`) added to `components/ui/icons.tsx` (§6.1j group). `useUpdateProfile`
mutation type widened to `Record<string, string | number | null>` for `students_count`.
No token, RLS, or shell changes.

#### §6.1j-a Unified editable college profile (user-directed deviation, 2026-09-20)

`/college/dashboard?tab=profile` now mirrors the public college profile as one
stacked, editable page instead of distributing profile content across sidebar
tabs. `features/college/profile/profile-editor-page.tsx` composes the pure
`components/college-profile/*` read views with the existing editors in
`features/college/tabs/*`; edit mode swaps the content inside a Lumina
`StudentCard`, so the established TanStack mutation paths remain authoritative.
The former tab modules remain importable for rollback and reuse. The per-card
save UX is superseded by §6.1ai (one `Save changes` per card).

The college shell now exposes one **My Profile** item. Applications, Seats,
Reviews, Questions, and Analytics remain separate operational consoles. Inner
sections use `?s=<section>&edit=1` through `lib/use-section-param.ts`; completion
actions map the server's `MissingSectionLabels` to these links, scroll the
section into view, and open its editor. ARV remains server-computed and sponsored
status does not affect it.

Media editing lives in `features/college/profile/editable-images.tsx`: logo and
cover overlays plus gallery add open the progress-aware dialog documented in
§6.1v; gallery delete/order retain the existing mutations and server cap. The
public `ProfileHero` gains only a `self-edit` presentation variant and injectable
media slots; its public behavior is unchanged.

The reference HTML includes a public Scholarships tab and a college-level
`scholarships` field, so the unified page includes a thirteenth, non-completion
section. It writes through the narrowly scoped `PATCH /college/scholarships`
endpoint (`useUpdateScholarships` → service validation → repository whitelist).
This uses the existing column and ownership RLS policy: no schema or RLS change.

### §6.1k College profile: editable media + hero redesign (user-directed deviation, 2026-09-12)
**Historical contract; its media paths, expiry, and public-profile layout are superseded by §6.1u.**
Follow-up to §6.1j, driven by the requirement that colleges "start with empty columns" and
therefore every field (and media) must be editable from day one, plus a hero redesign.

**1. Hero redesign (`features/college/tabs/profile.tsx` `ProfileHero`).**
- The hero background is no longer the trust-tinted gradient (which read as a flat/solid light
  gray). It now uses `url('/images/college-profile-hero.webp')` (2170×353 wide banner) with
  `backgroundSize:'cover'` + `backgroundPosition:'center'` so the section stretches to the image,
  plus a left→right navy overlay for legibility (the `dashboard.tsx` §6.1e hero pattern).
- The **tagline quote is removed entirely** and the `tagline` column is **dropped** (migration 032).
  In its place the hero renders the **real accreditation lines** stacked — institution type /
  ownership / `AICTE {legal.aicte}` / `NAAC {legal.naac}` (honesty §3.4: driven by actual data; for
  Meridian this reads exactly "Engineering College / Private / AICTE Approved / NAAC A+").

**2. Editable-everything.**
- `profile-basic.tsx` now defaults the Basic Information panel to **edit mode when the college's
  editable fields are all empty** (fresh college edits directly, no read-mode click-through);
  populated colleges keep the read view + Edit toggle.
- `MediaPanel` (`profile-sections.tsx`) is now **editable**: an empty college shows an
  "Upload college building image" CTA; once uploaded it shows a 4:3 preview + "Replace image" +
  "Uploaded" badge. Panorama pills are preserved.

**3. Real building-image upload (full stack, migration 032).**
- `catalog.colleges.image_url` stores the **R2 object key** of the uploaded building photo
  (nullable; empty = the upload empty-state). No new RLS — `colleges_own` (011) scopes the write,
  `colleges_public_read` scopes public SELECT.
- Server: `POST /college/media/image` (multipart) → validate jpg/png/webp + ≤5MB → R2 `Put`
  `colleges/<id>/cover.<ext>` → `SetCollegeImageURL`. Reads presign `image_url` to a 15-min GET URL
  in both the public `catalog.Service` and the college `PortalService` (R2 injected via a new
  `catalog.ImageStore` interface — cross-domain via interface, §3.5). `CollegeCard` (list/search
  DTO) + both detail scans carry `image_url`.
- Client: `lib/campus-photo.ts` gains `collegeImage(id, imageUrl)` = uploaded image **or** the
  deterministic stock `campusPhoto(id)` fallback. `useUploadCollegeImage` (multipart → `POST
  /college/media/image`, invalidates `['college-portal']`).

**4. Standard 4:3 image on student pages.**
All college image slots render through `collegeImage` with a consistent **4:3 `object-cover` crop**:
`college-photo-card` (home/dashboard/search), `compare`, and the public `/colleges/[id]` hero (a 4:3
banner, shown only when an image is uploaded). `application-card` uses the stock fallback (its
application DTO doesn't carry `image_url` — a secondary slot, documented scoping).

**Decisions recorded:**
- **D8** — `tagline` dropped at the data layer (user-directed "completely remove"), not just hidden.
- **D9** — accreditation text driven by real data, not hardcoded (§3.4).
- **D10** — real R2/MinIO upload for college media, not a mock or base64.
- **D11** — `application-card` keeps the stock fallback (admissions DTO has no image column); the
  uploaded image propagates to the primary college cards + public page + profile.

**New/changed files:** `server/migrations/032_college_media.sql`; catalog `model.go`, `repository.go`,
`service.go`, `college_portal_service.go`, `college_portal_handler.go`, `college_portal_repository.go`,
`router.go`; `client` `lib/campus-photo.ts`, `hooks/use-college-detail.ts`, `hooks/use-colleges.ts`,
`features/college/hooks.ts`, `features/college/tabs/{profile,profile-basic,profile-sections}.tsx`,
`components/college-photo-card.tsx`, `features/student/{compare,application-card}.tsx`,
`app/colleges/[id]/page.tsx`. Asset: `public/images/college-profile-hero.webp`.

### §6.1l College portal Overview tab rebuild (user-directed deviation, 2026-09-13)
The college portal Overview tab (`features/college/tabs/overview.tsx` — previously 4 flat cards +
a Value Insight + a prospectus card) is a DITTO of a new overview mockup: a hero identity card,
4 fact tiles, About + feature chips, Quick actions, Key information, Value Insight + ROI, Recent
updates, and a "Build your future" CTA. The demo college is seed #1 (Meridian, `ARV-CLG-00000001`),
whose seed matches the mockup exactly (placement 88%, avg ₹6,20,000, highest ₹24,00,000, recruiters
`TCS/Infosys/Zoho/…`, year 2025-26; course total ₹2,57,500 → ROI 620000/257500 = **2.4x**, the
image's own figure computed honestly). No server changes — the fields all land on the existing
`CollegeDetail` from `GET /college/portal`. `OverviewTab` drops its unused `analytics` prop
(`college-area.tsx` still passes `analytics` to `AnalyticsTab`).

**Decisions recorded (honesty §3.4 / traceability §3.6):**
- **D12 — hero is a plain white card, not the mockup's bg photo.** User override: no background
  photo and no tagline quote (the `tagline` column was dropped in migration 032 — never fabricated).
  The real accreditation lines (type/ownership/AICTE/NAAC) render as pills only when the data exists.
- **D13 — Recent updates rows are derived, never fabricated.** "Admissions {year} Open" (earliest
  open `app_deadline` → `?tab=courses`), "Placement drive by {top recruiter}" (`has_open_drive` →
  `?tab=placement`), "New student review" (latest approved review → `?tab=reviews`). The mockup's
  "Tech Symposium" has no data source → never rendered; there is no updates page → no fake "View
  all" link, rows deep-link instead. Honest `Unavailable` when nothing exists.
- **D14 — Quick actions are all real.** Download Prospectus (existing `downloadPDF`), Visit Website
  (`https://` external, only if `website`), View Photo Gallery (only when `image_url`/panoramas
  exist, else honest toast → `?tab=profile` media), Get Directions (Google Maps of the real address).
- **D15 — feature chips are EARNED from data**, not static: Quality Education ← NAAC/NBA,
  Industry Exposure ← career/industry flags, Modern Infrastructure ← infra flags, Strong Placements
  ← placement ≥ 75%. An empty college shows no chips.
- **D16 — real numbers, never the mockup's.** Exact course count (2 for Meridian), 88%,
  ₹6,20,000/₹24,00,000, "42 acres" (real `infra.campus_area`, not the mockup's 120), ROI computed
  as `avg_package / first course total` to 1 decimal with a "Not a ranking" pill.

**New/changed files:** rewrite of `features/college/tabs/overview.tsx` (local sections
`OverviewHero`/`FactTile`/`AboutCollege`/`QuickActions`/`KeyInfo`/`ValueInsight`/`RecentUpdates`/
`FutureCard`); one-line edit to `features/college/college-area.tsx` (`<OverviewTab c={c} />`).
Read-only tab — no new mutations, no token/RLS/shell changes. Deep links reuse the `?tab=` param
via `router.push('?tab=…', { scroll: false })` (§3.7).

### §6.1m Founding 100+ Partners landing update (user-directed deviation, 2026-09-15)
A temporary campaign ("Founding 100+ Partners") layered onto the landing page,
header, and footer. Campaign copy only — **no new partner database model, no new
backend endpoint, no mock submission path** (§3.5 single mutation path is kept).

**Landing page (`app/page.tsx`):**
- A static **founding-partner banner** is added *above* "Popular Colleges": a navy
  trust gradient band with a "Founding 100+ Partners" eyebrow, campaign H2, short
  description, and an orange `Partner With Us` CTA → `/partner/founding100`.
- The old **"Why Choose AARVETHU?"** section (4 feature columns, `future-starts.webp`
  promo card, `Get Started → /login`) is **removed** and replaced with two compact
  **partner rails**, each a `SectionHeader` + `CardRail`:
  - **Learning Partners** — exactly 2 placeholder tiles.
  - **Career Partners** — exactly 5 placeholder tiles.
- Each tile is a stable `220px`-wide 16:9 card (desktop frame **220 × 124 px**), with
  the WebP rendered via `next/image` at **`object-contain`** so a real partner logo can
  replace the placeholder later **without cropping**. Tiles are keyboard-focusable
  buttons, mobile rails scroll horizontally (CardRail snap-x), widths/container +
  token usage match the existing Popular/Explore conventions.

**Temporary assets (`client/web/public/images/`)** — six brand-neutral 640×360 WebP
placeholders (16:9), abstract neutral brand blocks with replaceable labels (NOT
fabricated institution logos):
- `founding-learning-01.webp`, `founding-learning-02.webp`
- `founding-career-01.webp`, `founding-career-02.webp`, `founding-career-03.webp`, `founding-career-04.webp`, `founding-career-05.webp`

Keep filenames and 640×360 dimensions unchanged when replacing the placeholders.

> **Correction (2026-10-11):** the "220px-wide 16:9 `object-contain`, no cropping"
> tile contract above is **superseded** by §6.1y: the DB-backed rails render
> through `ImageMarquee`, whose tile is a fixed `aspect-[16/10]` frame with
> `object-cover` (`client/web/src/components/ImageMarquee.tsx:56`). Any accepted
> ratio is cover-cropped. This mismatch is the historical reason the old
> 16:10 ±3% upload gate contradicted the shipped 16:9 seeds — see §6.1y. The
> `640×360` seed dimensions and filenames above are unchanged.

**Route `/partner/founding100` (`app/partner/founding100/page.tsx`):** reuses the
existing authenticated college-registration flow via the shared
`<PartnerRegistrationForm>` (`components/partner-registration-form.tsx`) — the exact
same `POST /auth/register` with `role=college` as `/partner`, same validation, same
redirect to `/college/onboarding`. The page adds founding-program copy and a
"temporary founding program" notice. No new API/table/mock.

**Shared form refactor:** the 19-field registration form + validation + `register()`
mutation were extracted from `/partner` into `components/partner-registration-form.tsx`
(exported `PartnerRegistrationForm({ submitLabel })`). Both `/partner` and
`/partner/founding100` render it, so validation/mutation logic is never duplicated
(§3.5). `/partner` keeps its enterprise header + benefits strip; `/partner/founding100`
keeps its founding header + temporary-notice + benefits strip.

**Header / footer labels (traceability):**
- `components/top-bar.tsx` — the public CTA was relabelled from "Partner With Us" to
  **"Founding 100+"** and re-routed from `/partner` to `/partner/founding100`.
  **Superseded 2026-10-13 (§6.1be):** both links now render — **"Partner With Us"**
  (`hidden lg:block` → `/partner`) and **"Founding 100+"** (`hidden sm:block` →
  `/partner/founding100`).
- `components/site-footer.tsx` — the company-link row item was relabelled to
  **"Founding 100+"** and re-routed to `/partner/founding100`. **Superseded
  2026-10-13:** the footer now lists **both** "Partner With Us" and "Founding 100+".
- `components/app-shell.tsx` — `/partner/founding100` added to `PUBLIC_ROUTES` so it
  renders the standard public header + footer. `/partner` stays public as the general
  registration route (no redirect). **2026-10-13:** the mobile drawer adds a
  "Partner With Us" entry so header/drawer/footer agree.

### §6.1n Landing responsive layout (user-directed deviation, 2026-09-16)
Mobile/tablet layout fixes for the landing page (`app/page.tsx`). Root cause: the
hero's **fixed `aspectRatio: '1983 / 1100'` inline style** locked the section's height
to `width × 0.5547` (~216px at 390px, ~427px at 768px) while the stacked mobile
content needs ~800–900px. A plain block box does **not** grow from an aspect-ratio
(that content-based minimum only applies to flex/grid items), so the hero overflowed
over the fixed pill header above and the Founding 100+ band below — the "randomized
sizing/positioning". All changes are scoped **below `lg`** so desktop (≥1024px)
computed layout stays byte-identical.

| Region | Fix | File |
|---|---|---|
| Hero box | Inline `aspectRatio` removed; new `.landing-hero` class (below): `<lg` content-driven `min-height` (600px; `55.5vw` tablet floor ≈ image proportion); `≥1024px` **exact** `aspect-ratio: 1983/1100` — **superseded by §6.1an (2026-10-04): `≥1024px` is now `height:60vh; min-height:440px`** | `src/styles/globals.css` |
| Hero inner | Below `lg` only: `pt-24 pb-12 md:pt-16 md:pb-12 lg:pt-0 lg:pb-0` clearance under the floating pill header (lg = original zero padding) | `app/page.tsx` |
| Search pill | `rounded-full` → `rounded-3xl md:rounded-full` (stacked rows become a neat 24px card; desktop keeps the stadium) | `app/page.tsx` |
| Quick actions | `sm:grid-cols-6` → `md:grid-cols-6` (640–767 becomes a roomy 3×2; ≥768 unchanged) — **row removed by §6.1an (2026-10-04)** | `app/page.tsx` |
| Partner tiles (Learning + Career) | `w-[420px]` → `w-[85vw] max-w-[420px] md:w-[420px]` (phone = ~85vw card with a peek; ≥768 = exactly 420px) | `app/page.tsx` |
| Rail arrows (Popular + Category, 4 buttons) | `flex` → `hidden md:flex` (phones scroll by touch; tablets/desktop keep them) | `app/page.tsx` |
| `SectionHeader` | `justify-between` → `flex-wrap items-center justify-between gap-x-4 gap-y-2` (lets "View all →" wrap on narrow widths; a no-op when the row fits) | `components/ui/index.tsx` |

**Desktop-preservation strategy:** the aspect lock moved out of the inline style into
`.landing-hero`, where the `≥1024px` media query applies the **same property, same
value** (`aspect-ratio: 1983 / 1100`) — desktop computed CSS is identical to the
previous inline style. No data, hook, route, or token changes; the `640×360
object-contain` §6.1m partner-image contract is untouched.

**Verification (per §6.1o the E2E suite was retired):** the layout was manually
checked at desktop (hero ratio ≈ 1.803, stadium radius ≈ 9999px), mobile (hero
bottom > 500px → no clipping, pill radius < 32px, tile ≤ 86vw, arrows count 0),
and tablet (arrows visible, tile = 420px, hero grows), plus regression (hero input
+ "Open menu" still visible).

**Known caveat (documented):** at 1024–1279px desktop windows the aspect box can
already clip slightly today; per the desktop-stays-exact instruction this is left
as-is (a one-line follow-up could grow the floor there if ever requested).

### §6.1o Student-area mobile & tablet responsive pass (user-directed deviation, 2026-09-16)

A coherent app-like mobile/tablet pass for the student area, complementing the
landing pass (§6.1n). **Goal:** keep desktop (≥1024px) pixel-identical; rebuild the
phone layout (<768px) as a coherent bottom-tab app; fix the tablet band (768–1023px).
Breakpoints are Tailwind defaults used everywhere: **phone = base (<768) / tablet =
`md` (768–1023) / desktop = `lg` (≥1024)**. Every change is gated at base or `md:`;
**nothing at `lg+` changes.**

**Breakpoint contract (non-negotiable):**
1. Every change is gated at base or `md:` — nothing at `lg+` changes.
2. Fidelity (§3.3): where an inline style must differ by breakpoint, the desktop
   value moves verbatim into a `globals.css` utility with media queries — the exact
   §6.1n `.landing-hero` precedent.
3. No logic/data changes: hooks, TanStack mutations (single mutation path §3.5),
   routing, `?tab=` deep links (`use-tab-param.ts`), and trust rules untouched. Only
   classNames, style→class moves, JSX ordering, one new component, and CSS additions.
4. Every change keeps `assertNoHorizontalOverflow` green at 360/390/430/768.

**Design-system additions (`src/styles/globals.css` + `src/lib/tokens.ts`):**

| Utility | What |
|---|---|
| `.aur-tab-strip` | One consistent horizontal tab-strip (college tabs / applications tabs / profile section chips). Bounded scroller; the mobile niceties — scroll-snap, negative-margin bleed so the active pill isn't clipped, edge fade via `mask-image`, hidden scrollbar — apply **only below `lg`**, so desktop stays byte-identical to the plain `flex … overflow-x-auto` it replaces. Never sets a gap (callers keep their own). |
| `.aur-card-grid` | `grid-template-columns: repeat(auto-fill, minmax(min(240px,100%), 1fr))` — replaces the search inline style; `min(240px,100%)` is overflow-proof below 272px; desktop math identical. |
| `.aur-hero-media` | `aspect-ratio: 16/9` below `md`, `4/3` at `md+` (verbatim current inline value) — college hero not taller than the viewport on phones. |
| `.aur-scroll-fade` | Soft right-edge fade for any bounded scroller (compare table). |
| `.aur-hide-scrollbar` | `scrollbar-width:none` + webkit — clean strips on touch. |
| `.aur-bottom-nav` | Fixed bottom bar, `padding-bottom: env(safe-area-inset-bottom)`, z-30 (below Modal/drawer z-50). |
| `BOTTOM_NAV` (`tokens.ts`) | `'56px'` — shell pads mobile content by this + `SAFE_BOTTOM`. |

**Bottom tab bar (your chosen app-like nav):** new `components/mobile-tab-bar.tsx` —
a fixed `md:hidden` bar with 5 items (Home `/dashboard`, Search `/search`, Compare
`/compare`, Applications `/applications`, Profile `/profile?tab=personal`), icon +
10px label, active = trust-blue soft pill. Items come from `STUDENT_BOTTOM_TABS`
(`nav-config.ts`, single source like every nav config). `RoleShell` accepts an
optional `bottomNav?: React.ReactNode`; when present it pads the mobile `<main>` by
`calc(BOTTOM_NAV + SAFE_BOTTOM)` (the existing `isMobile` style branch). `app-shell.tsx`
passes `<MobileTabBar/>` only for the student branch. The sidebar drawer (Menu
hamburger) remains for the secondary items (Cutoff Predictor / Saved Colleges /
Guidelines / Logout) — nothing is lost.

**Per-page notes:**

| Page | Change | Why |
|---|---|---|
| `components/filter-sheet.tsx` | Root `md:hidden` → `lg:hidden`; drag handle; sticky "Apply filters" footer | Fixes the **dead Filters button on tablets** (the Filters button shows below `lg` but the sheet was `md:hidden`). Neater sheet. |
| `features/student/application-card.tsx` | Deadline rail `min-w-[132px]` → `min-w-0 sm:min-w-[132px]`; top row `flex-wrap`; kebab `p-2 sm:p-1.5`; stepper `gap-1 sm:gap-2` | 360px college-name squeeze + tap target; desktop values preserved via `sm:` restores. |
| `features/student/dashboard.tsx` | StatCards `md:grid-cols-4` (from `lg:`), card `p-3 sm:p-4`; hero `py-7 sm:py-12`/`px-5 sm:px-8`; Applications/Journey side-by-side from `md` | 4 stats fit at `md`; roomier phone hero; tablet two-up. |
| `features/student/search.tsx` | Both inline `gridTemplateColumns` → `.aur-card-grid` | Overflow-proof card grid (G3). Sort stays hidden `<sm` — intentional: the filter sheet carries sort (documented mobile-only sort location). |
| `app/colleges/[id]/page.tsx` | Hero inline `aspectRatio` → `.aur-hero-media`; tabs → `.aur-tab-strip` | Oversized hero on phones (G3); consistent tab strip (G2). |
| `app/apply/page.tsx` | Container `px-5` → `px-4 sm:px-5` | Minimal mobile breathing room; footer already `.aur-action-group`. |
| `features/student/compare.tsx` | Header actions + bottom-banner CTA → `.aur-action-group md:flex-row`; table adds `.aur-scroll-fade` | Full-width stacked CTAs on phones (G12); scroll affordance. |
| `features/student/applications.tsx` | Tabs → `.aur-tab-strip`; toolbar right `flex-col sm:flex-row`, input `w-full sm:w-64`, select `w-full sm:w-auto` | Consistent tabs (G2); search/sort stack below `sm` (G9). |
| `features/student/profile.tsx` | Mobile section chips (`.aur-tab-strip lg:hidden`) under the header; left-rail vertical nav `hidden lg:block`; grid `order`: center `order-1 lg:order-2`, left `order-2 lg:order-1`, right `order-3`; avatar+completion two-up `sm:grid-cols-2 lg:grid-cols-1`; right-rail cards `sm:grid-cols-2 lg:block lg:space-y-4` | Horizontal chip strip on mobile (G10); the active form is first on phones (G7); tablet two-up. |
| `app/saved-colleges/page.tsx` | Compare/Unsave `min-h-[44px] sm:min-h-0` | Tap target on phone, zero desktop height change (G4). |
| `app/cutoff-predictor/page.tsx` | Result card `flex-wrap` | Verdict pill drops under text instead of squeezing (G11). |
| `app/guidelines/page.tsx` | **No change** (audited clean — pills wrap, `flex-col sm:flex-row` buttons). |

**Desktop-preservation strategy** mirrors §6.1n: every inline style that had to
differ by breakpoint moved into a `globals.css` utility where the `lg+` (or `md+`)
media query applies the **same property, same value** (e.g. `.aur-hero-media`
`4/3` at md+, `.aur-card-grid` identical minmax at all sizes). No data, hook, route,
token-value, or trust-rule changes.

**Verification:** the automated E2E specs that previously pinned these
layouts were retired entirely (§6.1o); the client is verified via `npm run build`
(type check) plus manual review at the 360/390/430/768/1024+ widths. The specific
behaviors this section introduces — bottom bar visible `<768` / absent `≥768`,
FilterSheet opening at 768, and the `/profile` form appearing above the avatar card
on phones — are part of the §6.1o record and are checked manually.

**Documented intentional mobile-only sort location:** on `/search` the sort control
is hidden below `sm` (as before) because the FilterSheet carries the sort on phones;
on `/applications` the sort select is full-width on phones and inline at `sm+`.

### §6.1p Single-surface `/login` — student OTP + partner email-check flow (user-directed deviation, 2026-09-16)
> **Superseded (2026-10-12).** The mobile-OTP student mode and the password-box
> partner mode below are gone: `/login` is now student-default (Google GIS) with
> Guide/College revealed as an inline partner sub-view (email OTP) — see
> §6.1ay/§6.1az/§6.1ba. Kept as the historical design record only; do not
> implement from this section.
The `/login` page drops its two-tab switcher for **one page, two modes** — no tabs:

- **MODE A — Student (OTP), default.** Unchanged mobile → Send OTP (dev mock) →
  OTP → `POST /auth/otp/verify`. Below the primary button a **"Continue with
  partner login"** link switches to MODE B.
- **MODE B — Partner.** Demo chips (College Partner / Support-Admin / Super Admin —
  copied verbatim from the old Staff tab) autofill email **and** password **and**
  jump straight to the password-revealed state. Email → **`POST /auth/email/check`**
  (new server probe) → **registered**: reveal password box + remember-me → real
  `POST /auth/login` (reuses `submitStaff`); **unregistered**: open the
  `PartnerRegisterModal`. A symmetric **"← Log in with mobile (student)"** link
  returns to MODE A. Editing the email after the password box appears resets back
  to email-only + Continue (prevents a stale "registered" branch).
- **New server endpoint `POST /auth/email/check`** (`identity.Service.CheckEmailRegistered`):
  returns **only** `{registered: boolean}` — never account metadata (enumeration
  surface minimal). It is unauthanted and CSRF-exempt (pre-session, like
  `/auth/login`), and scopes `app.auth_email` on the tx exactly like `Login` so the
  `users_auth_lookup` RLS policy matches (db-schema.md §11). Trust rule §3.4: the
  registered/unregistered branch is decided **server-side**, never by the client.
- **`PartnerRegisterModal`** (new in `auth-modals.tsx`) wraps the shared
  `PartnerRegistrationForm` (single mutation path §3.5), seeding its login email
  with the email typed on `/login` and closing on success. The form gains a
  **T&C consent checkbox** (submit disabled until checked; server-enforced
  `consent` instead of the old hardcoded `true`) plus optional `initialLoginEmail`
  / `onSuccess` props — this also gives `/partner` and `/partner/founding100` the
  same consent UX. After registration the form's `register()` sets the auth user;
  the login page's authed-bounce effect redirects (`/college/onboarding` vs
  `/college/dashboard` render the same overview, so the benign race is acceptable).
- **`RegisterModal` (student self-registration) is unmounted from `/login`** — the
  "Register new applicant profile →" entry point is removed. The component is
  retained and trivially re-mountable; this is a **documented gap** (OTP verify
  does not auto-provision unknown mobiles — server `VerifyOTP` → 401 "no student
  account found for this mobile"). A future `/register` route or entry link can
  restore it.
- **Email enumeration** is inherent to the requested UX — accepted, mitigated by
  the boolean-only response, the global rate limiter, and the RLS-scoped lookup.

**Verification:** `go build/vet/test` (server), `npx tsc --noEmit` + `npm run build`
(client), plus manual UI walkthrough of both modes and the probe branch.

### §6.1q Lumina student-content foundation (user-directed deviation, 2026-09-19)

The logged-in student's **right-side content only** adopts the Lumina Learning
visual language: a 97% neutral canvas, borderless white floating cards, 32px
outer radii, 16px inset-tile radii, low-opacity wide-blur elevation, emerald
content accents, semantic status tints, and compact uppercase/micro labels. The
shared `RoleShell`, public pages, and college/admin/support consoles retain the
AARVETHU reference design and role colors.

The port is deliberately scoped rather than replacing the global AARVETHU
tokens. `globals.css` defines `--lumina-*` HSL channels and light/dark pairs;
`tailwind.config.ts` exposes them under the `lumina` namespace and adds the
`2k`/`qhd`/`4k` screens. This preserves opacity modifiers without allowing the
new emerald primary to leak into conversion CTAs or the trust-blue shell.

Primitive ownership stays under `components/ui/`, which is an allowed import
surface for every role feature:

| Primitive | Responsibility |
|---|---|
| `student-page-shell.tsx` | `max-w-[1600px]` canvas, responsive gutters, page padding and bottom-dock clearance |
| `student-card.tsx` | 32px borderless floating card plus header/title/content composition |
| `student-feedback.tsx` | semantic badges, accessible progress and token-based skeleton |
| `student-stats.tsx` | gradient hero stat, pastel stat tile, progress row and five-entry subject visual wheel |

The dashboard is the first migrated page: loading placeholders, four real stat
counts, Applications, and Journey now consume the scoped primitives. The hero,
data hooks, mutations, routing, recommendation cards, and all honesty rules from
§6.1e are unchanged. Subsequent student pages can opt in through
`StudentPageShell` without affecting another role.

**Font decision:** the source style guide permits “Quicksand (or your font)”,
while AGENTS.md §3.3 requires `system-ui` for reference fidelity. The port keeps
`system-ui` and does not add a global fluid root-font clamp, since either global
change would alter every non-student surface. Large-screen breakpoints are still
available for explicit student-page scaling where a migrated page needs it.

### §6.1r Lumina platform-wide (user-directed amendment, 2026-09-19)

This amendment supersedes §6.1q's student-only scope. Lumina Learning is the
content design language for public pages and all five role areas; sidebar,
top-bar, footer, bottom-dock, and role-gradient chrome keep `SHELL_THEMES`.
The §6.1q primitives and token values are unchanged and are now consumed through
the generalized `LuminaPageShell`. `StudentPageShell` remains a compatibility
alias with console-width and dock-clearance defaults.

College browse cards have one standard: `CollegePhotoCard`, a 270px reference
width, 16:9 media below `sm`, 4:3 media at `sm+`, approximately 340px total
height, and 44px actions. `.aur-college-grid` provides auto-fill columns with a
270px minimum; dense comparison/application rows remain deliberate exceptions.
Public pages use `maxWidth="page" dock={false}`; console areas use the shell
defaults. Dark token pairs remain future-proofing only because no theme writer
or toggle is shipped.

### §6.1s Compare page: comparison builder (user-directed deviation, 2026-09-20)

The student compare page is one continuous comparison builder rather than an empty
state that redirects students to search. The header now renders at every selection
count, and the page presents real verified colleges directly through
`CompareCollegePicker`. The picker, selection tray, mobile action bar, and existing
§6.1g table all read the same optimistic `student-profile.compare_list` cache. The
service-level five-college check and database trigger remain authoritative; no API,
server, schema, or route changed.

**Region → implementation → data-source mapping:**

| Builder region | Implementation | Data source |
|---|---|---|
| Always-visible header | `features/student/compare.tsx`; real `N of 5`, inline Add another and gated report download | `student-profile.compare_list` + loaded `CollegeDetail` rows |
| Candidate search | `CompareCollegePicker`; deferred `query`, placeholder previous data, exact college/city/state placeholder | `GET /colleges?query=…&sort=rating&limit=8` |
| Saved colleges | Picker section filtered by saved IDs | shared `GET /colleges?limit=100` cache + `saved_colleges` |
| Similar choices | “Same state” when state exists, otherwise “Same institution type” | verified catalog `state` / `institutionType` filters, rating sort |
| Popular verified colleges | Deduplicated picker section with unconditional verified label/shield | verified-only `GET /colleges?sort=rating&limit=8` |
| Dense candidate row | `CollegeCardRow mode="compare-picker"`; 56px `collegeImage`, real fee/score/rating, 44px Add control | `CollegeCard` DTO; verified-only list contract |
| Selection feedback | `CompareSelectionTray`; two primary slots, expandable three optional slots, polite live count | optimistic `compare_list` + `['college', id]` detail queries |
| Mobile action | `CompareBottomBar`; fixed above the student dock using `BOTTOM_NAV` + `SAFE_BOTTOM` | derived selection count |
| Comparison action | enabled at two selections; smooth-scrolls to `#compare-table` without auto-jumping on selection | client selection state only |
| Comparison table / PDF | existing §6.1g DITTO table, rows, cards, and `PDF_ROWS` | real `CollegeDetail` queries |

**Deliberate deviations and interaction decisions:**

1. The misleading “personalized recommendations” banner is removed. The picker uses
   only saved IDs, backend filters, and rating order; it does not claim a recommender.
2. The header is visible at zero selections. “Add another college” expands and focuses
   the inline picker and never routes to `/search`; the orientation-only Back link stays.
3. `CollegeCardRow` gained a backward-compatible picker mode. Its existing default
   search-page rendering and self-held save/compare actions are unchanged.
4. `useToggleCompare` is the single mutation path. It cancels profile refetches,
   snapshots the pre-mutation list, updates the shared cache optimistically, rolls back
   on error, and invalidates on success. The pre-update add/remove intent is retained
   separately because TanStack Query runs `onMutate` before `mutationFn`.
5. The picker is the initial default UI at every selection count (user-directed
   2026-10-08): it used to load expanded only below two selections and collapsed
   for two or more, so the page opened short and then expanded vertically on the
   first “+”, which read as inconsistent. It now starts expanded and stays
   expanded; choosing the second college never auto-scrolls, and the explicit
   Compare CTA still initiates the transition.
6. Download Report renders only after at least two college details have loaded. Query
   and mutation failures use `StudentInlineError`; first loads use row-shaped
   `StudentSkeleton` placeholders.
7. The mobile bar uses the shared dock constants rather than duplicated pixel values:
   `calc(BOTTOM_NAV + SAFE_BOTTOM + 12px)` below `md`, then `bottom-4` where the dock is absent.

**Lumina and traceability:** `StudentPageShell` owns the console canvas;
`StudentCard` owns picker/tray surfaces; `StudentSkeleton` and
`StudentInlineError` own states; builder colors use the `lumina` namespace except
for the documented trust-blue link/add controls. Catalog reads remain governed by
verified-college trust rule §12.2. Selection persists through the student compare-list
entity and the §3.5 mutation path.

### §6.1t Mobile compare, drawer, and profile rail (user-directed amendment, 2026-09-20)

The student phone layout received a focused interaction correction without changing
desktop geometry or data paths:

| Mobile region | Implementation | Reason |
|---|---|---|
| Role navigation drawer | `role-shell.tsx` paints `T.surface`, a border and elevation only while `<md`; it exposes `aria-controls`, `aria-expanded`, and hidden state | prevents page cards/text showing through the open drawer while preserving the continuous desktop role backdrop |
| Compare selection summary | `CompareSelectionTray compact` renders a short instruction and a two-column set of real selected/empty slots; the fixed `CompareBottomBar` remains the sole phone CTA | surfaces actual college candidates in the first viewport instead of spending it on a desktop-height tray |
| Compare images | the first deterministic representative campus fallback is local `public/images/hero-campus.webp` | a candidate never displays broken alt text when an external image host or optimizer rejects the request |
| Profile section rail | sticky Lumina surface below shell controls; non-shrinking 44px icon tabs with short phone labels, `tablist` semantics, and active-tab auto-centering | removes overlapping nowrap labels and keeps section navigation reachable in long forms |
| Profile form semantics | shared `Field` generates and connects control ids; profile breadcrumb and inactive bottom-nav items use readable body text | keeps visible labels available to assistive technology and restores mobile AA contrast |

The compare picker, profile mutations, URL `?tab=` state, role navigation targets,
verified catalog reads, and desktop layouts are unchanged. No server, API, database,
or new color token is introduced.

### §6.1u Public college profile, gallery media, and clean URLs (user-directed deviation, 2026-09-20)

Migration 038 and the public `/colleges/[id]` route establish the current profile
contract. Canonical URLs use a name-only `seo_slug`; deterministic numeric suffixes
resolve duplicate names, UUID lookups still redirect to the canonical slug, and old
UUID-suffixed slugs are deliberately not retained as aliases.

The public page uses `LuminaPageShell maxWidth="page" dock={false}`, `StudentCard`,
`PastelStatTile`, `StudentBadge`, `StudentSkeleton`, and the shared `EmptyState`.
`components/college-profile/` owns the breadcrumb, identity/gallery hero, six-stat
strip, nine-tab navigation, overview, detail tabs, gallery lightbox, and sticky
decision sidebar. Tabs are URL-addressable through `useTabParam`; missing values are
shown as unavailable and are never synthesized.

College media is organized under stable UUID prefixes:

```text
colleges/<college_id>/logo/logo.<ext>
colleges/<college_id>/cover/cover.<ext>
colleges/<college_id>/gallery/<timestamp>-<n>.<ext>
```

`logo_url`, `image_url`, and `catalog.college_photos.object_key` store object keys.
Both public and portal services presign them for one hour. College-role mutations are
`POST /college/media/logo`, `POST /college/media/image`, `POST
/college/media/photos`, `PATCH /college/media/photos/order`, and `DELETE
/college/media/photos/{photoId}`; database RLS
and repository ownership predicates enforce the write boundary. New writes use the
organized prefixes. Existing pre-038 cover keys remain readable in place; there is
no implicit bucket-wide move because migrations cannot establish external R2 state.

### §6.1v College completion parity, profile actions, and media uploads (user-directed deviation, 2026-09-20)

College completion has one server-owned contract. `PortalService.ComputeCompletion`
extends the reference's 12 equal checks with **Hero & gallery** (`logo_url` and
`image_url` are both present), making 13 checks: a profile with only media missing
is 92%, not 100%. The same result feeds the portal banner, unified profile,
admin completion, and ARV completeness points. Presigned URLs and stored object
keys are equivalent for this boolean check because both are empty only before an
upload. A table test pins empty, 12/13, and 13/13 behavior.

`profile-editor-page.tsx` never re-derives media completeness. Missing labels map
to 44px **Complete {section} →** actions that deep-link, scroll, and open the
existing editor; unknown future server labels remain visible but non-navigating.
Incomplete section headers use **Complete now**, while completed sections retain
neutral Edit. Submit-for-verification remains available while incomplete for
reference fidelity, is secondary below 100%, and becomes the single primary
profile CTA at 100%.

All logo, cover, and gallery selection now enters
`features/college/profile/media-upload-dialog.tsx`. It states server limits,
prevalidates type/size/count, uploads gallery files sequentially, and renders
per-file queued/uploading/done/error states with real XHR percentage and byte
counters plus retry. `apiUpload()` mirrors `/api`, credentials, CSRF, the shared
error classes, and silent 401 recovery (`recoverFrom401()` + one retry); XHR is
restricted to this request-progress requirement.
The queue invalidates `['college-portal']` once after successful work. Logo SVG
support remains logo-only. The legacy Media panel opens the same dialog.

The bare `/college/dashboard` default is now Analytics (the shell's first
college nav item), replacing reference Overview so visible content and sidebar
highlight agree. Explicit `?tab=overview` remains supported.

### §6.1w College portal responsive and perceived-performance pass (user-directed deviation, 2026-09-20)

College console content stacks at the base breakpoint, preserves the two/four
column tablet/desktop layouts, and keeps primary actions at least 44px. The
verification banner and application action groups become full-width on phones;
Seats becomes 1/2/4 columns; status/SLA badges wrap; numeric fields request a
numeric keypad; reply/conversation/food actions stack; and the weekly-menu table
keeps its deliberate horizontal scroll with a phone swipe hint. Public
`CollegePhotoCard` geometry, Lumina tokens, and shell chrome are unchanged.

Perceived performance uses three coordinated layers:

1. Dashboard and applications route segments have layout-shaped Lumina
   `loading.tsx` boundaries via `ConsoleRouteLoading`.
2. `useRoleGate()` lets console bodies own their gate. Student/college reads may
   begin beside `/auth/me` when the readable CSRF cookie indicates a session;
   the server still authorizes every endpoint. Admin/support reads remain
   disabled until the exact role is known. Login capture and wrong-role cards
   retain their prior behavior.
3. `CollegePhotoCard` prefetches the shared `fetchCollegeDetail()` query on
   pointer enter, focus, or touch start. Detail cache staleness is five minutes,
   matching the public route's 300-second revalidation window and preserving its
   existing SSR `initialData` handoff.

### §6.3a Shared panels live once
`features/shared/shared-panels.tsx` holds `TicketsPanel`, `ReviewModerationPanel`,
`TicketsPanel` and `ReviewModerationPanel` — imported by BOTH `features/admin` and `features/support`
(§6.3a mandate: single source, no duplication). It lives under `features/shared/`,
not inside a role folder, because two roles consume it.

`features/shared/colleges-table.tsx` is the single college-list renderer for
admin and support. Support's College Management tab owns create, one-time
credentials, typed-name soft delete, and profile editing. It wraps the existing
`CollegeProfileEditorPage` in `CollegeEditScopeProvider`, so existing editor
hooks switch from `/college/*` to `/admin/colleges/:id/*` without duplicating
section editors. Edits deep-link as `?tab=colleges&college=<uuid>`. Support sees
bank details as “Admin role only”; the server independently rejects the write.

## §6.3 Why domain/role-aligned (not flat)

- **Flat `hooks/` + `lib/types.ts`** couples every feature to a single type file.
  Splitting the backend later means splitting the frontend too, and a flat structure
  has no seams.
- **`features/<role>/`** mirrors `internal/domain/<name>/` on the server and the
  role areas. College code is a first-class `features/college` module (not hidden in
  `catalog`); admin/support/student are self-describing.
- **Shared components stay in `components/`** (domain-agnostic primitives like
  `Card`, `Btn`, `Modal`) while role-specific components live in their feature
  module. This prevents `CollegeCard` from being imported by the admin feature
  module — it lives in `catalog`.
- **`§6.4` cross-feature imports**: a role module imports only its own folder +
  `lib/` + `components/ui/` + *exported* hooks of other features — never internals.

### §6.1x Student Guide platform (user-directed deviation, 2026-09-21)

The fifth role uses the shared green `RoleShell` at `/guide/dashboard`, with
deep-linked Dashboard, Leads, Wallet, Requests, CRM, and Profile tabs. All reads and writes
live in `features/guide/hooks.ts`; components never call `fetch` directly. The CRM
uses Lumina cards and horizontally scrollable kanban columns with server-validated
forward transitions, append-only notes, grant-aware profile/draft tools, and the
application-bound payment handback action. The shared `components/apply-wizard.tsx`
owns the five-step UI; `/apply` supplies the student adapter while CRM supplies the
grant-checked guide adapter, so class/style fidelity and step behavior are not duplicated.

`/guides` is the student-facing contact-free directory and live progress page;
`/guides/[id]` supplies a shareable guide detail. Students request guidance and
grant/revoke profile access there, top up their sandbox credit wallet, cancel a
pending request for a refund, and review completed guidance. `CollegePhotoCard` emits a non-blocking,
student-only intent event before navigation, and the college profile expert CTA
deep-links to the guide list. The applications page renders a payment-pending
handoff card whose CTA deep-links to `?focus=<application>&pay=1` and opens the
matching existing student-owned mock payment modal.

Guide request/CRM topics invalidate TanStack caches through `realtime-bridge.tsx`.
Student and guide wallet top-up are explicitly sandbox AARVETHU Credits operations
using the existing 900ms `MOCK_TXN` gateway; no money or external payment provider
is involved. Escrow holds, refunds, payouts, application bindings, and reviews are
real PostgreSQL state protected by FORCE RLS and SECURITY DEFINER checks.

There is no automated browser suite. Client changes are verified with `npx tsc
--noEmit`, `npm run lint`, and `npm run build`, plus a manual walkthrough against
the seeded local dev stack (AGENTS.md §4).

---

### §6.1y Landing partner rails: DB-backed, Super-Admin managed (user-directed deviation, 2026-09-24)

Supersedes the §6.1f/§6.1m partner-rail contract: the two home-page rails are no
longer hardcoded `LEARNING_PARTNERS`/`CAREER_PARTNERS` arrays. Content now lives in
`system.landing_partners` (migration 049) and is served by the public
`GET /api/partners`; a Super-Admin manages it in the existing role-shell console
at `/admin/dashboard?tab=partners` (no new route — the `?tab=` deep link is the
dedicated page, per §3.7).

| Region | Implementation | Data source |
|---|---|---|
| Learning / Career rails | `ImageMarquee` (`showIcon={false}`) in `app/page.tsx`, grouped by `kind` | `GET /api/partners` via `hooks/use-partners.ts` |
| Each tile | `<a target="_blank" rel="noopener noreferrer nofollow" aria-label=title>` wrapping the image-only card | `website_url` |
| Logo image | `next/image` of `image_url` (presigned R2 URL) or the seeded static `image_path` fallback; text placeholder if neither | `object_key` → `image_path` |
| Loading | `StudentSkeleton` tiles shaped like real tiles | — |
| Admin tab | `features/admin/partners-panel.tsx` (add/edit/delete/↑↓ reorder per kind) plus the landing hero card (§6.1an) | `GET /admin/partners` + mutations |
| Logo upload | `features/admin/partners-upload-dialog.tsx` — `createImageBitmap` preview + WEBP-only + byte-level XHR progress via `apiUpload()` (silent 401 refresh + one retry, never a global logout) | `POST /admin/partners/{id}/image` |

Captions/subtitles/icon rows are removed (image-only clickable tiles). The upload
path enforces WEBP-only, ≤ 5 MB, min 640×400 and an aspect-ratio band of
1.50–1.85 (16:10 → 16:9) on the client for instant UX **and** independently on
the server, which parses the real WEBP RIFF/VP8/VP8L/VP8X header in pure stdlib
(`server/internal/domain/partners/webp.go`). The band replaced the former
16:10 ±3% gate (2026-10-11, user-directed): the tile is a fixed `aspect-[16/10]`
`object-cover` frame (`ImageMarquee.tsx`), so a 16:9 upload is cover-cropped —
exactly as the shipped 16:9 seed assets already render — and the old gate
rejected the platform's own default content. The dialog now shows the decoded
dimensions, the computed ratio with its nearest-standard label, and a per-rule
pass/fail panel before upload, and previews inside a `16:10` `object-cover` frame
so the admin sees the exact crop.
Writes are admin-only (`requireAdmin` + RLS `partners_admin`); reads are public
(`partners_public_read`). In the R2 dev-mock the upload returns a clean 400 and
the rails keep rendering the seeded placeholders.

**Authenticated reads never mount ungated on a public route (§6.1).**
`CollegePhotoCard` and the public `/colleges/[slug]` profile page gate
`useStudentProfile(hasSessionCookie())`, and `NotificationBell` gates
`useNotifications(hasSessionCookie())`, so an anonymous
visitor to `/`, `/search`, a college profile or any partner-rail surface emits zero
`/student/profile` and `/notifications` reads — and therefore no anonymous
401 → `/auth/refresh` pair. This is the same heuristic every other student
surface uses (`dashboard.tsx`, `college-area.tsx`, `score-badge.tsx`); the server
401/403 split is unchanged. The admin tile renders the uploaded logo with
`unoptimized`, so it can display a URL that the landing page's optimized
`next/image` rejects for an un-allowlisted host; the presigned host must be in
`next.config.js` `images.remotePatterns` (dev `localhost:9000`, prod
`**.r2.cloudflarestorage.com` / `**.r2.dev`). `public-catalog.ts` warns once per
ISR refresh when a rail returns rows but zero uploaded logos, so that
optimizer/presign split is triageable from the Vercel log.

The add/edit modal validates inline on blur through the shared
`client/web/src/lib/website-url.ts` (`websiteError`/`normalizeWebsiteInput`),
mirroring the server's `normalizeWebsiteURL`: a blank title, a title over 120
runes, or a URL that is not http(s) (including a whitespace host or a non-http
`://` scheme) disables Save and shows the field error, and a missing scheme
shows a `Saves as https://…` preview. The server re-validates every write
(trust rule §3.4), and a rejected mutation surfaces the server's named reason
plus its `X-Request-ID` in the toast instead of generic copy.

Files: `server/internal/domain/partners/{model,repository,service,handler,webp}.go`,
`server/migrations/049_landing_partners.sql`, `client/web/src/hooks/use-partners.ts`,
`client/web/src/components/ImageMarquee.tsx`, `client/web/src/app/page.tsx`,
`client/web/src/features/admin/{partners-panel,partners-upload-dialog}.tsx`,
`client/web/src/features/admin/hooks.ts`, `client/web/src/components/nav-config.ts`
(`ADMIN_SHELL` gains the `partners` item).

There is no automated browser suite. Verified with `go build/vet/test ./...`,
`npx tsc --noEmit`, `npm run lint`, and `npm run build`, plus a manual walkthrough
against the seeded local dev stack (AGENTS.md §4).

---

### §6.1z Guidance-as-lead marketplace (user-directed deviation, 2026-09-24)

Supersedes the §6.1x guide-marketplace copy where it conflicts. Guidance is no
longer a student-picks-a-guide flow; it is a broadcast lead.

- **Students receive 500 free AARVETHU Credits at registration** (identity domain)
  and can never top up. `/guides` ("Student Guide") is now a **Get Guidance**
  page: a credits card, a college-picker request form that sends one
  guide-agnostic request for a flat 100 credits (escrow-held), a "My requests"
  list with status badges and Cancel & refund while pending, plus the existing
  "My guide" enrollment/access card and post-completion review. There is **no
  guide list, guide detail page (`/guides/[id]` removed), guide choice modal, or
  mock top-up**. The college picker reuses `useColleges` + `useCollegeDetail`
  (`?collegeId=` deep link still prefills it).
- **Consultants** see guidance requests as open leads in the Leads tab
  (`Accept guidance · 100 credits`); acquiring assigns + enrolls the student and
  immediately shows the student email. The student phone is a separate
  `Reveal phone · 100 credits` action (once per lead). The **Requests tab and its
  nav item are removed**; "Mark completed" stays in the CRM tab. Wallet top-up
  remains consultant-only.

Files: `client/web/src/features/student/guides.tsx`,
`client/web/src/features/guide/{hooks.ts,guide-area.tsx}`,
`client/web/src/features/guide/tabs/{leads,dashboard,wallet}.tsx` (requests tab
deleted), `client/web/src/components/nav-config.ts`,
`client/web/src/lib/realtime-bridge.tsx`. Server:
`server/internal/domain/credits/`, migrations
`050_guidance_lead_enums.sql` / `051_guidance_lead_marketplace.sql`.

### §6.1aa College enterprise rebrand, score UI & admissions register
(user-directed deviation, 2026-09-24)

Supersedes AGENTS §3.3 "system-ui, no Inter" for the whole platform — **Inter is
self-hosted via `next/font`** (`client/web/src/app/layout.tsx`, exposed as
`--font-sans` and wired into `tailwind.config.ts` + `globals.css`).

- **College navy shell:** `SHELL_THEMES.orange` is replaced by `SHELL_THEMES.navy`
  (`client/web/src/lib/tokens.ts`); `SHELL_THEMES['navy']` carries an optional
  dark-sidebar palette (`sidebarBg/sidebarText/sidebarMuted/sidebarHairline`) that
  `role-shell.tsx` renders when present. `COLLEGE_SHELL.nav` gains **Growth** and
  **Admissions** items; the college content canvas opts into `.college-canvas`
  (`globals.css`), which pins `--lumina-primary`/`--lumina-info` to one navy so
  cards, buttons and `PrimaryStatTile` stats resolve to a monochrome scale
  (**superseded by §6.1ac**: `.college-canvas` no longer pins navy — content
  inherits Lumina green; navy stays only on the sidebar chrome).
- **Score UI:** `components/ui/score-gauge.tsx` (`ScoreGauge` / `ScoreBattery` /
  `ScoreShield` / `ScorePill`, fixed zone status colors) leads the Analytics tab
  alongside holdings / next-payout cards; `ScorePill` renders in the college top
  bar via `RoleShell.headerExtra` + `features/college/score-badge.tsx` (shares the
  `['college-portal']` query cache) with a hover/click tooltip showing zone + top
  deduction. `ScoreShield` also marks the Overview score tile and the public
  profile sidebar. A suspended banner in `college-area.tsx` shows `suspend_reason`
  + the configured support contact, hides the verification action and makes the
  Seats tab read-only (the server is the authoritative gate).
- **Growth tab** (`features/college/tabs/growth.tsx`) renders a horizontal tier
  matrix (Basic/Standard/Advanced/Premium) gated on confirmed admissions; see
  §6.1ag. Leads = profile views + applications + questions.
- **Applications / Admissions:** both show the masked phone with a
  `Reveal for 100 credits` action (`useRevealCollegeContact`), the fee split, the
  student ID, and the app-fee numbers; **both** export the filtered/visible rows to
  a real `.xlsx` (SheetJS, lazily imported). `features/college/tabs/admissions.tsx`
  is an admitted-students register; `admissions-trends.tsx` adds year-on-year,
  monthly and custom-range admission counts as inline SVG bars (no chart library).
- **Mandatory profile fields (WS9, extended 2026-09-28):** `Submit for
  verification` is disabled until completion is 100%. Mandatory fields carry a red
  `*` via `<Field required>` (an SR-only "(required)" backs the visual cue), an
  inline `Required` message, and a card-level `Save changes` that stays disabled
  while any required field is blank. For the **basic → bank** cards every
  data-entry control is mandatory — Basic `name`/`short_name`/`established_year`/
  `website`/`official_email`/`official_phone`/`alt_phone`/`students_count`/all 5
  social URLs/`description`; Legal all 8; Representative `name`/`designation`/
  `email`/`mobile`/`department`; Location `state`/`district`/`city`/`locality`/
  `pin`/`address`; Bank `account_name`/`account_number`/`ifsc`. The later cards
  (Admission, Placement, Startup & career, Infrastructure, Hostel & food, Courses,
  Scholarships) keep their existing mandatory logic unchanged. The single client
  source of truth is `features/college/profile/required-fields.ts`; the server
  owns the rule in `requiredSectionFields` plus the card-scoped merged-row check
  in `UpdateBasicDetails` (`basicRequiredFields`/`locationRequiredFields`), and
  present-key format checks (year 1800–current, email, PIN, IFSC, account number,
  website scheme). `SearchSelect` now forwards `id` so the `*` label binds on the
  location card too. Server field errors surface inline. The Basic card notes that
  `institution_type`/`ownership` are set by AARVETHU at verification (needed by
  completion check 1 but not editable here).
- **Transparent fee:** the Apply step-3 shows `college fee + ₹250 platform fee`
  (`components/apply-wizard.tsx`); the student application card derives the same
  `college.admission.application_fee + 250` amount and the receipt prints the
  split (`features/student/application-card.tsx`); the payment modal copy no
  longer claims there is no AARVETHU fee.
- **Admin:** `features/admin/trust-panel.tsx` (tab id `trust`, "Trust & Payouts")
  edits every scoring rule and settles pending payouts.

Files: `client/web/src/lib/tokens.ts`, `components/{role-shell.tsx,nav-config.ts}`,
`components/ui/{score-gauge.tsx,student-stats.tsx,index.tsx}`,
`app/layout.tsx`, `tailwind.config.ts`, `styles/globals.css`,
`features/college/{college-area.tsx,hooks.ts,tabs/{analytics,applications,admissions,growth}.tsx}`,
`features/admissions/hooks.ts`, `features/admin/{hooks.ts,trust-panel.tsx,admin-area.tsx}`,
`components/{apply-wizard.tsx,payment-modal.tsx}`.

### §6.1ab Progress palette, theme-adaptive canvas, blue default buttons, score factors
(user-directed deviation, 2026-09-25)

- **Shared progress palette:** new `lib/progress-status.ts` exports
  `PROGRESS_STATUS` (positive=green / active=green `#10B981` — **recolored from
  blue by §6.1ac** / warning=amber / stalled=red) plus `progressTone(value, opts)`.
  `StudentProgress` and
  `ProgressStatRow` accept a `tone` and always render a text label beside the
  color (color is never the only signal). This is the single source of truth for
  progress/health color (AGENTS §3.8).
- **Green progress bars:** `StudentProgress` fill is now `lumina-success` (green),
  not `lumina-primary` — inside the college `.college-canvas` the old fill
  rendered dark navy. `ScoreBattery` maps both `protected` and `stable` to
  `#10B981` (the dark `#047857` protected fill is removed — §6.1ac); only
  `needs_attention` (amber) and `at_risk` (red) remain non-green.
- **Theme-adaptive shell backdrop:** `SHELL_THEMES[theme].backdrop` is now a
  SOLID light tint of that portal's sidebar color (blue `#F3F8FF`, green
  `#F0FBF6`, navy `#F4F7FC`, purple `#F6F4FE`); `role-shell.tsx` paints the
  region behind the floating content card with it. The Lumina content surface is
  unified at `#F7F9FC` (`CANVAS_BG`, `--lumina-background: 216 45% 98%`), ending
  the white-vs-gray split inside content. **Superseded by §6.1ac (Option B)**:
  every backdrop is now the single neutral `#F7F9FC`; only the sidebar keeps the
  portal color.
- **Primary-blue default buttons:** `Btn` default `tone` flips `jade` → `trust`
  (#0052CC) across every portal; `growth` stays for success and `action` for
  conversion CTAs. `Btn` also gains a `size` scale (`sm` 32px / `md` 44px /
  `lg` 48px); the `!text-xs !py-1.5` hacks are replaced with `size="sm"`.
- **Analytics score factors:** new `components/ui/score-factors.tsx`
  (`ScoreFactors`) renders an ALWAYS-visible red-tinted card — active deductions,
  potential factors to avoid, and earn-back opportunities, all with point
  numbers — at every score level. The Analytics tab (`tabs/analytics.tsx`) lays
  out factors left / square score card right (`lg:grid-cols-[1fr_auto]`,
  score-first when stacked). `ScorePill`/`ScoreGauge` always show a top factor
  even at zero deductions. **Updated by §6.1ac**: the tab now uses the
  horizontal `preview` chips and the score card is shrunk to a `lg:w-[260px]`
  square on the right.
- **Type scale:** `globals.css` adds `.type-h1/h2/h3/body/caption`, stepping up
  one notch at `2xl`; `LuminaPageShell` gains `2xl:px-10 2xl:py-8` for lean-back
  viewports.
- **Server contract:** `trustscore.Rules` gains lowercase JSON tags
  (`penalties`/`bonuses`/`cycle`/`support`/`payout`/`growth`) so the portal
  payload matches the client's `ScoringRules` interface.

Files: `client/web/src/lib/{progress-status.ts,tokens.ts}`,
`components/{role-shell.tsx,ui/{student-feedback.tsx,student-stats.tsx,score-gauge.tsx,score-factors.tsx,index.tsx,student-page-shell.tsx}}`,
`styles/globals.css`, `features/college/{college-area.tsx,score-badge.tsx,profile/profile-editor-page.tsx,tabs/{analytics.tsx,growth.tsx,questions.tsx}}`,
`features/shared/colleges-table.tsx`, `server/internal/domain/trustscore/model.go`.

### §6.1ac Portal visual unification — Option B background, green progress, blue/orange buttons, OC score card
(user-directed deviation, 2026-09-25)

Supersedes the conflicting bullets of §6.1aa (college monochrome canvas) and
§6.1ab (per-portal tinted backdrop, blue `active` progress, vertical score
factors). Every requirement already landed in §6.1ab that is not restated here
stays as-is.

- **One neutral background (Option B):** `SHELL_THEMES.blue/green/navy/purple
  .backdrop` are all `CANVAS_BG` `#F7F9FC`; `.aur-shell-backdrop`, `body`, and
  `T.bg`/`T.sand` match. Only the sidebar keeps the portal color, so the region
  behind/beside the floating content card is the same neutral on every portal —
  ending the white-behind-content seam. Content cards stay **white**
  (`--lumina-card` / `T.surface`) on the `#F7F9FC` surface.
- **Green-led progress / score:** `PROGRESS_STATUS.active` is now green
  (`T.growth` `#10B981`), not blue, so ordinary in-flight bars are green;
  `warning` amber `#D97706` + `stalled` red remain for genuine attention/danger.
  `StudentProgress` track is `bg-lumina-muted` (never dark). `score-gauge.tsx`
  `protected` drops the dark `#047857` → `#10B981` (same as `stable`); amber/red
  unchanged.
- **Neutral stat tiles:** `student-stats.tsx` `PrimaryStatTile` is now a neutral
  white card with a green icon box — it no longer resolves to the canvas primary;
  `PASTELS` and `SUBJECT_VISUALS` are recolored green-led. `.college-canvas` no
  longer pins `--lumina-primary`/`--lumina-info` to navy; content inherits the
  Lumina green (the dark navy sidebar chrome stays on `SHELL_THEMES.navy` only).
- **Blue default buttons, orange only for value CTAs:** `Btn` default `trust`
  (#0052CC) is enforced across every non-conversion button (Create / Save /
  Upload / Edit / Approve / Request correction / View / Explore etc.). Orange
  `tone="action"` (#FF6600) is reserved for exactly three CTAs: **Apply Now**
  (`college-profile/profile-sidebar.tsx`, `profile-hero.tsx`), **Check
  Eligibility** (`apply-wizard.tsx`), and **Top Up Credits**
  (`features/guide/tabs/wallet.tsx`).
- **OC view — Analytics AARVETHU score card:** `score-factors.tsx` gains a
  horizontal `preview` mode (wrapping chips of the first 4 potential factors +
  `+N more` + active-deduction count + "Read more"). `tabs/analytics.tsx` lays
  the expanded factors **full-width LEFT** and the score card shrunk to a
  **square RIGHT** (`lg:w-[260px]`, `lg:aspect-square lg:min-h-[220px]`,
  `self-start`). "Read more" opens the full `ScoreFactors` (all active deductions
  + every potential factor + earn-back) in the existing `Modal`. Factors stay
  visible at every score level (loss-aversion reference).
- **Typography:** `.type-h1/.type-h2` are applied to the page headers of
  `features/{guide/guide-area,admin/admin-area,support/support-area}.tsx`,
  `features/student/dashboard.tsx`, and the college/admin tab headers
  (`tabs/{applications,admissions,overview}.tsx`,
  `profile/profile-editor-page.tsx`, `admin/trust-panel.tsx`); the stray navy
  Overview heading is removed.

Files: `client/web/src/lib/{tokens.ts,progress-status.ts}`,
`components/ui/{index.tsx,student-feedback.tsx,student-stats.tsx,score-gauge.tsx,score-factors.tsx}`,
`styles/globals.css`, `features/college/tabs/{analytics,applications,admissions,overview,profile}.tsx`,
`features/college/{college-area.tsx,profile/{profile-editor-page.tsx,media-upload-dialog.tsx}}`,
`features/{admin/{admin-area,trust-panel,partners-panel,partners-upload-dialog}.tsx,guide/{guide-area,tabs/wallet}.tsx,support/{support-area,college-management}.tsx,shared/{colleges-table,shared-panels}.tsx,student/{dashboard,application-card}.tsx}`,
`app/{about,cutoff-predictor,saved-colleges}/page.tsx`,
`components/{college-card.tsx,college-photo-card.tsx,college-profile/{profile-sidebar.tsx,profile-hero.tsx}}`.

### §6.1ad Corner-radius scale (user-directed clarification, 2026-09-25)

One corner scale for every content surface (canonical restatement also in
`AGENTS.md` §3.8b). Only these radii are used:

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
  dialogs and landing sections; `rounded-md`/`rounded-lg` are never outer content
  surfaces.
- Primitive fixes landed with this rule: `score-gauge.tsx` `ScoreBattery`
  track/fill `rounded-md` → `rounded-full`, terminal nub `rounded-r-sm` →
  `rounded-full`, `ScorePill` popover `rounded-xl` → `rounded-2xl`.
  `score-factors.tsx` / `student-stats.tsx` were already compliant and are the
  cited reference (rounded-2xl tiles, rounded-xl icon boxes, rounded-full pills).
- **Analytics restructure (supersedes the OC bullet of §6.1ac):**
  `tabs/analytics.tsx` outer cards are `StudentCard` (32px); `ScoreGauge` gains
  `compact` (2xl number, inline `/100 · base N`, thin battery, one clamped
  summary line) and the score card drops `lg:aspect-square lg:min-h-[220px]` for
  `lg:w-[210px]`; the funnel becomes a `sm:grid-cols-3` row of `rounded-2xl`
  stage tiles with `StudentProgress`; free-insights + loss-aversion merge into
  one card with the Sponsor CTA (`?tab=sponsor`). All detail stays in the
  existing `ScoreFactors` "Read more" `Modal`.
- **Deferred (follow-up, not this change):** the remaining `Card` → `StudentCard`
  sweep across the other college/admin/support tabs (purely visual).

Files: `client/web/src/components/ui/score-gauge.tsx`,
`features/college/tabs/{analytics,sponsor}.tsx`, `features/college/college-area.tsx`.

### §6.1ae Sponsorship console + sponsored labeling/ranking rule
(user-directed deviation, 2026-09-25)

- **Sponsored placement rule:** a sponsored college is always labeled
  (`StudentBadge`/pill "Sponsored", action-orange) wherever its card renders
  (`CollegePhotoCard`, `CollegeCardRow`) and may appear first in Search and
  Recommended as a **labeled paid placement**. Sponsorship never affects the
  AARVETHU Score. The former "never ranked higher" copy in `app/about/page.tsx`
  and `docs/db-schema.md` is rewritten to match. Sponsored-first ordering already
  existed in `catalog/repository.go` (`ORDER BY sponsored DESC, …`).
- **Sponsor console:** `features/college/tabs/sponsor.tsx` (deep-linkable at
  `/college/dashboard?tab=sponsor`; nav item `sponsor`/`Sponsorship` under
  Insights). Shows status (Active/Paused), the shared AARVETHU Credits balance,
  sponsorship credits remaining, organic leads (30d), sponsored clicks (30d) and
  credits spent, the sandbox top-up card (orange **Top Up Credits** CTA,
  `MOCK_TXN`, no money), a 14-day inline-SVG organic/sponsored chart, and the
  click ledger — **no student identity is ever shown to colleges**.
- Hooks `useSponsorSummary` / `useSponsorTopUp` (`features/college/hooks.ts`)
  back the console; top-up invalidates `college-sponsor` + `college-portal`.
- The Analytics sponsor upsell placeholder was removed; the Boost CTA routes to
  this tab.

Files: `features/college/tabs/sponsor.tsx`, `features/college/hooks.ts`,
`features/college/college-area.tsx`, `components/nav-config.ts`,
`components/college-photo-card.tsx`, `app/about/page.tsx`.

### §6.1af Billing console + applicant review grid/dialog
(user-directed, 2026-09-26)

- **Student code, never a PK:** the college review surfaces show
  `student_code` (`ARV-STU-…`), not `platform.users.id` (docs/db-schema.md §1.2).
  `ApplicationListItem`/`CollegeApplication` expose `student_code`; exports use a
  "Student code" column.
- **Applications & Admissions grids:** `StudentCard` cards laid out
  `grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4` (3-up ≥1280px,
  4-up ≥1536px, matching the `max-w-[1600px]` console). Applications adds a
  status-chip filter row; the card face shows name/status/SLA,
  course/app-no/student-code, the fee split, masked phone + "Reveal 100", and a
  **View details** action (the whole card is clickable). Admissions defaults to
  **confirmed only**, with a "Show offers awaiting fee" toggle and an honest
  "Admitted on" (`offer_accepted_at`, or "date not recorded") — unaccepted offers
  are never presented as admissions.
- **`StudentDetailsDialog` (`features/college/student-details-dialog.tsx`):**
  lazy per-application profile via `useCollegeApplicantProfile`
  (`GET /college/applications/{id}/student`, RLS + college-owned). Sections
  (Application/Contact/Academic/Personal/Preferences) are `rounded-2xl` inner
  tiles inside the wide `Modal`; every empty field renders `—` and a wholly empty
  section renders "This student has not filled this section yet." Missing data is
  never invented. Footer carries the full pipeline; **Issue offer** takes an
  optional joining-instructions note (the existing `note` plumbing). Contact
  reveal goes through the existing `useRevealCollegeContact` (100 credits, once).
- **Billing tab (`features/college/tabs/billing.tsx`, `/college/dashboard?tab=billing`,
  nav item `billing`/`Billing` under Insights directly below Sponsorship):** one
  `GET /college/billing` payload drives KPI tiles (balance, credits spent with a
  real kind breakdown, credits purchased with invoice count, holdings), the
  credits ledger (filter pills + invoice-linked rows + export), invoices
  (printable sandbox PDF via `lib/pdf.ts`, rate-labelled, tax ₹0.00), earnings
  (college share vs platform fee — "not payable to you"), payouts (read-only),
  and a "How billing works" legend. Period select is a pure client filter; top-up
  uses the orange **Top Up Credits** CTA, issues an invoice and invalidates
  `college-billing`. The Sponsorship header gains **View invoices** + **Billing**.
- **Admission letter date fix:** the student admission letter prints the real
  confirmation date (paid `admission_fee` payment → `offer_accepted_at` →
  `confirmed` timeline entry), never `todayStr()`.
- **Buttons:** the application/admission actions use `Btn size="sm"` (no
  `!text-xs !py-1.5` overrides), per §6.1ab/§6.1ac.
- **Skew hardening (2026-09-27):** `useBillingSummary`/`useCollegePortal` are
  shaped reads (AGENTS §3.5) — their `select` fills every collection
  (`ledger`/`invoices`/`earnings_rows`/`payouts`/`spent_by_kind`/`earnings`,
  `completion.missing_sections`, `growth.tiers`/`growth.metrics`) so a client
  newer than its API degrades to the shared `EmptyState`, never a white screen.
  `GrowthTab` and `BillingTab` keep their own `?? []` guards, and `api()`
  surfaces non-JSON errors as `Request failed (HTTP <status>).` so a stale
  server self-diagnoses.

Files: `features/college/student-details-dialog.tsx`,
`features/college/tabs/{applications,admissions,billing,invoice-dialog,sponsor}.tsx`,
`features/college/{hooks.ts,college-area.tsx}`,
`features/admissions/hooks.ts`, `features/student/application-card.tsx`,
`components/nav-config.ts`.

### §6.1ag College Growth Portal — horizontal tier matrix
(user-directed deviation, 2026-09-27)

The Growth tab (college role, `/college/dashboard?tab=growth`) is rebuilt as a
horizontal tier matrix. The four tiers and their one-time credit grants are
gated on **confirmed admissions made**:

| Tier | Header color | Admissions | Credits | Pay-for-next (₹, mock) |
|---|---|---|---|---|
| Basic | light teal `--growth-tier-basic` | 0–99 | 10 | free starting tier |
| Standard | dark teal `--growth-tier-standard` | 100–999 | 100 | 999 |
| Advanced | green `--growth-tier-advanced` | 1,000–9,999 | 1,000 | 4,999 |
| Premium | orange `--growth-tier-premium` | 10,000+ | 10,000 | 24,999 |

- **Gate metric = admissions.** Confirmed applications index the gate row; the
  other four rows (Total leads, AARVETHU Score, Profile completion %, Admission
  conversion %) keep independent per-column checks. `current_tier` is the highest
  unlocked tier, so a paid skip advances the "Your trending level" column even
  before the admissions are earned.
- **Tier colors are tokens.** `globals.css` adds `--growth-tier-basic/-standard/
  -advanced/-premium` plus `--growth-tier-active` (current-column tint), exposed
  as the `growthTier` Tailwind namespace. No page code names a hex (§3.8).
- **Credits + paid skip.** Reaching a threshold auto-completes the milestone and
  grants the tier's credits to the shared AARVETHU Credits wallet once
  (idempotent). "Pay for next level" charges the internal mock gateway and grants
  the credits immediately, so credits stay reserved for sponsored leads. Growth
  tiers **never** affect the AARVETHU Score (§12.2). Prices/thresholds live in
  `system.app_config.growth_tiers` (Super-Admin `growth_tiers` put).
- **Layout.** `StudentCard` → `StudentCardContent` → `.aur-scroll-x` →
  `min-w-[880px]` grid whose `gridTemplateColumns` is
  `240px 120px repeat(tiers.length, minmax(130px,1fr))` (inline style, so 2–6
  admin-configured tiers never break the grid); the metric column is
  `sticky left-0`, achieved cells show a green `CheckCircle`, the gate row
  carries per-cell `+N cr` hints and a `Paid` badge, and the current tier column
  is tinted `--growth-tier-active`. The `Btn` default is trust-blue (not the
  orange value-CTA set).
- **Level benefits card (migration 066, 2026-09-30).** Between the next-level
  card and the matrix: one `StudentCard` titled "Level benefits" with a
  `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4` of `rounded-2xl` tiles, one per
  tier — colored header strip from `TIER_HEADER`, `Unlocked`/`Current`/`Paid`
  badge, and the tier's `benefits` as `rounded-full` chips (success-tinted when
  unlocked, `bg-lumina-muted` when locked; "No benefits configured yet." when
  empty). The next-level card adds an "Includes:" chip row from
  `next.benefits`. All reads are nil-safe (`t.benefits ?? []`).
- **Payload.** `GrowthSummary` replaces the old `levels[]`/`progress_pct`
  contract: `{tiers[{…,benefits[]}], metrics[], current_tier, admissions_total,
  leads_total, credits_earned, next?{…,benefits[]}}`. `POST /college/growth/unlock`
  returns `{level,name,credits_granted,balance,txn_id,message}`.
- **Version-skew empty state (2026-09-27).** A client at HEAD can receive the
  pre-337fc78 payload (`levels[]`, no `tiers[]`); `normalizePortal` keeps
  filling `tiers: []` so no consumer dereferences `growth.tiers` directly. What
  changed is the copy: the guard (`!growth || tiers.length === 0`) previously
  blamed the score engine ("once the AARVETHU Score engine is active"), which
  misdiagnosed release skew. It now says the portal API is running an older
  release and offers a **Retry** that `refetch()`es the shared `college-portal`
  query (via `useCollegePortal`), so a recovered API or a fresh deploy clears
  the state in place.

Files: `features/college/tabs/growth.tsx`, `features/college/hooks.ts`,
`styles/globals.css`, `tailwind.config.ts`.

### §6.1ah Landing ISR + 429 UX (user-directed, 2026-09-28)

Fix for the platform-wide 429s caused by an uncached, chatty landing page plus a
shared rate-limit key (server-architecture §4).

- **`/` is now ISR**, not a client-only page. `app/page.tsx` is a **server
  component** (`export const revalidate = 60`) that reads the five public
  payloads via `lib/public-catalog.ts` helpers and renders the unchanged pixel
  markup from `app/landing-view.tsx`. N visitors therefore cost at most one
  upstream read per TTL instead of five uncached client calls each.
- **`initialData` handoff.** `useColleges`, `usePlatformStats`,
  `useCollegeCategories`, `useSearchFacets` and `useLandingPartners` accept an
  optional `initialData` (+ `staleTime`) and are seeded from the server payload
  with `staleTime: 5 * 60_000`, mirroring the proven `useCollegeDetail` +
  `/colleges/[id]` pattern. A failed server fetch (null) falls back to the
  normal client fetch. Zero markup change — §3.3 fidelity is preserved.
- **Public read cache headers.** Identity-free reads (catalog list/stats/
  categories/facets/cutoffs/sitemap, `/partners`, `/legal/*`) send
  `Cache-Control: public, max-age=30, s-maxage=60, stale-while-revalidate=300`
  (`phttp.PublicCache`). College **detail** is intentionally excluded — it
  records a real profile view, so edge-caching it would undercount analytics.
- **Empty-rail logging (user-directed, 2026-09-30b).** `lib/public-catalog.ts`
  `publicFetch` logs the endpoint alongside a thrown error
  (`console.error('[public-catalog]', path, error)`) instead of a bare
  `console.error(error)`, and `warnEmptyRail` emits one `console.warn` per ISR
  regeneration when a 2xx payload is empty for a rail that is expected to be
  non-empty (`/colleges`, `/colleges/stats`, `/colleges/categories`,
  `/colleges/facets`). A dark catalog is a legitimate HTTP 200 with an empty
  array — invisible to every other surface — so the Vercel function log is the
  missing signal; the browser console deliberately stays quiet and the honest
  Lumina empty state renders. The server-side counterparts are the throttled
  request-time WARN and the `/healthz` `catalog` block
  (server-architecture.md §5.17).
- **429 UX.** `api-client.ts` parses `Retry-After` into a `RateLimitError`
  (`retryAfterMs`). A safe read retries once when the wait is ≤5s; the
  `QueryProvider` retry policy retries a GET 429 up to twice honouring
  `retryAfterMs`, while 401/403 stay terminal and mutations are never retried.
  The landing rail shows a friendly "High traffic right now — retrying in ~Ns"
  state instead of an empty rail. `/healthz` is never rate-limited.
- **Session-restore 429 self-heal (user-directed, 2026-09-29).** `/auth/me` is
  not a TanStack query, so `auth-context.tsx` treats a `RateLimitError` as
  transient: it does **not** conclude "no session" (which would push the user
  into the login flow that is also 429ing) and instead schedules exactly one
  background re-probe after `min(retryAfterMs, 30s)`, cleared on unmount. The
  login page's `requestError()` maps a `RateLimitError` to "Too many requests —
  please wait ~Ns and try again." so a transient 429 never reads as a hard
  logout/failure needing manual intervention.
- **Crawlers.** AI crawlers stay allowed (`app/robots.ts`); ISR is the
  mitigation for their load, per the product decision of 2026-09-28.

Files: `app/page.tsx`, `app/landing-view.tsx`, `lib/public-catalog.ts`,
`lib/api-client.ts`, `lib/query-provider.tsx`, `lib/auth-context.tsx`,
`app/login/page.tsx`, `hooks/use-*.ts`.

### §6.1ai One save per college-profile card (user-directed, 2026-09-28)

The unified profile editor (`/college/dashboard?tab=profile`, §6.1j-a) used to
show a header **Done** (a pure `?edit=1` URL toggle that persisted nothing) plus
one save button per panel — two on `basic` (grid + About), three on
`hostel` (`hostel` + `food` menu + `food` options), two on `startup`. Every card
that holds inputs now presents **exactly one primary `Save changes` at the
bottom-right**; it persists everything typed in the card and then collapses the
card back to its read view. The client-side consolidation reuses the same hooks
and endpoints, so §3.5's single mutation path and every server-side validation
are untouched.

**Mechanism.** `features/college/profile/section-save.tsx` holds the whole
feature: `SectionSaveContext` (value = only the stable `register` callback),
`useSectionSaveAction` (a panel publishes `{dirty, pending, error, invalid, save}`;
the save fn lives in a ref so the registration effect never loops),
`useSectionSaveRegistry` (the card owns the entries), `useSectionSaveFooter`
(the one visual language: real dirty badge + Cancel + `Save changes`), and
`useSectionDraft` (explicit dirty flag). `SectionCard` derives
`hasActions/dirty/pending/invalid/error`, runs every registered save in one
`Promise.all`, then notifies once and calls `onSaved()` → `setEditing(false)`.
`Cancel` discards drafts through unmount — no reset token.

**Header.** While editing a card with registered actions the header shows a
non-interactive `Editing` badge (the word **Done** disappears platform-wide);
the two action-less cards (`Hero & gallery`, `Courses`) show `Close`, and the
support-role `Admin role only` bank badge is unchanged.

**food.tsx data-bug fix.** The weekly menu draft is now per-day
(`Record<day, meals>` seeded from every real menu row) instead of seeded once
from Monday, so switching the Day select preserves edits and the card save PUTs
only the dirty days plus one `PATCH /college/food` for options.

**Button → endpoint (unchanged).**

| Card (`?s=`) | Panels / endpoints fired by the one save |
|---|---|
| `basic` | `PATCH /college/profile` (basic grid + `description`, one payload) |
| `legal` | `PATCH /college/legal` |
| `representative` | `PATCH /college/representative` |
| `location` | `PATCH /college/profile` |
| `bank` | `PATCH /college/bank` |
| `admission` | `PATCH /college/admission` |
| `placement` | `PATCH /college/placement` |
| `startup` | `PATCH /college/startup` + `PATCH /college/career` |
| `infrastructure` | `PATCH /college/infra` |
| `hostel` | `PATCH /college/hostel` + dirty `PUT /college/food-menu/{day}` + `PATCH /college/food` |
| `scholarships` | `PATCH /college/scholarships` |

**Mandatory gate (user-directed 2026-09-28).** The same change makes every
control in the `basic` → `bank` cards mandatory while editing, with the rule
enforced on both sides: `required-fields.ts` drives the `*`, the inline `Required`
message, and the disabled `Save changes`; `UpdateBasicDetails` applies a
card-scoped merged-row check (Basic and Location share `PATCH /college/profile`,
so the patch is overlaid on the stored row and only the card actually being saved
is validated), and `requiredSectionFields` gains Legal and Representative
`department`. The later cards keep their existing mandatory sets, per the
user's direction. Because Basic and Location share one endpoint, the merge is
deliberately per-card — a union rule would block saving one card until the other
was complete. Note that completion check 1 still needs `institution_type` and
`ownership`, which have no input in this editor, so even a fully filled Basic
card leaves `Submit for verification` blocked until AARVETHU sets them; the Basic
card now states this explicitly. The card-scoped gate is coercive by design:
fields some colleges
legitimately lack (NBA/NIRF, alt phone, social URLs, locality) must be filled or
the card will not save. The website read link no longer double-prefixes the
scheme.

**Out of scope (recorded):** Hero & gallery (uploads auto-persist through
`MediaUploadDialog`), Courses (each row is its own entity endpoint), and
`MediaPanel`/`SocialPanel` (only reachable from the dead `tabs/profile.tsx`).
No server, endpoint, table, RLS, or token changes. Known follow-up: jumping to
another card with unsaved edits still discards that card's drafts silently
(the same as the old Done); a dirty-guard dialog is deliberately not part of
this change.

Files: `features/college/profile/section-save.tsx`,
`features/college/profile/profile-editor-page.tsx`,
`features/college/tabs/{profile-basic,profile-sections,admission,placement,startup,career,hostel,food,infrastructure}.tsx`.

### §6.1aj Admission fee fields + section numeric coercion (user-directed, 2026-09-28)

The Admission card now publishes two independent fees: the existing
`application_fee` (₹0–750; the platform adds a flat ₹250) and a new
**`admission_fee`** (₹0–10,000) that is **display only** — the student admission
payment stays `round(tuition × 0.1)` server-side (payment_service.go). Both appear
on the college read view and the public `/colleges/[id]` Admissions tab via
`components/college-profile/profile-tab-content.tsx`.

**The string→number bug (fixed).** Every admission numeric field arrives from an
`<input>` as a string; the server used `toFloat`, which rejected numeric strings
(500), and a blank `deadline` was cast straight to `DATE` (500). The single fix is
`normalizeSectionFields` in `college_portal_service.go`: a numeric-key table per
section (admission/placement/hostel/infra) coerces `""`/`null` → SQL NULL and
numeric strings → numbers, returning a field-level 400 with the exact message for
out-of-range values; the admission `deadline` must match `^\d{4}-\d{2}-\d{2}$`.
It runs before `validateRequiredSectionFields` for every section. The client mirror
is `FEE_LIMITS`/`fieldError` in `features/college/profile/required-fields.ts`:
the Admission editor strips non-digits, shows the red `Field` error, fires an
over-cap toast once per episode (verbatim: "Limit has been set for application
fees to less than 750rs" / "…admission fees to less than 10000rs"), and disables
`Save changes` while invalid. `MAX_COLLEGE_APPLICATION_FEE` in
`lib/admissions-constants.ts` is now the one cap value shared by `apply-wizard`,
`application-card` and the editor. Courses edit gained the same number coercion
for `tuition` plus visible `onError` toasts (`tabs/courses.tsx`).

Migration 062 adds the column and both CHECKs; the show-only semantics are
recorded in `docs/db-schema.md` §5.8.

### §6.1ak 100% profile-completion visibility gate (user-directed, 2026-09-28)

A verified college is withheld from **every public listing** until its profile is
100% complete. The gate is one stored number,
`catalog.colleges.completion_percent` (migration 063), maintained by triggers from
`catalog.fn_profile_completion` (the same 13 checks as `MissingSectionLabels`):
a BEFORE trigger on `colleges` scores `NEW`, and AFTER triggers on the eight
profile tables refresh the owning row. The `%` bar, the AARVETHU score's
completeness component and the gate all read that one number, so they can never
disagree.

**Gate surface.** `catalog.SearchColleges` (home Popular, student search,
dashboard Recommended, compare/guide pickers), `ListCategoryCounts`,
`ListSearchFacets` (states) and `ListSitemapEntries` each add
`AND completion_percent = 100`; migrations 027/028/030 are re-created in 063 with
the same filter so landing/facet counts can never disagree with search.
**`GET /colleges/:id` stays reachable** at any completion % (seeded applications,
shared links, support review), and admin/support lists keep their own queries.
`SubmitForVerification` now enforces `completion_percent = 100` server-side (400
otherwise), not just in the UI.

**Client alert.** The profile editor header shows the red alert
"Complete your profile to 100% — currently your college won't show for students."
above the progress bar whenever `completion.percent < 100`
(`features/college/profile/profile-editor-page.tsx`); the same sentence sits
beside `Profile completion: X%` in `features/college/college-area.tsx`. The
existing "Complete `<label>`" quick links remain beneath it.

**Media passthrough + seed.** `r2.PresignGet` now returns a key unchanged when it
starts with `/` or `http(s)://`, so the seeded monogram logos
(`client/web/public/images/colleges/{mit,gce,sasc,cus}.svg`) and deterministic
stock `image_url` values are never signed into dead links once real R2
credentials exist. `server/seed/seed.sql` completes SASC/CUS (representative,
address, placement, startup/career flags, hostel, food, media) so all four
verified colleges reach 100% and stay listed; NHCA stays `submitted` + incomplete
as the unverified example.


## §6.1aj Admin-authored Growth engine (user-directed, 2026-09-28)

**Definition is data.** Growth levels and metrics are rows in
`system.growth_levels` / `system.growth_metrics` (migration 064), editable from a
new Super-Admin **Growth** tab (separate from Trust, which keeps score rules
only). The portal `growth` payload is built server-side from those rows via a
code `SourceRegistry` — admin composes, code computes. The tier ladder accepts
2–6 active levels with strictly ascending thresholds; each metric carries a band
per active level and an optional "out of" bound.

**Status:** live end-to-end on the server (`GET/PUT /admin/growth-levels`,
`GET/PUT /admin/growth-metrics`, table-driven portal payload) and in the
Super-Admin UI (`/admin/dashboard?tab=growth`).

**Level benefits (migration 066, 2026-09-30).** The former single "Unlock text"
field is replaced by a per-level **benefits editor**: existing chips with a ×
remove, an inline `TInput` where Enter or "Add benefit" appends, trimmed and
bounded to 8 entries / 160 chars client-side (the server is authoritative). The
help key is `growth.level.benefits`. The editor sits inside the level card so the
panel's one-Save flow is unchanged, and benefits ride the same
`PUT /admin/growth-levels` (no new route, §3.5).

## §6.1ak Profile Form Builder (user-directed, 2026-09-28)

**One source of truth.** `system.profile_sections` and `system.profile_fields`
define every profile card and field (label, type, required, min/max, source
column or custom JSONB). The schema is embedded in `GET /college/portal` and
exposed publicly via `GET /profile-schema`, so the college editor, the read
tiles and the public profile can render from the same definition. The save gate
(`required`) and the completion score (`completion` flag) are separate, which
preserves seed parity with the former 13 hardcoded checks (now evaluated by the
schema-driven `catalog.fn_profile_completion_row`).

**Admission fee (same date).** The student offer payment charges the college's
listed `admission_fee` (100% to the college); an unset fee disables the offer CTA
and the API rejects it. Colleges without a listed fee stay below 100% and are
hidden from student search until they publish one — the intended "unpriced =
incomplete = hidden".

**Status:** server side (schema-driven validation, completion, fee) and the
Super-Admin builder canvas (`/admin/dashboard?tab=schema`) are live. The
client-side renderer landed in Phase 5: `features/college/profile/
schema-fields.tsx` reads the definition from `GET /profile-schema` and renders
the field-backed sections whose schema fully covers their columns — **legal,
representative, bank, admission and infrastructure** — in both edit
(`SchemaFieldsPanel`) and read (`SchemaTiles`) modes, so an admin label/required/
type/bound edit is visible in the console without a client release. Saves still
ride the single path (`PATCH /college/{section}`; `PATCH /college/profile` for
basic/location). Custom (`source='custom'`) values persist as JSONB through
`catalog.MergeCustomFields`. Completion labels are now schema-driven server-side
(`ComputeCompletionWithSchema`). **Recorded remaining gap:** sections with
unmodelled array/composite state (courses, recruiters, hostel room types, the
weekly food menu, startup/career flags, gallery, scholarships) and the public
`components/college-profile/*` read tabs keep their bespoke code-defined panels,
because the schema does not yet model those composite values; the mobile mock is
untouched by design.

### §6.1al Super Admin inline help (i-buttons) (user-directed, 2026-09-30)

Every Super-Admin control that changes another portal's behaviour carries an
inline **`InfoButton`** that explains what it does and, crucially, names the
**portal + page** it changes. The feature is client-only: no API, migration,
RLS or token change, and the single mutation path (§3.5) is untouched.

**Primitive.** `components/ui/info-button.tsx` exports `InfoButton` plus the
`HelpEntry` / `HelpImpact` types. It follows the hand-rolled `ScorePill` popover
pattern (`score-gauge.tsx` L122–144) — no new dependency. Two variants:

- `popover` (default) — an anchored `rounded-2xl` card (`max-w-[min(18rem,calc(100vw-2rem))]`)
  for card headers and form fields; dismisses on pointerdown-outside and Escape.
- `modal` — the shared wide `Modal`, for page/tab-level walkthroughs.

The trigger is a real `<button>` with `aria-label="About {title}"` and
`aria-expanded`; the popover is `role="dialog"`. `align` flips the card to the
right edge to avoid viewport overflow at 375px. A card body has three sections:
**What this does**, **Where it changes things** (bulleted `portal · page — effect`),
and an optional amber `note` for sandbox/mock or immutability caveats.

**Content registry.** All copy lives in `features/admin/help-content.ts`
(`ADMIN_HELP: Record<string, HelpEntry>`, ~90 namespaced keys such as
`trust.penalty.sla_breach`, `growth.level.credits`, `schema.field.required`).
One file keeps the cross-portal claims auditable and forces every entry to name
the affected portal + page. Copy is written to be true for the Support and
Super-Admin consoles wherever a surface is shared.

**Prop pass-through.** `Field`, `StatCard` (`components/ui/index.tsx`) and
`PastelStatTile`/`PrimaryStatTile` (`components/ui/student-stats.tsx`) gained an
optional `info?: React.ReactNode` rendered in the label row, so the ~50 form
fields in Trust/Growth/Schema get an identically placed `i` with one prop;
`Field` keeps its generated `htmlFor` binding (the info button is a sibling of
the `<label>`, never a child). `InfoButton`/`HelpEntry` are re-exported from the
`components/ui` barrel.

**Placement inventory.** `admin-area.tsx` (page header modal,
pending banner, 4 overview tiles, funnel/data-quality/recent-apps cards,
students tab + per-row actions, colleges tab + status, applications, payments,
refund section + decision, analytics, audit logs, suspend modal);
`trust-panel.tsx` (page header modal, live preview, each penalty card header +
all penalty fields, reward-base weights, earn-back rows, cycle/payout/support,
payouts card); `growth-panel.tsx` (levels + metric headers and every field, save
button); `profile-schema-panel.tsx` (intro modal, section header/fields, field
editor, add/disable); `partners-panel.tsx` (rails, reorder/logo/edit/delete,
placeholder); `features/shared/shared-panels.tsx` (tickets header + resolve,
reviews header + actions). `features/shared/colleges-table.tsx` is left
untouched; its status vocabulary is explained from the admin header above the
table so the support-shared component stays role-neutral.

**Also (2026-10-01):** the in-page horizontal tab strip in `admin-area.tsx` was
removed — it duplicated the role shell. Every console tab (including `growth`
and `schema`, added to `ADMIN_SHELL.nav` earlier) is reached from the
`components/nav-config.ts` sidebar, which drives the same `?tab=` param. The
pending-colleges banner now renders on **every** tab so the count the rail
carried is not lost (see §6.1aj).

### 6.1ag Error handling & incident reporting (2026-09-30)

The client is a first-class incident reporter and never shows a raw server
message for a 5xx.

- **Correlation.** `lib/api-client.ts` sends `X-Request-ID` on every request
  (and on XHR uploads). `ApiError` carries `incidentId` (from `X-Incident-Id`)
  and `requestId`. For a 5xx the server body message is replaced with friendly
  copy plus the public reference (`Something went wrong on our side. Reference:
  ERR-XXXXXXXX`) at `toApiError` — the single choke point every hook uses.
- **Boundaries.** `app/error.tsx` (route) and `app/global-error.tsx` (root,
  renders its own `<html>`) render the shared `components/ui/friendly-error.tsx`
  panel and report the failure. They did not exist before, so a render crash was
  a blank page.
- **Global capture.** `lib/incident-bridge.tsx` (mounted once in
  `app/layout.tsx`) listens for `window.onerror` and `unhandledrejection` —
  the async/chunk failures React boundaries cannot see.
- **Reporter.** `lib/incident.ts` `reportIncident()` POSTs keepalive JSON to
  `/api/incidents`, dedupes per session (one fingerprint/60s, cap 5), redacts as
  a courtesy (the server is authoritative), and never throws or loops.
  `lib/query-provider.tsx` reports a failed query/mutation once per fingerprint
  via `QueryCache`/`MutationCache` `onError`, leaving the retry policy
  untouched.
- **Toasts.** `lib/toast-context.tsx` now carries a variant background (the
  former toast had none — white text on transparent, so error toasts were
  invisible) and replaces an unfiltered `internal server error` fallback.
- **Admin console.** `features/admin/incidents-panel.tsx` (filter bar, KPI
  tiles, `incident-trend-chart.tsx` inline-SVG trend, feed) plus
  `incident-detail-dialog.tsx` (summary, request meta with IP masked, message,
  collapsible stack, copy/resolve/ignore actions). Lumina only:
  `StudentCard`/`rounded-2xl`/`StudentBadge`/`PastelStatTile`/`EmptyState`, no
   new hex and no chart dependency. `hooks.ts` adds `useAdminIncidents`,
   `useAdminIncidentMetrics`, `useAdminIncident`, `useUpdateIncidentStatus`; the
   tab is wired into `AdminArea.TABS`, `ADMIN_SHELL.nav` and `help-content.ts`.

### 6.1aj Audit console + rail removal (user-directed, 2026-10-01)

The Super-Admin audit tab was a plain, non-clickable card list hard-capped at 100
rows with no filters — at any real traffic the retention window would be
invisible (the first page would cover minutes). It now mirrors the incidents
console.

- **Panel** `features/admin/audit-log-panel.tsx`: header + `InfoButton`
  (`admin.auditlogs`), a one-line retention note (originally "7-day rolling
  window · cleared nightly at 00:00 IST"; superseded by migration 096 —
  protected classes are permanent and only non-sensitive operational rows prune
  after the configured window; see `docs/db-schema.md` §1.5), a compact filter card (`TInput` search over
  action/resource/email, Role and Result `TSelect`s), a feed of clickable cards
  (`Card hover`, `StudentBadge` for result/role, long values truncated with
  `min-w-0`), `EmptyState` and `StudentSkeleton` loading. No KPI tiles — the
  metrics machinery stays on incidents.
- **Dialog** `features/admin/audit-detail-dialog.tsx`: the selected row is the
  entire stored record, so it receives the row as a prop (no second fetch, no new
  endpoint). Shows every stored column — id (with Copy), action, resource, actor,
  role, result, occurred and pretty-printed metadata (or `—`) — plus the line
  "Append-only record · cannot be edited". No action buttons. It reuses the `Row`
  helper exported from `incident-detail-dialog.tsx` (both live in
  `features/admin`, so this is intra-feature).
- **Hook** `hooks.ts`: `useAdminAuditLog(filter, enabled)` returns
  `{ audit_log, total }`, query key `['admin-audit', filter]`, with `q`/`role`/
  `result`/`limit`/`offset` (mirrors `useAdminIncidents`). The call site moved
  out of `admin-area.tsx` into the panel, so the request is no longer fired on
  every admin tab.
- **Badge mapping is explicit** (`result === 'success' ? 'success' : 'danger'`) —
  `studentStatusVariant` maps `failure` to info because its regex matches
  `failed`, not `failure`.
- **Rail removal:** the in-page horizontal `TABS.map` strip in `admin-area.tsx`
  (and its now-unused `tabTitle`/`TAB_LABEL`) was deleted — it duplicated the
  `ADMIN_SHELL.nav` sidebar, which already drives `?tab=`. The pending-colleges
  banner now renders on every tab (`tab === 'overview'` guard dropped) so the
  red count the rail carried is preserved and more prominent.

**Honest limits:** `system.audit_log.result` is always `'success'` today (no call
site writes `'failure'`) and `metadata` is always NULL, so the Result filter/badge
and the metadata block are correct against the schema but will only ever show
`success` / `—` until a caller starts recording failures or metadata. That is an
identity/domain change, out of scope here.

Files: `features/admin/audit-log-panel.tsx`, `audit-detail-dialog.tsx`,
`hooks.ts`, `admin-area.tsx`, `help-content.ts`; server side §5.20.

### §6.1am Landing "How it works" 6-step journey band (user-directed, 2026-09-30; rewritten 2026-10-04; rewritten to the 6-step journey 2026-10-08)

A six-step "How it works" band on the public landing page, rendered as the
student journey (royal blue). **Moved by §6.1an (2026-10-04)** from below the
two partner rails to directly below the hero (above Popular Colleges); the
Founding 100+ banner moved below the rails. **Order superseded 2026-10-09
(§6.1aq):** the Founding 100+ banner now sits above How it works (no longer
below the rails), and the band is followed by the new Why AARVETHU section then
the Confusion band.

- **Component:** `components/how-it-works.tsx` — a single static, prop-less
  `'use client'` component (no fetch, no state) mounted by
  `app/landing-view.tsx` in its own `<section>` container directly after the
  hero. It is ISR-safe: the landing's server payloads (§6.1ah) are untouched.
- **Steps are authored marketing copy, not the enum (user-directed deviation,
  2026-10-08):** the band no longer imports `STATUS_FLOW`/`STATUS_LABEL`. It owns
  a local `STAGES` array of six journey steps —
  `Explore → Compare → Submit Application → Offer Letter in 24 Hours → Pay
  Admission Fee → Admission Secured` — each with a title, one short description
  line and an existing `ui/icons.tsx` icon (`Globe`/`Columns`/`File`/`Mail`/
  `IndianRupee`/`GraduationCap`). The application-status enum is **untouched**
  and still powers the applications tracker; the tracker, not this band, is the
  source of truth for lifecycle statuses. This supersedes the former "stages are
  the enum" rule.
- **Honest 24-hour figure:** `SLA_HOURS` (`lib/admissions-constants.ts`, app-config
  `sla_hours`; server `SLAHours = 24`) is the college's application-review SLA and
  is interpolated into the step-4 title (`Offer Letter in ${SLA_HOURS} Hours`).
  The description words it as a fast review ("Colleges review fast — your offer
  arrives with clear next steps."), never a guaranteed offer. No other fabricated
  figures.
- **Title, description, CTAs (user-directed 2026-10-11, §6.1ax):** the former
  eyebrow + headline + third line collapsed to a 2-line header — a `type-h1`
  `<h2 id="hiw-title">` reading **"How it works"** (the eyebrow text promoted to
  the heading) over one lead `<p>` ("From explore to admission — in six simple
  steps."); the old headline line was deleted. The per-stage white `rounded-2xl` cards are
  **removed**: each step is now an icon node + title + one short line directly on
  the tinted band, which is the bulk of the vertical shrink. The band still closes
  with a single real-route CTA pair — `Start exploring` (solid, `/search`) and
  `Talk to a guide` (outline, `/guides`) — rendered through the shared `Btn`.
  Steps are intentionally **not** individually clickable (steps 4–6 point at
  auth-gated routes and would mostly bounce visitors to `/login`). (`Find your
  college` and `Track admission` were removed 2026-10-04/2026-10-08;
  `/applications` remains reachable from the nav.) No new route, hook, fetch,
  endpoint, table, or server change.
- **Color — scoped royal blue (user-directed 2026-10-04):** the section root
  carries the `.hiw-trust` class (`globals.css`), a one-line scoped override
  `--lumina-primary: 216 100% 40%` (= `#0052CC`, mirrors `T.trust`), exactly the
  `.college-canvas` precedent. Every `bg-lumina-primary/*`, `text-lumina-primary`
  and inline `hsl(var(--lumina-primary) …)` then resolves to royal blue with
  **zero new hex in page code** (§3.8). The band is a `rounded-3xl` blue-tint
  gradient bordered by `hsl(var(--lumina-primary) / 0.18)`; icon tiles are
  `rounded-xl`, number badges `rounded-full`, CTAs through `Btn` (`rounded-xl`).
  Inner content cards are gone (the band is the only content surface).
- **Flat icon tiles:** a single `rounded-xl` tint tile (`bg hsl(--lumina-primary /
  0.16)` with the icon in `hsl(--lumina-primary)`) carrying the existing flat
  stroke icon, plus a `h-5 w-5 text-[10px]` number badge. Tiles are `h-10 w-10`
  (`lg:h-12 lg:w-12`), down from the former `h-14 w-14`. The final step
  ("Admission Secured") gets the solid blue fill with white glyphs and a check
  badge as the outcome. The former CSS-composited depth treatment (extruded
  `translate-x/y-1` slab, `linear-gradient` face, `bg-white/25` gloss bar, 3D
  perspective tilt) was **flattened 2026-10-17** — depth must not be faked with
  CSS (AGENTS §0.1). Hover is a plain `y: -4` lift; no fabricated artwork.
- **Animation — framer-motion first use (user-directed deviation):**
  `framer-motion@^11` is added as a dependency (React 18 / Next 14 compatible)
  and imported only from this `'use client'` file. Header fades up; step nodes
  stagger (`delay: i * 0.08`); a flow dot runs the lg+ dashed rail. All motion is
  gated by `useReducedMotion()` — under reduced motion the section is fully static
  (no offsets, no dot, no hover tilt), matching the repo's `motion-reduce:` CSS
  precedent.
- **Responsive (two layouts, user-directed 2026-10-08):** `<lg` (phones + portrait
  tablets) is a vertical progress timeline with a 2px blue rail at `left-[19px]`
  and node + title + line beside it; `lg+` is one horizontal connected row of 6
  nodes on a dashed blue rail (`left/right-[8.33%]`) with the animated flow dot.
  The former ragged `md:grid-cols-4` middle mode is **deleted**. No horizontal
  scroller, so the landing stays free of horizontal overflow at 360/390/430.
  `app/landing-view.tsx` section padding was tightened from `py-10` to
  `py-6 md:py-8`, and the inner band from `px-5 py-8 … md:py-12` to
  `px-4 py-6 … md:py-8`.
- **Wiring:** `app/landing-view.tsx` imports `HowItWorks`; the
  `id="learning-partners"` + `scroll-mt-24` on the Learning Partners rail wrapper
  is **kept** so existing deep links keep resolving even though the chip that
  used it is gone. No new hook, fetch, endpoint, table, or server change.
- **Verification:** `npx tsc --noEmit && npm run lint && npm run build`; manual
  walkthrough at 360/390/430/768/1024/1280/1440 — band sits below the hero, no
  horizontal overflow, vertical rail with no cards below 1024, single horizontal
  row of 6 at ≥1024, stagger fires once, reduced motion renders static, partner
  rails + future-starts unaffected.


### §6.1an Landing hero image + presentation changes (user-directed 2026-10-04)

Supersedes the hardcoded-hero and desktop-aspect-ratio parts of §6.1b/§6.1c/§6.1n,
the quick-action-tile row of §6.1c, the §6.1am section order, the §6.1y admin tab
label, and the §3.8a button/width rules where they conflict.

- **DB-backed hero.** The hero background is no longer the constant
  `HERO_BG = url('/images/hero-campus.webp')`. It is read from
  `GET /api/landing/hero` (`hooks/use-landing-hero.ts`, query key `['landing-hero']`,
  seeded by the ISR server component only when a non-empty `image_url` exists).
  When `image_url` is empty the client falls back to `/images/hero-campus.webp`.
  Still a CSS `background-image` (`${HERO_SHADE}, url('${heroUrl}')`), so there is
  no `next.config.js` `remotePatterns` change and no `next/image` optimizer path.
- **Admin control.** `features/admin/landing-hero-panel.tsx` (preview + upload +
  remove) and `landing-hero-upload-dialog.tsx` (WEBP-only, ≤10 MB, no dimension
  gate) render at the top of the existing `partners` tab. Admin
  `POST/DELETE /api/admin/landing/hero/image`. The tab keeps id `partners` (deep
  links stay valid) but the nav label is **Landing Page**.
- **Hero box.** `globals.css` `.landing-hero`: `<768` content-driven `min-height:
  600px`; `768–1023` `55.5vw` floor; `≥1024` `height: 60vh; min-height: 440px`.
  `background-size: cover` + `background-position: center` cover-crops any upload
  (portrait 9:16 included) with no empty space.
- **Hero copy (2026-10-04 refinement).** The cursive "Better Colleges · Brighter
  Futures" tagline is removed; the H1 is `font-extrabold` (was `font-black`) and
  now leads the hero; the subtext is a single summarised line ("Discover, compare
  and apply to accredited colleges across India — trusted and transparent.").
- **Quick actions removed.** The `QUICK_ACTIONS` grid (Find Colleges / Compare /
  Courses / Fees / Trends / Verify) and its `const` are gone from the hero; the
  real routes remain reachable from the nav and search pill.
- **Section order.** Hero → **How it works** → **Confusion band** → Popular
  Colleges → Explore by Category → Partner rails → **Founding 100+** →
  future-starts CTA. `HowItWorks` moved out of the partner container to directly
  below the hero; the Confusion band sits directly below it (§6.1ao); the Founding
  100+ banner moved below the rails. `HowItWorks` no longer links to it, but the
  `#learning-partners` anchor is retained on the rails (existing deep links still
  resolve). **Order superseded 2026-10-09 (§6.1aq):** Hero → **Founding 100+** →
  How it works → **Why AARVETHU** → Confusion band → Popular Colleges → Explore by
  Category → Partner rails → future-starts CTA.
- **Widths.** Public `max-w-7xl` → `max-w-[1536px]` (landing view, unused
  `PAGE_CONTAINER`, `top-bar.tsx` pill); console `max-w-[1600px]` →
  `max-w-[1760px]` (`LuminaPageShell` shell default, `SHELL_CONTAINER`).
- **Buttons.** Every non-destructive `Btn` is orange `#FF6600` (`ui/index.tsx`
  `toneMap` maps all tones except `danger` to `T.action`); raw solid buttons in
  `search.tsx` and `ChatInput` follow. `danger` stays red. Links/focus/verified
  badges/nav chrome keep `T.trust`.

Files: `server/migrations/072_landing_hero_image.sql`,
`server/internal/domain/partners/{model,repository,service,handler}.go`,
`server/internal/platform/db/schema.go`,
`server/internal/platform/middleware/ratelimit.go`,
`client/web/src/hooks/use-landing-hero.ts`,
`client/web/src/lib/public-catalog.ts`, `client/web/src/app/{page,landing-view}.tsx`,
`client/web/src/features/admin/{landing-hero-panel,landing-hero-upload-dialog}.tsx`,
`client/web/src/features/admin/{hooks,help-content}.tsx`,
`client/web/src/components/{nav-config.ts,top-bar.tsx}`,
`client/web/src/components/ui/{index,student-page-shell}.tsx`,
`client/web/src/lib/tokens.ts`, `client/web/src/styles/globals.css`.

Verified with `go build/vet/test ./...`, `npx tsc --noEmit`, `npm run lint`,
`npm run build`, plus a manual walkthrough (upload a 9:16 WEBP → hero updates
after the ISR window; band ≈ 60% of the viewport; no gaps at 1:1/9:16/21:9;
quick tiles gone; new section order; consoles wider; every button orange).

### §6.1ao Landing "Confusion" band (user-directed, 2026-10-04)

A two-column reassurance band on the public landing page, directly below the
"How it works" band and above Popular Colleges. It answers the anxiety the
admissions flow can create ("Different exams, countless options, unclear
cutoffs") without adding a conversion CTA.

- **Component:** `components/landing-confusion-band.tsx` — a single static,
  prop-less component mounted by `app/landing-view.tsx` in its own `<section>`
  after `<HowItWorks />`. It performs no fetch and holds no state, so it is
  ISR-safe: the landing's server payloads (§6.1ah) are untouched. Its only
  interactive piece is the client child `LandingAskAGuide` (§6.1ap), which owns
  the "Ask a Guide" capture mutation.
- **Asset:** `client/web/public/images/landingpage-confused.webp` — a 2045×769
  landscape illustration. Rendered with `next/image` at its **intrinsic ratio**
  (`width={2045} height={769} className="h-auto w-full"`, `sizes="(min-width:
  1024px) 48vw, 100vw"`). This is object-contain by construction (no explicit
  fit, the box follows the intrinsic ratio), so **no breakpoint can ever crop the
  art** — a full illustration means no speech bubble is ever sliced. This is the
  "locked in" decision that drives the layout below.
- **Layout.** The band is a `rounded-[32px]` page-level content card (§3.8b)
  with `overflow-hidden`; below `lg` it stacks (copy, then full-bleed art), at
  `lg+` it is `grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center` with copy
  left and art right. Padding is `py-8 pl-6 pr-6 · sm:py-10 sm:pl-10 sm:pr-10 ·
  lg:py-12 lg:pl-12 lg:pr-0`. The image wrapper carries a negative inline margin
  (`-mx-6 sm:-mx-10 lg:mx-0`) so on phones the art is full-bleed while the band's
  rounded left corner is preserved, and at `lg+` it sits flush to the band's
  rounded right corner (matches the reference).
- **Copy.** `<h2 id="confusion-title">` "Choosing the right college can
  **be confusing**" (trailing words in `T.action`) over one Lumina-muted line
  ("Different exams, countless options, unclear cutoffs, and so many questions.
  Don't worry — we're here to guide you at every step."). The band carries a
  single conversion CTA, `Ask a Guide` (rendered by the client child
  `LandingAskAGuide`, §6.1ap) — superseding the original "no CTA" decision; it is
  an action surface and therefore allowed the action orange (§3.8a).
- **Color — token-derived tint, no new hex.** The band background is
  `linear-gradient(135deg, ${T.action}14, ${T.action}08 55%, ${T.action}12)` —
  the action token with appended alpha hex (≈ `#FBEDE1`), so there is no new hex
  in page code (§3.8). Headline uses `text-lumina-foreground`, body
  `text-lumina-muted-foreground`.
- **Wiring:** `app/landing-view.tsx` imports `LandingConfusionBand` and renders
  it in its own `<section className="py-4">` inside the existing `max-w-[1536px]`
  container, immediately after the How it works section. The header region-map
  comment gains a "Confusion band" row. Section order is now Hero → How it works
  → Confusion band → Popular Colleges (§6.1an bullet updated).
- **Verification:** `npx tsc --noEmit && npm run lint && npm run build`; manual
  walkthrough at 360/390/430/768/1280 — band sits below How it works, illustration
  is never cropped at any width, no horizontal overflow, rounded corners intact.

**Files:** `client/web/src/components/landing-confusion-band.tsx`,
`client/web/public/images/landingpage-confused.webp`,
`client/web/src/app/landing-view.tsx`.

### §6.1ap "Ask a Guide" landing capture (user-directed, 2026-10-04)

An anonymous capture control inside the §6.1ao confusion band that turns a
landing enquiry into a real consultant lead. It reuses the existing guidance
marketplace end to end (server-architecture §5.22) — no parallel enquiry store.

- **Component:** `components/landing-ask-a-guide.tsx` (`'use client'`) — the Btn
  + `Modal` + form. It is the only client child of the otherwise static
  `LandingConfusionBand`, which stays server-rendered/stateless and ISR-safe: the
  capture adds no landing fetch (§3.9) and no server payload.
- **Fields:** `Your name` (required, ≤120) · `Mobile number` (required,
  `inputMode="numeric"`, digits-only `maxLength={10}`) · `Email` (required) ·
  `What do you need help with?` (optional textarea, ≤1000) · a hidden `website`
  honeypot (any value ⇒ the server returns a benign no-op). Primitives: `Btn`
  (action orange, §3.8a), `Field`, `TInput`, `Modal` (16px, §3.8b),
  `StudentInlineError`.
- **Hook:** `hooks/use-landing-guide-request.ts` → `useMutation` →
  `api('/landing/guide-request')`. `created:false` is a normal idempotent
  outcome (an open request already exists), not an error; the success panel
  simply invites account creation.
- **Success:** the modal shows a confirmation linking to `/login` via
  `router.push` — the mobile is deliberately never placed in a URL
  (`lib/auth-redirect.ts` pattern). Binding happens silently server-side on the
  next register/OTP-login; announcing a pending request before OTP would leak
  enquiry existence (§3.4, the `EmailCheckResponse` precedent).
- **Consultant portal (near-zero change):** `features/guide/tabs/leads.tsx`
  already lists every open lead; it adds a "Website request" badge when
  `source === 'landing_request'`, a "College not specified" fallback when
  `college_name` is empty, and keeps the unchanged `Reveal phone · 100 credits`
  copy (pricing is uniform). No new query.
- **Verification:** `npx tsc --noEmit && npm run lint && npm run build`; manual
  walkthrough — anonymous submit creates one open lead with a "Website request"
  badge, a duplicate submit returns the existing request, a consultant acquires
  (100 credits) and reveals the phone (100 credits), and registering with that
  mobile binds the request to `/guides`.

**Files:** `client/web/src/components/landing-ask-a-guide.tsx`,
`client/web/src/hooks/use-landing-guide-request.ts`,
`client/web/src/components/landing-confusion-band.tsx`,
`client/web/src/features/guide/tabs/leads.tsx`,
`server/migrations/073_landing_guidance_request.sql`,
`server/internal/domain/guide/{dto,model,repository,service,handler}.go`,
`server/internal/domain/identity/service.go`,
`server/internal/platform/middleware/{csrf,ratelimit}.go`,
`server/internal/platform/db/schema.go`.

### §6.1aq Landing order + "Why AARVETHU" section + How-it-works mobile rhythm (user-directed, 2026-10-09)

A landing-order reshuffle plus one net-new static section and a mobile-spacing
fix on the How-it-works band. No server, endpoint, table, hook, or ISR-payload
change (§6.1ah): every new element is static copy or an in-page anchor.

- **New order.** Hero → **Founding 100+** → How it works → **Why AARVETHU** →
  Confusion band → Popular Colleges → Explore by Category → Partner rails →
  future-starts CTA. Supersedes the §6.1am/§6.1an/§6.1ao orders where they
  conflict.
- **Founding 100+ moved above How it works.** The campaign banner (gradient
  `#F5B041 → #D4880F`, eyebrow, H2, orange `Partner With Us` → `/partner/founding100`)
  moved **verbatim** out of the partner-rails section into the How-it-works
  `<section>`, above `<HowItWorks />`, inside the same `max-w-[1536px]` container
  wrapped in a `flex flex-col gap-6 md:gap-8`. No visual redesign; the existing
  campaign gradient keeps its pre-existing hex (the §3.8 hex ban applies to new
  page code, not a verbatim move).
- **Why AARVETHU section.** `components/why-aarvethu.tsx` — a single static,
  prop-less component (no fetch, no state → ISR-safe), mounted by
  `app/landing-view.tsx` in its own `<section className="pb-6 md:pb-8">` between
  How it works and the Confusion band. Header: eyebrow "Why AARVETHU?" +
  `<h2 id="why-title" className="type-h2">` + one muted lead line. Four white
  `StudentCard`s (`rounded-[32px]`, `hover`) in a `grid-cols-1 sm:grid-cols-2
  lg:grid-cols-4` grid, each with a `h-11 w-11 rounded-xl bg-lumina-primary/10`
  green icon chip, a `text-base font-semibold` title and a `text-sm
  leading-relaxed` Lumina-muted description.
  **Superseded 2026-10-11 (§6.1ax):** the four cards are now solid royal blue
  (the section carries `.hiw-trust`), the icon chip is a left-aligned `h-14 w-14`
  `bg-white/15` tile (icon 26) and the header collapsed to a `type-h1`
  "Why AARVETHU?" + lead.
- **Contrast with How it works.** Deliberately different structure — white cards
  in a plain grid with default Lumina green, no `.hiw-trust` blue override, no
  timeline rail, no numbered tile, **no framer-motion** (matches the static
  Confusion band).
  **Superseded 2026-10-11 (§6.1ax):** the section now carries `.hiw-trust` and
  the cards are blue like the How-it-works band, so the two bands share the blue
  identity; the grid/static/framer-motion contrast still holds.
- **Copy.** (1) Paperless admission — "Apply, upload documents and track
  everything online — no prints, no queues, no paperwork." (2) Hassle-free
  admission — "One guided flow from search to seat confirmation, with live status
  at every step." (3) Expand your career with Learning Partners — "Build
  in-demand skills with AARVETHU's learning partners while you apply."
  (4) Plan your career with Career Partners — "Get guidance and opportunities
  from AARVETHU's career partners."
- **Anchors.** Cards 3 and 4 are real in-page anchors (`<a href>` wrapping the
  `StudentCard`): `#learning-partners` (existing, §6.1y) and `#career-partners`
  (added to the Career Partners rail wrapper with `scroll-mt-24`, mirroring the
  Learning rail). Cards 1 and 2 are non-interactive — no fabricated routes
  (§3.6 traceability).
  **Superseded 2026-10-11 (§6.1ax):** the `<a>` wrappers and the `href` field
  were removed — no card is clickable. The `#learning-partners` /
  `#career-partners` anchors remain on the rail wrappers (already there,
  §6.1y / §6.1aq), so both deep links still resolve.
- **How-it-works mobile rhythm.** Pure class-string edits in
  `components/how-it-works.tsx` (§3.5 fidelity — no JSX/structure reorder): inner
  band `px-4 py-6 sm:px-6 md:px-8 md:py-8` → `px-5 py-7 sm:px-6 sm:py-8
  md:px-8 md:py-8`; `<ol>` `gap-y-3` → `gap-y-5 sm:gap-y-6 lg:gap-y-0
  lg:gap-x-4`; vertical rail `top-6 bottom-6` → `top-5 bottom-5` (aligns rail ends
  to the 40px tile centres); `<li>` `gap-3` → `gap-4`; description `text-xs
  leading-snug mt-1` → `text-[13px] leading-relaxed mt-1.5`. The `lg+` horizontal
  layout is untouched by every change.
- **Color.** No new hex in page code (§3.8); the new component uses only
  `--lumina-*` classes. The only hex is the Founding 100+ banner's pre-existing
  campaign gradient, moved verbatim.
- **Files:** `client/web/src/components/why-aarvethu.tsx` (new),
  `client/web/src/components/how-it-works.tsx`,
  `client/web/src/app/landing-view.tsx`.
- **Verification:** `npx tsc --noEmit && npm run lint && npm run build`; manual
  walkthrough at 360/390/430/768/1280 — Founding 100+ renders directly above How
  it works with no duplicate near the rails; Why AARVETHU sits between How it
  works and the Confusion band with four green-accented cards visually distinct
  from the blue timeline; both anchors scroll correctly under the fixed pill
  header; the mobile step spacing reads comfortably with no horizontal overflow.

### §6.1ar Public page system — block library, templates & chrome (user-directed, 2026-10-10)

The public pages (About, Partner, Founding 100+, Terms, Refund) predated Lumina and
each hand-rolled its own header, rhythm and card treatment, so they read as
generated rather than designed. This section adds the missing block layer for
public pages and assembles the pages from it. Mirrors the enterprise model:
foundations → components → **blocks** → **templates** → pages.

**Decision (page headers).** Page headers are the **flat canvas variant**,
standardized into ONE shared component: white surface on the page canvas, a
`text-xs font-bold uppercase tracking-widest` eyebrow in trust blue (`T.trust` —
an allowed role-brand moment, §3.8), a `text-3xl md:text-4xl font-black
tracking-tight` H1, and a muted lead line. **No gradient band.** Supersedes the
`HERO_BG` gradient band that §6.1d promised but that never shipped (the
`components/page-hero.tsx` file did not exist; TREE.md:118 and §6.1d were stale).

**Block library — `client/web/src/components/marketing/` (new folder):**

| File | Export | Notes |
|---|---|---|
| `page-hero.tsx` | `PageHero({eyebrow,title,lead,meta?,actions?,children?})` | Canvas variant above; owns `PAGE_CONTAINER` + top padding. Ends the 5× copied header. |
| `section.tsx` | `MarketingSection({eyebrow?,title?,lead?,children,size?})` | Wraps content in `PAGE_CONTAINER` + one rhythm (`py-8 md:py-10`; `size` `sm`/`md`/`lg`). Ends the 11× hand-typed container and the `space-y-12`/`mb-10`/`mb-5` drift; also the first real import of the previously-dead `PAGE_CONTAINER` constant. |
| `feature-grid.tsx` | `FeatureGrid({items,columns?})` | Icon-chip tiles: `grid gap-4 sm:grid-cols-2 lg:grid-cols-3` (or `2`/`4`), `h-11 w-11 rounded-xl bg-lumina-primary/10` chip, `text-base font-semibold` title, `text-sm` body. Replaces About's generated-looking `text-xs` bordered list. |
| `stat-row.tsx` | `StatRow()` | Real counts from `usePlatformStats()` (migration 028), `StudentSkeleton` while loading, `PrimaryStatTile` tiles. Delivers §6.1d's unbuilt About stat row. |
| `cta-band.tsx` | `CtaBand({title,lead?,actionLabel,onAction})` | `rounded-[32px]` neutral band (`bg-lumina-muted`, no new hex, §3.8b) + one orange `Btn` (platform default, §3.8a). |
| `trust-panel.tsx` | `TrustPanel({headline,lead?,proofs,badge?})` | 32px `StudentCard` with labelled proof rows — AARVETHU's structural-trust argument. |

All blocks use `--lumina-*` classes only (no new hex, §3.8), the §3.8b corner
scale, and are static/ISR-safe (no fetch beyond the existing stats hook). No new
npm dependency.

**Templates & chrome:**

- **`app/not-found.tsx` (new).** The raw Next 404 is replaced by a Lumina page:
  `LuminaPageShell maxWidth="page" dock={false}` + `PageHero` (eyebrow `404`) with
  an orange `Btn` → `/` and a secondary link → `/about`.
- **Footer matcher (`components/app-shell.tsx`).** The `PUBLIC_ROUTES`
  allowlist (which omitted `/colleges/*`, so public SEO profiles rendered a header
  with **no footer**) is replaced by a not-a-console/not-login matcher:
  `const showFooter = !consoleMatch && pathname !== '/login'`. TopBar dispatch is
  untouched.
- **`components/site-footer.tsx`.** Rebuilt on `PAGE_CONTAINER`; its link IA now
  mirrors the logged-out TopBar (Home / About / Colleges / Founding 100+ / Terms /
  Refund Policy / Contact) in two columns; socials + legal row unchanged.
- **Dark footer (user-directed deviation 2026-10-10).** The page footer is
  near-black `FOOTER_BG` `#0A0A0A` on every surface that renders it (all
  non-console, non-login routes — the same `showFooter` matcher above), replacing
  the former white `T.surface` footer. It is a **color-only** change — layout, link
  IA and structure are untouched. Details: top border `FOOTER_HAIRLINE`
  `rgba(255,255,255,0.12)`, tagline/links `C.footerdark` `#CBD5E1` (hover → white),
  column headings white (`FOOTER_HEADING`), social chips `FOOTER_CHIP`
  `rgba(255,255,255,0.08)` with white icons, legal row `C.faint` `#94A3B8` on a
  white/12 divider. The dark-navy wordmark logo is rendered as a white silhouette
  (`filter: brightness(0) invert(1)`) — no new asset. The four footer tokens live
  in `lib/tokens.ts` (repo rule: no new hex in page code, §3.8). Console areas and
  the student shell deliberately render **no** page footer, so they are unaffected;
  adding one there would be a separate feature.
- **`components/top-bar.tsx`.** Logged-out nav keeps only publicly viewable
  destinations. The former links to `/search`, `/compare`, `/cutoff-predictor`
  and `/guidelines` dead-ended on RoleGate's "Please log in"; the four are dropped
  and Colleges now points at `/` (Home). **Superseded 2026-10-10 (§6.1au):** the
  header is now one stable set for logged-out and logged-in alike, the Log-in
  button is restored, and the CTA swaps Log in ↔ Dashboard.
- **`app/partner/founding100/layout.tsx` (new).** Own `title`, `description` and
  `canonical: '/partner/founding100'` — fixes the live SEO bug where the campaign
  route inherited `/partner`'s canonical and title from the parent layout.
- **`app/login/layout.tsx` (new) + `app/login/page.tsx`.** Metadata added; the H1
  and lead adopt `.type-h1`/`.type-body` and Lumina foreground/muted. Bare-shell
  behavior, demo chips and all auth logic are untouched.

**Page assembly (assembly only; zero new endpoints/tables):**

- About → `PageHero` → real `StatRow` → three `FeatureGrid` sections (For
  students / For colleges / How it works) → `TrustPanel` (with the retained
  `DemoTag`) → `CtaBand`. Copy rewritten to name a mechanism or a real number.
- Partner → `PageHero` + a three-item `FeatureGrid` benefits strip (the §6.1d
  promise) + the untouched `<PartnerRegistrationForm />`.
- Founding 100+ → the shared `PageHero` campaign variant (the orange
  temporary-program notice rides its `children` slot) + the untouched form.
- Terms/Refund → `LegalDocPage` now uses `PageHero` (Legal eyebrow + version /
  effective badges as `meta`) and `StudentCard` bodies; skeleton/error/retry and
  the related-document cross-link are unchanged.
- `components/why-aarvethu.tsx` → copy pass only (the "…in one place" /
  "A simpler, more transparent way…" filler is removed).

**Copy pass (§4).** Every claim names a mechanism or a real number; the
"…in one place" / em-dash-triad / "A simpler, more transparent way…" filler is
gone. `partner/page.tsx`'s live "applications applications" typo is fixed.

**Files.** New: `components/marketing/{page-hero,section,feature-grid,stat-row,
cta-band,trust-panel}.tsx`, `app/not-found.tsx`, `app/partner/founding100/layout.tsx`,
`app/login/layout.tsx`. Modified: `app/about/page.tsx`, `app/partner/page.tsx`,
`app/partner/founding100/page.tsx`, `components/legal-doc-page.tsx`,
`components/site-footer.tsx`, `components/top-bar.tsx`, `components/app-shell.tsx`,
`components/why-aarvethu.tsx`, `app/login/page.tsx`, `docs/TREE.md`.

**Verification.** `npx tsc --noEmit && npm run lint && npm run build`; manual
walkthrough at 360/768/1280 across `/`, `/about`, `/partner`,
`/partner/founding100`, `/terms`, `/refund-policy`, `/colleges/{slug}` logged-out,
a bogus URL, `/login`. Checklist: identical header spec everywhere; footer on all
public routes; no off-scale radii; zero new hex; no gated links in the logged-out
nav. No Playwright (retired, AGENTS §4).

### §6.1as Popular Colleges tabbed card (user-directed deviation, 2026-10-10)

The uploaded segmented-tab mock supersedes the plain left-to-right rail treatment
of the Popular Colleges section (the former §6.1c "ditto" rail). No server,
migration, RLS, rate-limit, hook, or ISR-payload change (§6.1ah): every piece
already existed — the `institutionType` filter on `GET /api/colleges`, the
`GET /api/colleges/categories` payload already fetched by the landing page and
seeded by ISR, and the public limiter class that `/api/colleges*` already sits in.

- **New component.** `client/web/src/components/landing-college-tabs.tsx` —
  presentational `LandingCollegeTabs({ tabs, active, onChange })` (`role="tablist"`/
  `role="tab"`/`aria-selected`, previewed by `college-profile/profile-tabs.tsx`).
  Active tab: solid `T.action` `#FF6600`, white `text-sm font-semibold`,
  `rounded-t-xl` (12px segmented-control radius, §3.8b). **Superseded 2026-10-10:**
  the former `h-3 w-3` tail curling onto the card and the strip's `relative z-10`
  lift are removed — the strip is plain `overflow-x-auto pb-3 aur-hide-scrollbar`,
  so paint order falls to tree order and the later positioned `StudentCard` paints
  over the strip. The segment's bottom 4px hides behind the white card face; a
  ≤2.3px crescent follows the card's `rounded-[32px]` top-left arc, reading as the
  tab tucking behind the corner. No orange ever paints on the card face. Inactive:
  `C.bubble` pills, `T.ink` text.
- **Section.** The strip and one `StudentCard` (`-mt-4 pt-5 pb-4`) share the
  section's `max-w-[1536px]` `PAGE_CONTAINER`; the card's top edge meets the tab
  baseline. The card holds **all** states (skeleton / `RateLimitError`/generic
  error / empty / rail) — it is the new section chrome. Arrows moved inside the
  card, anchored to the rail's vertical middle.
- **Data.** `cat` state (`'' = All`) drives `useColleges({limit:4, sort:'rating',
  institutionType?})` with `placeholderData: (prev) => prev` so a tab switch keeps
  the previous rail dimmed (`opacity-60` while `isPlaceholderData`) instead of
  flashing a skeleton. `initialData` is attached only when `!cat` and the ISR
  payload is non-empty (the 2026-09-30b empty-payload rule), so the **All** query
  key stays byte-identical to today's and a page view still costs zero upstream
  calls within the 5-min TTL; filtered tabs use the public limiter class. The tab
  labels are `categoryDisplayName()` of the shared category payload — no new fetch.
- **Behavior.** In-place filtering (a documented assumption — the tabs do not
  navigate). Rail scroll resets to the left on tab change. If the categories read
  fails/empty, only the **All** tab renders and the section degrades to today's
  rail. Lead/sponsorship billing rides the existing card-click path unchanged
  (§3.8c).
- **Color / radii.** Only `T.action`/`C.bubble`/`T.ink` and `--lumina-*` classes —
  no new hex (§3.8); `rounded-t-xl` on the segment and `rounded-full` pills
  (§3.8b). The `#fff`/`C.border` arrow chips are unchanged.
- **Files:** `client/web/src/components/landing-college-tabs.tsx` (new),
  `client/web/src/app/landing-view.tsx`.
- **Verification.** `npx tsc --noEmit && npm run lint && npm run build`; manual
  walkthrough against the seeded dev stack at 375/768/1280 — strip renders from
  the API, **All** shows today's popular set, each tab filters the rail, the tail
  and geometry match the uploaded image, arrows scroll inside the card, every
  state renders inside the card, and the strip scrolls with a hidden scrollbar on
  phones. No server restart needed (no Go changes). No Playwright (retired, AGENTS
  §4).

#### §6.1as addendum (user-directed, 2026-10-10)

A same-day amendment, after a schema change (`074_college_categories.sql`, §6.1at)
made categories a real Super-Admin taxonomy:

- **Card count + rail fill.** `limit` is **8** (was 4) so desktop shows five full
  `w-[270px]` cards plus a partial sixth — no dead right edge at `max-w-[1536px]`.
  `public-catalog.ts` `getLandingColleges()` fetches `/colleges?sort=rating&limit=8`
  so the ISR-seeded **All** key stays byte-identical to
  `useColleges({limit:8, sort:'rating'})`.
- **Gutter + tab tuck (2026-10-10, second addendum).** One 20px gutter runs down
  the whole block: the strip is `px-5` and the `StudentCard` is `px-5 pt-5 pb-4`,
  so the section title, the first tab and the first/last card share one left/right
  edge (matching the 20px vertical rhythm). The card is `-mt-4` (was `-mt-3`) so
  the card face overlaps the strip's `pb-3` and the active segment's bottom 4px
  tucks behind white; a ≤2.3px crescent follows the `rounded-[32px]` top-left arc
  (at the 20px gutter the arc boundary is y≈2.3, the segment bottom sits at y≈4),
  reading as the tab tucking behind the corner (2026-10-10 third addendum — the
  former tail curl is gone). The skeleton and empty/error states inherit the
  same gutter because it lives on the card, not the rail.
- **Arrows (2026-10-10, second addendum).** Both floating chips render whenever
  `colleges.length > 1` — as guidance — and each is independently **disabled +
  `opacity-40`** when the rail cannot scroll that direction (`canPrev`/
  `canNext` measured from `scrollLeft` vs `scrollWidth - clientWidth`). The rail
  is measured on mount, on tab/data change, on `resize`, on `onScroll`, and after
  `document.fonts.ready` so a late webfont/media layout shift cannot leave the flags
  stale. `-left-2`/`-right-2` parks each 40px chip half in the gutter; the chip
  border is `rgba(0,0,0,0.12)` (not `C.border`) so white chips stay visible on the
  white card. `scroll-pl-5` and the rail `px-1` were removed (the card gutter is
  the only offset now).
- **Strict card sizing (2026-10-10, third addendum, user-directed).** The rail
  cards are **`w-[270px] shrink-0 snap-start`** — reverting the *Self-tuning cards*
  `min-w-[270px] flex-1` of the same day. Self-tuning made a card's width depend on
  the result count and viewport (1 result → a ~1448px giant, 2 → ~716px, 4 → ~356px,
  5 → ~277px, ≥6 → floored at 270px), which was reported as a visual inconsistency.
  Strict 270px is the AGENTS §3.8 reference width, identical at every count and
  breakpoint; at `max-w-[1536px]` five cards plus a partial sixth show and the rail
  scrolls the rest. `getLandingColleges()` still fetches `limit=8`, so the All key
  stays byte-identical. The landing `<CollegePhotoCard>` also passes `sizes="270px"`
  (width now known) so Next/Image stops fetching a `33vw` source for a 270px box.
  Trade-off: 1–4 results leave whitespace to the right (the literal meaning of
  strict sizing).
- **Skeleton parity.** The loading state is a structure-shaped skeleton (media at
  the card aspect ratio + 2-line title reserve + pill row + stat grid + CTA bar) at
  the same strict `w-[270px] shrink-0` sizing as the data cards, five items, so the
  placeholder→data swap no longer jumps.
- **Shared card alignment.** `CollegePhotoCard` (`components/college-photo-card.tsx`)
  is now `flex flex-col` with an `flex-1` body, a `min-h-[2.5rem]` (2-line) title
  reserve and an `mt-auto` CTA row, so name/location/pills/stats/CTA baseline-align
  across the landing rail, the dashboard grid, search and saved. One shared fix for
  every grid that reuses the card.
- **Slug filtering.** The tab `value` and the Explore tile/`Popular streams` keys are
  now the category **slug**; the filter sends `?category=<slug>` (the server
  semi-joins `catalog.college_category_links`). Legacy `?institutionType=` URLs keep
  working (they still match the derived primary mirror).

### §6.1at Admin-managed college categories (user-directed, 2026-10-10)

Categories moved from a client-hardcoded list (`lib/india.ts INSTITUTION_TYPES`)
and a data-derived `GROUP BY` into a Super-Admin-authored taxonomy
(`system.college_categories` + `catalog.college_category_links`, migration 074;
server side §5.23). The client surfaces: the admin console, the two creation
pickers, the college profile card, and the slug-based landing/search filters.

- **Admin console.** `features/admin/categories-panel.tsx` + `hooks.ts`
  (`useAdminCategories`/`useCreateCategory`/`useUpdateCategory`/`useDeleteCategory`),
  mounted as the **Categories** tab (`features/admin/admin-area.tsx` `TABS`,
  `components/nav-config.ts` `ADMIN_SHELL.nav`). Table of name/slug/college-count/
  order/active + create-edit dialog (name→auto slug, icon allowlist, optional hex
  color, order, active toggle). A delete of an in-use category returns the server
  409 and is surfaced as a toast; the admin deactivates instead. Lumina only
  (§3.8): `Card`/`Btn`/`Field`/`TInput`/`Modal`/`StudentBadge`, `rounded-2xl`/`rounded-xl`/
  `rounded-full` (§3.8b); the icon accent comes from the server `color` or the
  `category-icons` fallback.
- **Pickers.** The partner registration form (`components/partner-registration-form.tsx`)
  and the support create-college dialog (`features/support/college-management.tsx`)
  replace the single `institutionType` `<TSelect>` with a chip multi-select fed by
  `useCollegeCategories()`; both require ≥1 (≤8) and submit `categoryIds`
  (`lib/auth-context.tsx` `RegisterInput.categoryIds`, admin `CreateCollegeInput.category_ids`).
- **Profile card.** `features/college/profile/profile-editor-page.tsx` gains a
  **Categories** `SectionCard` between Basic and Legal — read view = pills, edit view
  = the same chip picker. It registers one write via `useSectionSaveAction('categories')`
  so it rides the card's single `Save changes` (§3.8d) and calls
  `PUT /college/categories` through `useUpdateCollegeCategories`
  (`features/college/hooks.ts`). The portal payload (`PortalResponse.categories`,
  normalized to `[]`) supplies the current membership; the `CollegeProfileEditorPage`
  takes a `categories` prop from both the college and support callers.
- **Filters + icons.** `hooks/use-college-categories.ts` `CategoryCount` gains
  `id/slug/icon/color`; `lib/category-icons.tsx` `categoryVisual(name, icon?, color?)`
  prefers the server icon key (via `ICON_BY_KEY`) and color, falling back to the
  legacy name map/neutral glyph. Landing tabs and Explore tiles and the search
  **Popular streams** rows use `slug ?? category` as the value.
- **Not changed (recorded):** `compare-picker.tsx` stays on `institutionType`
  (primary mirror) — harmless; `client/mobile` only displays `institution_type`.
- **Files:** `features/admin/categories-panel.tsx` (new), `features/admin/hooks.ts`,
  `features/admin/admin-area.tsx`, `components/nav-config.ts`,
  `components/partner-registration-form.tsx`, `lib/auth-context.tsx`,
  `features/support/college-management.tsx`, `features/college/hooks.ts`,
  `features/college/profile/profile-editor-page.tsx`, `features/college/college-area.tsx`,
  `hooks/use-college-categories.ts`, `hooks/use-colleges.ts`,
  `features/student/search.tsx`, `features/student/search-filters.tsx`,
  `lib/category-icons.tsx`, `app/landing-view.tsx`.

### §6.1au Unified public header + blue legal consent links (user-directed, 2026-10-10)

Two same-day amendments: the public pill header stops being two different
element sets, and every consent line on the web links its legal documents in
trust blue.

**Header (`components/top-bar.tsx`).** §6.1ar updated the logged-out nav but the
component still rendered a completely different right side when a session
existed (student quick links, notification bell + dropdown, Terms link,
name·role span, logout icon), so a logged-in user landing on a public route saw
"before-login vs after-login" chrome. The right side is now **one stable set** —
`hamburger (md:hidden) · Colleges · About · Founding 100+ · CTA` — rendered
identically before and after login. The **only** state-dependent element is the
trailing orange pill, and only its label changes: logged out → **Log in** →
`/login` (the former commented-out button is restored, verbatim styling), logged
in → **Dashboard** → `homeMap[session.role]`. The logo's `goHome` (logged-in →
role home) is unchanged. Removed from the public header and from the component:
`notifOpen`/`unread`/`roleLabel`, `TopBarNotif`, and the `notifs`/`markRead`/
`onLogout` props (the bell only ever showed "No notifications yet";
`notification-bell.tsx` is untouched — its pill variant still powers the student
shell). `RoleShell` keeps `onLogout`; `app-shell.tsx` only drops the `onLogout`
prop from its `<TopBar>` call. MobileNav and `mobileLinks` stay role-aware —
they are a drawer, not header chrome, and are how a logged-in student reaches
Search/Applications from mobile.

**Consent links.** The former strings named a "Privacy Policy"/"Terms of Service"
that have no route — the server `legal_doc_type` enum allows only `terms` and
`refund_policy`, and there is no `/privacy` page. Every consent line now reads
**"Terms & Conditions"** and **"Refund Policy"**, each a trust-blue (`T.trust`
`#0052CC`, the platform link color, §3.8a) underlined inline link to `/terms` and
`/refund-policy`. Because each sits inside a `<label>` wrapping the consent
checkbox, every link handler is
`onClick={(e) => { e.preventDefault(); e.stopPropagation(); router.push(...) }}`
so the click navigates without toggling the checkbox. Changed:
`components/partner-registration-form.tsx` (reworded off "Terms of Service and
Privacy Policy"; live on `/partner`, `/partner/founding100` and the `/login`
partner modal), `components/auth-modals.tsx` (dead-code `RegisterModal`, kept
consistent), `components/apply-wizard.tsx` (`payConsent` line), and
`components/payment-modal.tsx` ("Admission Payment Terms & Conditions" → `/terms`;
the application-fee line links both). Footer, MobileNav and the (now removed)
TopBar Terms entries were already links; no server, migration, RLS or rate-limit
change. Out of scope: the mobile app consent text (`client/mobile`).

**Verification.** `cd client/web && npx tsc --noEmit && npm run lint && npm run
build`; manual walkthrough: `/` logged out (orange **Log in** visible), login as a
student → `/` shows the same links + **Dashboard**, `/partner/founding100` and
`/login` partner mode consent links, the application wizard and payment-modal
links (each navigates without toggling its checkbox).

### §6.1av Global search removed from the Super Admin console (user-directed, 2026-10-11)

The reference v8 `L1449–1465` block placed a box on the Super Admin overview
that searched students, colleges, applications and courses in one call. It is
removed end-to-end — UI, hook, help entry, and the backing
`GET /api/admin/search` endpoint (a pure code/route removal; no migration).

**Client.** `features/admin/admin-area.tsx` drops the global-search JSX (label +
`InfoButton`, `TInput`, results `Card`), the `globalQ` state and the
`useAdminSearch(...)` call, and the header comment no longer lists global search;
`TInput` stays (the Suspend modal uses it). `features/admin/hooks.ts` deletes
`useAdminSearch` (zero remaining consumers) and `features/admin/help-content.ts`
deletes the `admin.global-search` entry.

**Server.** `internal/admin/handler.go` deletes the `r.Get("/search", h.Search)`
route, the `Search` handler and the doc-comment line;
`internal/admin/repository.go` deletes `GlobalSearch` + `GlobalSearchResult`
(no test referenced either); `internal/router/router.go` drops "global search"
from the admin-domain comment. The endpoint simply 404s after deploy — a stale
browser tab fails harmlessly. Consequence: the Super Admin overview now shows
header → pending banner → stat tiles with no search box.

**Verification.** `cd client/web && npx tsc --noEmit && npm run lint && npm run
build`; `cd server && go build ./... && go vet ./... && go test ./...`; manual:
`GET /api/admin/search?q=x` returns 404 while the other `/admin/*` routes still
work.

### §6.1aw `/guides` public face + shared AskAGuideDialog (user-directed, 2026-10-11)

The landing **"Talk to a guide"** CTA (`components/how-it-works.tsx`) routes to
`/guides`, but every card in `features/student/guides.tsx` is `isStudent`-gated —
a logged-out visitor landed on a heading and a subtitle, nothing else. The route
now has two faces, dispatched in `app/guides/page.tsx`:

- **`user?.role === 'student'`** → the existing **Get Guidance** console
  (`StudentGuides`) — unchanged: credits card, college-picker request form,
  my-requests, enrollment/access, reviews (§6.1z).
- **everyone else** (anonymous, guide/college/admin/support) → **`GuidesPublic`**
  (`features/student/guides-public.tsx`), a psychology-first marketing page.

`app/guides/layout.tsx` carries the `Metadata` (title "Talk to a Guide",
canonical `/guides`) because the page is a client component (same pattern as
`app/about/layout.tsx`). `/guides` was added to the `sitemap.ts` static list.

**Page composition** (all existing public blocks, §6.1ar kit inside
`LuminaPageShell maxWidth="page" dock={false} className="!p-0"`):

| Section | Block | Why |
|---|---|---|
| Hero | hand-composed `rounded-[32px]` band tinted `linear-gradient(135deg, ${T.action}1A, …)` (§6.1ao vocabulary, no new hex) — eyebrow, H1 with an action-orange span, lead, **Ask a Guide** (solid) + **How this works** (outline, smooth-scrolls to `#guides-how` unless `prefers-reduced-motion`), privacy microline | the orange identity moment (§3.8a action surface) |
| The honest part | one `StudentCard` with four `${T.action}0F` inner tiles (quote icon + the student's own inner sentence + one reframe) and a closing `${T.action}0A` normalization paragraph | the psychological core: name the fear first, pitch second |
| Trust | `TrustPanel` + `DemoTag` badge — verified consultant, phone sealed until grant, 100-credit escrow, and an explicit **"What a guide will NOT do"** proof | stating the limit is the persuasion |
| How it works | `FeatureGrid` (2-col) of four steps, each tracing to a real flow (§6.1ap capture, marketplace acquisition, grant access, 500 free credits / no top-up / cancel-refund) | mechanism, not adjectives |
| Real numbers | `StatRow` (real `GET /colleges/stats` aggregates) | no fabricated figures |
| Objections | three Q&A `StudentCard`s (calls? cost? AI?) | kill the exit reasons |
| Close | `CtaBand` "Ask a Guide" + a trust-blue **Log in** link | third entry to the same popup |

**Copy contract (anti-slop):** feeling before feature; one reframe per card;
every claim names a real mechanism or a real aggregate; the limits are stated
out loud; no "unlock/elevate/seamless" vocabulary. Prose follows §3.6
traceability like the code does.

**Shared popup.** The Modal + form + honeypot + `useLandingGuideRequest`
mutation + success panel moved from `components/landing-ask-a-guide.tsx` into
**`components/ask-a-guide-dialog.tsx`** (`AskAGuideDialog({open, onClose})` —
controlled, trigger-less). `LandingAskAGuide` is now a thin wrapper (own Btn +
state) so the §6.1ao confusion band renders identically — §6.1ap's contract,
file list, and `created:false` idempotency are unchanged. `GuidesPublic` mounts
**one** dialog at its root; hero, band and closing CTAs all open it (§3.5 single
mutation path). No server change: still `POST /api/landing/guide-request`.

**Shell note:** `/guides` was already outside `CONSOLE_ROUTES` and inside
`STUDENT_ROUTES`, so logged-out visitors keep the public pill TopBar + footer
with **zero** `app-shell.tsx` changes; `page.tsx` shows `ConsoleRouteLoading`
while `/auth/me` resolves (§3.8 loading rule).

**Verification:** `npx tsc --noEmit && npm run lint && npm run build`; manual —
logged out, landing → "Talk to a guide" → full page; each of the three CTAs
opens the same modal; a valid submit creates one "Website request" lead in a
consultant's Leads tab, a duplicate returns `created:false`, a honeypot fill
persists nothing; logging in as a student keeps the Get Guidance console;
the landing confusion band is unchanged.

### §6.1ax Landing headers, blue value cards, marquee shade + shared SelectMenu (user-directed, 2026-10-11)

Five user-directed landing changes plus one shared primitive, no server change.

- **Two-line headers.** `components/how-it-works.tsx` and
  `components/why-aarvethu.tsx` each collapse their 3-line header
  (uppercase eyebrow + `type-h2` headline + muted third line) to a 2-line
  header: a `type-h1` `<h2>` holding the former eyebrow text ("How it works" /
  "Why AARVETHU?") over one lead `<p>` (text promoted from the old headline).
  The third line is deleted. `id="hiw-title"` / `id="why-title"` are retained
  for `aria-labelledby`.
- **Why AARVETHU cards are solid royal blue, no hover/click.** The section adds
  `.hiw-trust` (`globals.css` `--lumina-primary: 216 100% 40%` = `#0052CC`,
  §3.8 — the same scope mechanism as the How-it-works band, zero new hex), so
  both bands share the blue identity. Each `StudentCard` takes an inline
  `background: hsl(var(--lumina-primary))` + white text (inline beats the
  built-in `bg-lumina-card`); the icon chip moves from a top-stacked `h-11 w-11`
  to a left-aligned `h-14 w-14 rounded-xl bg-white/15` tile with `size={26}`
  icons. The `<a>` wrappers, `href` field and `hover` prop are removed — no card
  is interactive; the `#learning-partners` / `#career-partners` anchors stay on
  the rail wrappers in `app/landing-view.tsx` (§6.1y / §6.1aq).
- **Partner marquee hover shade.** `components/ImageMarquee.tsx` — the
  bottom-only `from-black/10 via-transparent to-transparent` gradient is
  replaced by a uniform full-cover `bg-black/[0.06]` overlay (less intense,
  covers the whole tile). `ImageMarquee` is used only by the two landing
  partner rails, so the change is scoped.
- **Full-India hero location dropdown.** `lib/india.ts` gains
  `INDIA_STATES_AND_UTS` (the untouched 28-row `INDIA_STATES` + 7 UTs → 36
  entries; `Delhi` is already in `INDIA_STATES`). It is **additive** —
  `INDIA_STATES` is unchanged because profile forms, partner registration and
  GeoLocate depend on its exact shape.
- **Shared `SelectMenu` primitive.** `components/ui/index.tsx` exports
  `SelectMenu` — one modern, keyboard-accessible `listbox` (outside-click,
  Escape, Arrow/Home/End/Enter, active-row check, scroll-into-view) with an
  optional `renderTrigger` for a bespoke trigger. Native `<select>` is replaced
  by it in **two places**: the landing hero location pill (`app/landing-view.tsx`
  — `renderTrigger` keeps the MapPin + label + Chevron pill; selecting still
  routes immediately to `/search?state=…`, and "All India" (value `''`) just
  closes) and **every native `<select>` in the Super Admin console** —
  `features/admin/categories-panel.tsx` (icon), `features/admin/profile-schema-panel.tsx`
  (input type, completion rule) and `features/admin/growth-panel.tsx` (data
  source). Radii follow §3.8b (panel `rounded-2xl`, trigger `rounded-xl`); no
  new npm dependency (§3.12 culture).
- **ISR payload stays four.** The facets-derived options memo, the
  `useSearchFacets` / `SearchFacets` imports, the `initialFacets` prop and the
  `getLandingSearchFacets()` read were removed from `app/landing-view.tsx` /
  `app/page.tsx` (the helper remains an unused export in `lib/public-catalog.ts`).
  The landing page now seeds its 60s ISR with four public payloads instead of
  five (§3.9).
- **Files:** `client/web/src/components/ui/index.tsx`,
  `client/web/src/lib/india.ts`, `client/web/src/components/how-it-works.tsx`,
  `client/web/src/components/why-aarvethu.tsx`,
  `client/web/src/components/ImageMarquee.tsx`,
  `client/web/src/app/landing-view.tsx`, `client/web/src/app/page.tsx`,
  `client/web/src/features/admin/{categories-panel,profile-schema-panel,growth-panel}.tsx`.
- **Verification:** `npx tsc --noEmit && npm run lint && npm run build`; manual —
  hero dropdown opens/closes on outside-click + Escape, keyboard-navigates,
  selecting a state routes to `/search?state=…` and "All India" closes; both
  partner rails show the softer full-cover hover shade; the two headers read as
  a 2-line title + lead; blue cards render at 1/2/4 columns; `#learning-partners`
  and `#career-partners` still land on the rails; the four Admin panels' dropdowns
  persist their values.


### §6.1ay Auth rework — email OTP, isolated staff portals, mobile gate (user-directed 2026-10-11)

- **`/login`** is student-default with a partner sub-view, one `/login` route:
  the **Student** view (Google GIS, §6.1ba) opens first with no visible tabs; the
  **Guide**/**College Partner** sub-view is revealed by a "Continue as partner →"
  text link and shows a 2-tab bar. The partner flow is
  email → **Continue** (server email-existence probe via `checkEmailRegistered`)
  → OTP field → **Verify & Continue**. Demo/staff credential chips are removed.
  Post-login routing uses the internal pending-redirect store, never a URL param.
  Unknown `college` → `/partner?loginEmail=`; unknown `guide` → `/partner?type=guide&loginEmail=`.
  A partner deep-link (`?tab=guide|college`) opens the partner sub-view directly;
  `?tab=student` opens the student view.
- **`/guide-register` (retired 2026-10-18)** — the standalone minimal public guide
  onboarding page was folded into the guide tab of the `/partner` hub. A
  `next.config.js` `redirects()` entry sends `/guide-register` and
  `/guide-register/:path*` to `/partner?type=guide` (307, so a bad cache cannot
  pin the old URL; the incoming `?loginEmail=` query is forwarded). `register`
  still lives in the shared `components/guide-registration-form.tsx` rendered by
  the guide tab of `app/partner/page.tsx`: name/email + inline proof
  (`verify:guide-register`), consent gate, `register({role:'guide'})` (no session —
  the guide signs in by emailed one-time code). The `/partner` hub now resolves
  `?type=` on every param change (back/forward + redirect landings) and scrolls
  its `#partner-form` into view for a `?type=`/`?loginEmail=` deep link
  (`lib/partner-track.ts`, pure + unit-tested).
- **`/register`** — public student account creation (user-directed 2026-10-25,
  bare/noindex like `/login`). Name + Google-account email + 10-digit mobile +
  consent; `lib/firebase.ts` sends/confirms a REAL SMS OTP (invisible reCAPTCHA,
  per-attempt hidden container so a resend/rapid second click never trips
  "reCAPTCHA has already been rendered in this element")
  before `register({role:'student', mobileFirebaseIdToken})` posts the single
  mutation. The server verifies the token, stamps `mobile_verified_at`, and mints
  NO session — on success the page routes to
  `/login?email=…&tab=student&registered=1`, where the existing Google student
  button signs in with the same email and the login page shows a success notice.
  `/register` is added to `app-shell.tsx` BARE_ROUTES, `search-policy.ts`
  (noindex) and `robots.ts`; a missing `NEXT_PUBLIC_FIREBASE_*` config disables
  the send button with a clear notice. The student `/login` view links to it via
  "New student? Create an account".
- **`/verify-mobile`** — student mobile gate. `useRoleGate` (need-login.tsx)
  redirects any student with `needs_mobile_verification` from every console route;
  `api()` broadcasts `aarvethu:mobile-required` (MOBILE_REQUIRED_EVENT) on a 428 and
  the auth provider flips the derived flag. Server enforces the same gate (428).
  The OTP is Firebase Phone Auth (user-directed 2026-10-25), with a dev-mock
  branch (user-directed 2026-10-29): when `NEXT_PUBLIC_OTP_MOCK_ENABLED` is true
  (default, mirroring the server), `requestStudentMobile` skips Firebase and
  `verifyStudentMobile` posts `{mobile, otp}` directly, which Go accepts when the
  OTP equals `OTP_DEV_CODE`; otherwise `lib/firebase.ts` sends/confirms the SMS in
  the browser (invisible reCAPTCHA) and `verifyStudentMobile` posts only the
  resulting `{idToken}` to Go. Each Firebase send renders the invisible reCAPTCHA
  into a fresh hidden container (reCAPTCHA refuses to render a second widget into
  an element that already holds one), sends are serialized, and the old
  widget/container is disposed on success, error or cancel — fixing the
  "reCAPTCHA has already been rendered in this element" failure on resend / rapid
  second click. The page UI and the Go request-format/rate-limit step are
  unchanged (a sandbox hint shows the dev code when the mock is on); a missing
  `NEXT_PUBLIC_FIREBASE_*` config surfaces a clear "not configured" message.
- **`/superadmin` + `/supportadmin`** — isolated, unlinked, noindex staff portals
  (bare in `app-shell.tsx` BARE_ROUTES; disallowed in `robots.ts`). Shared
  `StaffLogin` component is email → Continue → OTP → Verify with `expectedRole`
  (OTP-only — no password input; user-directed 2026-10-12).
- **`auth-context`** adds `requestEmailOtp`, `loginWithEmailOtp`,
  `requestStudentMobile`, `verifyStudentMobile`; `AuthUser` carries
  `email_verified_at`/`mobile_verified_at`/`needs_mobile_verification`. The staff
  portals reuse `requestEmailOtp`/`loginWithEmailOtp` with `role` = admin/support
  (the former `staffLogin` password method is gone).
- **Consoles.** Admin gains **Staff** (`users-panel.tsx`) and **Login Attempts**
  (`login-attempts-panel.tsx`); Support gains **Guides** (`guides-panel.tsx`);
  nav-config + area TABS updated 1:1.
- **Apply wizard.** 10th/12th percentages are no longer mandatory — the fields stay
  (friction) but never block; copy softened. See §5.24 of the server doc.

### §6.1az OTP restructure — Vercel + Nodemailer, Go session-mint bridge (user-directed 2026-10-11b)

- **Ownership.** The email-OTP lifecycle (generate, store, mail, verify) now runs
  in the web client on Vercel, not the Go server. New module
  `src/lib/otp/{config,validator,crypto,store,mailer,template,rate-limit,bridge}.ts`
  and App Router handlers `POST /api/auth/email/otp/{request,verify}`
  (`src/app/api/auth/email/otp/*/route.ts`). Handlers take precedence over the
  `next.config.js` `/api/:path*` rewrite to Render, so the paths are unchanged for
  callers.
- **Store.** The handlers reuse migration 075's `platform.fn_email_otp_store` /
  `fn_email_otp_consume` over `OTP_STORE_DSN` (Neon in production, the local dev
  database locally) — hashed, single-use, expiring, attempt-capped, cooldown.
  No new migration.
- **Mail.** Nodemailer over Gmail SMTP (`SMTP_HOST/PORT/USERNAME/PASSWORD`),
  `SMTP_SENDER` passed verbatim (`AARVETHU <…>`); `lib/otp/template.ts` renders the
  multipart HTML/text. Secrets are server-only and never reach the browser.
- **Session.** Vercel verifies the code, then calls the Go bridge
  `POST /auth/email/otp/mint` with an HMAC-SHA256 body signature
  (`OTP_EMAIL_SECRET`). Go owns `platform.sessions`/JWT/cookies/audit; the handler
  forwards the Go `Set-Cookie` headers to the browser. The same JSON body carries
  `access_token`/`refresh_token` for the mobile app.
- **`/login` UX.** Adds the 60s resend countdown (`Resend code in Ns`) and the
  per-status errors (`invalid`/`expired`/`too-many`/`no code`). `auth-context`'s
  `loginWithOtp` (legacy `/auth/otp/*`) is removed; `requestEmailOtp`/
  `loginWithEmailOtp` keep the same same-origin paths.
- **Mobile.** `LoginScreen` is email → OTP; `VerifyMobileScreen` holds the gate.
  The mobile transport routes `/auth/email/otp/*` to `AARVETHU_WEB_URL` (the web
  origin); everything else stays on the Go gateway. `access_token`/`refresh_token`
  from the mint response are stored as the bearer grant.
- **Env.** `client/web/.env` documents `SMTP_*`, `OTP_EMAIL_SECRET`,
  `OTP_STORE_DSN`, `API_INTERNAL_URL`.

### §6.1ba Student login via Google GIS (user-directed 2026-10-12)

- **Split `/login`.** The default **Student** view renders Google Identity
  Services — the official `components/google-student-auth.tsx` surface
  (`google.accounts.id.renderButton({type:'standard', text:'continue_with',
  theme:'outline', size:'large', shape:'pill'})`) — instead of the AARVETHU
  email-code form; the **Guide** and **College Partner** sub-tabs (revealed by the
  "Continue as partner →" link) keep the existing email → Continue → OTP → Verify
  UI verbatim. The GIS script
  (`https://accounts.google.com/gsi/client`) is injected once and initialized
  FedCM-ready (`use_fedcm_for_button:true`, `auto_select:false`,
  `cancel_on_tap_outside:true`; the deprecated `use_fedcm_for_prompt` is omitted).
  Every session — Google and email-OTP — is always-long (default 30 days rolling);
  the promised "Keep me signed in for 30 days" checkbox was removed (user-directed
  2026-10-13) and replaced by static microcopy. A per-mount random `nonce` rides
  the ID token and is re-checked server-side.
- **Student layout.** Official Google button on top, an `or continue with email`
  hairline divider (Lumina `C.border`/`C.body` only), an email input below, the
  static "We keep you signed in on this device for 30 days…" microline, and a
  second "Continue with Google" `Btn` that renders only when `EMAIL_RE` passes and
  `googleStudentEnabled()`
  is true, opening the Google account chooser with the typed email as `login_hint`.
  The typed email can never mint without a verified Google JWT — the hint only
  pre-selects the chooser. The GIS button stays mounted through busy/error states
  (dimmed + `pointer-events-none` while busy) so a ROLE_MISMATCH toast/redirect is
  purely additive and never unmounts "Continue with Google".
- **Mint.** The GIS callback hands the ID token to
  `auth-context.loginWithGoogle(idToken, nonce)` →
  `POST /api/auth/google/mint` (Vercel route `app/api/auth/google/mint/route.ts`),
  which verifies the JWT locally with `jose` (Google JWKS + `aud`/`iss`/`exp`/
  `email_verified`/`sub`/`nonce`) and forwards an HMAC-signed `{google_sub, email}`
  call to Go `POST /auth/google/mint`. The response is the standard `{user}` shape,
  so post-login routing (`consumePendingRedirect → /dashboard`, then the 428
  `/verify-mobile` gate) is unchanged.
- **Optional by construction.** No `NEXT_PUBLIC_GOOGLE_CLIENT_ID` → the Student
  view shows a "being set up" notice, `/api/auth/google/mint` returns 503, and the
  guide/college OTP flow plus the whole app are unaffected. There is no root
  middleware (the former Clerk `middleware.ts` is deleted); authorization stays in
  Go. Exactly one public var is added and no client secret is needed.
- **Chrome 143→145 nonce migration (docs-only, 2026-10-13).** Chrome 143/144
  warn that "the 'nonce' parameter should be passed within the 'params' object";
  Chrome 145 discontinues top-level nonce support in the raw FedCM
  `navigator.credentials.get()` call. That call is made **inside Google's
  `https://accounts.google.com/gsi/client` library**, not in our code. For GIS,
  top-level `nonce` on `google.accounts.id.initialize()` is still the documented
  contract (`IdConfiguration` has no `params` field); the migration is Google's
  to make and reaches us because we load `gsi/client` live. Do **not** remove or
  relocate the nonce: removing it drops replay protection, and inventing a
  `params` key would be silently ignored by GIS and then 401 the server
  re-check. `GsiIdConfiguration` carries a typed, disabled `params?` escape
  hatch for the day GIS documents support, and the server check stays optional
  (`if (nonce && payload.nonce !== nonce)`) so a future params-flow token still
  verifies on `aud`/`iss`/`exp`/`email_verified`/`sub`. The mint route tags its
  503s with origin codes (`GOOGLE_CLIENT_ID_MISSING`, `BRIDGE_SECRET_MISSING`,
  `GO_BRIDGE_*`) so a browser status alone can no longer be mistaken for a nonce
  problem. See `docs/server-architecture.md` §5.24.
- **OTP input length.** The login OTP field slices to `NEXT_PUBLIC_OTP_LENGTH`
  (default 6), mirroring the server `OTP_LENGTH`, so the former 7–8 digit
  mismatch cannot occur.
- **Registration notice.** The guide registration form on `/partner` and the
  college partner form show a
  one-line notice that login is by emailed one-time code.
  Registration mints **no session and no password** — the account is created with
  the unusable `!` marker and the user completes the OTP sign-in (user-directed
  2026-10-12; the former password-based fast path is retired).
- **Mobile unchanged (Option A).** The mobile app keeps the Vercel email-OTP flow;
  Google (GIS) is web-only.

### §6.1bb Staff portals are OTP-only (user-directed 2026-10-12)

- **`OTP_ROLES`.** `lib/otp/config.ts` widens `OTP_ROLES` to
  `['student','guide','college','admin','support']`; `isRole` (validator) accepts
  the new members automatically, so the same Vercel handlers
  (`/api/auth/email/otp/{request,verify}`) serve the isolated staff portals. No new
  OTP security surface: same TTL, cooldown, attempt cap and HMAC bridge.
- **`StaffLogin`.** `components/staff-login.tsx` is rewritten to the shared
  email → Continue → OTP → Verify flow (Lumina `StudentCard`, `Btn` per §3.8a). It
  reuses `requestEmailOtp`/`loginWithEmailOtp` with `role` = `expectedRole`; error
  copy maps `not_registered` → "No staff account for this email." and
  `account suspended`. A valid credential for the other portal now returns the
  shared `ROLE_MISMATCH` outcome handled by §6.1bc (toast + redirect), replacing
  the former "This account cannot sign in here." No password
  input, no demo chips; `/superadmin` + `/supportadmin` stay unlinked/noindex.
- **Staff console.** `features/admin/users-panel.tsx` drops the temporary-password
  field and the "Reset password" action; a staff account is created by email and
  the holder signs in by OTP. `hooks.ts` `useCreateStaffUser`/`useUpdateStaffUser`
  drop `password`/`reset_password`. Server `POST /admin/users` inserts the unusable
  `!` marker (migration 077) and there is no staff password route or reset branch.
- **Client allowlists.** `AUTH_SELF_401` (`lib/api-client.ts`) no longer lists
  `/auth/staff/login` (deleted); the staff OTP flow already rides
  `/auth/email/otp/{request,verify}`.

### §6.1bc Credential-gated cross-role reveal — ROLE_MISMATCH (user-directed 2026-10-13)

- **Problem.** A registered email used from the wrong login surface (e.g. a guide
  email on the College Partner tab, a support email on `/superadmin`, or a
  guide/college/staff email through the Student Google button) previously ended in
  a generic `404 not_registered` / `403` dead-end, with no hint of where the
  account actually belongs.
- **Server (no migration, post-credential only).** `phttp.APIError` gains
  `Code`/`Meta`; `phttp.NewRoleMismatch(actualRole)` returns
  `403 {error, code: ROLE_MISMATCH, actualRole}`. `identity.MintEmailSession` and
  `identity.MintGoogleSession` return it on a role mismatch (`otp_service.go`).
  Both are reached **after** the caller has consumed the OTP / verified the Google
  ID token, so mailbox ownership is already proven — revealing the role is safe.
  `POST /auth/email/check` stays boolean-only, so anonymous probing still learns
  nothing (the anti-enumeration trade-off is documented and accepted).
- **Bridge.** `lib/otp/bridge.ts` `MintOutcome` carries `actualRole`; it now
  prefers a server-provided `code` over the origin-tagged `GO_BRIDGE_<status>`, and
  both `POST /api/auth/email/otp/verify` and `POST /api/auth/google/mint` forward
  `code` + `actualRole`. `lib/api-client.ts` `readErrorBody`/`ApiError` preserve
  `actualRole`.
- **Client UX.** `lib/roles.ts` is the single `roleHome`/`roleLabel` source (used
  by `login/page.tsx`, `need-login.tsx`, `google-student-auth.tsx`,
  `staff-login.tsx`). Each of the three sign-in surfaces maps
  `ROLE_MISMATCH` → `useToast().notify("This email is registered as <Role>.
  Redirecting to your account…", 'error')` + `router.replace(roleHome[actualRole])`.
  Unknown guide/college keeps the amber notice + registration CTA; unknown staff
  keeps "No staff account for this email." with no CTA.
- **Config diagnosis.** `google-student-auth.tsx` `GOOGLE_CLIENT_ID_MISSING` copy
  now states that adding the client id on the host needs a redeploy, so a stale
  inlined `NEXT_PUBLIC_*` bundle is not mistaken for a nonce problem.

### §6.1bd Login hardening — DPDP notice, anti-enumeration, layered device throttle (user-directed 2026-10-13)

- **Legal notice on the card.** `/login` now carries, on both modes, a consent
  microline (Terms & Conditions + Refund Policy + "How we protect your data"),
  an expandable **Why we need this** block (data + purpose), the anti-phishing
  line ("AARVETHU staff will never call to ask for a code"), and the rights +
  grievance footer naming `grievance@aarvethu.com`, Support `8825454486` /
  `refund@aarvethu.com`, and the Data Protection Board of India — the three
  DPDP §5 limbs on the exact surface where consent is given. `LoginLegalFooter`
  lives in `app/login/page.tsx`; links are Lumina/T.trust only (no new hex).
- **Privacy anchor (option A, no migration).** `components/legal-doc-page.tsx`
  now renders `## Heading` lines in DB-managed legal content as slug-id
  headings and scrolls to the hash once the doc resolves, so
  `/terms#privacy-notice` works. `server/seed/seed.sql` Terms carry a
  `## Privacy Notice` section (data/purpose, rights, grievance, Board,
  Eighth-Schedule language note) — **dev seed only**; production updates the row
  via the admin console. There is no standalone `/privacy` route and the
  `legal_doc_type` enum is unchanged.

  > **Superseded 2026-10-13 by §6.1ba.** The slug-id heading rendering and the
  > hash scroll are **kept** (any section of any published document is still
  > deep-linkable, e.g. `/privacy#your-rights`). The arrangement itself is not:
  > the DPDP notice is now a standalone `/privacy` document and the Terms section
  > is a pointer. The enum changed (`privacy`, `fee_schedule`, `service_levels`
  > added by 081).
- **Anti-enumeration.** The partner `Continue` no longer branches on the
  `/auth/email/check` result. The probe is fired best-effort (it still feeds the
  admin `platform.login_attempts` record) but its result is ignored: the UI
  always shows "If an account exists for this role, we've emailed a code. It
  expires in 10 minutes." The not-registered state + registration CTA is
  revealed only **after** the mailbox is proven at verify (`404 not_registered`
  from the Go mint). `components/guide-registration-form.tsx` now links real
  Terms & Conditions + Refund Policy (was "Privacy Policy", a route that does
  not exist); `app/login/layout.tsx` describes Google/OTP and sets `noindex`.
- **Incident references.** `login/page.tsx` `requestError()` and
  `google-student-auth.tsx` append `Reference: ERR-XXXXXXXX` from `ApiError.incidentId`
  (§3.11) so a user-quoted failure joins to the exact request.
- **Layered device signal (web → Vercel, web → Go).** `lib/device-hash.ts`
  builds a salted SHA-256 hash of coarse browser signals (UA/platform/language/
  tz/screen/hardware/canvas) in the browser and sends only `d:<12 hex>` as
  `X-Device-Hash` on the credential calls (`requestEmailOtp`,
  `loginWithEmailOtp`, `loginWithGoogle`, `checkEmailRegistered`). Raw signals
  never leave the page. A browser cannot read a device MAC or "hardware IP" —
  this is explicitly **not** claimed.
- **Vercel throttling (OWASP triple).** `lib/otp/rate-limit.ts` gains
  `limitAll` (preview-then-consume so a saturated shared bucket never burns a
  user's own budget), `RateLimit-*` + `Retry-After` headers (matching Go §3.9),
  per-device buckets, and a 10-minute strike counter. The OTP request/verify
  handlers enforce **per-IP ∧ per-email (stepped up to 3/10min after repeated
  failures) ∧ per-device**; `POST /api/auth/google/mint` caps per-IP/per-device
  **before** the JWKS fetch. Never a hard lockout. The in-memory limiter remains
  a blunt per-instance pre-filter — the DB cooldown/attempt cap and Go Valkey
  are authoritative.
- **Go keying.** `middleware/ratelimit.go` strict keying is now
  **`u:` → `c:` → `d:` → `ip:`**; any credential request carrying a valid
  `X-Device-Hash` uses the device as its ceiling subject
  (`device_credential_ceiling`,
  `RATE_LIMIT_DEVICE_CREDENTIAL_CEILING_PER_MINUTE`, default 30) instead of the
  per-IP `credential_ip_ceiling`. Malformed hashes are ignored. The per-IP
  ceiling stays as the backstop.
- **Abuse telemetry (no migration).** Requests/verifies/mints emit PII-free
  one-line JSON (`event`, `outcome`, `role`, `ip_class`, `device_hash_prefix`)
  on the Vercel boundary, where the real client IP/device are visible — never
  the OTP, the email address, or a raw fingerprint. A DB-column extension of
  `platform.login_attempts` is deferred (would need a manual migration, §3.10).
- **Recorded, not changed.** `OTP_MOCK_ENABLED`/`OTP_DEV_CODE` stay as
  documented in AGENTS.md §3.2 (user-directed production mock); the plan's
  "rotate to inert-in-prod" note is tracked as an open hardening item, not
  silently applied here. As of 2026-10-29 the same pair also drives the
  `/verify-mobile` dev mock (server `resolveVerifiedMobile`; web
  `NEXT_PUBLIC_OTP_MOCK_ENABLED`/`NEXT_PUBLIC_OTP_DEV_CODE`).

### §6.1ba Blur-validated emails + proof-only inline OTP + Valkey store (user-directed 2026-10-13)

- **One shape rule.** `src/lib/email.ts` (`isEmailShape`, `emailError`,
  `normalizeEmail`; message `Please enter a valid email`) replaces six divergent
  `/^[^@]+@[^@]+\.[^@]+$/` copies. Every email input validates on `onBlur` — typing
  mid-address never flashes red. `src/lib/otp/validator.ts:isEmail` is a thin
  wrapper over the same rule, so the route handlers and the UI never disagree.
  Mirrored for the mobile login screen in `client/mobile/src/lib/email.ts`.
- **`EmailOtpField`** (`src/components/email-otp-field.tsx` +
  `src/hooks/use-inline-email-otp.ts`). Props: `label`, `value`, `onChange`,
  `purpose`, `requireOtp`, `autoRequest`, `onVerified(token)`. Owns the blur
  error slot (Lumina inline error), the collapsible OTP row (numeric input +
  Verify + resend countdown), the green "Verified ✓" badge, the email lock, and
  edit-to-reset (changing the address clears the proof). `requireOtp=false` is a
  blur-validate-only email field.
- **Proof-only routes.** `POST /api/auth/email/verify/{request,confirm}`
  (session-less, purpose-scoped, `src/lib/otp/purposes.ts`) → confirm returns a
  15-minute `verificationToken`. Go enforces it on `/auth/register` and
  `/landing/guide-request` (`internal/platform/emailverify`; see
  `docs/server-architecture.md` §5.24a). The existing login routes
  (`/api/auth/email/otp/*`) are untouched.
- **Wired forms.** guide registration email on `/partner` (`verify:guide-register`); partner
  registration official (`verify:college-official`) + login
  (`verify:college-login`) + representative (`verify:college-rep`) email; Ask a
  Guide email (`verify:landing`); the lightweight `/partner` guide/learning/career
  capture email (`verify:partner-request`); a changed logged-in college-owned
  email — the basic official email, the representative email (schema
  `input_type='email'`), and schema-rendered email fields
  (`verify:college-profile-edit`). The login, staff-login, support create-college
  and admin users-panel email fields are blur-validate only. Staff-typed
  addresses (admin staff-create, support college-create) are **blur-only by
  design (Option A)**: the typist does not own the mailbox, so inline OTP is
  uncompletable — proof happens at that holder's first OTP login. The student
  `/login` email stays Google-GIS-only (blur-validate → `login_hint`).
- **Valkey store.** `src/lib/otp/valkey-store.ts` (ioredis, atomic Lua, native
  10-minute TTL + expiry tombstone) selected by `OTP_STORE_BACKEND=valkey` /
  `OTP_VALKEY_URL`; `otp-store.ts` is the selector; `src/lib/otp/store.ts` (DB)
  is retained as the rollback/local-dev path. `rate-limit.ts` gains
  `limitAllShared` + shared strike counters with an in-memory fallback. Every
  `otp:*` key hashes the email. PII-free telemetry adds `otp_store_backend` to
  the existing `otp_*` log lines.
- **Migration.** `079_otp_valkey_cutover.sql` is an intentional no-op record;
  the table is not dropped (rollback path).

### §6.1be Partner hub + inbound partner requests (user-directed 2026-10-13)

**`/partner` is now a real hub** (`app/partner/page.tsx`), assembled from the
shared public block library (§6.1ar): `PageHero` → a "Why partner" `FeatureGrid`
(4 cards) → a "Four ways to partner" `FeatureGrid` + a CTA row of four orange
`Btn`s → a single deep-linkable tabbed form section (`?type=college|guide|learning|career`).
The CTA buttons and tab pills write `?type=` with `router.replace(..., {scroll:false})`
and scroll to `#partner-form`.

- **College tab** renders the shared `<PartnerRegistrationForm>` unchanged — the
  real `POST /auth/register` with `role=college` (single mutation path §3.5).
- **Guide / Learning / Career tabs** render a lightweight interest form
  (`name`, `email`, `mobile`, optional `org`/`website`, `message`, hidden
  honeypot) that POSTs to the new public `POST /api/partner-requests`
  (`hooks/use-partner-request.ts`). The guide tab renders the full guide
  registration form (`components/guide-registration-form.tsx`) inline; the
  retired `/guide-register` URL redirects there. Email is `isEmailShape` blur-validated
  (`lib/email.ts`), **not** OTP-proven for the learning/career tracks — they create no account.
- **College track does not write a `partner_requests` row** (recommendation
  accepted): it uses the real registration + the Colleges tab. The `college`
  kind remains valid in the enum for future/manual intake.

**Super Admin intake tab.** New `?tab=requests` ("Partner Requests",
`features/admin/partner-requests-panel.tsx` + `hooks` `useAdminPartnerRequests` /
`useDecidePartnerRequest`) lists the inbound queue, filters by track + status,
shows a detail dialog and drives the `pending → contacted|approved|rejected`
workflow. It is distinct from the Landing Page tab (that publishes the rails this
tab only triages) and is cross-referenced in `help-content.ts`.

**Admin sidebar grouping.** `ADMIN_SHELL.nav` gains group headers (Overview /
Pipeline / Growth & Catalog / Engagement / Safety / Access) — ids unchanged, so
every `?tab=` deep link still resolves; collapsed 72px mode hides headers as
before. The in-page tab strip stays flat (minimal change).

**Founding notice contrast.** `app/partner/founding100/page.tsx` replaces the
mild `T.action14` wash with a solid navy block (`SHELL_THEMES.navy.sidebarBg`),
white title, `rgba(255,255,255,.82)` body, `T.action` Zap and a
`rgba(255,255,255,.22)` hairline — existing tokens only (§3.8).

**Registration notice.** Both partner/guide notices keep only "You'll sign in
with a one-time code we email you." (the "no portal password to create or
remember" half is removed).

Backend: `system.partner_requests` + `system.fn_create_partner_request` (migration
`080_partner_requests.sql`); routes `POST /api/partner-requests` (public,
CSRF-exempt, strict/IP rate limited, 4KB cap, honeypot) and admin
`GET/PATCH /api/admin/partner-requests`. See `docs/server-architecture.md` §5.25
and `docs/db-schema.md` §16.6.

---

### §6.1bf Standalone legal, contact and help surfaces (user-directed, 2026-10-13)

**The gap this closes.** The platform had exactly two published legal documents
(`/terms`, `/refund-policy`) and one of them was doing a job it could not do. The
DPDP notice existed only as a `## Privacy Notice` heading inside the Terms row,
reachable at `/terms#privacy-notice` (§6.1az "option A"). That arrangement fails
on three counts: an anchor inside another document has **no URL of its own**,
**no sitemap entry**, and **nothing a consent checkbox can cite**. Every
comparable marketplace publishes Terms and Privacy Policy as two separate links
(CollegeDekho's footer). Alongside that, there was **no `/contact` page at all** —
the footer's only contact affordance was a `mailto:` to one support mailbox —
while the phone number, refund address and grievance address existed only inside
a SQL seed, published nowhere a visitor could reach. The Consumer Protection
(E-Commerce) Rules 2020 and the IT Rules 2021 require the operator, its grievance
officer and its response timelines to be published; the DPDP Act requires the
grievance contact inside the notice. Fees were explained only in the Refund
Policy (money coming back), never what goes out; and the only help page,
`/guidelines`, is student-gated, so an anonymous visitor had no help and nothing
search could rank.

**Six new public surfaces.** Three are DB-managed legal documents (new
`legal_doc_type` labels from `081_legal_document_types.sql`, published by
`082_legal_document_publication.sql`); three are code-owned marketing pages.

| Route | File | Type | Content source |
|---|---|---|---|
| `/privacy` | `app/privacy/page.tsx` | legal doc | `GET /api/legal/terms?type=privacy` |
| `/fees` | `app/fees/page.tsx` | legal doc | `?type=fee_schedule` |
| `/support-sla` | `app/support-sla/page.tsx` | legal doc | `?type=service_levels` |
| `/contact` | `app/contact/page.tsx` | static page | `lib/company.ts` |
| `/faqs` | `app/faqs/page.tsx` | static page | in-page content |
| `/how-it-works` | `app/how-it-works/page.tsx` | static page | in-page content |

The three legal routes are thin `LegalDocPage` wrappers, exactly like `/terms` and
`/refund-policy` — one layout, so version/effective badges, the
Skeleton/EmptyState/retry states and the cross-link card are identical across all
five documents. Each adds a `layout.tsx` with `title` / `description` /
`alternates.canonical`.

**The document index replaced the cross-link card.** `legal-doc-page.tsx` used to
render a single "Related document" button (Terms ↔ Refund). With five documents
that is a dead end, so it is now a **"Related documents" list** rendering every
other document in reading order (agreement → what it costs → how long it takes →
money back → your data), each with its one-line description. Any legal page now
reaches every other one in one click.

**`lib/company.ts` is the single source for operator contact details.** Every
printed address, phone number, mailbox, escalation body and turnaround now reads
from one module, so `/contact`, the footer and the published documents cannot
drift. It mirrors the Refund Policy and Privacy Notice rows; because a legal
document is versioned, **whenever a value there changes the same change must land
in the document content as a new version** — a published notice is never edited
in place. `/contact` publishes the registered office, Support, the refund
mailbox, the named Grievance Officer with the `2 working days` / `30 days`
targets, the internal escalation ladder (Officer → Head of Data Protection →
Managing Director), and the three statutory bodies (Data Protection Board,
National Consumer Helpline, Department of Consumer Affairs). Publishing only the
first mailbox is what makes a grievance process a dead end.

**Fees and timelines are now first-class documents.** `/fees` separates the
college fee from the platform fee, states where the admission fee goes (to the
college **in full** — no cut), defines the 500-free-student / 100-per-lead credit
rules and the sponsored-placement disclosure, and states plainly that this build
moves **no real money** (sandbox gateway, mock receipt). `/support-sla` publishes
the timelines the `app.sla` field always implied: college review (college's own
window, or our 15-working-day default), support ack/resolve, refund decision and
credit time, and the appeal path.

**`/faqs` is a native `<details>` accordion.** No JS and no new dependency:
accessible and keyboard-operable before hydration, and each answer stays in the
DOM for crawlers. Grouped by audience (getting started, colleges/seats/score,
applying, fees/credits/refunds, privacy/safety). `/how-it-works` gives the
six-step journey its own indexable URL; the step content is the same six stages
the product implements, so it cannot describe a flow that does not exist.

**In-product surfaces reach the documents too.** `/guidelines` (student-gated)
previously listed only Terms + Refund in its "Authoritative rules" card. It now
renders **all five** from one `LEGAL_DOC_GUIDELINES` list, routing through
`LEGAL_DOC_ROUTES` so a doc type and its URL cannot drift, with each button
showing its published version when the row exists and degrading to a plain label
when it does not. A student asking "what does this cost", "how long does a review
take" or "what do you do with my data" on the page that already explains the
status flow now reaches the published answer.

**Wiring.** `site-footer.tsx` gains Privacy Notice, Fee & Charges, Service Levels
and a real `/contact` link (was a `mailto:`), plus How it works and FAQs in the
Platform column; the operator line reads `COMPANY_LEGAL_NAME` instead of a
hardcoded string. `sitemap.ts` gains all six (legal at `0.2` yearly, `/contact`
`0.5`, `/faqs` `0.6`, `/how-it-works` `0.7`). `robots.ts` is unchanged — these
are allow-by-default routes. The `/login` consent microline's "How we protect
your data" link moved from `/terms#privacy-notice` to `/privacy`; the microline
itself is otherwise untouched (the fuller DPDP block stays removed per the
2026-10-13 request). All six are public and need **no** `app-shell.tsx` edit: that file has no public
allowlist — any route that is not a student route, a console route or a
`BARE_ROUTE` falls through to the TopBar + SiteFooter branch. Its header comment
previously named six routes as if they were enumerated in code, which is what
made the omission look like a gap; it now describes the actual mechanism so the
next public route is not mistaken for one needing registration.

**Server-side.** `internal/domain/system/legal.go` replaces the two-value
`if docType != "terms" && docType != "refund_policy"` check with a
`legalDocTypes` allowlist (5 entries) and normalises the parameter
(trim + lowercase) before checking. It remains an allowlist, not a pass-through,
because the value reaches SQL. `CurrentVersions` is deliberately **unchanged**:
the payment consent snapshot still records only terms + refund versions, so no
admission can break because a notice was republished. `legal_test.go` pins the
allowlist and proves an unknown type is rejected before any database work.

**The guard sees both halves.** 081's three enum labels are registered in
`requiredEnumValues` / `requiredObjectMigrations`, so a missing label is a boot
warning. 082 creates no schema object — it only inserts rows — so it is
registered in `data_repairs.go` as a tracked data repair, the 2026-09-30b lesson:
labels present but rows absent means `/privacy` renders "Unable to load…" with no
error anywhere. Its predicate reads the labels from `pg_enum` and casts
`doc_type::text` rather than comparing enum literals, because literals are not
valid input until 081 commits — comparing them would **abort `--verify`** instead
of reporting "pending" (the trap the 074 entry documents). **Both halves require
all three**, not "any": a plain `EXISTS(... IN (...))` over the rows reports the
repair applied while two of the three pages still render "Unable to load…",
exactly the silent partial failure the registry exists to catch — verified
against a real Postgres across the published / 2-of-3 / 1-of-3 / none states.
`count(DISTINCT)` is used rather than `count(*)` so the predicate does not depend
on `idx_terms_current` to rule out two current rows for one doc type. It is also
not scoped to the seed wording, so counsel-reviewed production copy satisfies
it. Both migrations route through the owner pool (`needsSuperuser`): 081 because
002 created the enum under the owner role, 082 because it toggles FORCE off
around its own inserts on `system.terms_documents` and re-applies it (the 074
pattern).
**Seed.** `server/seed/seed.sql` gains the three rows (each `WHERE NOT EXISTS` on
`is_current`, so a database that already published its own copy keeps it), the
Terms `## Privacy Notice` section becomes a pointer to `/privacy`, clause 6 gains
the pointer, and the Refund Policy links `/contact` + `/fees` + `/support-sla`.
Production replaces this copy through the admin console as a new version.

Backend: migrations `081_legal_document_types.sql` +
`082_legal_document_publication.sql`, `legal_doc_type` enum (docs/db-schema.md
§3), `internal/domain/system/legal.go`. See `docs/server-architecture.md` §5.10
and `docs/DEPLOYMENT.md` §5.

### §6.1bg Site Pages console — editable Contact + five legal docs (user-directed, 2026-10-13)

**What it closes.** After §6.1bf every statutory surface had a URL, but **none of
them was editable from the console**. `internal/admin` had no `POST/PUT` route for
a legal document at all, `/contact` was code-only (JSX over `lib/company.ts`), and
`legal-doc-page.tsx` could only render plain text — a `## Heading` and blank-line
paragraphs. Correcting the operator's own registered address, or a grievance
timeline, still needed a client release. This section adds the missing write path
and a Word-like canvas without adopting a third-party editor.

**Six sidebar rows, six independent canvases (not one tab with pills).** The repo
rule (`nav-config.ts`) is that console nav ids are exactly the area's tab ids, and
`RoleShell` highlights by `?tab=`. Six ids — `site-contact`, `site-terms`,
`site-privacy`, `site-refund`, `site-fees`, `site-sla` — give six deep links
(`/admin/dashboard?tab=site-privacy`), per-page active highlighting, and one
`<SitePagesPanel>` instance per page. A single tab with an internal doc switcher
was rejected: it breaks highlighting for five of six docs and needs nested state.

**Contact joins `system.terms_documents` as `doc_type='contact'`** (migration
`083_site_page_contact_type.sql`) rather than getting a new table. The table
already carries the exact machinery a versioned, publicly-readable, admin-writable
document needs: `idx_terms_current` (one current row per type), the `terms_public`
read policy, `terms_admin` write policy, and `version` + `effective_date` +
`published_by`. `084_site_page_contact_publish.sql` publishes the floor row (the
legacy plain-text body) and seeds the structured facts under
`system.app_config('company_profile')`. A second table would have meant a second
RLS surface, schema routing, repository and versioning scheme for no gain. Contact
rows live in a "legal" table — recorded as the accepted cost; `CurrentVersions()`
reads only `terms` + `refund_policy`, so adding contact can never affect a payment
consent snapshot.

**Structured facts stay structured.** `/contact`'s address, mailboxes, phone,
hours and targets are not prose — they are read from `company_profile` via
`GET /api/legal/company-profile` (served under `/api/legal/*` so it stays in the
public rate-limit class and cache path) and rendered as cards; the admin edits
them in a small form above the canvas. `lib/company.ts` is retained as documented
fallback defaults, so a missing key renders real values instead of blanks, and the
file keeps its single-source role without per-change code edits. The escalation
*ladders* to statutory bodies stay in code — they are outbound links, not copy.

**Zero-dependency Word-like canvas.** `package.json` has no editor dependency and
the rule is confirmed-deps-only, so TipTap/Quill/Lexical were rejected: each adds
200–500 KB, an SSR/hydration shim, and its own HTML dialect that would still need
our sanitizer. `site-pages/word-canvas.tsx` + `toolbar.tsx` use `contentEditable`
and `document.execCommand` (deprecated but universally implemented), forced into
semantic mode (`styleWithCSS=false`) so the output is `<b>/<u>/<strike>/<h2>/<ul>`
— tags the server allowlist can accept exactly, not styled `<span>`s it would
unwrap. Every toolbar button is live (bold/italic/underline/strike, H1–H3/normal,
lists, quote, link/unlink with a URL dialog, alignment, clear-formatting,
undo/redo) with activity driven by `queryCommandState`/`queryCommandValue`; paste
is forced to plain text; a status bar shows words/characters. Out of v1 and named
as such: images, tables and track-changes — each needs R2 storage, multipart
endpoints and table-sanitizer work.

**HTML is rendered with a legacy fallback.** `components/rich-text.tsx` is the
single renderer: a body whose first non-space character is `<` is treated as
sanitized HTML and injected (the server has already stripped everything but its
allowlist), while anything else keeps the original `## Heading` plain-text path.
Headings get stable slug ids after mount, so `/privacy#your-rights` still
resolves and survives an edit. `legal-doc-page.tsx` and `app/contact/page.tsx`
both render through it.

**Versioned publish, never in place; Support reads but cannot publish.** Each
write is Super-Admin only (server `requireSuperAdmin`); the read/admin list and
history require admin/support. Publishing is one transaction: flip the old
`is_current` row false, insert the new version, append the audit row — the
append-only trail can never miss a publication, and a published version is never
edited. The panel keeps a browser draft per page, offers Preview, a History list
(view any version, load it back into the editor to republish), and a version +
effective-date form. The publish content is sanitized server-side before storage
(`internal/platform/htmlsanitize`, `golang.org/x/net/html` tokenizer — a naive
regex strip would reassemble `<scr<script>ipt>` into live script); the client
never supplies trusted HTML.

**Wiring.** `nav-config.ts` gains a `Site Pages` group (six rows);
`admin-area.tsx` gains the six ids and branches (its stale "10 tabs" comment is
fixed); `features/admin/hooks.ts` gains `useSitePages`/`useSitePage`/
`useSiteHistory`/`usePublishSitePage`/`useCompanyProfileAdmin`/`useUpdateCompanyProfile`
and invalidates both the admin and public (`['legal', key]`, `['company-profile']`)
caches; `help-content.ts` gains seven entries, each naming the public URL it
changes. `use-legal-doc.ts` widens `LegalDocType` with `contact` and adds
`useCompanyProfile`.

Server: migrations `083_site_page_contact_type.sql` +
`084_site_page_contact_publish.sql`, `internal/platform/htmlsanitize/`,
`internal/domain/system/{legal_repository,validate}.go`,
`internal/admin/sitepages.go`. See `docs/server-architecture.md` §5.10 and
`docs/db-schema.md` §3.

### §6.1bh Editorial public redesign — cream canvas, editorial kit, public icons (user-directed, 2026-10-15)

**What it is.** The public marketing/legal/help surfaces were rebuilt on an
editorial design language ported from the standalone `client/updatedwebui`
prototype (CHANGELOG #3–#11), while `client/web` stays **Next.js 14 App Router**.
The port is a translation, not a copy: `client/updatedwebui` is TanStack Start +
Vite, so every ported view dropped its `@/compat/next-*` shims back to the real
`next/link`, `next/navigation` and `next/image`, regained `'use client'` where
the body uses hooks, and its `head()` metadata was translated to Next `metadata`
exports in per-route `layout.tsx` files. No `client/updatedwebui` runtime is
shipped; the directory is a reference prototype only.

**Design tokens.** `tailwind.config.ts` gains the `ed.*` palette (cream `#FBF8F1`
canvas, ink `#0F1B3D`, blue `#0052CC`, single-action orange `#FF6600`,
mint/butter/peach/sky tiles) and `fontFamily.display`; `tokens.ts` `T.bg`/`T.sand`
and `CANVAS_BG` flip `#F7F9FC → #FBF8F1`; `globals.css` appends (never replaces)
the `.ed-*` card/motion/prose utilities and the `.public-content` /
`.public-profile` scopes. **Fonts stay self-hosted via
`next/font`** (Inter `--font-sans`, Bricolage Grotesque `--font-display`) — the
prototype's Google `<link>` is intentionally not ported (AGENTS §3.3); the
`font-display` stack and the `.ed-prose`/`.public-profile` heading rules reference
`var(--font-display)` so the self-hosted face resolves.

**Shared kit + icons.** `components/editorial/kit.tsx` (EdPage/EdHeading/EdHero/
EdSection/EdFeatureGrid/EdTrustSlab/EdCta/EdButton/Eyebrow/EdDefinitions/
EdClosing) is the single public marketing framework. **Icons are flat React
glyphs on every surface** — public pages and authenticated consoles alike:
`ui/icons.tsx` stroke SVGs (`I.*`) and `lib/category-icons.tsx` `react-icons` FA5
glyphs. The dimensional layer that shipped with this port (`icon-context.tsx`,
`illustrative-icon.tsx`, `PublicIconContext`, the `app-shell.tsx` provider +
`.public-icon-scope` wrapper, and the `--pi-*` tokens) was **removed 2026-10-17**;
provider/social brand marks are unchanged and icon dimensions are stable. Do not
reintroduce a 3D/icon-style layer (AGENTS §0.1). `lib/utils.ts` adds a
dependency-free `cn()` (no clsx/tailwind-merge —
the web client ships **zero new runtime deps**).

**Pages.** `/` (landing hero rebuilt as a cream split layout), `/about`,
`/how-it-works`, `/faqs`, `/partner`, `/partner/founding100`, `/contact`, the
`legal-doc-page.tsx` reader (thin `/terms`, `/privacy`, `/refund-policy`,
`/fees`, `/support-sla` wrappers unchanged), `features/student/guides-public.tsx`,
`components/college-profile/public-profile.tsx` (signed-out
branch of `/colleges/[id]`), plus the `/login` + `/verify-mobile` illustration
swap. Consoles (`/dashboard`, `/applications`, `/college/*`, `/guide/*`,
`/admin/*`, `/support/*`, `/superadmin`, `/supportadmin`) are **parity-checked
only** — nothing visual ported; the role shells and Lumina content system are
untouched. Every ported page keeps its payloads, validation, consent, session
gates, credits and redirects byte-identical.

**Artwork.** `src/assets/illustrations/*.jpg` + `src/assets/login-illustration.jpg`
are ES imports with intrinsic width/height (no CLS). The prototype's **#10
landing reversion** and **#11 legal/support reversion** are honored: the landing
hero uses the original `hero-student.jpg`, the Future-starts banner stays on
`/images/future-starts.webp` and the confusion band on
`/images/landingpage-confused.webp`; `legal.jpg`/`support.jpg` are the restored
1200×1008 originals. The unused `college-questions.jpg`/`future-starts.jpg`
restyles were **not** copied (no importer). `login_image.webp` is deleted once no
importer remains.

**SEO.** `lib/search-policy.ts` is the single account-only noindex source, and
**each leaf route owns `title: { absolute }`, description, self-canonical and
`og:url`/`og:title`** in its `layout.tsx` (32 layouts: 14 extended, 18 created),
translated from the prototype's `head()`. The account-only routes also emit
`robots: { index: false, follow: true }`, so the HTML agrees with the
`X-Robots-Tag` header set in `next.config.js`. The root layout keeps the
platform defaults + Organization JSON-LD; `app/page.tsx` owns the homepage
title. `robots.ts` stays dynamic (it already allows every crawler and keeps the
private routes disallowed) and `public/llms.txt` already shipped. The dynamic
`sitemap.ts` (13 static + college slugs) is unchanged.

**Verification.** `npx tsc --noEmit` (0 errors), `npm run lint` (only the
documented no-img-element warnings for the intentional intrinsic-size `<img>`
artwork), `npm run build` (all 40 routes prerender), `node --test` for
`search-policy.test.ts` (4 pass), and `grep -r 'compat/next' src/` empty.

---

### §6.1bi Institutional-email policy for organisation identities (user-directed, 2026-10-16)

**What it closes.** The College Partner tab on `/login` accepted
`vickymsstorage@gmail.com`, mailed an OTP, and only revealed "not registered"
after a full OTP cycle — burning one Gmail SMTP send + one Valkey/DB row per
well-shaped address. The only free-provider block in the repo lived in
`server/internal/admin/service.go` (a 6-entry map) on the support-provisioned
`CreateCollegeAccount` path, which a stranger never touches. Learned/guide/public
OTP routes had no domain rule at all; `zoho.com`, `googlemail.com`, `live.com`
etc. were blocked nowhere. `officialEmail` / `loginEmail` / `repEmail` had no
differentiated policy.

**One policy source.** `client/web/src/lib/college-email.ts` exports the exact,
lower-cased host blocklist (`FREE_MAIL_DOMAINS`), `emailDomain`, `isFreeMailDomain`,
`isInstitutionalEmail`, the full `INSTITUTIONAL_EMAIL_MESSAGE` (college) /
`ORGANISATION_EMAIL_MESSAGE` (learning/career) copy, the short inline variants and
`INSTITUTIONAL_EMAIL_CODE`. It imports `isEmailShape` from `lib/email.ts` (so a
malformed address is never "institutional") and is unit-tested
(`college-email.test.ts`, `node --test`). The Go mirror is
`server/internal/platform/collegeemail` (same list, `Domain`/`IsFreeMail`/
`IsInstitutional`, `Message`/`OrganisationMessage`); `client/mobile/src/lib/college-email.ts`
mirrors it for the mobile app. It is a **policy**, never DNS/MX: a college hosted
on Google Workspace / Zoho Mail (`user@sasc.edu.in`) stays allowed; only the
provider's own domain (`…@gmail.com`, `…@zoho.com`) is banned. The comparison is
the exact host after the final `@`, so `user@gmail.com.evil.com` is allowed.

**Scope.** College: portal login email **and** official email are hard-blocked;
the representative email stays free-mail friendly (it names a person, matching
the admin path). Learning and career partner tracks (the `/partner` lightweight
interest form) are hard-blocked too — they represent an organisation. Guide
registration/login, students, staff, `verify:guide-register`/`landing`/
`partner-request`/`staff-create`, and the mobile student flow are unchanged.

**Web gates.** `/login` College tab validates inline on blur
(`INSTITUTIONAL_EMAIL_SHORT_MESSAGE`), and `continueEmail`/`resend` stop before
any SMTP send. Because an *existing* free-mail college must not be locked out,
`lib/otp/college-guard.ts` `isRegisteredCollegeEmail` calls the existing Go
`/auth/email/check` probe **only for a college free-mail address**: registered →
grandfathered through to the OTP; known-unregistered → policy block; probe
failure → fail-open (the Go mint remains authoritative). The
`/api/auth/email/otp/{request,verify}` routes repeat the same gate (defence in
depth), and `/api/auth/email/verify/{request,confirm}` hard-block the
`verify:college-official`/`college-login`/`college-profile-edit` purposes
(`verify:college-rep` exempt). `EmailOtpField` gains an `institutional` +
`institutionalMessage` prop: a well-shaped free-mail address shows the policy
error and never opens the OTP row. `PartnerRegistrationForm` applies it to the
official + login email (not the rep); the `/partner` learning/career tracks
apply the organisation variant via the `needsOrg` branch (guide stays open).

**Server authority.** Go is the single source of truth (§3.4): `identity.Register`
rejects a free-mail college login/official email unconditionally (never gated on
`OTP_EMAIL_SECRET`); `MintEmailSession` refuses an unknown free-mail college with
`403 {code: INSTITUTIONAL_EMAIL_REQUIRED}` and **grandfathers a registered one**
(slog breadcrumb, no lockout); `admin.CreateCollegeAccount` uses the shared
`collegeemail.IsFreeMail` (local map deleted); the college portal
`requireEmailProof` rejects a *changed* official/schema email that is free-mail
(institutional check is unconditional; the representative `email` field is
exempt); `partnerreq.Capture` rejects a free-mail learning/career email.

**Anti-enumeration.** The pre-OTP UI stays generic for every non-college address;
the college free-mail policy message discloses the policy, not account existence,
and the grandfather probe is used only for that one branch.

**Verification.** `node --test` (`email`, `website-url`, `college-email`,
`search-policy` — 26 pass), `npx tsc --noEmit` (0 errors), `npm run lint` (only
the documented no-img-element warnings), `npm run build` (all routes prerender),
`go test ./...` (all pass, including the new `collegeemail` and `partnerreq`/
`catalog`/`identity`/`admin` packages), `go vet` clean. No DB migration (policy
only); migrations stay manual (§3.10). Live SMTP/DB flows were **not** exercised
here.

### §6.1bj Strict course shape — a college picks, it never designs (user-directed, 2026-10-16)

**The change.** The college console's Courses tab used to be seven free-text
inputs (name, degree, department, duration, eligibility, exam, seats) + tuition.
Every identity field was an opportunity to invent a spelling the platform could
not filter on, and that is exactly why the student search sidebar could show
"PG · 0" beside colleges its own PG filter then returned. It is now **degree →
course** selects fed by the platform-owned taxonomy, a read-only preview of the
derived name, and the operational fields the college genuinely owns (intake,
tuition, eligibility, entrance exam) — those stay per-course on purpose.

**One vocabulary, read once.** `hooks/use-course-definitions.ts` fetches
`GET /api/course-definitions`; the **pure derivations** live in
`lib/course-taxonomy.ts` (no imports, so `node --test` covers them exactly like
`lib/search-policy.ts`). Four surfaces render a course and each now derives the
same text:

| Surface | Change |
|---|---|
| `features/college/tabs/courses.tsx` | Two selects + derived-name preview + operational fields. No free identity text at all |
| `components/college-profile/public-profile.tsx` | `{degree} {shortform}` heading, `{branch} · {study_mode}` subtitle |
| `components/apply-wizard.tsx` | Radio label is `{degree} {shortform}` + branch; **`course_id` is still the submitted value** |
| `features/student/profile.tsx` | Stream picker **retired**; degree → course cascade from the live taxonomy |

`lib/india.ts`'s `STREAM_DEGREE_COURSE` is removed (kept as a comment). It was a
hand-maintained client copy of a vocabulary that really lived in college-typed
text, which is precisely why a student could pick "Engineering → B.Tech →
Computer Science" and be matched against a college whose course said "CSE Dept".
The `stream` column stays on the server (existing rows, no interpretation); it is
just no longer written or read.

**Stale preferences are surfaced, not silently swallowed.** `degree` /
`interest_course` are free strings in columns that predate the taxonomy, so they
can hold "Btech" or "Computer Science Engg". `isTaxonomyValue` reports that as
stale and the profile shows "We no longer offer X in our course catalogue —
please pick a current degree" instead of leaving an option selected that is not
in the list.

**Search: two new filters.** `search-filters.tsx` and `filter-sheet.tsx` (phone)
gain Degree and Course selects mapping to `?degree=` / `?branch=`. Options come
from the **taxonomy**, not the facet list — the facets only contain values some
verified college currently offers, so a degree with zero results would be missing
from it entirely, and a student arriving from a stale deep link must still see
that the degree exists. The facet count annotates each option and, after server
migration 086, is the exact length of the result set (see
`server-architecture.md` §5.26a).

Changing the degree **clears the branch** rather than combining "B.Tech" with
"Physics" — a branch is only meaningful under its own degree, which is what makes
degree + branch an identity rather than two independent labels.

**Super-Admin Course Catalog.** New sidebar tab (`/admin/dashboard?tab=courses`,
in the "Growth & Catalog" group beside Categories, with its own right-side
canvas) — `features/admin/course-catalog-panel.tsx`. It is the **only** writer
of the vocabulary, so it is where the catalogue is kept current as programmes
change: add, edit, retire, reorder, delete, with a search box and an
All/Active/Retired filter. Three deliberate choices:

- **Delete is disabled when a college offers the course** (`offering_count > 0`)
  and the server answers 409 anyway — retiring is the safe path, because it hides
  a course from the picker while keeping every existing offering valid. A retired
  row stays **visible** in the console (with its offering count), or "why can't my
  college add this any more?" would be unanswerable.
- The **shortform is uppercased as you type** and the level is a closed select —
  the console must not become the source of the filter conflicts this migration
  removed.
- A **live preview** ("Students will see B.Tech CSE") uses the same derivation
  the server applies, so there is no second formula to drift.

Every admin write invalidates `['course-definitions']` and `['search-facets']`
too, not just the admin list — otherwise a college picker could keep offering
something just retired.

**Verification.** `npx tsc --noEmit`, `npm run lint` (no new errors; the
pre-existing `no-img-element` warnings are unchanged) and `npm run build` all
pass; `node --test src/lib/course-taxonomy.test.ts` → 7/7. The migration SQL was
executed against a scratch Postgres (apply, backfill, facet parity, idempotent
re-run, 087's refusal path). The authenticated console screens were **not**
clicked through in a browser here — no local stack with a seeded admin session
was available — so the Course Catalog form, the college course picker and the
new filters are type-checked and SQL-verified but not visually confirmed.

### §6.1bk Super-Admin College Management — create/edit parity with Support (user-directed 2026-10-19)

**What it closes.** The Super-Admin `?tab=colleges` surface could only list,
view details and run the verification lifecycle; a Super Admin had to switch to
the Support console to provision a college. The backend already accepted
Admin/Support on `POST /admin/colleges`, `reset-password`, `DELETE` and the
`/admin/colleges/{id}` editor — only the UI was missing.

**What changed.** New `features/admin/college-management-panel.tsx` (the
admin-owned sibling of `features/support/college-management.tsx`, adapted rather
than imported because §5 forbids cross-role internal imports). It renders the
same shared `CollegesTable` card language with the full action set — View
details, Edit profile, Reset password, Approve, Request correction, Suspend,
Restore, Delete — a header **Add college** CTA, the one-time-credentials modal
(`Save password now` + Copy + `I've saved` gate, never reshown) and the
typed-name + reason delete modal. `admin-area.tsx` mounts it in the colleges tab
and keeps its existing `CollegeDetailModal` (bank Reveal) as the
`onViewDetails` target; `useVerifyCollege` was dropped from `admin-area` since
the panel owns verify now.

**Deep-link edit.** `?tab=colleges&college=<uuid>` renders
`CollegeEditScopeProvider` + `CollegeProfileEditorPage` inline with **Back to
colleges**, exactly as Support does; `useCollegePortal` switches its base to
`/admin/colleges/{id}/profile` from the scope. One deliberate difference:
Super Admin renders **without** `bankReadOnly`, because Super Admin owns the
bank reveal. Support still passes `bankReadOnly` and the server still rejects
Support bank writes with 403 independently.

**Add modal + institutional gate.** Draft fields only (name, category,
ownership, state/city, official/login email, representative name/designation/
email/mobile). The official email runs the shared `isEmailShape` +
`isInstitutionalEmail` gate (free providers blocked pre-send; representative
email stays free-mail friendly), mirroring the Go `collegeemail.IsFreeMail` wall
and the PartnerRegistrationForm policy (§6.1bi). Login email defaults to the
official email for v1 — one inbox, one code path; a separate `login_email` is a
named v2 if a different portal contact is ever needed.

**Login shortcut — no code change.** A created login works at `/login →
Continue as partner → College Partner → OTP`; the Go mint resolves by email and
ignores `password_hash`, so the generated password is a fallback. Grandfathering
and `INSTITUTIONAL_EMAIL_REQUIRED` are unchanged (§6.1bi); no password login was
added to `/login`, and the staff-only `/superadmin` `/supportadmin` portals are
untouched.

**Preserved.** Payloads, validation, consent, session gates, permissions and
redirects are unchanged. No server code, route, table, RLS, migration, env file
or dependency was added. The shared `CollegesTable` and Support console are
untouched; the ~150-line duplication is intentional pending a phase-2 extract to
`features/shared` once both callers stabilize.

**Verification.** `npx tsc --noEmit` and `next lint` on both changed files pass;
`node --test src/lib/college-email.test.ts` → 7/7 (the institutional block:
`sasc.edu.in` allowed, `gmail.com` blocked, `gmail.com.evil.com` allowed);
`go build ./...` + `go vet ./internal/admin/...` pass with no server drift. The
authenticated console was **not** clicked through in a browser here — no local
seeded admin session — so Add/Edit/login-shortcut are type-checked and
policy-verified but not visually confirmed.

### §6.1bl Super-Admin college creation — two-phase full profile (user-directed 2026-10-20; single entry 2026-10-20d)

**What it closes.** The §6.1bk Super-Admin create modal provisioned only ~10
identity fields while the edit surface exposed the full 14-section profile
(≈80 fields, media, taxonomy courses and the weekly food menu). Creating a
college and then re-opening it to fill everything was a dead end for an admin
who wanted to hand over a ready profile.

**Two phases, composition only.** New
`features/admin/college-create-wizard.tsx` renders phase 1 (identity + login:
name, short name, established year, website, category chips 1–8, ownership,
state/district/city/locality/PIN/address, official + alternate phone,
representative fields) and calls the existing `POST /admin/colleges`. On success
it stores the one-time credentials and routes to
`?tab=colleges&college=<id>&create=1`. Phase 2 reuses
`CollegeEditScopeProvider` + `CollegeProfileEditorPage` unchanged, so all 14
cards (hero/gallery, basic, categories, legal, representative, location, bank,
courses, admission, placement, startup & career, infrastructure, hostel & food,
scholarships) and their media/course/food/manual saves ride the existing
`/admin/colleges/{id}/*` endpoints. No new tables, RLS, migrations, endpoints,
tokens or env vars.

**Credentials + review.** The create-mode banner keeps the one-time credentials
reachable after the initial dialog closes, and the editor's own completion
percentage/setup checklist are the review step. The former fast **Add college**
modal was removed (2026-10-20d): **Add college** is now the single create CTA
and always runs this two-phase flow, so there is no second identity form to
drift from the editor.

**Tab ownership fix.** `useSectionParam` now takes an optional `tabId`
(default `profile`). The Admin and Support scoped editors pass `colleges`, so
clicking a card's Edit/Complete button stays inside
`/admin/dashboard?tab=colleges&college=<id>` instead of jumping to a
non-existent admin `profile` tab. The college console keeps the default.

**Media path fix.** `MediaUploadDialog` previously switched only its invalidation
key when scoped, while `apiUpload()` kept posting to `/college/media/*`; an
Admin/Support logo, cover or gallery upload therefore targeted the caller's own
college endpoint. It now derives the upload path from `useCollegeEditScope()` and
posts to `/admin/colleges/{id}/media/*`. Upload controls stay the existing
overlay buttons in the **Hero & gallery** card (hover on desktop, always visible
on touch) and the **Add photos** tile inside that card's Edit state.

**Preserved.** Payloads, `requiredSectionFields`, FEE_LIMITS, institutional-
email policy (official email institutional; representative free-mail friendly),
staff blur-shape-only emails, OTP login, permissions, audit rows, rate limits,
completion semantics, `bankReadOnly` for Support, and the Lumina console visual
system are unchanged. Login email is still the official email (single-email v1).

### §6.1bm Full-profile create UX completion — setup checklist + detail bridge (user-directed 2026-10-20b)

**What it closes.** §6.1bl created the two-phase flow, but phase 2 read as a
plain edit page: an admin could not tell, at a glance, whether the "create"
covered every field the edit surface covers, and the read-only **View details**
modal dead-ended with no way into the editor it summarized.

**Setup checklist.** The `ScopedCollegeEditor` create-mode banner now renders a
live `StudentProgress` bar plus the **Setup checklist** — all 14
`PROFILE_SECTION_IDS` cards with a Complete/Incomplete badge. Each row is a
44px button that deep-links to `?tab=colleges&college=<id>&s=<section>&edit=1`,
so the editor opens that card directly. Completeness reuses the shared
`COMPLETION_SECTION` map (now exported from `profile-editor-page.tsx`) for the
completion-labelled cards; `categories`, `bank` and `scholarships` are derived
from the portal payload (`categories.length`, `bank_details.account_name`,
`scholarships`). This is a view over the same portal data the editor header
uses — no new endpoint, no duplicated validation.

**View details → edit bridge.** `CollegeDetailModal` in `admin-area.tsx` stays a
read-only summary (status/ARV/completion, type·ownership, location,
representative, contact, legal, course count, Super-Admin bank Reveal); its new
footer **Edit full profile →** navigates to
`?tab=colleges&college=<id>` (no `create=1`), closing the modal. Inputs live in
one editor, never a second diverging form.

**Freshness after a save.** `useCollegeEditTarget` now also exposes the scoped
`collegeId`, and a shared `invalidateCollegeTarget` helper refreshes
`admin-college-profile` plus `admin-colleges` and `admin-college-detail` when an
operator is editing under `/admin/colleges/{id}`. The card list, the detail
modal and the checklist therefore clear stale completion/missing-section data
after every save — including media, category, course and food-menu writes.

**Phase 1 helper copy.** The wizard stays lean by design (identity + login only);
its header names the fields that arrive in phase 2 (description, students count,
social links) and that logo, cover and gallery upload in **Hero & gallery** once
the draft exists. The only header CTA is **Add college** (user-directed
2026-10-20d); the former **Add full profile →** button and the fast identity
modal are gone.

**One page, two stages.** Creating from phase 1 now uses `router.replace` (not
`push`) to reach `?tab=colleges&college=<id>&create=1&s=hero&edit=1`, so the
browser Back button returns to the college list rather than the identity stage.
The create-mode banner gains **Done — back to colleges**, which clears
`college`, `create`, `s` and `edit` and returns to the list. Its subtitle no
longer claims the card saves publish the college: a draft becomes public only
after the profile is complete and the college is approved.

**Landing on the gallery.** `startFullProfile` routes phase 2 to
`?tab=colleges&college=<id>&create=1&s=hero&edit=1`, so the Hero & gallery card
opens in edit mode right after the credentials dialog. Gallery uploads need the
college_id, so they stay in phase 2 by necessity; opening the card makes them
the first available controls instead of hiding them behind a collapsed card.

**Preserved.** No server code, route, table, RLS, migration, endpoint, env var or
dependency changed; validation (`requiredSectionFields`, FEE_LIMITS), audit rows,
auth gates, rate limits, institutional-email policy, `bankReadOnly`, the
one-save-per-card mechanism and the Lumina console language are untouched.

### §6.1bn One-page college create — all sections, one Create (user-directed 2026-10-20e)

**What it closes.** §6.1bl/§6.1bm still made the admin create a draft, then walk
14 cards one at a time. That is the same profile entered twice in spirit: the
identity stage could accept a college whose profile was never filled, and the
operator had to re-open every card after the one-time credentials appeared.

**One page.** `features/admin/college-create-full-form.tsx` replaces both
`college-create-wizard.tsx` and the create-mode `ScopedCollegeEditor`. It renders
all 14 sections (basic, categories, legal, representative, location, bank,
courses, admission, placement, startup & career, infrastructure, hostel & food,
scholarships, hero & gallery) on one canvas with a section-level missing count,
jump chips, inline required/format errors and one **Create college** button that
is disabled until `validateFullForm()` passes. Courses and media are optional;
a zero-course college shows a warning instead of blocking.

**One submit, existing writes.** `use-create-college-full.ts` keeps the
college_id dependency inside the mutation: `POST /admin/colleges` provisions the
account and login, then the same values are flushed through the shipped
admin-scoped writes (profile, categories, every section, courses, food-menu days
and media). Each write is still server-validated with audit/RLS/rate limits; no
endpoint, table, migration or token was added. A flush failure keeps the draft
for a one-click retry (see below), and the error is tagged with the section the
form should open. On success the existing one-time credentials dialog is shown
and the list is refreshed.

**Validation parity.** `college-create-full-validation.ts` mirrors the server's
`REQUIRED_FIELDS`/`FEE_LIMITS`, the 064 schema-required section keys (fees min 1,
placement percentage, campus area, etc.), the institutional-email policy, PIN/
IFSC/account/URL/date bounds and the media extension/size caps. Server errors
still win: the section writer's `missing required field: <section>.<key>` is
parsed back onto the matching card, and a login-email collision maps to
**Basic information → Official / login email**.

**Preserved.** Every `/admin/colleges/{id}/*` payload and validator, the
official-email login + emailed-OTP path, staff blur-shape-only emails,
`bankReadOnly` for Support, one-save-per-card semantics on the edit surface,
credentials reset/delete, completion/public-visibility rules and the Lumina
console language. The old two-phase wizard file is deleted. No migration, env
file or dependency changed.

**Retry, not rollback.** A failed flush keeps the draft and remembers which
steps already succeeded; pressing Create again finishes the same college
instead of provisioning a second login, and changing the official email is
refused until the draft is cancelled. This is deliberate: `DELETE` is a soft
delete that keeps the `platform.users` login row, whose email has an
unconditional uniqueness constraint, so auto-rolling back would permanently burn
the official email the admin just entered. Cancel (not Back) is the explicit
discard action and calls the existing typed-reason delete. Sections, food-menu
days and logo/cover are upserts and re-run on retry so late edits are saved;
course rows and gallery photos are appends and are keyed/skipped once written.

### §6.1bo Landing hero stats card — one continuous card, four real counts (2026-10-23c)
The 2026-10-23 six-tile band and its 2026-10-23b blue treatment are superseded
(user-directed 2026-10-23c): the landing hero now owns **one continuous stats
card** rendered inside the hero section itself, below the H1/search/chips and
hero-image columns (`components/landing/hero-stat-band.tsx`). It is no longer a
separate full-width band between the hero and `LuminaPageShell`.

Every displayed value is a real aggregate from the existing public
`GET /colleges/stats` (`platform.fn_public_platform_stats()`, migration 028):

| Cell | Value | Source |
|---|---|---|
| Colleges & Institutions | `verified_colleges` | `GET /colleges/stats` |
| Courses | `courses` (non-archived courses of verified colleges) | same |
| Students Supported | `students` (non-suspended student accounts) | same |
| Applications Tracked | `applications` (total tracked applications) | same |

The card is one `ed-card` surface (`bg-ed-paper` / `border-ed-line`) whose inner
grid uses `gap-px bg-ed-line`, so the hairline dividers are the card's own
platform line colour — there are no per-tile borders, gaps or second card
surface. Cells are 2-up below `md` (a 2×2 block) and 4-up at `md+`, with compact
`text-[10px]`/`sm:text-[11px]` labels and a 40/44px `bg-ed-sky text-ed-blue`
icon box so long labels stay readable down to 320px. Values are
`font-display text-ed-blue`, labels `text-ed-body`; only `ed.*` tokens are used.

`usePlatformStats(initialStats, 5min)` reuses the page's ISR seed, so a view adds
no upstream read; without a seed the card lays out four `StudentSkeleton` cells
shaped like the real ones, and a failed read renders `—` in each value instead of
a fabricated count. The three former fixed trust claims are gone because the
request was for exact current numbers only. No server, route, migration, env or
dependency changed, and no new mock was added.


### §6.1bp Audit Docs tab — removed (audit logs + audit docs taken out of the console UI)

The Super-Admin console briefly exposed the internal audit artefacts as a
read-only `audit-docs` tab and an `auditlogs` tab. Both have since been removed
from the user-facing web UI (user-directed: audit logs and audit docs are
internal engineering material and must not be shown to users/customers):

- **Removed tabs** `auditlogs` and `audit-docs` are gone from
  `AdminArea.TABS` (`admin-area.tsx`), from the `Safety` sidebar group
  (`ADMIN_SHELL.nav`, `nav-config.ts`) and from their `?tab=` deep links.
  `client-web-architecture.md` kept the tabs out of the console entirely.
- **Removed files** `features/admin/audit-log-panel.tsx`,
  `features/admin/audit-docs-panel.tsx` and `features/admin/audit-detail-dialog.tsx`
  were deleted; the unused `useAdminAuditLog` hook plus `AuditRow`/`AuditFilter`
  types and `auditQuery` helper were removed from `features/admin/hooks.ts`, and
  the `admin.auditlogs`, `admin.auditlogs.retention` and `admin.audit-docs`
  help entries were removed from `help-content.ts`.
- **No static mirrors.** `client/web/public/docs/audit/*.md` were removed
  earlier, so the deployed web app serves no audit document at all. The
  superseded `docs/audit/` reports were removed on 2026-12-25; open code-vs-spec
  defects now live only in each flow spec's `## Mismatches and open gaps`
  section and decisions live in `docs/decisions/`.
- **API untouched.** The server-side `/admin/audit-log` endpoint, the audit log
  table and its retention job are unchanged — only the console UI was removed.
  Nothing here reads or writes platform data; no server route, migration, env
  var, dependency or API contract changed.

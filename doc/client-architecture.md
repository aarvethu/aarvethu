# Client Architecture

## §1 Scope
This document describes the Next.js (App Router) client for AARVETHU. It is the
reference for how the client is organized (tree, §2/§6), how role shells and
route/role dispatch work (§6.1a), and the trust/fidelity rules that govern it
(§3, §6.3). Every file traces to a requirement here or in `ARCHITECTURE.md` /
`db-schema.md` (AGENTS.md §3.6).

## §2 File tree (current, role-aligned)

```
client/src/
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
│   ├── top-bar.tsx               # Public + logged-out-console strap TopBar
│   ├── mobile-nav.tsx            # Public-route hamburger drawer
│   ├── notification-bell.tsx     # Bell pill/dropdown — shell + TopBar (accent)
│   ├── need-login.tsx            # RoleGate + login-capture/denial card
│   ├── site-footer.tsx           # Public-route footer
│   ├── auth-modals.tsx           # RegisterModal only (registration on /login)
│   ├── payment-modal.tsx         # Razorpay sandbox payment flow
│   ├── college-card.tsx          # Reused in search/landing/saved
│   ├── application-card.tsx      # Student application + doc view
│   ├── filter-sheet.tsx          # Mobile search filter drawer
│   └── ui/                       # Shared primitives (§3.3) — domain-agnostic
│       ├── index.tsx             # Card, Btn, Pill, TInput, Modal, StatCard…
│       └── icons.tsx             # All SVGs (§3.4)
├── features/                     # Role-aligned feature modules
│   ├── catalog/                  # ← public catalog domain (student-facing)
│   │   └── hooks.ts              # usePostReview, useCollegeCutoffs
│   ├── college/                  # ← college partner portal (moved out of catalog)
│   │   ├── college-area.tsx      # Thin orchestrator: status banner + tab switch
│   │   ├── hooks.ts              # Portal hooks + college-side admissions re-exports
│   │   └── tabs/                 # 16 modules: overview, profile, courses, …
│   ├── admin/                    # ← Super Admin console
│   │   ├── admin-area.tsx        # 10 tabs + global search + modals
│   │   └── hooks.ts              # /admin/* endpoints
│   ├── support/                  # ← Support / Admin console
│   │   ├── support-area.tsx      # 3 tabs: questions/reviews/documents
│   │   └── hooks.ts              # /support/tickets, /support/documents
│   ├── shared/                   # Shared across role consoles (§6.3a)
│   │   └── shared-panels.tsx     # TicketsPanel, ReviewModerationPanel, DocumentsList
│   ├── student/                  # ← student domain hooks
│   │   └── hooks.ts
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
│   ├── auth-context.tsx          # /auth/me session provider
│   ├── api-client.ts             # Fetch wrapper: base URL, auth header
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
- **`/login` page**: email + password + "Keep me signed in for 30 days"
  (remember-me) → real `POST /auth/login`; success → `consumePendingRedirect(roleHome)`;
  already-authed visitors bounce to their role home; suspended accounts show the
  403 inline; `RegisterModal` is mounted locally via "Register new applicant
  profile →".
- **Remember-me is real**: `LoginRequest.rememberMe` sets the refresh/session TTL —
  24h when unchecked, the full configured refresh TTL (default 720h / 30 days)
  when checked. The server keeps the refresh cookie `MaxAge` and the session row's
  `expires_at` on the same TTL (`server-architecture.md` §5.1).
- **Omitted (user choice)**: Google/DigiLocker/OTP/Forgot-password/app-ID login,
  and the demo-credential chips. Seeded demo accounts still authenticate normally.
- The `/login` right panel is static brand copy (same non-functional precedent as
  the landing marketing copy — no data, no state).

### §6.1a Role shells (user-directed deviation)
All four roles render through ONE themable shell, `components/role-shell.tsx`
(generalized from the original student shell — same geometry/logic, parameterized
colors + nav). Config lives in `components/nav-config.ts`; themes in
`SHELL_THEMES` (`lib/tokens.ts`).

- **One `<aside>`** serves both the ≥md sidebar AND the <md overlay drawer
  (pure-CSS transform slide, sticky Menu hamburger, backdrop/X/Escape close).
  Collapse (224px↔72px) applies on desktop only and persists per-role in
  `localStorage['sidebar-collapsed:<role>']`.
- **Continuous backdrop**: the shell paints `SHELL_THEMES[theme].backdrop`
  inline; the sidebar is transparent so the gradient shows through with zero seam.
- **Themes**: `blue` (student) #F3F8FF→#E9F2FF · `orange` (college) #FFF7ED→#FFEDD5
  · `purple` (admin + support) #F5F3FF→#EDE9FE. Active labels use contrast-safe
  `activeText`; active pills use 14% `soft` bg + 28%-style `border`.
- **navMode**: `route` (student: active by pathname, pushes routes) vs `tab`
  (consoles: active by `?tab=` search param, pushes `?tab=<id>` with scroll:false —
  deep-linkable). `lib/use-tab-param.ts` reads/pushes the same param.
- **Dispatch** (`app-shell.tsx`): if the logged-in user's role matches a console
  prefix (`/college`, `/admin`, `/support`) or the student area, render that role's
  shell; the area renders inside. Logged-out / wrong-role console visitors keep the
  TopBar strap so RoleGate's login-capture + denial flow still works. Public routes
  keep the glass TopBar + SiteFooter; `/login` stays bare.
- **Bell**: `notification-bell.tsx` accepts an `accent` prop (theme primary) so the
  floating pill matches each role; defaults to `T.trust` in the TopBar.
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
with **dark elements** (ink/body text + icons). Other public routes keep the existing
`glass` variant (sticky, translucent trust-blue). This is a further user-directed
deviation from the reference's flat navy strap (`reference/aarvethu-app-v8.html`
lines 683–690).

### §6.3a Shared panels live once
`features/shared/shared-panels.tsx` holds `TicketsPanel`, `ReviewModerationPanel`,
`DocumentsList` — imported by BOTH `features/admin` and `features/support`
(§6.3a mandate: single source, no duplication). It lives under `features/shared/`,
not inside a role folder, because two roles consume it.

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

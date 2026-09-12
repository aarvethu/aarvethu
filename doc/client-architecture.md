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
│   ├── student/                  # ← student domain hooks + console pages
│   │   ├── hooks.ts
│   │   ├── dashboard.tsx         # Student dashboard (§6.1e)
│   │   ├── search.tsx            # Search page body (§6.1f)
│   │   ├── compare.tsx           # Compare page body (§6.1g)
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

### §6.1c Landing home ditto redesign #2 (user-directed deviation, 2026-09-11)
A second DITTO redesign of the home page (`app/page.tsx`), superseding the §6.1b
hero. The §6.1b hero copy is replaced; the §6.1b stats band and the fixed floating
pill header are retired. **The header is now a SOLID WHITE sticky bar** (`top-bar.tsx`
`pill` variant) and the hero renders *below* it (no fixed-overlay clearance). This
page is the only consumer of the `pill` variant; other public routes keep `glass`.

**Image storage (user-directed):** the hero and promo use static files in the
canonical Next.js public dir, `client/public/images/` (created — zero static assets
existed before):
- `hero-campus.webp` — landscape ≥1920×900, campus on the right, ≤400KB
- `future-starts.webp` — portrait/square ~800×800, grad-cap-on-books, ≤200KB

R2 is NOT used for these — R2 is strictly the *user-documents* pipeline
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
| White search pill | input + location (invisible native `<select>`, states from real colleges) + orange `Search →` | real `/search?query=/?state=` |
| Trending chips ×6 | static labels → `/search?query=<chip>` (honest zero-results possible) | real links |
| Stat row ×4 | icons + **real** counts | `usePlatformStats()` (`/colleges/stats`, migration 028) |
| "Trusted by N students" | CSS-initials avatars (no fake photos) + **real** students count | `usePlatformStats()` |
| Quick actions ×6 | Find→`/search` · Compare→`/compare` · Courses→`/search` · Fees→`/search?sort=fees_low` · Trends→`/cutoff-predictor` · Verify→`/about` | real routes |
| Popular Colleges | 4 rich cards `useColleges({limit:4, sort:'rating'})` (ditto redesign): title **"Popular Colleges"** `text-2xl font-bold` + muted subtitle + blue **"View all colleges →"** → `/search`; floating white circular arrows anchored to the `max-w-6xl` rail (near the carousel, not the screen edge); card = `h-40` photo + white **badge pill overlaid top-left ON the photo** (colored icon + label), bold name, blue-pin location, ownership pill (lavender/blue) + **real NAAC pill**, two-column **stat grid** (Courses + Reviews, icon in soft tint square, bold value over muted label), **orange** outline `View Details →` → `/colleges/:id` | real `GET /api/colleges` |
| Card photo slot | **representative stock Unsplash campus photos** via `next/image` (`fill`, deterministic by college id hash — same college → same photo). **Not the real campus** — a user-directed visual placeholder; no `image` column exists, so real photos need a future `image_url` column + onboarding upload (flagged follow-up). Requires `images.unsplash.com` in `next.config.js` `images.remotePatterns` | honest stock placeholder |
| Explore by Category | title **"Explore by Category"** + blue **"View all categories →"** → `/search`; **floating white circular arrows** anchored to the `max-w-6xl` rail (image ditto, same as Popular Colleges); tiles `useCollegeCategories()` (**only categories present in verified data, exact real counts — no `+`, no fabricated figures**) → `/search?institutionType=…`; per-category **react-icons** FA5 glyph in a soft-tint square + accent color + short display name (trailing `College` stripped) via `lib/category-icons.tsx` (`categoryVisual`/`categoryDisplayName`). **Documented deviation:** the image's static emoji glyphs and fabricated 600+/800+/200+ counts are replaced with real react-icons and exact real counts (`lib/category-icons.tsx`) | real `GET /api/colleges/categories` |
| Why Choose AARVETHU? | 4 static feature columns + `Learn more → /about`; right promo card `future-starts.webp` + navy `Get Started → /login` | static copy + asset |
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

**New shared foundations (Phase 0):**
- `components/page-hero.tsx` — `PageHero` (eyebrow + title + subtitle + optional
  slot) on the shared `HERO_BG` royal-blue gradient band (same as the home pill
  band + landing hero) so the header blends seamlessly — replaces each page's
  hand-rolled flat header and About's brittle `pt-[152px] -mt-[88px]` hack. Also
  exports `PageHeroStat` for a real platform-stat row. Public pages use the glass
  **sticky** TopBar, so the hero is a normal section (no negative-margin needed).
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

**Hero asset (user-directed):** `client/public/images/dashboard-hero.webp` — a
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
| Institution type | `OWNERSHIP_TYPES` labels (Government / Private / Deemed University / Autonomous), single-select radio-like → `ownership` filter; labels normalized to DB values (`Deemed University`→`Deemed`, `Autonomous`→`Autonomous College`, mirroring server `normalizeOwnership`) | counts from `GET /colleges/facets` (migration 030) |
| Course level | UG / PG / Diploma / PhD, single-select → **new `courseLevel` filter** | counts from `GET /colleges/facets` |
| Popular streams | institution-type buckets with `categoryVisual`/`categoryDisplayName` icons + counts, active = soft blue pill, "Show more" expands past 4 (auto-expands if a deep-linked type is hidden) → `institutionType` filter | `useCollegeCategories()` — already real (§6.1c) |
| Fee range (per year) | `DualRange` ₹0 ↔ ₹10,00,000+ → **new `minFee`** + existing `maxFee` | `min_tuition` denormalized column |
| "4,283 colleges found" | bold `results.length.toLocaleString('en-IN')` + muted "colleges found" | real result count |
| Sort by Relevance | `TSelect`, same 6 backend `sort` options | existing |
| Grid / List toggle | segmented control; Grid = `CollegePhotoCard` grid, List = `CollegeCardRow` single column | same results |
| College cards | **UNCHANGED** (`CollegePhotoCard` / `CollegeCardRow` verbatim) | existing |

**New client files:** `features/student/search.tsx` (page), `features/student/search-filters.tsx`
(desktop sidebar, role-local per §6), `hooks/use-search-facets.ts` (→ `GET /colleges/facets`),
`components/ui/dual-range.tsx` (accessible dual-range slider — lives in `components/ui/` because
both the sidebar and `FilterSheet` need it, and `components/` must never import from `features/`
per §6.4). `components/filter-sheet.tsx` gains **additive** `minFee`/`courseLevel` props so mobile
reaches feature parity; the pinned `.aur-input` e2e surface is untouched. The old flat
"Refine results" card and desktop checkbox row are retired; Hostel / Admission-open / Seats
remain reachable on desktop via active chips and on mobile via the sheet (deviation D4), and the
"Back to dashboard" link is removed (the RoleShell sidebar already provides Dashboard) (D5).

**Server addition (read-only, single mutation path preserved §3.5):** `SearchFilters` gains
`MinFee` + `CourseLevel` (the `CourseLevel` WHERE uses the same `EXISTS` + CASE classification
as the facets aggregate, so filter and counts can never disagree); `GET /colleges/facets` returns
real ownership + course-level counts over **verified colleges only** via migration 030's
SECURITY DEFINER aggregate `platform.fn_public_search_facets(p_group)`. All counts are real —
no fabricated figures (AGENTS.md §3.4). Nothing in the server mutation paths changes.

**Verified by e2e (`student-search.spec.ts`, 5 tests, plus all 13 pre-existing specs green):**
hero + five sidebar groups render, institution-type single-select drives results, course-level
facet counts render and honest zero-count filters empty results, Grid/List toggle switches,
hero pill search navigates. Two adjustments made during verification:
- the results-header sort select is `hidden sm:flex` — on mobile, sort stays in the FilterSheet
  (keeps the pinned `mobile-nav.spec.ts` `.aur-input` FilterSheet assertions green, unmodified);
- sidebar rows wrap a full-size visually-hidden checkbox over the row (not `sr-only`) so the
  custom checkbox is genuinely clickable/keyboard-focusable.

### §6.1g Compare page image-fidelity redesign (user-directed deviation, 2026-09-12)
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
| Section nav | Personal / Academic / Preferences / Documents / Account Settings; active = soft trust pill + trust text (matches RoleShell) | `useTabParam` |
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
4. **Academic / Preferences / Documents tabs** keep their existing field logic verbatim — only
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
deadline, timeline dates, document count, offer date — no invented figures**
(AGENTS.md §3.4). All prior behavior (withdraw, receipts + admission letter,
cancel-admission window, documents panel, chat, PaymentModal, offer-review modal)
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
| Deadline mini-card | trust-tinted `Calendar` card: formatted deadline + "N days left" / "Deadline passed" | `course.app_deadline` → fallback `college.admission.deadline`; `daysUntil()` |
| "Offer issued on {date}" | growth-tinted card replacing the deadline card for offer/fee_pending apps | `useTimeline` entry `status='offer'` |
| Congratulations chip | green-soft `PartyPopper` chip — **only when `status==='offer'`** | real status |
| 5-stage stepper | 5 nodes (done = green fill + check, current = trust ring / amber ring for `correction_required`, pending = grey) + per-node label/date | `stageState(app.status, timelineDates)` from `useTimeline` |
| Footer chips | `File` "Documents / {n} uploaded ›" (toggles docs panel), `Mail` "Contact College ›" (toggles chat) | real `useDocuments` count |
| Status CTA | "Review & Accept Offer" / "Pay admission fee" → offer modal → `PaymentModal` (verbatim) | existing `useAcceptOffer` / `usePay` |
| View Details | expandable panel: full real timeline (status + note + date), payments, refund pills | `useTimeline`, `usePayments`, `useRefunds` |
| Kebab "…" | withdraw & refund / view+download receipts / view+download admission letter / request cancellation (verbatim) | existing handlers |

**Stepper derivation (display-only, no data change):** the 8 real statuses map to 5
display stages — `submitted`→1; `under_review`/`document_verification`/`correction_required`→2
("Documents Under Review"); `shortlisted`→3 ("Interview / Counselling"); `offer`/`fee_pending`→4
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
render (stepper dimmed via `stageState` terminal handling; receipts/docs remain reachable).
Tab counts are always real.

**New client files:** `features/student/applications.tsx` (tracker body, role-local per §6),
`features/student/application-card.tsx` (redesigned card). `app/applications/page.tsx` is now a
thin orchestrator (`RoleGate role="student"` + `<ApplicationsTracker />`). `components/application-card.tsx`
is **retired** (its only consumer was the old page; all logic ported — §3.6). Additive icons
(`ChevronRight`, `MoreHorizontal`, `PartyPopper`) added to `components/ui/icons.tsx` (§6.1i group);
pure helpers added to `lib/admissions-constants.ts`. No server, API, DB, or token changes.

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

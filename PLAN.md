# AARVETHU — Restore public site from HEAD into the Next 16 portal app

## Goal and users
Restore the public/editorial side of `client/web` (landing, colleges, search, guides,
legal, partner, auth pages and `/api/auth/*` route handlers) from `HEAD` into the current
Next 16 / React 19 / Tailwind 4 app, while the new portal screens (`/student/*`, `/guide/*`,
`/support/*`, `/admin/*`, `/apply/*`, `/college/*`) and their decoupled local store stay
unchanged. Working means: a visitor can browse `/`, `/colleges`, `/colleges/[id]`, `/guides`,
`/partner`, legal pages and `/login`; signing in as a student lands on `/student/home` with
the new portal UI and no old shell.

## Scope
In scope (user-approved):
- Foundation restored from `HEAD:client/web`: `lib/*`, `hooks/*`, `components/{ui,editorial,college-profile}/*`,
  old shared components, public-side `features/{catalog,student,partners,...}`, assets, old
  `tailwind.config.ts` + `globals.css` merged through the Tailwind v4 `@config` bridge.
- `src/app/(site)` route group with its own layout (old providers + `AppShell`); root layout
  stays the portal layout. Delete `app/[...rest]` catch-all; restore `not-found.tsx`.
- Restored routes: `/`, about, careers, colleges, colleges/[id], compare, contact,
  cutoff-predictor, faqs, fees, government-connect, guide-agreement, guidelines, guides,
  how-it-works, login, register, verify, verify-mobile, nila, privacy, refund-policy,
  support-sla, terms, academic-grievance, partner/*, plus old `api/auth/*` and `api/diag/*`.
  `/search` redirects to `/colleges`; `/colleges` renders the college search screen.
- Public header: guest → Sign in / Register free; signed-in student → My dashboard
  (`/student/home`); other roles → their new home.
- Redirects for old URLs (`/dashboard`, `/applications`, `/profile`, `/saved-colleges`,
  `/passport`, `/student-id`, `/membership`, `/learning`, `/apply`, old portal dashboards).
- Login binds to the new portals via `roleHome`; demo sign-in shown only when
  `NEXT_PUBLIC_DATA_SOURCE=local` (default).

Out of scope (user-approved):
- No mock fixtures or local fallback for restored public pages — they call the Go APIs even at
  build time (user answer 2). The decoupled local mock store remains for the new portals only.
- Go API changes, College portal (stays Coming soon), old student/portal pages,
  `client/updatedwebui`, portal store persistence (in-memory, user answer 4).

## Architecture
- Stack: Next 16 App Router, React 19, Tailwind 4 (`@tailwindcss/postcss`), TypeScript.
- Layout separation: root `src/app/layout.tsx` = fonts + portal `Providers` (ProtoBar hidden
  on site routes); `src/app/(site)/layout.tsx` = old providers (`QueryProvider`, `AuthProvider`,
  `RealtimeBridge`, `IncidentBridge`, `ToastProvider`) + `AppShell`.
- Styling: `src/styles.css` keeps the portal theme tokens; `@config "../tailwind.config.ts"`
  loads the old palette; old globals appended scoped so portals keep their look.
- Data: restored hooks call the Go API through `lib/api-client.ts` (`http`). No mock fixtures.
- Auth: old login page + `/api/auth/*` handlers restored; `roleHome` maps roles to new portals.
  In local mode a clearly labelled demo sign-in writes a client-side demo session.
- Assets: old `src/assets/*` and existing `public/images/*` from HEAD.

## Risks and assumptions
- Build-time Go API reads (`public-catalog.ts`) may return null when the Go server is down;
  pages must render their empty state, never a mock (user answer 2).
- `NEXT_PUBLIC_DATA_SOURCE` is unset → defaults to `local` (existing `services/config.ts`).
- Old Tailwind 3 classes rely on the `@config` bridge; verify build output.
- Assumed: restored home (`/`) replaces the current `app/page.tsx` (user answer 1).

## Phase 1: Foundation + site shell + restored home
Goal: restored shared foundation compiles and `/` renders the old editorial landing.
- [x] Restore needed HEAD files (`lib`, `hooks`, `components`, `features`, `assets`, API routes, public pages) without touching new portals.
- [x] Merge Tailwind config + old globals into `styles.css`; add deps and tsconfig `@shared/*`.
- [x] Create `(site)` layout with old providers + `AppShell`; portal `(portals)` layout owns ProtoBar; delete catch-all; restore `not-found`.
- [x] Restore home `/` and redirect config (`/search` → `/colleges`, old portal URLs).
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build` pass.
Acceptance: `/` shows the restored landing; portals still render.

## Phase 2: Public, legal, partner and auth pages
Goal: every approved public route renders from the restored source.
- [x] Restore page routes + `api/auth/*`, `api/diag/*`; `/colleges` = search, `/search` redirects.
- [x] Public header shows My dashboard / My workspace when signed in.
Acceptance: each listed route loads without error at desktop and phone widths.

## Phase 3: Login ↔ portal binding
Goal: signing in from `/login` lands on the new portal.
- [x] `lib/roles.ts` maps roles to new portal homes; demo sign-in in local mode.
- [x] Old-URL redirects verified (`/dashboard` → `/student/home`, etc.).
Acceptance: `/login` demo student → `/student/home` with new UI, no old shell.

## Phase 4: Verification
Goal: prove the restored site and portals work.
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test` pass (make verify result recorded in the summary).
- [x] Browser check at 1280 px and 390 px: `/`, `/colleges`, `/colleges/1`, `/login`, `/guides`, `/partner`, `/about`; no horizontal overflow; portals unchanged.
Acceptance: checks pass and screenshots show no overflow/clipping.

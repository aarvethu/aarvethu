# Aarvethu: Migration Plan from TanStack Start (Vite) to the Next.js App Router (v2)

**Read this whole file before any change.** It is the only plan for this migration. Follow the phases in order and keep the progress tracker (§13) up to date in the same commit as each change.

> **What changed in v2**
> - **Scope is limited to four portals:** Student, Student Guide, Support Admin and Super Admin (§1). Public pages aren't migrated.
> - The **College Partner portal ships as a Coming soon screen** in Next.js (§4.2).
> - Nine technical fixes from review are applied. Each is marked **[v2 fix]** where it appears: Rules of Hooks in the nav adapter, URL sync without RSC round-trips, a zero-context `global-error`, Suspense around `useSearchParams`, head and metadata duplication, runtime choice, the Query–Zustand bridge, test seeding and clock order, and realistic verification thresholds.

---

## 0. Mission and definition of done

**Mission.** Move the **Student, Student Guide, Support Admin and Super Admin portals** of the Aarvethu prototype from the current Vite codebase to a Next.js App Router codebase, with no visual change. Along the way, move all hard-coded data those portals use into a separate data layer, so the screens can switch from the in-browser prototype store to the real REST API by changing one setting.

**Done means all of these are true:**

1. Every in-scope route (§4.1) renders in Next.js, and its Playwright screenshots match the Vite baseline within the threshold in §10, in both datasets and every scenario listed.
2. `/college/*` renders the College Partner Coming soon screen, and every out-of-scope URL renders the Coming soon screen for the rest of the site (§4.2). No link inside the four portals leads to a 404 or a blank page.
3. `npx tsc --noEmit` passes, `next build` (Turbopack) passes with zero errors, ESLint is clean apart from the one documented exception (§6.3), and `get_compilation_issues` through `/_next/mcp` reports no issues for any in-scope route.
4. The domain rule tests (`rules.test.ts`, 18 tests) pass unchanged.
5. No in-scope screen imports `useDb`, `useStore`, `seed` or any fixture directly. They read and write through `src/services` hooks only (§8).
6. Setting `NEXT_PUBLIC_DATA_SOURCE=local` gives today's prototype behaviour. Setting it to `http` routes every in-scope read and write through `src/services/http/*` against the REST contract in §8.6.
7. Nothing from TanStack Router, TanStack Start, Vite, Nitro or Lovable's error reporter remains in `package.json` or `src/`.

---

## 1. Scope

| In scope (migrate, pixel-identical) | Coming soon in Next.js | Out of scope (not migrated) |
|---|---|---|
| **Student** portal, `/student/[section]` (17 sections) | **College Partner** portal, `/college/[section]` | Home `/`, college search and profile, compare, cutoff, guides directory, saved, verify, site pages `/pages/*`, partner application, activation and status `/partner/*`, `/login`, `/register`, the Career and Learning partner hub `/hub/*`, `/prototype-map` |
| **Student apply wizard**, `/apply/[slug]`. It's a Student flow in the inventory (`apply/step-through-wizard`, `apply/submit-application`) and is reached from the Student portal ("Continue draft"). *Drop this row if you want the portal only; see §14.* | | |
| **Student Guide** portal, `/guide/[section]` | | |
| **Support Admin** portal, `/support/[section]` | | |
| **Super Admin** portal, `/admin/[section]` (34 sections) | | |
| Shared shell: `ProtoBar`, `Shell`, `RoleGate`, the Cmd+K palette, `kit/*`, `components/ui/*`, the checkout window, toasts | | |

**Inside the Student portal**, the Career Hub, Learning Hub and Student Benefits sections stay in scope. They sit behind the `career_hub`, `learning_hub` and `student_benefits` module flags and keep their gated and enabled states. The partner-side `/hub/*` workspace is out of scope.

**Shared code the in-scope screens pull from `src/screens/public.tsx`** (for example `PublicShell`, `Wrap`, `AskGuide`, `coverOf`, `PHOTO`, which the apply wizard uses) is migrated **as components only**. The public routes that use them aren't.

---

## 2. Ground truth about this repository (verified, not assumed)

| Item | Current reality | Migration consequence |
|---|---|---|
| Framework | **TanStack Start** on Vite 8 (`@tanstack/react-start`, `@tanstack/react-router`, `nitro`, `@lovable.dev/vite-tanstack-config`). There is **no `index.html` and no `main.tsx`**. | The guide's Steps 4–5 assume a plain Vite SPA. Here `src/routes/__root.tsx` (its `shellComponent` and `head()`) plays the role of `index.html`, and `src/router.tsx`, `src/start.ts` and `src/server.ts` play the role of `main.tsx`. |
| Portal route files | `student.$section.tsx`, `guide.$section.tsx`, `support.$section.tsx`, `admin.$section.tsx`, `apply.$slug.tsx`. Each defines `SECTIONS: Record<string, ComponentType>`, builds `NavGroup[]` with live counts, and renders `<Shell need={[role]} …>`. An unknown section renders a "This page doesn't exist" `Empty` inside the shell. | Map them to `src/app/<portal>/[section]/page.tsx` (§4.1) and keep the unknown-section fallback exactly. |
| Role gate | `Shell` renders `RoleGate` when `session.role` isn't in `need`. `RoleGate` offers **"Go to sign-in"** (→ `/login?role=…`) and **"Continue as demo {role}"** (`setRole`). The `ProtoBar` role select navigates to `HOME[role]`: `/student/home`, `/guide/home`, `/college/overview`, `/support/inbox`, `/admin/overview`, `/hub/overview`, and `/` for guest. | Reviewers enter through "Continue as demo" or the ProtoBar. `/login`, `/college/*`, `/hub/*` and `/` must resolve to the Coming soon screens (§4.2), never a 404. |
| Router coupling | `@tanstack/react-router` is imported only in `src/routes/*`, `src/kit/shell.tsx` (`useLocation`), `src/kit/table.tsx` (`useLocation`, `useRouter().history.replace`) and `src/kit/ui.tsx` (`Go`, `useGo` → `router.history.push`). The root uses `Link`, `useRouter().invalidate()`, `HeadContent` and `Scripts`. | Add a navigation adapter (§7, Phase 1) so the framework swap touches one file. |
| Styling | Tailwind **v4** through `@tailwindcss/vite`. `src/styles.css` uses `@import "tailwindcss" source(none)`, `@source "../src"`, `tw-animate-css`, `@theme inline`, CSS variables on `:root`, `@utility num` / `idcode`, and the `[data-surface="support"|"admin"]` font override. The root imports it as `styles.css?url`. | Switch to `@tailwindcss/postcss` and import the CSS directly in `layout.tsx`. Keep `styles.css` at `src/styles.css` so `@source "../src"` still resolves. |
| Fonts | Google Fonts `<link>` tags for Bricolage Grotesque, Instrument Sans and JetBrains Mono, plus 2 preconnects | Keep the exact links (§6.3). Don't adopt `next/font` during the migration: it renames font families and changes metrics. |
| State | One Zustand store (`src/proto/store.ts`), persisted to `localStorage` key **`aarvethu-prototype-v4`** with Immer. It holds the whole `DB` (≈45 collections in `src/proto/types.ts`). Writes go through `tx()`, which checks RBAC with `can()`, appends exactly one audit row, and turns refusals into coded errors (`ERR[code]`). | Keep `tx()` semantics byte for byte. They become the `local` adapter (§8). |
| Data source | `src/proto/seed.ts` generates data procedurally: `seed(Date.now(), "busy" | "day1")` with constants FIRST, LAST, CITIES, PREFIX, COURSES, CATEGORIES, OWN and PAGE_KEYS. | Extract these into `src/data/fixtures` and make the seed deterministic in tests (§8.3). |
| Hydration | `RootComponent` shows "Loading Aarvethu…" until `useEffect` sets `ready`, then runs `runClaimSweep(true)` and renders `ProtoBar` and `Outlet`. | Move this gate unchanged into `src/app/providers.tsx`. All four portals are `noindex` workspaces, so client-only rendering behind the gate costs no SEO. |
| URL reads | `window.location.search` is read inside `useState` initialisers in `guide.tsx` (lines 56 and 76), `ops/money.tsx` (line 49), `student1.tsx` (line 42) and `student2.tsx` (line 50). | **[v2 fix]** Phase 1 changes these to read search params at the top level of the component (§7, Phase 1). |
| Other browser APIs | `window.print()`, `navigator.clipboard`, `document.createElement` for CSV export, and global `keydown` listeners in `shell.tsx` (Cmd+K) and `table.tsx` (`/` and arrow keys) | These stay in client components under the ready gate. |
| Images | 4 campus photos imported as `@/assets/*.jpg.asset.json` in `screens/public.tsx`. Their `url` is a Lovable-hosted path such as `/__l5e/assets-v1/<id>/campus-hostel.jpg`. | Those URLs won't resolve outside Lovable. Download the 4 files into `public/images/campus/` and resolve them through `media.json` (§8.3). |
| Environment variables | No `import.meta.env` or `process.env` usage found | Add `NEXT_PUBLIC_DATA_SOURCE` and `NEXT_PUBLIC_API_BASE_URL` in Phase 5. |
| Tests | `vitest` with jsdom. `src/proto/rules.test.ts` holds the domain rules. `src/test/app-routing.test.tsx` imports `routeTree.gen`. | Keep the rules tests unchanged. Replace the routing test with Playwright route smoke tests. |
| Lovable-specific files | `src/lib/lovable-error-reporting.ts`, `error-capture.ts`, `error-page.ts`, and the `@lovable.dev/vite-tanstack-config` dev dependency | Replace them with `app/error.tsx`, `app/not-found.tsx` and a zero-context `app/global-error.tsx` (§6.3). |
| Where it runs | Lovable builds and previews the Vite/TanStack stack only. | Do the Next.js work in its own repository or branch, exported through GitHub. The Lovable project stays the visual reference until sign-off. |

---

## 3. Vite-to-Next.js migration rules (non-negotiable)

1. **Zero Visual Drift:** Never modify Tailwind classes, CSS variables, spacing, or DOM hierarchy during migration.
2. **Retrieval First:** Read `node_modules/next/dist/docs/` before writing Next.js App Router, Metadata, or Image code.
3. **Client Boundary Discipline:** Keep migrated page shells as Server Components; push `'use client'` down to leaf interactive components (`useState`, `useEffect`, `window`).
4. **Verification Loop:** After migrating any route, verify zero errors via `/_next/mcp` (`get_compilation_issues`) and compare Playwright screenshots against the Vite baseline.

### 3.1 What these rules mean in this codebase

- **Zero visual drift.** You may change imports, file locations, the navigation adapter and data plumbing. You may **not** change any `className`, any token in `styles.css`, any element order or nesting, any copy, or any `data-surface` attribute. A new wrapper element is DOM drift: use fragments, or a layout that returns `children` unchanged. A `<Suspense fallback={null}>` adds no DOM node and is allowed. Record every forced deviation in §13.
- **Retrieval first.** Before writing any `layout.tsx`, `page.tsx`, `generateMetadata`, `generateStaticParams`, `params`/`searchParams` handling, `error.tsx`, `global-error.tsx`, `not-found.tsx` or `next.config`, open the matching file under `node_modules/next/dist/docs/` and follow the installed version. `params` and `searchParams` are Promises; the Metadata fields, Cache Components and prerender rules change between majors. Quote the doc path you used in the commit message.
- **Client boundary.** All portal screens read the store, so they are client components. Mark the **screen entry modules** `'use client'` (`screens/student1.tsx`, `student2.tsx`, `guide.tsx`, `support.tsx`, `admin1.tsx`, `admin2.tsx`, `ops/*`, and the portal shell components). `page.tsx` stays a Server Component that awaits `params`, exports metadata and renders the client portal component. `src/domain/*` (rules, labels, types) stays framework-free.
- **Verification loop.** You may not start the next route until the current one passes all checks in §10. Paste the results into its row in §13.

### 3.2 Forbidden during migration

- Refactoring, renaming, re-styling or reformatting screen JSX. Prettier only runs on files you created.
- Switching `<img>` to `next/image`, adopting `next/font`, or swapping `Go`'s `<a>` for `next/link` (that changes prefetch and DOM attributes).
- Changing the persisted store key, the `DB` shape or the seed output (§8.3).
- Changing any domain rule: the ₹15 fee, the 60% refund, the 30-day floor, credits of 500, sponsor billing, the Day 3/6/7 clock, proof limits, invoice format, trust weights summing to 100, intended RBAC, `listing_type` behaviour, or append-only audit.
- Editing the out-of-scope links inside portal screens (for example `/colleges`, `/guides`, `/pages/refund-policy`, `/login`). They stay byte-identical, and the routes they point at render Coming soon (§4.2).
- Removing `@tanstack/react-query`. It becomes the data-fetching layer in §8.

---

## 4. Route inventory and target mapping

### 4.1 In-scope routes (pixel parity required)

| # | Vite route file | URL | Next.js target | Params and search | Metadata |
|---|---|---|---|---|---|
| 1 | `__root.tsx` | (shell) | `src/app/layout.tsx` + `src/app/providers.tsx` + `error.tsx` + `not-found.tsx` + `global-error.tsx` | — | root `head()` → `metadata` (favicon in `metadata.icons`, §6.3) |
| 2 | `student.$section.tsx` | `/student/:section` | `src/app/student/[section]/page.tsx` | `section` ∈ 17 keys; `?id=`, `?app=` | title "My dashboard — Aarvethu", `robots: noindex` |
| 3 | `apply.$slug.tsx` | `/apply/:slug` | `src/app/apply/[slug]/page.tsx` | `slug`; `?course=` | from route `head()`, `robots: noindex` |
| 4 | `guide.$section.tsx` | `/guide/:section` | `src/app/guide/[section]/page.tsx` | `section`; `?tab=`, `?id=` | from route `head()`, `robots: noindex` |
| 5 | `support.$section.tsx` | `/support/:section` | `src/app/support/[section]/page.tsx` | `section`; queue filters | from route `head()`, `robots: noindex` |
| 6 | `admin.$section.tsx` | `/admin/:section` | `src/app/admin/[section]/page.tsx` | `section` ∈ 34 keys; `?tab=` | "Super Admin — Aarvethu", `robots: noindex` |

**Rules for the mapping:**

- Copy each `head()` into `metadata` or `generateMetadata` field for field.
- **Unknown sections** must render the existing in-shell "This page doesn't exist" fallback, **not** a Next 404. So don't set `dynamicParams = false`, and don't call `notFound()` for unknown sections.
- **[v2 fix]** `generateStaticParams` is optional. If Cache Components is enabled, it must return **at least one concrete param**, never `[]`: return the real `SECTIONS` keys (or seeded college slugs for `/apply`).
- Bare `/student`, `/guide`, `/support` and `/admin` must behave exactly as Vite does. Record that behaviour in the Phase 0 baseline and reproduce it.
- Workspace layouts (`app/admin/layout.tsx` and similar) may only set metadata. They return `children` with no markup.

### 4.2 Coming soon screens (new in Next.js, exempt from baseline comparison)

| URL | Target | Screen |
|---|---|---|
| `/college/[section]` (and bare `/college`) | `src/app/college/[[...rest]]/page.tsx` | **College Partner portal: Coming soon** |
| `/`, `/colleges/**`, `/compare`, `/cutoff`, `/guides`, `/saved`, `/verify`, `/pages/**`, `/partner/**`, `/login`, `/register`, `/hub/**`, `/prototype-map` | One `src/app/[...rest]/page.tsx` catch-all (static routes win over it), plus explicit `src/app/page.tsx` for `/` | **Rest of the site: Coming soon** |

**Coming soon screen rules:**

- Build one `ComingSoon` client component in `src/screens/coming-soon.tsx`, tagged `PROPOSED NEW / NEW IN NEXT`. It uses only existing `styles.css` tokens and `src/kit` parts (`Page`, `Empty`, `Button`, `Go`): no new colours, fonts, radii or layout system.
- Render it inside the existing `ProtoBar` (it comes from the providers), so reviewers can switch roles from there.
- **College variant.** Use the College surface (`data-surface="college"`) with:
  - title "College Partner portal is coming soon"
  - one line of what it will cover: applications, the guarded reveal of applicant contacts, profile completion, seats, leads, sponsor campaigns and billing
  - actions: "Continue as demo Student", "Continue as demo Guide", "Open Support", "Open Super Admin", each using `setRole(role)` and then `HOME[role]`
- **Rest-of-site variant.** Use the public surface with:
  - title "This part of Aarvethu isn't in this version yet"
  - a line explaining that the four portals are available
  - the same four actions
  - the requested path shown in `idcode` style
- **Sign-in.** `/login?role=…` (reached from `RoleGate`'s "Go to sign-in") renders the rest-of-site variant. When a `role` param is present, the primary action is "Continue as demo {role}".
- **Approval.** Capture its screenshots once, get sign-off, and from then on treat them as its baseline.
- **Inventory of outbound links.** These links from in-scope screens land here. Keep the source links unchanged and check each in the behaviour tests:
  - Student: "Search colleges" → `/colleges`; "Apply to a college" → `/colleges?type=verified_partner`; "Browse guides" and "Find a guide" → `/guides`; "Read the refund policy" → `/pages/refund-policy`
  - Apply wizard: "Not sure? Ask a guide" → `/guides`; "Back to {college}" → `/colleges/{slug}`; "Sign in" → `/login`; "Register free" → `/register`
  - Guide: "Contact support" → `/pages/contact`
  - Support and Admin:
    - "Open public profile" → `/colleges/{slug}`
    - "Open live page" → `/pages/{key}`
    - "Open the Partner page" → `/partner`
    - "Open applicant's activation page" → `/partner/activate?token=…`
  - All portals: `RoleGate` "Go to sign-in" → `/login?role=…`; ProtoBar → `/college/overview`, `/hub/overview`, `/`

---

## 5. Phase plan (do the phases in order; each has an exit gate)

| Phase | Name | Codebase | Exit gate |
|---|---|---|---|
| 0 | Freeze and baseline (in-scope routes only) | Vite | Baseline screenshots, a behaviour catalogue and a pinned seed are committed |
| 1 | Navigation adapter | Vite | Baseline matches; no in-scope screen imports `@tanstack/react-router`; no hook is called inside a callback |
| 2 | Data separation, local adapter | Vite | Baseline matches; in-scope screens import only `@/services`; rules tests and the seed parity test are green |
| 3 | Next.js shell, plus the Coming soon screens | Next | `/student/home`, with the ProtoBar and the RoleGate, matches the baseline; Coming soon screens are approved |
| 4 | Portal-by-portal migration | Next | Every row in §13 is green |
| 5 | HTTP adapter and API contract | Next | `DATA_SOURCE=http` passes contract tests against a mock server (MSW); `local` still matches the baseline |
| 6 | Cleanup and hardening | Next | No Vite, TanStack Router, Start or Lovable dependencies; CI is green; full 6-viewport sign-off run passes |
| 7 | Optional upgrades | Next | Each upgrade ships separately with its own screenshot check |

Data separation runs before the framework swap on purpose: every change is verified against the same Vite baseline, so the Next.js phase only moves routing and the shell.

---

## 6. Strategy for 100% end-to-end visual parity

### 6.1 Approach

**Strategy A: one-to-one routes (default).** Map each portal's TanStack route to its App Router `page.tsx` (§4.1).

**Strategy B: catch-all bridge (fallback only).** If a portal stalls, temporarily mount its TanStack screen tree inside a client component loaded with `dynamic(() => import(...), { ssr: false })`, as in Step 5 of the guide. Peel it out once it's unblocked, and remove the bridge before Phase 6.

### 6.2 Parity techniques

1. **[v2 fix] Deterministic state, in the right order.** In every test, before the first navigation:
   - (a) `await page.clock.install({ time: FIXED_EPOCH })`
   - (b) `await page.addInitScript(...)`, which clears and then overwrites `localStorage['aarvethu-prototype-v4']` with the scenario snapshot and sets `window.__ARV_SEED__ = { epoch: FIXED_EPOCH, dataset }`, so the Zustand persist step rehydrates the pinned state and never stale data
   - (c) `page.goto(url)`

   `runClaimSweep(true)` runs on mount and can change state (the Day 7 auto-reject). With a frozen clock and a pinned snapshot it's deterministic, and both baselines include it. Don't stub it.
2. **Scenario snapshots** in `e2e/fixtures/states/*.json` cover:
   - each portal role, plus guest for the RoleGate
   - both datasets (`busy` / `day1`)
   - the Student flags `career_hub`, `learning_hub` and `student_benefits`, on and off
   - reviewer notes on and off
   - edge accounts: suspended guide, `ROLE_MISMATCH` role and an unverified guide
3. **Same capture conditions.** Use the same Playwright config and Chromium build, wait for `document.fonts.ready`, use `deviceScaleFactor: 1` and `prefers-reduced-motion: reduce`, and inject a test-only `*{animation:none!important;transition:none!important}`. Mask only the toaster region.
4. **[v2 fix] Viewports.** During Phase 4, test each route at **1440×900 and 390×844**. The **sign-off run** at the end of Phase 6 uses all six: 360×780, 390×844, 744×1133, 1133×744, 1280×832 and 1440×900.
5. **Interaction states** to script and capture:
   - **Student:** application details drawer, payment window (created → checkout → failed → retry → captured; uncaptured → auto-refund), receipt, refund request, KYC upload error (`PROOF_TOO_LARGE`, `PROOF_BAD_TYPE`), grievance form, apply wizard steps 1–5 and submit
   - **Guide:** lead acquisition, CRM drawer (log a call, change stage, complete guidance → 500-credit grant), external-admission claim with proof and declaration, wallet top-up and invoice, KYC fix loop, suspended block
   - **Support:** queue tables with the bulk bar, split-pane KYC and proof review, refund recommendation, two-step partner review (step 1), live SLA countdowns, Super Admin-only actions shown disabled
   - **Super Admin:** Cmd+K palette, final refund decision, payout approve and settle, trust weights not summing to 100, blast-radius preview before publishing a flag or page, before/after audit diff, CSV export trigger
   - **All portals:** `RoleGate` for the wrong role
6. **[v2 fix] DOM parity.** Store a normalised DOM snapshot of `main` next to each screenshot. Before comparing, strip framework-only attributes: `data-status`, `data-prefetch`, `data-nextjs-*`, `data-tsr-*`, `data-react*`, Radix-generated `id`, `aria-controls` and `aria-labelledby` values, and whitespace. Tag names, `class` values and text must be equal.
7. **Behaviour parity.** Run these cross-role scripts through the ProtoBar against both apps, asserting the resulting state and audit rows (ignoring ids and timestamps):
   - student application → Support/Admin view
   - refund lifecycle (student request → Support recommend → Admin decide → gateway)
   - external claim (guide submit → Support step 1 → Admin final; Day 7 sweep)
   - guide verification
   - sponsor click billing visible in admin

### 6.3 Shell specifics **[v2 fixes]**

- **`<head>` and metadata.** The root `layout.tsx` `<head>` holds **only** the 2 preconnect links and the Google Fonts stylesheet link, in today's order. The favicon moves to `metadata.icons: { icon: { url: "/favicon.svg", type: "image/svg+xml" } }`, so React 19 doesn't hoist a duplicate tag. Add a scoped ESLint override that turns off `@next/next/no-page-custom-font` for `src/app/layout.tsx`, with a comment pointing to Phase 7. This is the single permitted lint exception.
- **Runtime.** Commit to the Node runtime with `output: 'standalone'`. **Don't use `output: 'export'`**: the HTTP adapter and new dynamic slugs need a server.
- **QueryClient.** In `providers.tsx`, create it with `const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 0 } } }))`. Never use a module-scoped instance.
- **`global-error.tsx`.** Keep it **zero-context**. It renders outside the root layout, without providers or `styles.css`. It must own its `<html><body>`, use self-contained inline styles that visually approximate the `ErrorComponent`, use a plain `<a href="/">` and a `reset()` button, and call **no** hooks besides the `reset` prop: no `useRouter`, no context, no `next/link`. Otherwise prerendering `/_global-error` crashes.
- **`error.tsx` and `not-found.tsx`.** Copy `ErrorComponent` and `NotFoundComponent` markup and classes exactly. `router.invalidate(); reset();` becomes `router.refresh(); reset();`, and TanStack `<Link to="/">` becomes `next/link` `<Link href="/">` with the same `className`. Strip `next/link` attributes in the DOM normaliser.
- **Suspense around URL hooks.** Wrap `<Suspense fallback={null}>` **directly around** each client component that calls `useSearchParams()` (through `useSearch()` in `nav.ts`): `kit/table.tsx` consumers, and the screens that read `?id`, `?tab`, `?app` or `?course`. Alternatively, pass the `searchParams` Promise from `page.tsx` and unwrap it with `use()`. `providers.tsx` must stay pure client and contain no URL hooks itself.

---

## 7. Phase-by-phase instructions

### Phase 0: Freeze and baseline (Vite)

1. Tag the Lovable commit as `baseline-vite`.
2. Add `@playwright/test` and an `e2e/` folder. In `e2e/routes.ts`, list every `SECTIONS` key of the four portals, plus `/apply/{slug}` for one verified-partner college, one information listing (it must show no Apply Now) and one unpublished college, plus one unknown section per portal.
3. Add a test-only seed hook in `store.ts`: read `window.__ARV_SEED__` (guarded by `typeof window !== 'undefined'`) to choose the epoch and dataset. This is the only product-code change in Phase 0.
4. Capture the baseline at the 2 working viewports and all 6 sign-off viewports, across all scenarios and interaction states. Commit it to `e2e/baseline/vite/**`.
5. Write `e2e/behaviour-catalogue.md`: what renders for unknown sections, bare portal URLs, the wrong role (RoleGate), suspended accounts and each outbound link in §4.2.
6. **[v2 fix]** Read `src/start.ts`, `src/server.ts` and `src/router.tsx`, and record any redirects, headers, middleware or scroll-restoration settings. Each one needs an equivalent in Next.js (`next.config` headers or redirects, `middleware.ts`) or an explicit "none" before Phase 6 deletes them.

### Phase 1: Navigation adapter (Vite)

Create `src/lib/nav.ts`, the **only** module allowed to import a router:

```ts
// src/lib/nav.ts. Vite implementation, replaced by the Next.js one in Phase 3.
export function useNav(): { push(href: string): void; refresh(): void };
export function usePathname(): string;
export function useSearch(): URLSearchParams;                    // read-only
export function replaceSearch(url: string): void;                // pure client URL sync, no navigation
export function useIsActive(href: string, exact?: boolean): boolean;
```

- **[v2 fix] Rules of Hooks.** Never call `useSearch()` inside a `useState` initialiser. Call it at the top level and pass the value in:
  ```ts
  const search = useSearch();
  const [id, setId] = useState<string | null>(() => search.get("id"));
  ```
- **[v2 fix] Table and tab URL sync** (`kit/table.tsx` and tab state). `replaceSearch(url)` calls `window.history.replaceState(null, "", url)`, debounced at about 150 ms for typed search input. It never calls `router.replace`, which in the App Router triggers an RSC round-trip and lags fast typing and sorting. Next.js keeps `useSearchParams` in sync with native `history.replaceState`; confirm this in `node_modules/next/dist/docs/` for the installed version.
- **[v2 fix] Links.** `Go` keeps its plain `<a href onClick>` and calls `useNav().push`. It doesn't become `next/link`, which would change DOM attributes and prefetching. `useIsActive` (built on `usePathname()`) replaces any TanStack `activeProps` behaviour. `Shell` already decides the active item from its `section` prop, so its output must not change.
- Point `kit/ui.tsx`, `kit/table.tsx` and `kit/shell.tsx` at `@/lib/nav`. In the route files, the screen receives `section` and `slug` as props, the same shape `page.tsx` will pass later.
- **Gate:** the baseline matches; `rg "@tanstack/react-router" src/screens src/kit` returns nothing; `eslint-plugin-react-hooks` reports zero violations.

### Phase 2: Data separation (Vite, local adapter)

Follow §8. **Gate:** the baseline matches; `rg "useDb|useStore|from \"@/proto/seed\"" src/screens/{student1,student2,guide,support,admin1,admin2,common,otp}.tsx src/screens/ops src/kit` returns nothing; rules tests and the seed parity test are green.

### Phase 3: Next.js shell and Coming soon screens

1. **Read** `node_modules/next/dist/docs/` for layout, metadata (icons), error and global-error, not-found, the TypeScript plugin, `output: 'standalone'` and the MCP / `next-devtools-mcp` setup.
2. Install `next@latest`, `@tailwindcss/postcss` and `postcss`. Add `postcss.config.mjs` with `{ plugins: { "@tailwindcss/postcss": {} } }`.
3. Write `next.config.mjs` with `output: 'standalone'`, run the dev server with Turbopack, and **configure `next-devtools-mcp`** so `/_next/mcp` → `get_compilation_issues` works. Check this once by introducing a deliberate import error and seeing it reported, then revert.
4. Update `tsconfig.json` following guide Step 3 (the `next` plugin, `next-env.d.ts`, `jsx: "react-jsx"`, `allowJs`, `incremental`, `esModuleInterop`, `forceConsistentCasingInFileNames`). **Keep `@/*` → `src/*`.**
5. `src/app/layout.tsx` (Server Component):
   - `<html lang="en">`, with `<head>` holding only the preconnects and the font link (§6.3)
   - `import "@/styles.css"`
   - `metadata` copied from the root `head()` with `icons`
   - `<body>{children}</body>`. TanStack put `children` directly in `<body>`, so **don't** add the guide's `<div id="root">`.
6. `src/app/providers.tsx` (`'use client'`):
   - a `useState` QueryClient
   - the ready gate with the exact "Loading Aarvethu…" markup
   - `runClaimSweep(true)` on mount
   - `<ProtoBar />` followed by `{children}`
   - `<Toaster position="bottom-right" richColors closeButton />`

   Keep the same order as today.
7. `error.tsx`, `not-found.tsx` and the zero-context `global-error.tsx`, per §6.3.
8. Replace the `src/lib/nav.ts` internals with `next/navigation`: `useRouter().push/refresh`, `usePathname`, `useSearchParams`. `replaceSearch` stays on `window.history.replaceState`.
9. Build the Coming soon screens and routes (§4.2). Capture them and get sign-off.
10. Scripts: `"dev": "next dev --turbopack"`, `"build": "next build"`, `"start": "node .next/standalone/server.js"` (check the path in the docs). Keep `test`, `lint` and `format`, and add `"typecheck": "tsc --noEmit"`.
11. **Gate:** `/student/home` (student role) and the RoleGate (guest) match the baseline at both working viewports.

### Phase 4: Portal-by-portal migration

**Order:** Student (`/student/[section]`, then `/apply/[slug]`) → Guide → Support → Super Admin. Within each portal, migrate the sections in their nav order.

**Per-route checklist (copy it into the PR description):**

- [ ] Read the relevant `node_modules/next/dist/docs/` pages and cite them.
- [ ] Create `page.tsx` as a Server Component: `const { section } = await params`, then render `<StudentPortal section={section} />` (a client component holding today's `SECTIONS`, `NavGroup[]` and `Shell`).
- [ ] Port metadata exactly, with `robots: noindex`.
- [ ] Add `'use client'` only on portal and screen modules, never on `page.tsx` or `layout.tsx`.
- [ ] Wrap a `<Suspense fallback={null}>` directly around every component that reads search params.
- [ ] Make no `className`, copy or structure changes. The `git diff` of `src/screens` and `src/kit` shows imports only.
- [ ] `npx tsc --noEmit` passes. `get_compilation_issues` reports 0 issues; paste the output. (It covers resolve, transform and module-graph errors, **not** types.)
- [ ] Playwright passes at 1440×900 and 390×844 for every scenario and interaction state of this route; the DOM snapshot is equal.
- [ ] Behaviour catalogue cases pass: unknown section, bare URL, RoleGate, suspended account, and outbound links reaching Coming soon.
- [ ] Update §13.

Delete the matching `src/routes/*.tsx` only after its row is green.

### Phase 5: HTTP adapter

Implement `src/services/http/*` for the in-scope repositories (§8.6). MSW handlers serve the same fixtures, so `DATA_SOURCE=http` renders the same baseline. Contract tests validate every response with the Zod schemas in `src/data/schemas`.

### Phase 6: Cleanup

1. Remove:
   - `@tanstack/react-router`, `@tanstack/react-start` and `@tanstack/router-plugin`
   - `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `vite-tsconfig-paths`, `nitro` and `@lovable.dev/vite-tanstack-config`
   - `vite.config.ts`, `src/router.tsx`, `src/start.ts`, `src/server.ts` and `src/routeTree.gen.ts`
   - all of `src/routes/**`, including the out-of-scope public route files, which are replaced by Coming soon
   - the Lovable error-reporting files
   - the out-of-scope screen modules that nothing imports any more. **Keep** the shared components the apply wizard imports from `screens/public.tsx`.
2. Keep `vitest` with jsdom for unit tests, using a standalone `vitest.config.ts`.
3. Replace `app-routing.test.tsx` with a Playwright smoke test: every in-scope URL renders its portal, and every out-of-scope URL renders Coming soon.
4. Run the **full 6-viewport sign-off** suite.

### Phase 7: Optional upgrades (each needs its own screenshot check and sign-off)

- `next/font` self-hosting. This removes the lint exception, and you should expect metric drift.
- `next/image` for campus photos.
- Migrating the public site and the College portal, which is a separate plan.

---

## 8. Data separation (the hard-coded-data-to-API task)

### 8.1 Goal

Today every screen reaches into one in-browser `DB` through `useDb()` and mutates it through `tx()`. The target: **in-scope screens depend only on typed hooks** (`useApplications`, `useDecideRefund`, …). Those hooks call a **repository interface**, implemented twice: `local` (today's store, unchanged behaviour) and `http` (REST). Switching backends becomes a configuration change.

The whole `DB` is shared across roles, so **extract every fixture** (including the college and public reference data the portals display). Write **repositories and hooks only for what the four portals and the apply wizard read or write**. College-portal and partner-hub repositories are deferred.

### 8.2 Target folder structure

```
src/
  data/
    fixtures/                 # pure static reference data (JSON or `as const`), no logic
      people.names.json       # FIRST, LAST
      geo.cities.json         # CITIES (Chennai, Coimbatore, Madurai, Tiruchirappalli …)
      colleges.prefixes.json  # PREFIX
      courses.catalog.json    # COURSES → CATEGORIES derived
      ownership.json          # OWN
      site-pages.json         # PAGE_KEYS + bodies (versioned rows)
      media.json              # campus photo keys → /images/campus/*.jpg
      grievance-categories.json, payment-methods.json, staff.json, kb.json, fee-schedule.json, …
    seed/
      index.ts                # seed(epoch, dataset) → DB, reads fixtures only
      rng.ts                  # the existing rng(), unchanged
      scenarios/day1.ts  busy.ts
    schemas/                  # Zod DTO contracts, one per resource
  domain/                     # moved from src/proto, framework-free, unchanged logic
    types.ts  rules.ts  labels.ts  accounts.ts  rules.test.ts
  services/
    index.ts                  # picks the adapter from NEXT_PUBLIC_DATA_SOURCE
    errors.ts                 # ApiError { code, message, status }; ERR keyed by code
    contracts/
      session.ts              # role, act-as consent, ROLE_MISMATCH, suspended
      student.ts              # profile, passport, KYC docs, student ID, consent, my-campus, benefits
      admissions.ts           # applications, drafts, wizard submit, offers, timeline, refunds
      payments.ts             # orders, checkout attempts, webhooks, disputes (read-only), invoices
      wallets.ts              # credits, txns, grants, reservations
      guides.ts               # guide profile, verification/KYC, leads, CRM, offers, referrals, SLA tasks, claims
      care.ts                 # tickets, grievances, reviews, questions, NILA
      ops.ts                  # queues + summaries (count, oldest age, SLA state), handoffs, partner requests (step 1/2), publication
      colleges.ts             # read + staff edit/lifecycle (Support/Admin), public read for apply
      config.ts               # trust rules, pricing/fee versions, growth, schema, catalogue, contracts, flags, site pages, company
      audit.ts  notifications.ts  incidents.ts  users.ts
    local/                    # wraps the Zustand store + tx(), with today's behaviour
    http/                     # fetch client per contract
    hooks/                    # TanStack Query hooks used by screens
    selectors/                # derived calculations moved out of screens (e.g. adminQueues)
    keys.ts                   # query key factory
```

Empty and delete `src/proto/*` at the end of Phase 2. Don't keep compatibility re-exports longer than the PR that moves them.

### 8.3 Extraction rules

1. **Move data, not logic.** Every content literal moves to `src/data/fixtures`: names, cities, colleges, courses, fees, page bodies, staff, KB, routing rules, landing partners, categories, schema fields and course definitions. `seed()` moves to `src/data/seed` unchanged and imports from fixtures. **The seed parity test** (`seed.parity.test.ts`) must show that the new `seed(epoch, dataset)` is deep-equal to the old one, for both datasets and 3 epochs, before the old file is deleted.
2. **Deterministic epoch.** The product default stays `seed(Date.now(), …)`. Tests pass `window.__ARV_SEED__`.
3. **No hard-coded data in screens.** Sweep the in-scope screens for content literals and split them:
   - **UI vocabulary** (tabs, column definitions, labels never sourced from the backend) moves to `src/screens/<portal>/config.ts`.
   - **Domain or reference data** moves to fixtures and is served through a repository, so the backend can own it later. Examples: grievance categories such as "Fee demanded beyond published amount", KYC document types, CRM stages, call channels such as "Phone call", payment methods, refund reason codes, ticket categories.
4. **Labels stay in `domain/labels.ts`.** No raw enum slug reaches the UI. Everything renders through `label()` and `tone()`.
5. **Money in paise** (integers) everywhere; only `inr()` formats at render.
6. **Privacy in DTOs.** College-facing data carries `studentCode` (`ARV-STU-…`) and a masked contact until a guarded reveal. A guide's act-as requires active consent, enforced in the `session` and `guides` repositories in both adapters.
7. **Assets.** `media.json` maps "Main block", "Library", "Laboratory" and "Hostel" to `/images/campus/*.jpg`. `coverOf()` and `PHOTO` read it instead of the `.asset.json` imports.

### 8.4 Repository contract pattern

```ts
// src/services/contracts/admissions.ts
export interface AdmissionsRepo {
  listApplications(q: ApplicationQuery): Promise<Page<ApplicationDTO>>;
  getApplication(id: string): Promise<ApplicationDTO>;
  saveDraft(input: DraftInput): Promise<ApplicationDTO>;
  submitApplication(input: SubmitApplicationInput): Promise<ApplicationDTO>;
  acceptOffer(id: string): Promise<ApplicationDTO>;
  requestRefund(appId: string, kind: 'application' | 'admission', reason: string): Promise<RefundDTO>;
  recommendRefund(id: string, approve: boolean, note: string): Promise<RefundDTO>;               // Support, step 1
  decideRefund(id: string, approve: boolean, code: string, amount?: number): Promise<RefundDTO>; // Super Admin only
}
```

- Every method returns a Promise in both adapters.
- Failures throw `ApiError` with a `code` (`FORBIDDEN`, `ROLE_MISMATCH`, `ACCOUNT_SUSPENDED`, `PROOF_TOO_LARGE`, `PROOF_BAD_TYPE`, …). The `local` adapter maps `TxFail` into it. Toasts read `ERR[code]`: branch on the code, never on the message.
- **RBAC.** `local` checks `can(role, perm)` inside `tx()`. In `http` mode the server is authoritative, and the client uses the same `can()` to hide or disable actions. Support never sees an enabled Super Admin-only action.
- **Audit.** `local` appends one row per write in `tx()`. In `http` mode the server writes it and the client invalidates `keys.audit`.

### 8.5 Hooks pattern and the Query–Zustand bridge **[v2 fix]**

```ts
// src/services/hooks/useDecideRefund.ts
'use client';
export function useDecideRefund() {
  const repo = useRepos().admissions; const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; approve: boolean; code: string; amount?: number }) => repo.decideRefund(v.id, v.approve, v.code, v.amount),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: keys.refunds.detail(r.id) }); qc.invalidateQueries({ queryKey: keys.refunds.list() }); qc.invalidateQueries({ queryKey: keys.audit.list() }); qc.invalidateQueries({ queryKey: keys.ops.queues() }); },
  });
}
```

- **`local` mode** sets `staleTime: 0`, with **no `initialData` from Zustand**. Instead, each local repository read returns synchronously-resolved data, and one store subscription in `services/local/bridge.ts` maps the changed `DB` collections to **specific** query keys and invalidates only those: for example `refunds` → `keys.refunds.*`, and `audit` → `keys.audit.*`. Never call a blanket `invalidateQueries()`.
- Writes made in one role must still show up after switching roles in the ProtoBar, as they do today.
- To avoid a loading flash (which would be visual drift), local queries use `placeholderData: keepPreviousData` and the screens keep rendering today's markup. Prove this with the baseline.
- **`http` mode** uses the server's staleness settings per resource. Polling every 30 s matches `useNow()` for live SLA queues.
- **Migrating screens:** replace `useDb()` reads with hooks, and move derived calculations into `services/selectors` or repository methods. Examples: `adminQueues(db, now)` → `ops.getQueueSummary()`, and the Student nav badge count → `admissions.countActionNeeded()`. Do **one screen module per PR**, with a baseline check after each.

### 8.6 REST contract map for the in-scope portals (aligned with the dossier's real routes)

| Repo method | Method and path | Role |
|---|---|---|
| `colleges.create` | `POST /api/admin/colleges` | support, admin |
| `colleges.updateSection` | `PATCH /api/admin/colleges/{id}/{profile|scholarships|categories|media|sections|food-menu|courses|seats}` | support, admin (bank details read-only for support) |
| `colleges.verify` / `publish` / `correct` / `suspend` / `delete` | `POST /api/admin/colleges/{id}/{verify|publish|correction|suspend}`, `DELETE /api/admin/colleges/{id}` | **admin only** in the client (the server leak is noted in dossier 04) |
| `colleges.resetPassword` | `POST /api/admin/colleges/{id}/reset-password` | support, admin |
| `students.suspend` | `POST /api/admin/students/{id}/suspend` | **admin only** |
| `care.moderateReview` | `PATCH /api/admin/reviews/{id}` | support, admin |
| `care.raiseQuestion` | `POST /api/admin/questions` | support, admin |
| `payments.approvePayout` / `settlePayout` | `POST /api/admin/payouts/{id}/{approve|settle}` | **admin only** |
| `admissions.decideRefund` | `PATCH /api/applications/admin/refunds/{id}` | **admin only** (support uses `recommendRefund`) |
| `payments.manualRefund` | `POST /api/admin/payments/{id}/refund` | admin |
| `config.*` (trust, pricing, growth, schema, catalogue, contracts, site-page publish, company) | `admin/config` routes | **super admin only** |
| `users.create` / `update` / `delete` | `POST /api/admin/users`, update and delete by id | admin |
| `users.loginAttempts` | `GET /api/admin/login-attempts` | admin |
| `session.*` | Google mint `/auth/google/mint`, email OTP endpoints, `ROLE_MISMATCH` with `actualRole` | per role |
| Student, Guide, claims, wallet, KYC, CRM and other methods the dossier doesn't name | `TBD (backend)` | — |

Add a row for every method. Never invent a path silently.

---

## 9. Agent operating rules (to stay on track)

1. **One concern per PR:** nav adapter, one data area, one screen module, or one portal route. Never combine a framework change with a data change.
2. **Before coding**, state the phase, the route or data area, the Next docs you read, and the files you expect to touch. If you touch a file outside that list, stop and explain why.
3. **After coding**, run in order: `npx tsc --noEmit` → `vitest run` → `get_compilation_issues` (Phases 3 and later) → Playwright parity for the affected routes → update §13.
4. **Stop and ask a human** if any of these happens:
   - a diff fails and the only fix changes a class, a token or the DOM
   - a domain rule would change
   - the REST contract conflicts with the dossier
   - unknown-section or RoleGate behaviour can't be reproduced
   - the seed parity test fails
   - an in-scope screen needs an out-of-scope route to work, beyond showing Coming soon
5. **Never update a baseline** to make a test pass. Baselines change only with written sign-off, logged in §13.
6. **Stay in scope.** Don't migrate, restyle or "quickly fix" public pages, the College portal or the partner hub. Their URLs render Coming soon.
7. Preserve existing `EXISTING PARITY` and `PROPOSED NEW` annotations. Tag the Coming soon screens `PROPOSED NEW / NEW IN NEXT`.
8. **Commit message format:** `phase-N(scope): what — docs: <next doc path> — parity: <summary>`.

---

## 10. Verification specification **[v2 fix]**

- **Types:** `npx tsc --noEmit` is clean. `get_compilation_issues` doesn't check types, so both are required.
- **Compilation:** `/_next/mcp` → `get_compilation_issues` (Turbopack dev server, with `next-devtools-mcp` configured) returns an empty list for the route, and `next build` reports no errors.
- **Pixels:** `maxDiffPixelRatio: 0.005` with `threshold: 0.1`, which absorbs sub-pixel font rasterisation differences between Vite and PostCSS/Turbopack. Any diff concentrated in one region (a shifted block, a missing element, a colour change) fails, whatever the ratio. Review every diff image above 0.001 by eye.
- **Viewports:** 1440×900 and 390×844 per route in Phase 4; all six at sign-off (§6.2).
- **DOM:** the normalised snapshot (§6.2, item 6) must be equal.
- **Accessibility guard:** `@axe-core/playwright` reports **no new** violations compared with Vite.
- **Behaviour:** the cross-role scripts (§6.2, item 7) pass on both apps with matching audit rows.
- **Lint:** clean, except the one scoped `@next/next/no-page-custom-font` override.

---

## 11. Risks and mitigations

| Risk | Where | Mitigation |
|---|---|---|
| Hydration mismatch from `Date.now()`, `localStorage` or `window` | store, seed, `useNow`, URL reads | Ready gate in `providers.tsx`; store-driven UI never renders on the server. Acceptable because the portals are `noindex`. |
| A prerender error from an unwrapped `useSearchParams` | table and screens reading `?id`, `?tab`, `?app` | `<Suspense fallback={null}>` directly around each reader, or `searchParams` passed down with `use()` |
| Table typing lag from RSC round-trips | `kit/table.tsx` | `window.history.replaceState`, debounced; never `router.replace` |
| `global-error` prerender crash | `app/global-error.tsx` | Zero context, inline styles, own `<html><body>` |
| Duplicate head tags | `layout.tsx` | Favicon in `metadata.icons`; only preconnects and the font link in `<head>` |
| Stale state in screenshots | tests | Clock installed and storage overwritten **before** navigation; sweep included in both baselines |
| Stale or desynced Query cache | `local` adapter | `staleTime: 0`, a `useState` QueryClient, tightly keyed invalidation from the store bridge |
| Hidden redirects or headers lost when deleting `start.ts` and `server.ts` | Phase 6 | Inventory them in Phase 0 and port each one or record "none" |
| Lovable asset URLs break | campus photos | Copy them to `public/images/campus/` and resolve through `media.json` |
| Dead ends from portal links to unmigrated pages | §4.2 link inventory | Coming soon catch-all; behaviour tests click every listed link |
| Scope creep into public or College screens | — | Rule 9.6; Coming soon only |

---

## 12. Domain invariants the migration must not touch (regression checklist)

- `listing_type`: a verified partner shows Apply Now; an information listing never does and routes to Free Guidance. The apply wizard refuses information listings.
- Intended RBAC as in the product brief. Support's college approve and correction are recommendations to Super Admin, and Support's partner and external-admission decisions are step 1 only.
- ₹15 platform fee (1500 paise). Flat 60% application-fee refund; admission refund `pct` is null. 30-day expiry floor.
- Fee schedule and site or legal pages are versioned; published rows are immutable.
- Credits: students start at 0 and never top up. Grants of 500. External claim reservation of 500, proof PDF/JPG/PNG up to 5 MB, 3-year retention, declaration v1 unchecked by default, Day 3 and Day 6 reminders, Day 7 auto-reject, a dispute path.
- Sponsor clicks charge 1 credit on the first click per student, college and day; zero balance auto-pauses; the ledger has no identities.
- Invoice format `ARV-INV-YYYY-NNNNNN`, one per top-up.
- Razorpay lifecycle with webhook deduplication by event id. No `MOCK_TXN` or "sandbox" copy.
- Auth: `ROLE_MISMATCH` and the suspended block are handled; guide act-as needs active consent; colleges see `ARV-STU-…` codes with masked contacts.
- Module flags `career_hub`, `learning_hub` and `student_benefits` default to off, with a prototype toggle.
- Trust weights sum to 100. The audit log is append-only.

---

## 13. Progress tracker (update in every PR)

| Phase / route | Status | Next docs read | `tsc` | `get_compilation_issues` | Pixel parity (1440 + 390) | DOM parity | Behaviour | PR |
|---|---|---|---|---|---|---|---|---|
| P0 baseline + `start.ts`/`server.ts` inventory | ☐ | — | — | — | — | — | — | |
| P1 nav adapter (hooks fix, replaceState, `useIsActive`) | ☐ | — | | — | | | | |
| P2 data: session and student | ☐ | — | | — | | | | |
| P2 data: admissions and payments | ☐ | — | | — | | | | |
| P2 data: wallets | ☐ | — | | — | | | | |
| P2 data: guides (leads, CRM, claims, KYC) | ☐ | — | | — | | | | |
| P2 data: care (tickets, grievances, reviews, NILA) | ☐ | — | | — | | | | |
| P2 data: ops queues, handoffs, partner step 1/2 | ☐ | — | | — | | | | |
| P2 data: colleges (staff edit/lifecycle) | ☐ | — | | — | | | | |
| P2 data: config, audit, incidents, users | ☐ | — | | — | | | | |
| P3 shell + providers + errors | ☐ | | | | | | | |
| P3 Coming soon (College + rest of site), sign-off | ☐ | | | | n/a (own baseline) | | | |
| `/student/[section]` (17) | ☐ | | | | | | | |
| `/apply/[slug]` | ☐ | | | | | | | |
| `/guide/[section]` | ☐ | | | | | | | |
| `/support/[section]` | ☐ | | | | | | | |
| `/admin/[section]` (34) | ☐ | | | | | | | |
| P5 HTTP adapter + contract tests | ☐ | | | | | | | |
| P6 cleanup + 6-viewport sign-off | ☐ | | | | | | | |

**Forced deviations log** (each needs sign-off):

| Date | File | Deviation | Why Next.js forced it | Visual impact | Approved by |
|---|---|---|---|---|---|
| | | | | | |

**Baseline updates log:**

| Date | Screens | Reason | Approved by |
|---|---|---|---|
| | | | |

---

## 14. Open decisions (confirm before Phase 0)

1. **Apply wizard `/apply/[slug]`.** It's in scope because it's a Student flow. Remove it if only the portal screens should move; its outbound links then land on Coming soon instead.
2. **Sign-in.** `/login` and `/register` render Coming soon, and reviewers enter through "Continue as demo" or the ProtoBar. Migrate `/login` (email OTP and the Google entry) if real sign-in is needed in this release.

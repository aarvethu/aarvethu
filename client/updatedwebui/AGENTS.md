<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# AARVETHU — AI Contribution Rules

Read this file and **UI_CONTRIBUTING.md** before UI work. The companion contains detailed design recipes; this file owns architectural rules and their rationale.

## Scope and precedence
- This is the migrated TanStack Start web UI, not the original Next/Go/mobile monorepo; do not assume legacy deployment paths exist.
- The approved public editorial redesign supersedes legacy pixel-fidelity, Inter-only headings, all-Lumina public content, grey/white canvas and orange-for-every-control instructions; preserve current work.
- UI requests preserve payloads, validation, consent, session gates, permissions and redirects; appearance is not authorization to change policy.
- Authenticated consoles retain Lumina and role-shell patterns unless requested; public editorial rules must not leak into them.

## Ownership
- Page bodies live in `src/views/**`; `src/routes/**` are thin TanStack wrappers with `head()` to keep imported pages diffable.
- Keep `src/router.tsx` and `src/routes/__root.tsx` as the single router/document shell; no Next App Router, React Router DOM, `src/App.tsx`, `src/pages` or manual entry points.
- Use `@/compat/next-*`, never `next/*`; shims preserve imported behavior on TanStack.
- Never edit generated `src/routeTree.gen.ts`; create a real route for every destination.
- Role modules stay in `src/features/<role>` and consume shared/exported contracts, not cross-role internals; preserve ownership.
- Mutations follow component → hook → API; reuse existing hooks to avoid divergent writes.
- `/api/*` uses `src/routes/api/$.ts` and `API_URL`; preserve unset/self-loop/unreachable safeguards because business logic stays external.
- `legacy-next-server/` holds archived Node-only OTP/Google handlers excluded from builds; never import or silently port them.

## Design system
- Public pages use `src/components/editorial/kit.tsx` and `ed.*` tokens; extend the shared kit instead of inventing another marketing framework.
- Content-led platform compositions opt into `public-content` and shared heading/definition/closing primitives; scope college-profile presentation to the signed-out branch so shared changes cannot restyle excluded pages or authenticated consoles.
- Tailwind v4 loads `tailwind.config.ts` through `@config` in `src/styles.css`; preserve the bridge, imports first and no remote CSS imports.
- Centralize new color/shadow/gradient roles globally; no raw visual colors or inline palettes in page code. Read formats first: Lumina uses HSL channels, illustration variables full colors.
- Use EdContainer/PAGE_CONTAINER publicly and existing Lumina containers privately; consistent widths prevent drift.
- Use existing buttons, fields, feedback and cards; sections are bands/unframed layouts, never nested decorative cards.
- Public headings use font-display, body the existing sans stack; load fonts through root head links, never next/font.
- Shared icons read PublicIconContext for dimensional SVGs on signed-out public/entry pages; role shells retain originals and provider/social brand marks stay unchanged.
- Extend illustrative-icon.tsx and central --pi-* tokens; stable tool dimensions preserve interaction meanings.
- Decorative art uses src/assets ES imports, separate from server-managed photos/rails; uploads use the asset flow. Intrinsic sizes and eager hero/lazy supporting loading prevent layout shifts.

## Content and safety
- Partner and Founding 100+ reuse PartnerRegistrationForm; preserve the single registration/verification/redirect path.
- Legal/contact versions, catalog categories and partner rails remain data-driven; never invent content or fake success to hide missing data.
- Pricing, credits, sponsorship, scores, permissions and masked identity remain external-server-owned; presentation must not invent policy.
- Secrets stay outside code/logs/browser bundles; browser config uses import.meta.env.VITE_*. New env files need explicit permission.
- Legacy mocks, migrations and mobile runbooks are historical context, not permission to add bypasses or claim production settings verified here.

## Search and completion
- Leaf routes own unique title/description/OG metadata, Twitter card and self-canonical/OG URLs; root owns defaults, never canonical/share images.
- accountSearchMeta owns existing private-page exclusions; noindex is not authentication. Never hide public pages by guessed patterns.
- With no public domain recorded, retain relative URLs and defer new sitemap work; never invent hosts. Share images need actual absolute HTTPS page-image renditions on leaves. Lastmod needs page-specific content evidence.
- Every edit adds a newest-first CHANGELOG.md entry: request, files, what, why and preserved behavior; keep roadmap blockers explicit.
- Read affected files first, test changed rules concretely and verify UI interactions at desktop/phone sizes; never claim unavailable API/auth flows tested.
- Let the Lovable harness run builds/typechecks; inspect latest signals, use targeted Vitest and temporary browser scripts under /tmp/browser/, not retired legacy monorepo E2E suites.

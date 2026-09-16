 **Dev-only mock fallback (documented exception, user-directed deviation 2026-09-15):** The **DigiLocker** document-verification integration is **disabled end-to-end** — server routes (`/api/digilocker/*`) are not mounted, config/env vars and the client UI/hooks are commented out; the code stays in place and is trivially reversible when real credentials arrive. The **Razorpay** payment gateway is **disabled** — the admissions payment *step* stays fully functional through the **internal mock gateway** (900ms delay, fake `MOCK_TXN` id, no money); only the real-Razorpay plumbing is removed. Student identity uses **Mobile + OTP** dev-mock entry (register and login): `OTP_DEV_CODE` (default `123456`) is the accepted OTP, with the mobile as the login identity; it is active in ALL environments, including production, via `OTP_MOCK_ENABLED` (default `true`) — a user-directed deviation (2026-09-15) from the original "inert in production" rule. This is the ONLY allowed mock surface — it is time-boxed to credential acquisition and does not apply to DB, Valkey, or R2. See `docs/client-web-architecture.md` §6.1.
 
 ### 3.3 Fidelity
 - The Next.js client must render pixel-identical to the reference HTML.
 - Every `className` string and every `style` object from the reference must be preserved verbatim.
 - The 5 design tokens (`T = { midnight, copper, jade, sand, charcoal }`) and the 14 raw hex colors must match exactly.
 - Fonts: system-ui (no Inter) to match the reference's actual rendering behavior.
 - The token aliases map to the real names (midnight→trust, jade→growth, copper→action, sand→bg, charcoal→ink) and the role folders (`features/college|admin|support|shared`) use the real names — value-identical, zero visual change.
 
 ### 3.4 Trust rules
 - The 10 trust rules in `ARCHITECTURE.md` §12 must be enforced server-side, not just in the UI.
 - RLS policies in `db-schema.md` §11 are the enforcement mechanism.
 - The audit log is append-only — no UPDATE or DELETE ever.
 - On Neon (no superuser, owner role has no `BYPASSRLS`), the migrate tool toggles RLS
   `FORCE` off around each seed file so the table-owning Neon role can seed, then re-applies
   it (`cmd/migrate/rls_unforce.go`). This touches only the FORCE flag — never a policy or
   the append-only audit log.
 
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
 - All four roles (student/college/admin/support) render through ONE themable
   `components/role-shell.tsx` (themes in `lib/tokens.ts` `SHELL_THEMES`, config in
   `components/nav-config.ts`); `app-shell.tsx` dispatches by logged-in role +
   route. Console areas use `?tab=` deep links via `lib/use-tab-param.ts`.
 - See `docs/client-web-architecture.md` §6.1a for the full deviation record.

 ---

 ### 5. Client folder structure (role-aligned, user-directed)
 - `client/web/src/features/<role>/` holds each role's console + hooks. College code
   is `features/college` (NOT hidden in `catalog`); `catalog` keeps only public
   student-facing hooks.
 - `client/web/src/features/shared/` holds panels shared across roles
   (`shared-panels.tsx` — Tickets/Reviews/Documents, consumed by admin + support).
 - A role module imports only its own folder + `lib/` + `components/ui/` +
   exported hooks of other features — never cross-feature internals (§6.4).

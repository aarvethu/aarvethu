 **Dev-only mock fallback (documented exception):** Until real DigiLocker and Razorpay sandbox API credentials are obtained, `internal/integration/digilocker` and `internal/integration/payment` fall back to **mock mode** when their credentials are empty in `server/.env`. This mock mode simulates the reference prototype's sandbox behavior (DigiLocker auto-fill of 10th/12th marks, 900ms payment delay with fake txn ID). The mock is bypassed automatically when credentials are provided. This is the ONLY allowed mock surface — it is time-boxed to credential acquisition and does not apply to DB, Valkey, or R2.
 
 ### 3.3 Fidelity
 - The Next.js client must render pixel-identical to the reference HTML.
 - Every `className` string and every `style` object from the reference must be preserved verbatim.
 - The 5 design tokens (`T = { midnight, copper, jade, sand, charcoal }`) and the 14 raw hex colors must match exactly.
 - Fonts: system-ui (no Inter) to match the reference's actual rendering behavior.
 
 ### 3.4 Trust rules
 - The 10 trust rules in `ARCHITECTURE.md` §12 must be enforced server-side, not just in the UI.
 - RLS policies in `db-schema.md` §11 are the enforcement mechanism.
 - The audit log is append-only — no UPDATE or DELETE ever.
 
 ### 3.5 Single mutation path
 - The reference uses one `update()` function for all mutations (§1.2).
 - The Go server uses the service layer as the single mutation path: handler → service (validate) → repository (persist) → derived state update.
 - The Next.js client uses TanStack Query mutations as the single mutation path: component → hook → `api()` → server.
 
 ### 3.6 Traceability
 - Every file should trace to a requirement in `ARCHITECTURE.md` or `db-schema.md`.
 - Every API endpoint should trace to a workflow in `ARCHITECTURE.md` §14.
 - Every table should trace to a data entity in `ARCHITECTURE.md` §3.
 - If you can't answer "why does this exist?", don't write it.
 
 ---

(Showing lines 50-74 of 148. Use offset=75 to continue.)
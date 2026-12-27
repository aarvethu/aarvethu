---
name: add-editable-content
description: Turn one human-approved row of audit-out/content-ledger.json into a server-owned, Admin-editable content slice (migration + Go API/validator/audit log + registry editor + HTTP-wired frontend). Use when asked to implement a content slice or Wave 2/3 ledger row in Aarvethu.
---

# add-editable-content (Aarvethu)

One approved row per run. Never batch two rows; never invent new scope.

## Inputs
- `audit-out/content-ledger.json` — pick ONE entry with `human_approved: true`.
- `docs/CONTENT_REGISTRY_BLUEPRINT.md` — storage shape, registry shape, API contract, UX contract.
- `audit-out/wiring-ledger.json` — matching tx/route rows and wave.

## Steps
1. **Confirm approval**: entry has `human_approved: true`, `status != "IMPLEMENTED"`. If null, stop and ask.
2. **Pick storage per `target_store`**:
   - `platform_configs:<key>` → add/extend entry in `server/internal/domain/content/registry.go` (bounds, role, `requiresReason`), route `PUT /api/admin/content/configs/:key`.
   - `content_blocks` / `existing_table:site_pages` → Support draft + Super Admin publish endpoints; keep existing versioning (immutable versions).
   - `existing_table:*` normalized → full CRUD endpoint with `RequireRole`, RLS policy, `audit_logs` insert in same tx (`phttp.Error`/`Fail` coded errors).
   - Missing table/API → append ONE forward migration `server/migrations/NNN_…sql` (next free prefix; never edit an applied file); add `requiredObjectMigrations` + `db/data_repairs.go` entries when the boot guard must see it.
3. **Move business rules server-side** if the row is `GLOBAL_RULE`: remove/limit the TS constant in `client/web/src/domain/rules.ts` or `services/local/mapping-actions.ts` to a fallback; Go validates from config.
4. **Registry + editor UI**: add entry to `client/web/src/lib/content-registry.ts`; editor under the unified Site & Portal Content section (Super Admin) and Support draft workspace; `#FFFFFF` bordered controls on `#FBF8F1`, zero native `<select>`, `ReasonButton` publish with impact preview, `expected_version` conflict handling, `en|ta` toggle when copy.
5. **Wire frontend via HTTP only**: use `api()`/`apiUploadForm()` from `client/web/src/lib/api-client.ts`; no `services/local` reads/fallbacks for this slice in `NEXT_PUBLIC_DATA_SOURCE=http`; fetch via existing TanStack Query hooks; add `auditAttr('<registry-id>', 'table.field')` from `client/web/src/lib/content-audit.ts` on the rendered block; set proper `cacheTag`.
6. **Verify** (must exit 0): `cd server && go vet ./... && go test -race ./...`; `cd client/web && npx tsc --noEmit && npm run build`; `go run ./cmd/migrate --verify` (read-only) if schema changed.
7. **Ledger update**: set row `status: "IMPLEMENTED"` (leave `verified_by_evaluator: false` — only the `content-verifier` agent flips it), update `existing_go_route`/`existing_admin_ui`, append `CHANGELOG.md` entry. Do not commit unless asked.

## Hard rules
- No mock fallback: if HTTP fails, surface the coded error (`ApiError`), never silently fall back to seed.
- Server owns money, consent, permissions; never weaken RLS/role gates.
- Append-only migrations; no editing applied SQL.

# CONTENT REGISTRY BLUEPRINT (Aarvethu)

Engineering contract for the schema-driven **Site & Portal Content** hub. It replaces
hardcoded TSX copy, local-store seed data and SQL-seeded tables that have no Admin editor.
Human approval for each cluster comes from `audit-out/content-ledger.json` (`human_approved: true`).

## 1. Three storage shapes (never mix them)

| Shape | Used for | Tables | Write path |
|---|---|---|---|
| Versioned singleton config | `GLOBAL_RULE` (fees, refund %, 30-day floor, trust weights sum 100, SLA hours, credit prices, module flags, company profile, mapping buckets, claim clock) | `system.platform_configs` (new; key + typed JSONB + `version`, `reason`, `updated_by`, `published_at`), `system.fee_schedules` (v2+ immutable versions) | `PUT /api/admin/content/configs/:key` with `reason` required; append-only `system.audit_logs` row per write; publish on save. |
| Editorial blocks + legal prose | `EDITORIAL_BLOCK` (`site_pages`, heroes, banners, legal docs, passport/student-id templates, NILA emergency copy) | `system.site_pages` + `system.site_page_versions` (existing) and `system.content_blocks` (new: `page_slug`, `slot_key`, `locale`, `block_type`, `payload JSONB`, `status draft|published`, `version`, `updated_by`, `published_at`) | **Support Admin drafts → Super Admin publishes**. Draft is a row; publish copies to a new immutable version; `audit_logs` on draft/publish/discard. |
| Normalized tables | `STRUCTURED_COLLECTION` (colleges, courses, categories, districts/cities, NILA KB, important dates, scholarship schemes, admission guidelines, grievance categories, FAQs, announcements, career/learning items) | One real table per collection (existing: `catalog.colleges`, `catalog.course_definitions`, `system.important_dates`, `engagement.nila_kb`; new forward migrations: `content.scholarship_schemes`, `content.admission_guidelines`, `content.faqs`, `content.announcements`, `catalog.districts`, `catalog.cities`, `engagement.grievance_categories`) | CRUD endpoints + RLS; NEVER dump relational entities into a JSONB blob. |

Rules:
- Server owns money/credit/consent/SLA logic. `30-day refund floor`, `60% refund cap`,
  `max-3 pending mappings`, cooldowns and claim day-clock move from
  `client/web/src/domain/rules.ts` + `services/local/mapping-actions.ts` into Go validators
  reading `platform_configs`. TS constants stay only as fallbacks for offline local mode.
- RLS mirrors existing patterns (`aarvethu_app` runtime role, `current_setting('app.current_user_role')`).
- Every config/block write records one `system.audit_logs` row in the same transaction
  (`cls = financial|consent|credit|moderation|auth|operational`); protected classes are permanent.
- Cache: Next.js `revalidateTag('content:<key>')` + Go-side in-memory TTL (60 s) invalidated on publish.
  Public reads are cacheable (`phttp.PublicCache`), API writes never cached.

## 2. Registry shape (single source of truth for UI + validator)

`client/web/src/lib/content-registry.ts` (proposed):

```ts
export type FieldType =
  | 'text' | 'textarea' | 'rich_markdown' | 'number_inr_paise' | 'percent'
  | 'date_iso' | 'boolean' | 'url' | 'json_list';

export interface RegistryField {
  key: string;
  type: FieldType;
  label: string;
  min?: number; max?: number; // paise/percent clamps
  required?: boolean;
  enum?: string[];
}

export interface RegistryEntry {
  id: string;                 // matches audit-out/content-ledger.json id
  key: string;                // platform_configs.key or content_blocks slot
  bucket: 'GLOBAL_RULE' | 'EDITORIAL_BLOCK' | 'STRUCTURED_COLLECTION';
  title: string;
  fields: RegistryField[];
  editRole: 'SUPER_ADMIN' | 'SUPPORT_DRAFT_SUPER_PUBLISH';
  requiresReason: boolean;    // true for every GLOBAL_RULE
  cacheTag: string;           // e.g. 'content:fee_schedule'
  previewPath?: string;       // e.g. '/fees', '/student/dates'
  locales?: Array<'en' | 'ta'>;
}

export const CONTENT_REGISTRY: RegistryEntry[] = [
  { id: 'C-GR-001', key: 'fee_schedule', bucket: 'GLOBAL_RULE', title: 'Fees & refund schedule',
    fields: [
      { key: 'platform_fee_paise', type: 'number_inr_paise', label: 'Student platform fee', min: 0, max: 100000 },
      { key: 'refund_pct', type: 'percent', label: 'Application-fee refund %', min: 0, max: 100 },
      { key: 'expiry_days', type: 'number_inr_paise', label: 'Refund window (days)', min: 30 },
      { key: 'app_fee_max_paise', type: 'number_inr_paise', label: 'Application fee ceiling', min: 100, max: 75000 },
    ],
    editRole: 'SUPER_ADMIN', requiresReason: true, cacheTag: 'content:fee_schedule', previewPath: '/fees' },
];
```

Go mirror: `server/internal/domain/content/registry.go` — map `key -> Spec{Fields, Role, ReasonRequired, CacheTag, Bounds}`;
the handler validates every write against it and returns `400 INVALID_CONFIG` with field errors; unknown key → `404`.

## 3. REST API contract (reuse `client/web/src/lib/api-client.ts`)

All calls go through `api()`/`apiUploadForm()` (cookies, CSRF, `X-Request-ID`, `ApiError`, coded envelope
`{error, code, message}`). No mock fallback in `NEXT_PUBLIC_DATA_SOURCE=http` mode.

- `GET  /api/content/configs` (public, published values only, public-cache)
- `GET  /api/content/configs/:key`
- `PUT  /api/admin/content/configs/:key` — Super Admin; body `{value, reason, expected_version}` (409 `STALE_VERSION`)
- `GET  /api/content/blocks?page=about&locale=en` (public, published only)
- `GET  /api/admin/content/blocks?status=draft|published&page=&locale=` — support + admin
- `POST /api/support/content/blocks/:id/draft` — Support Admin draft (`draft` status)
- `POST /api/admin/content/blocks/:id/publish` — Super Admin publish (`reason`, creates version; 409 `NOT_DRAFT`)
- `POST /api/admin/content/blocks/:id/discard` — discard draft
- CRUD per normalized collection, e.g. `GET/POST/PATCH/DELETE /api/admin/content/important-dates[/:id]`,
  `/api/admin/content/scholarship-schemes`, `/api/admin/content/faqs`,
  `GET/POST/PATCH /api/admin/nila/kb[/:id]` with `POST /api/admin/nila/kb/:id/publish`.
- Roles: `RequireRole("support")` for drafts & collection curation, `RequireRole("admin")` for publish/rules.
  RLS enforced (`middleware.RLS`).
- Errors: `400 VALIDATION_FAILED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 STALE_VERSION|NOT_DRAFT`,
  `422 WEIGHTS_SUM` (trust/growth weights must total 100). Every error uses `phttp.Error`/`phttp.Fail`.

## 4. Admin Hub UX contract (one unified section)

- One Super Admin nav item **Site & Portal Content** (`/admin/content`) with sub-tabs:
  `Rules & fees`, `Pages & blocks`, `Important dates`, `Schemes`, `Guidelines`, `FAQs`,
  `NILA knowledge base`, `Grievance categories`, `Announcements`, `Media`.
- Support Admin sees a reduced workspace (`/support/content`): draft editorial blocks and
  curate FAQ/KB/collections; Publish button and GLOBAL_RULE editors are Super-Admin-only (read-only preview).
- Visual rules (decision from existing shells): `#FFFFFF` bordered cards and controls on the `#FBF8F1`
  canvas; `components/role-shell.tsx` chrome untouched; zero native `<select>` — use
  `components/ui/select.tsx` (Radix + cmdk searchable) or `TSelect` on public surfaces.
- Language: `English | தமிழ்` segmented toggle (`sliding-tabs.tsx`); Tamil stored Unicode NFC.
- Editors render from `CONTENT_REGISTRY` fields (text/textarea/markdown/INR paise as ₹ input/percent/date/boolean/url/list).
  Money inputs display rupees, persist paise integer; show `Weights must total 100` live for weight groups.
- Safeguards: unsaved-change guard (`beforeunload` + in-app confirm), Preview tab showing live-vs-draft
  line diff, Publish is a `ReasonButton` with an impact list (what changes, who sees it, version number),
  every GLOBAL_RULE save requires a reason note, optimistic concurrency via `expected_version`.
- Every editor shows provenance: `auditAttr(registry.id, 'table.field')` on rendered public/portal
  blocks so `NEXT_PUBLIC_CONTENT_AUDIT=true` green/orange/red/amber overlays confirm coverage.

## 5. Wave sequencing hooks
- Wave 1 adds the forward migrations (`platform_configs`, `content_blocks`, collection tables) + Go
  registry/validators + the rule relocations (30-day/60%/mapping/claim clock).
- Wave 2 builds the registry hub (Super publish / Support draft) and wires `assembleDb`-replacement
  HTTP reads for portal screens (student/guide/support/admin tabs currently read `services/local`).
- Wave 3 migrates each approved ledger row to its registry entry, flips `status: IMPLEMENTED`, and the
  `content-verifier` agent flips `verified_by_evaluator: true` only after the end-to-end check.

# Changelog

Newest first. Each entry records the **request**, the **files** touched, **what**
changed, **why**, and the **behavior deliberately preserved** — plus any
**roadmap blocker** the change leaves behind.

---

## 2026-10-16 — Fix `?tab=courses` 500s: apply 086 to Neon, stop the retry storm, render the failure

**Request.** `GET /api/admin/course-definitions` returned 500 eight times when
Super Admin opened `/admin/dashboard?tab=courses` (one benign `401 /auth/me`
alongside). Cause + fix plan reviewed and accepted as recommended; migrations to
be run from this machine with the Neon credentials in `server/.env`.

### Root cause (confirmed, not assumed)

Two unrelated failures were sharing one console view:

- **`401 /auth/me` ×1 — benign, deliberately not "fixed."** `auth-context.tsx`
  only probes when a readable `aarvethu_csrf` cookie exists, so this is a stale
  cookie with an expired 15-minute session. The client leaves `user = null` and
  the role gate takes over.
- **`500 /admin/course-definitions` ×8 — the real break.** The taxonomy release
  (`6af2a2b`) shipped code that SELECTs `catalog.course_definitions` and joins
  `catalog.courses.course_definition_id`, and its own commit message recorded
  that **no production migration was run**. Migrations are manual (§3.10), the
  boot guard is log-only, so the deploy served happily and 500'd per request.
  `--verify` against Neon confirmed it: *2 required object(s) missing: column
  catalog.courses.course_definition_id, relation catalog.course_definitions*,
  resolving to `086_course_taxonomy.sql`.
- **Why ×8 and not ×1:** `useAdminCourseDefinitions` inherited the global
  `retry: status >= 500 && failureCount < 3`, so four identical attempts per
  mount, doubled by a remount. A client hardening gap, not a second server bug.

### Files

- `client/web/src/lib/query-retry.ts` *(new)* — the per-read retry policy as a
  pure function of `(failureCount, status, retryAfterMs)`.
- `client/web/src/lib/query-retry.test.ts` *(new)* — 5 tests pinning it.
- `client/web/src/features/admin/hooks.ts` — `useAdminCourseDefinitions` uses
  the policy; no other hook changed.
- `client/web/src/features/admin/course-catalog-panel.tsx` — takes `enabled`,
  consumes `error` / `refetch`, renders the failure; mutation toasts now use
  `apiErrorMessage`.
- `client/web/src/features/admin/admin-area.tsx` — passes
  `enabled={queryEnabled}`.
- No server, migration, endpoint, table, RLS or token change.

### What

**1. Applied 086 to Neon (the actual fix).** Through the owner pool
(`DB_MAINT_DSN` = `neondb_owner`) and the normal manual path —
`--plan` first, then `--only=086_course_taxonomy.sql`, then `--verify`.
**087 was deliberately NOT applied** — it is the `SET NOT NULL` half and is
gated on the client cutover.

Post-apply state, read back from Neon:

| Check | Result |
|---|---|
| `catalog.course_definitions` | 66 rows (seed only; console edits grow it) |
| `catalog.courses WHERE course_definition_id IS NULL` | **0** — all 6 offerings matched a seeded definition exactly, none minted |
| `fn_public_search_facets('course_level')` | `ug = 5` colleges |
| `fn_public_search_facets('degree')` | `B.Tech = 3`, `B.Com = 1`, `BA = 1` |
| `fn_public_search_facets('branch')` | `Computer Science = 2`, `Electronics & Communication = 2`, `Commerce = 1`, `Media Studies = 1` |
| Schema object guard | **green** (`--verify` no longer reports 086) |

**2. A drifted read now costs one request, not eight.**
`shouldRetryTaxonomyRead` treats every outcome as terminal for this read —
5xx drift, 401/403, 404, transport — because none of them is fixed by waiting.
The single exception is **429**, which is transient by definition: one extra
attempt, only when the server's `Retry-After` window is ≤ 5s. Self-healing is
not lost, it is relocated: the panel now offers an explicit **Retry**.

**3. The panel tells the truth instead of showing an empty table.** On a failed
read `definitions` is `[]`, so the zero-row cell rendered *"No courses in the
catalogue yet. Add the first one."* — a **false claim about the platform's
vocabulary**, and worse than the 500 it replaced. The failure now renders a
shared Lumina `EmptyState` in place of the table, with the incident reference
and a Retry button. Three causes, three sentences (the legal-doc split): a 5xx
names the actual cause and shows `ERR-XXXXXXXX`; a 401/403 says the session is
not an admin session and offers no pointless Retry; anything else points at the
connection. `FALLBACK_LEVELS` stays labels-only and is never a source of rows.

**4. The query no longer mounts while logged out.** The panel takes `enabled`
and `admin-area.tsx` passes `queryEnabled` — every other admin read already did;
courses was the odd one out.

### Why

A 5xx whose cause is "the binary is ahead of the database" is **deterministic**.
Retrying it three times cannot help and actively harms diagnosis: eight identical
failures bury the one line that fixes the outage. The retry ladder is for
transient faults, so this read opts out of it and hands the decision to a human
who can see the reference code. That is the whole point of `X-Incident-Id`
(§3.11) — an incident nobody can identify is an incident nobody can close.

### Preserved behavior

- Taxonomy semantics, the 66-row starter set, and every console action
  (add / edit / retire / reorder / delete) are unchanged.
- **Delete still refuses a definition a college offers** (FK `ON DELETE
  RESTRICT` → 409 → "deactivate instead"), and retire-not-delete still keeps
  existing listings valid. The disabled Delete button keeps its tooltip.
- `course_code` remains an internal row key and is still not the shortform.
- `department` / `specialization` are still present and still back 063's public
  aggregates; `name` / `degree` / `duration` are still derived mirrors.
- The public `course-definitions` read, the college picker, the apply wizard
  (still submits `course_id`) and the search filters are untouched.
- The global query policy is unchanged, so every other read keeps its
  self-healing ladder.
- `staleTime` was **not** lowered to 30s as first proposed: the app-wide default
  is already 60s, so lowering it would only have made the vocabulary read
  staler. Taxonomy writes invalidate explicitly through
  `invalidateCourseDefinitions`.

### Verification

- `go build ./...` clean; `npx tsc --noEmit` clean; `npm run lint` clean (only
  the pre-existing `<img>` warnings).
- `node --test` on all six `src/lib/*.test.ts` → **32/32** (20 pre-existing + 5
  new for the retry policy + 7 for the taxonomy derivations).
- Schema guard re-run against Neon after the apply: 086 no longer reported.
- **Not verified in a browser**: no authenticated admin session was available
  here, so the new error card and Retry were not visually confirmed. The retry
  policy itself is unit-tested; the panel rendering is type-checked only.

### Roadmap blockers

1. **087 is still deferred, deliberately.** `course_definition_id` remains
   nullable until no browser runs a pre-cutover bundle. This fix does not move
   that gate.
2. **One unrelated pre-existing data repair is now the only red `--verify`
   line:** `085_remove_contact_legal_document.sql` (two `contact` rows still in
   `system.terms_documents`). It is **not** part of this fix and was left
   unapplied — it deletes legal-document rows in production, which is a
   user-directed decision, not an automatic consequence of this incident.
3. The boot guard stays log-only (§3.10), so this class of drift serves traffic
   and surfaces as a 500 rather than a blocked deploy. The console now
   diagnoses it in one line, but detecting it earlier is still a deploy-time
   concern.

---

## 2026-10-16 — Strict course shape: degree + branch + shortform, platform-owned

**Request.** Colleges must not design their own courses. Free-text course
identity caused the student search filters to disagree with their own count
badges (three divergent copies of one ug/pg/diploma/phd regex over
college-typed text), and consultant lead matching silently stopped matching when
a college renamed a department. A course identity is now **exactly** `degree +
branch + shortform`, platform-owned; a college only *picks* a definition.
Decisions taken as recommended: platform-owned taxonomy over a free-text
allowlist; a pragmatic Indian starter list; shortforms `CSE`/`ECE`/`BCOM`/`JRN`;
branches scoped per degree by construction; the student *stream* picker retired
in favour of degree-first; Degree + Branch filters shipped in the same batch.
Plus a **Super-Admin "Course Catalog"** console so the vocabulary stays
editable without a migration.

### Files

**Migrations** (manual, §3.10 — never at deploy, never edit an applied file)
- `server/migrations/086_course_taxonomy.sql` — new table + starter seed +
  backfill + derived mirrors + rewritten facets function
- `server/migrations/087_course_strict_cutover.sql` — `SET NOT NULL` cutover
  (apply only after the client cutover)

**Server**
- `internal/domain/catalog/course_definitions.go` *(new)* — model, validation,
  repository CRUD, conflict mapping
- `internal/domain/catalog/course_definitions_test.go` *(new)*
- `internal/domain/catalog/model.go`, `repository.go`, `handler.go`,
  `service.go`, `college_portal_service.go`, `college_portal_repository.go`
- `internal/domain/guide/repository.go` — exact specialty matching
- `internal/admin/course_definitions.go` *(new)* + `internal/admin/handler.go`
- `internal/platform/db/schema.go`, `db/data_repairs.go`,
  `internal/platform/middleware/ratelimit.go` (+ its test), `cmd/migrate/main.go`
- `server/seed/seed.sql`

**Web client**
- `client/web/src/lib/course-taxonomy.ts` *(new)* + `.test.ts` *(new)*
- `client/web/src/hooks/use-course-definitions.ts` *(new)*,
  `use-college-detail.ts`, `use-search-facets.ts`, `use-colleges.ts`
- `client/web/src/features/admin/course-catalog-panel.tsx` *(new)*,
  `admin-area.tsx`, `hooks.ts`, `components/nav-config.ts`
- `client/web/src/features/college/tabs/courses.tsx`
- `client/web/src/features/student/search.tsx`, `search-filters.tsx`,
  `profile.tsx`, `lib/india.ts`
- `client/web/src/components/apply-wizard.tsx`,
  `college-profile/public-profile.tsx`, `filter-sheet.tsx`,
  `ui/index.tsx` (`Field` gained an optional `hint`)

**Docs**: `docs/db-schema.md` §5.5a/§5.6, `docs/server-architecture.md`
§5.26/§5.26a, `docs/client-web-architecture.md` §6.1bj, `AGENTS.md`.

### What

- **`catalog.course_definitions`** — `UNIQUE(degree, branch, shortform)` and
  `UNIQUE(degree, shortform)`; `level` is TEXT + CHECK (`ug|pg|diploma|phd`);
  RLS SELECT-open + admin-write; 66 seeded definitions across 27 degrees as
  **data, not policy**.
- **`catalog.courses.course_definition_id`** — FK ON DELETE RESTRICT; `name` /
  `degree` / `duration` rewritten as **derived mirrors**; `department` /
  `specialization` deprecated.
- **College write path is strict**: the Courses tab is degree + course selects
  plus a derived-name preview plus intake/tuition/eligibility/exam. The server
  derives the rest and preserves the reference defaults exactly.
- **Search**: `?degree=` / `?branch=` exact filters, new `degree` / `branch`
  facet groups, on desktop sidebar **and** the phone sheet.
- **Guide matching** is exact (`specialty = d.shortform OR d.branch OR d.degree`).
- **Super-Admin Course Catalog** at `/admin/dashboard?tab=courses` — add, edit,
  retire, reorder, delete, with search and an All/Active/Retired filter.
- **Public `GET /api/course-definitions`**, memoized 60s, public rate-limit
  class (as is `/api/profile-schema`, which was wrongly on the strict budget).

### Why

The free-text identity had **three copies of the same regex** classifying it into
levels, so one typo ("btech " vs "B.Tech") produced a filter that disagreed with
its own count badge. Worse, the counts were **one bucket per college** while the
filter was `EXISTS(...)` — "offers at least one course at this level" — so a
college offering both B.Tech and M.Tech matched both filters but could only be
counted once: the badge said 2, the click returned 3. Storing `level` on a
platform-owned row removes all three copies, and counting per college makes the
badge equal the result set by construction.

The rule this establishes: **when a filter is an `EXISTS`, its count must be a
per-college count over the same predicate — never a mutually-exclusive bucket
assignment.**

### Preserved behavior

- Reference course defaults unchanged: `seat_status='information_only'`,
  `admission_open=true`, `seats_remaining=seats_total`, `fees.total=tuition`,
  `exam` defaulting to "None".
- `course_code` remains an internal row key (`c1…` / `CRS-XXXXXXXX`) and is
  **not** the shortform; `genCourseCode` is untouched.
- The apply wizard still submits **`course_id`**; only its label is derived.
- `student_preferences.course` still stores the derived course name — the column
  is never interpreted server-side, so changing it to an id would orphan existing
  rows for no benefit.
- Archive-on-linked-applications, seats trust labelling, and every other course
  rule are untouched.
- Pre-cutover web bundles keep working: the legacy request fields are accepted
  and ignored, and an unknown definition id falls back to an exact taxonomy
  match. This is a compatibility bridge, **not** a second way to invent a course.

### Verification

- `go build ./...`, `go vet ./...`, `go test ./...` clean (new catalog tests pass).
- `npx tsc --noEmit`, `npm run lint` (no new errors), `npm run build` clean.
- `node --test src/lib/course-taxonomy.test.ts` → 7/7.
- **Migrations executed against a scratch Postgres**: 086 applies, backfills all
  rows, is idempotent; facet counts match their filters exactly (verified with a
  college offering both UG and PG); the unmapped-row fallback mints a definition
  and reports 0 unmapped; 087 applies, is idempotent, and **refuses loudly**
  without half-applying when a row is unmapped; the portal `INSERT`/`UPDATE`
  statements and the `UPDATE … FROM` join semantics were verified directly.
- **Not verified**: the authenticated console screens were not clicked through in
  a browser (no local stack with a seeded admin session), so the Course Catalog
  form, the college course picker and the new filters are type-checked and
  SQL-verified but not visually confirmed. No production migration was run.

### Roadmap blockers

1. **087 is not ready to apply** — it must wait until no browser runs a
   pre-cutover bundle. Until then `course_definition_id` is nullable.
2. **The deprecated columns still exist.** A third migration must drop
   `department` + `specialization` and resolve `name`/`degree`/`duration`, and it
   is gated on a repository-wide grep proving no reader references them.
3. **`student_preferences.stream` is retired but not dropped** — the column is
   retained (no longer written or read) so existing rows survive.
4. **Consultant specialties need a one-time data migration** onto taxonomy
   spellings. The matcher already fails *narrow* (an unrecognized specialty
   matches nothing, never everything), so this is a data-quality task, not a
   correctness risk — but real guides will see fewer browsing leads until their
   specialties are updated in the consultant console.

# Changelog

Newest first. Each entry records the **request**, the **files** touched, **what**
changed, **why**, and the **behavior deliberately preserved** — plus any
**roadmap blocker** the change leaves behind.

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

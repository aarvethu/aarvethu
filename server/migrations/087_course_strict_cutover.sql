-- 087_course_strict_cutover.sql
-- Strict half of the course-taxonomy cutover (user-directed plan, 2026-10-16).
--
-- 086 is deliberately additive: it adds catalog.course_definitions,
-- catalog.courses.course_definition_id, the backfill and the rewritten facets
-- function, while leaving every legacy free-text column in place. That is what
-- made 086 safe to deploy ahead of the client — an old cached web bundle still
-- rendered `course.degree` + `course.department`.
--
-- This file is the OTHER half, and it is deliberately a separate, later release.
-- Apply it only after the web client has cut over to the derived shape
-- (course_definition_id + degree + branch + shortform) AND enough time has passed
-- that no browser is still running a pre-cutover bundle. Doing both in one
-- release would break every in-flight tab the moment the column dropped.
--
-- What it does, and what it deliberately does NOT do:
--
--   * Re-runs the backfill as a safety net (idempotent; a no-op after 086).
--   * SET NOT NULL on course_definition_id. This is the enforcement the whole
--     plan exists for: from here a course row cannot exist without a
--     platform-owned identity, so "colleges invent courses" is impossible at the
--     storage layer, not merely rejected by the API.
--   * Records the deprecation in COMMENTs. It does NOT drop name/degree/
--     department/specialization: those columns still back 063's public
--     aggregates and any reader that has not been migrated, and dropping them is
--     a separate, later migration once a repository-wide grep proves no reader
--     references them. Dropping them here would recreate the exact mid-deploy
--     breakage 086/087 were split to avoid.
--
-- Owner DDL role required (NOT NULL on owner-written FORCE-RLS table DDL);
-- the runner routes 087 through the maintenance pool (cmd/migrate/main.go
-- needsSuperuser).

-- ═══ 1. Safety net: the same repair 086 §4 performs ═══
-- After 086 this updates zero rows. It exists so applying 087 to a catalog that
-- somehow acquired unmapped courses since 086 does not fail on the NOT NULL
-- below; it is the same idempotent logic, never a second source of truth.
UPDATE catalog.courses co
SET course_definition_id = d.id
FROM catalog.course_definitions d
WHERE co.course_definition_id IS NULL
  AND lower(btrim(d.degree)) = lower(btrim(co.degree))
  AND lower(btrim(d.branch)) = lower(btrim(co.department));

-- A row still unmapped here MUST NOT block the release — 086 §4b/§4c minted a
-- definition from the row's own free text, so the only way to be unmapped now is
-- a row written by a pre-cutover bundle between the two migrations. Surface it
-- loudly and stop, because silently NOT NULL-ing around it would either fail the
-- ALTER with an opaque 23502 or force an invented identity. The operator fixes
-- these few rows in the Super Admin Course Catalog and re-runs.
DO $$
DECLARE unmapped INT;
BEGIN
    SELECT count(*) INTO unmapped FROM catalog.courses WHERE course_definition_id IS NULL;
    IF unmapped > 0 THEN
        RAISE EXCEPTION '087_course_strict_cutover: % course row(s) still have no course_definition_id; map them in the Super Admin Course Catalog before re-running this migration', unmapped;
    END IF;
END $$;

-- ═══ 2. The strictness ═══
ALTER TABLE catalog.courses ALTER COLUMN course_definition_id SET NOT NULL;

COMMENT ON COLUMN catalog.courses.course_definition_id IS
    'NOT NULL since migration 087 — the strict degree+branch+shortform identity (catalog.course_definitions). Authoritative; name/degree/duration are derived mirrors.';

-- ═══ 3. Deprecation, recorded not removed ═══
-- The columns stay writable-nullable and are still mirrored from the definition
-- by the application (migration 086 §5 and the portal write path). The next
-- release drops department + specialization outright and turns name/degree into
-- a generated expression or removes them; that one must be gated on a grep
-- proving no reader references them, exactly like this one is gated on the
-- client cutover.
COMMENT ON COLUMN catalog.courses.department IS
    'DEPRECATED (migrations 086/087): superseded by course_definition_id.branch. Still written as a mirror for pre-cutover readers; drop it in the next release.';
COMMENT ON COLUMN catalog.courses.specialization IS
    'DEPRECATED (migrations 086/087): always empty in practice and superseded by course_definition_id.branch. Drop it in the next release.';
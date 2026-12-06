-- 109_v4_discipline_cascade.sql
-- V4.0 Batch 1 (user-directed 2026-12-06): the /search sidebar needs the full
-- Discipline → Degree → Department cascade. 086 owns degree + branch (the
-- department) but has no level above degree, so the sidebar could only start at
-- Degree. This adds a platform-owned `discipline` to catalog.course_definitions,
-- backfills the seeded vocabulary, and exposes scoped facet counts from the
-- SAME column the filter compares against — so a badge always equals what its
-- click returns (AGENTS.md §0 "count/filter parity rule").
--
-- Forward-only: it never edits 086. `department` stays deprecated; the
-- "Department" step of the cascade is the existing `branch`.

ALTER TABLE catalog.course_definitions
    ADD COLUMN IF NOT EXISTS discipline TEXT NOT NULL DEFAULT 'General';

-- Backfill the seeded taxonomy by degree, with branch-level exceptions for the
-- research degrees where the subject, not the degree, decides the discipline.
UPDATE catalog.course_definitions SET discipline = CASE
    WHEN degree IN ('B.Tech', 'B.E.', 'M.Tech') THEN 'Engineering & Technology'
    WHEN degree = 'Diploma' THEN 'Engineering & Technology'
    WHEN degree = 'ITI' THEN 'Engineering & Technology'
    WHEN degree IN ('B.Sc', 'M.Sc') THEN 'Science'
    WHEN degree IN ('B.Com', 'M.Com', 'BBA', 'MBA') THEN 'Commerce & Management'
    WHEN degree IN ('BA', 'MA') THEN 'Arts & Humanities'
    WHEN degree IN ('LLB', 'BA LLB', 'LLM') THEN 'Law'
    WHEN degree IN ('MBBS', 'MD', 'MS', 'BDS', 'MDS', 'BAMS', 'BHMS', 'BPT') THEN 'Medical & Health'
    WHEN degree IN ('B.Pharm', 'Pharm.D') THEN 'Pharmacy'
    WHEN degree = 'Ph.D' AND branch = 'Management Studies' THEN 'Commerce & Management'
    WHEN degree = 'Ph.D' AND branch = 'Education' THEN 'Education'
    WHEN degree = 'Ph.D' THEN 'Engineering & Technology'
    ELSE discipline
END
WHERE discipline = 'General';

CREATE INDEX IF NOT EXISTS idx_course_definitions_discipline
    ON catalog.course_definitions (discipline);

-- Discipline facet: distinct published colleges per discipline, same public
-- predicate as the filter (is_published, migration 097).
CREATE OR REPLACE FUNCTION platform.fn_public_search_disciplines()
RETURNS TABLE (value TEXT, count BIGINT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, catalog, platform
AS $$
    SELECT d.discipline, COUNT(DISTINCT c.id)
      FROM catalog.course_definitions d
      JOIN catalog.courses co ON co.degree = d.degree AND co.branch = d.branch
      JOIN catalog.colleges c ON c.id = co.college_id
     WHERE c.is_published AND NOT co.archived
     GROUP BY d.discipline
     ORDER BY d.discipline;
$$;

ALTER FUNCTION platform.fn_public_search_disciplines() OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION platform.fn_public_search_disciplines() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.fn_public_search_disciplines() TO aarvethu_app;

-- Degree facet scoped to one discipline ('' = every discipline), so choosing a
-- discipline narrows the degree list instead of offering unrelated degrees.
CREATE OR REPLACE FUNCTION platform.fn_public_search_degrees(p_discipline TEXT)
RETURNS TABLE (value TEXT, count BIGINT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, catalog, platform
AS $$
    SELECT d.degree, COUNT(DISTINCT c.id)
      FROM catalog.course_definitions d
      JOIN catalog.courses co ON co.degree = d.degree AND co.branch = d.branch
      JOIN catalog.colleges c ON c.id = co.college_id
     WHERE c.is_published
       AND NOT co.archived
       AND ($1 = '' OR d.discipline = $1)
     GROUP BY d.degree
     ORDER BY d.degree;
$$;

ALTER FUNCTION platform.fn_public_search_degrees(TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION platform.fn_public_search_degrees(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.fn_public_search_degrees(TEXT) TO aarvethu_app;

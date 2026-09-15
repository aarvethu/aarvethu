-- 030_search_facets.sql
-- Search sidebar option counts (student search redesign, §6.1f). The image
-- shows per-option counts next to "Institution type" (Government / Private /
-- Deemed University / Autonomous) and "Course level" (UG / PG / Diploma / PhD).
-- Real counts are required (AGENTS.md §3.4 forbids fabricated figures), and they
-- must never disagree with the /colleges filter that powers the same sidebar.
--
-- This migration provides ONE narrowly-scoped SECURITY DEFINER aggregate
-- function (the exact pattern of 017/019/020/022/023/025/027/028/029) that
-- returns only COUNTs — never row data, never student PII. catalog.colleges and
-- catalog.courses are FORCE-RLS tables; running as superuser bypasses RLS so the
-- aggregate can count the public verified set (defense-in-depth: the app role is
-- granted EXECUTE only, never table grants).
--
-- p_group selects which bucket to return:
--   'ownership'    — COUNT(*) over verified colleges GROUP BY c.ownership
--                    (raw DB values; the client maps the image's enum labels to
--                     their normalized DB value, e.g. "Deemed University"→"Deemed")
--   'course_level' — COUNT(*) over verified colleges classified by offered degrees
--
-- The course-level CASE expression is IDENTICAL to the one in
-- catalog.SearchColleges (repository.go) so the filter and its counts can never
-- diverge. Classification: MBBS → ug; MD/MS/MDS → pg; Ph.D → phd; diploma →
-- diploma; everything else → ug.
--
-- "Popular streams" (institution_type buckets) intentionally uses the existing
-- GET /colleges/categories endpoint — this aggregate serves only the two groups
-- that need DB classification beyond a simple GROUP BY.

CREATE OR REPLACE FUNCTION platform.fn_public_search_facets(p_group text)
RETURNS TABLE (value text, count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, platform, pg_temp
AS $$
    SELECT
        CASE
            WHEN p_group = 'course_level' THEN lvl
            ELSE ownership::text
        END AS value,
        COUNT(*) AS count
    FROM (
        SELECT c.id,
            CASE
                WHEN EXISTS (
                    SELECT 1 FROM catalog.courses co
                    WHERE co.college_id = c.id AND NOT co.archived
                      AND co.degree ~* '^(ph\.?d|doctor)'
                ) THEN 'phd'
                WHEN EXISTS (
                    SELECT 1 FROM catalog.courses co
                    WHERE co.college_id = c.id AND NOT co.archived
                      AND co.degree ~* '(diploma|polytechnic)'
                ) THEN 'diploma'
                WHEN EXISTS (
                    SELECT 1 FROM catalog.courses co
                    WHERE co.college_id = c.id AND NOT co.archived
                      AND co.degree ~* '^(m|p\.?g)' AND co.degree !~* '^(mbbs)'
                ) THEN 'pg'
                ELSE 'ug'
            END AS lvl,
            c.ownership
        FROM catalog.colleges c
        WHERE c.partner_status = 'verified' AND c.deleted_at IS NULL
    ) s
    WHERE
        (p_group = 'course_level' AND lvl IS NOT NULL)
        OR (p_group = 'ownership')
    GROUP BY
        CASE
            WHEN p_group = 'course_level' THEN lvl
            ELSE ownership::text
        END
    ORDER BY COUNT(*) DESC, 1 ASC
$$;

ALTER FUNCTION platform.fn_public_search_facets(text) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_public_search_facets(text) TO aarvethu_app;

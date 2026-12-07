-- 106_v4_search_branch_cascade.sql
-- V4.0 Batch 1 (user-directed 2026-12-06): the search sidebar needs a real
-- Discipline → Degree → Department cascade. 086 counts branches globally, so a
-- B.Com student still sees "Computer Science". This function scopes branch
-- counts to the selected degree, from the same definition column the filter
-- compares against, so a badge still equals what the click returns.
CREATE OR REPLACE FUNCTION platform.fn_public_search_branches(p_degree TEXT)
RETURNS TABLE (value TEXT, count BIGINT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, catalog, platform
AS $$
    SELECT d.branch, COUNT(DISTINCT c.id)
      FROM catalog.course_definitions d
      JOIN catalog.courses co ON co.course_definition_id = d.id
      JOIN catalog.colleges c ON c.id = co.college_id
     WHERE c.is_published
       AND NOT co.archived
       AND ($1 = '' OR d.degree = $1)
     GROUP BY d.branch
     ORDER BY d.branch;
$$;

ALTER FUNCTION platform.fn_public_search_branches(TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION platform.fn_public_search_branches(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.fn_public_search_branches(TEXT) TO aarvethu_app;

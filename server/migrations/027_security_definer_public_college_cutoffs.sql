-- 027_security_definer_public_college_cutoffs.sql
-- Public, read-only cutoff/eligibility data for the Cutoff Predictor page.
--
-- catalog.college_admission is a FORCE-RLS table whose SELECT policies are
-- scoped to the owning college or admin/support (db-schema.md §11.2). A
-- student-context SELECT would therefore return zero rows. Following the
-- established SECURITY DEFINER pattern (017/019/020/022/023/025), this single,
-- narrowly-scoped function exposes ONLY the college-published admission text
-- (entrance_exam, eligibility, merit_criteria, cutoff) joined to public college
-- identity columns. It is read-only aggregate/row-view data that colleges
-- already publish publicly; it never exposes private student data.
--
-- Runs as superuser (security_definer file) so it can bypass RLS; the app role
-- is granted EXECUTE.

CREATE OR REPLACE FUNCTION platform.fn_public_college_cutoffs()
RETURNS TABLE (
    college_id     UUID,
    name           TEXT,
    city           TEXT,
    state          TEXT,
    entrance_exam  TEXT,
    eligibility    TEXT,
    merit_criteria TEXT,
    cutoff         TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
    SELECT
        c.id,
        c.name,
        c.city,
        c.state,
        a.entrance_exam,
        a.eligibility,
        a.merit_criteria,
        a.cutoff
    FROM catalog.colleges c
    LEFT JOIN catalog.college_admission a ON a.college_id = c.id
    WHERE c.deleted_at IS NULL
      AND c.partner_status = 'verified'
      AND (a.cutoff IS NOT NULL AND a.cutoff <> '' OR a.entrance_exam IS NOT NULL AND a.entrance_exam <> '');
$$;

ALTER FUNCTION platform.fn_public_college_cutoffs() OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_public_college_cutoffs() TO aarvethu_app;

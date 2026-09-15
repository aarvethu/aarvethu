-- 028_security_definer_landing_stats.sql
-- Landing page trust-strip + "Trusted by N students" aggregates (home ditto
-- redesign #2, §6.1c). The home page shows real platform counts (verified
-- colleges / students / courses / applications), reversing the premise of the
-- now-deleted 026 which removed fn_platform_stats because "the landing page no
-- longer shows verified colleges/applications processed".
--
-- This migration re-introduces the landing aggregates PROPERLY: as one single,
-- narrowly-scoped SECURITY DEFINER aggregate function (the exact pattern of
-- 017/019/020/022/023/025/027) that returns ONLY four COUNTs — never row data,
-- never student PII. admissions.applications and platform.users are FORCE-RLS
-- tables whose policies scope SELECT to the caller, so a student-context query
-- could not count them; running as superuser bypasses RLS for the aggregate.
-- The app role is granted EXECUTE (defense-in-depth: only the function body, no
-- table grants).
--
-- Counts:
--   verified_colleges — catalog.colleges where partner_status='verified' and
--                       not deleted (trust rule §12.2: only verified is public).
--   students          — platform.users with role='student' (not suspended).
--   courses           — non-archived courses belonging to verified colleges.
--   applications      — total tracked applications in admissions.applications.

CREATE OR REPLACE FUNCTION platform.fn_public_platform_stats()
RETURNS TABLE (
    verified_colleges BIGINT,
    students          BIGINT,
    courses           BIGINT,
    applications      BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, platform, admissions, pg_temp
AS $$
    SELECT
        (SELECT COUNT(*) FROM catalog.colleges
         WHERE partner_status = 'verified' AND deleted_at IS NULL),
        (SELECT COUNT(*) FROM platform.users
         WHERE role = 'student' AND NOT suspended),
        (SELECT COUNT(*) FROM catalog.courses co
         JOIN catalog.colleges c ON c.id = co.college_id
         WHERE co.archived = false
           AND c.partner_status = 'verified' AND c.deleted_at IS NULL),
        (SELECT COUNT(*) FROM admissions.applications);
$$;

ALTER FUNCTION platform.fn_public_platform_stats() OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_public_platform_stats() TO aarvethu_app;

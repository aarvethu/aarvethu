-- 025_security_definer_platform_weekly_apps.sql
-- College portal motivation banner (Phase F): platform-wide applications
-- submitted in the last 7 days. admissions.applications is FORCE-RLS, so the
-- platform-wide count needs a SECURITY DEFINER aggregate (same pattern as
-- 023/024). Returns a single aggregate, never row data. The college's own
-- views/applications gap is computed by the portal service under the
-- caller's own RLS scope.

CREATE OR REPLACE FUNCTION platform.fn_platform_weekly_apps()
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = admissions, pg_temp
AS $$
    SELECT COUNT(*) FROM admissions.applications
    WHERE created_at >= now() - INTERVAL '7 days';
$$;

ALTER FUNCTION platform.fn_platform_weekly_apps() OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_platform_weekly_apps() TO aarvethu_app;

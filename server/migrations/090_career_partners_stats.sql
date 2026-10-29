-- 090_career_partners_stats.sql
-- Landing trust-strip: replace the "Students Supported" figure with a real
-- "Career Partners" count (user-directed 2026-10-29).
--
-- Why this migration DROPs and re-CREATEs instead of CREATE OR REPLACE
-- ---------------------------------------------------------------------
-- platform.fn_public_platform_stats() currently returns four BIGINT columns
-- (028, re-created by 063). This change adds a fifth column, and PostgreSQL
-- refuses `CREATE OR REPLACE FUNCTION` when the declared return row type
-- changes ("cannot change return type of existing function"), so the function
-- must be dropped first. Nothing in the database depends on it — it is invoked
-- only by the Go server — so the drop is safe.
--
-- The re-created function deliberately keeps the 063 body verbatim (same
-- verified/not-deleted/completion-gated counts) and, crucially, its
-- SECURITY DEFINER + owner reassignment: catalog.colleges, platform.users and
-- admissions.applications are FORCE-RLS tables whose policies scope SELECT to
-- the caller, so the aggregate can only see real counts when it runs as the
-- owner. Dropping SECURITY DEFINER here would silently return zeros.
--
-- career_partners reads system.landing_partners (migration 049) WHERE
-- kind = 'career' — the same rows the public Career Partners rail renders, so
-- the hero figure and the rail can never disagree. The table is FORCE-RLS with
-- a public SELECT policy (partners_public_read USING (true)), so the aggregate
-- reads it correctly; the name is fully qualified and `system` is intentionally
-- NOT added to search_path (063's set stays intact).
--
-- Operator DDL role required: the function is owned by neondb_owner, so the
-- runner routes 090 through the maintenance/owner pool
-- (cmd/migrate/main.go needsSuperuser).
--
-- Traceability: landing partner rails → system.landing_partners
-- (docs/client-web-architecture.md §6.1y, docs/db-schema.md §5.x).

DROP FUNCTION IF EXISTS platform.fn_public_platform_stats();

CREATE FUNCTION platform.fn_public_platform_stats()
RETURNS TABLE (
    verified_colleges BIGINT,
    students          BIGINT,
    courses           BIGINT,
    applications      BIGINT,
    career_partners   BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, platform, admissions, pg_temp
AS $$
    SELECT
        (SELECT COUNT(*) FROM catalog.colleges
         WHERE partner_status = 'verified' AND deleted_at IS NULL AND completion_percent = 100),
        (SELECT COUNT(*) FROM platform.users
         WHERE role = 'student' AND NOT suspended),
        (SELECT COUNT(*) FROM catalog.courses co
         JOIN catalog.colleges c ON c.id = co.college_id
         WHERE co.archived = false
           AND c.partner_status = 'verified' AND c.deleted_at IS NULL AND c.completion_percent = 100),
        (SELECT COUNT(*) FROM admissions.applications),
        (SELECT COUNT(*) FROM system.landing_partners WHERE kind = 'career');
$$;

ALTER FUNCTION platform.fn_public_platform_stats() OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_public_platform_stats() TO aarvethu_app;

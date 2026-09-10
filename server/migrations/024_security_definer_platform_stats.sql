 -- 024_security_definer_platform_stats.sql
 -- Public platform-wide trust-strip numbers for the landing page (Phase C).
 -- Returns real aggregates: verified college count and applications processed.
 -- admissions.applications is FORCE-RLS, so the application count needs a
 -- SECURITY DEFINER aggregate (same pattern as 023). Counts are platform-wide
 -- aggregates, never row data.
 
 CREATE OR REPLACE FUNCTION platform.fn_platform_stats()
 RETURNS TABLE (
     verified_colleges  BIGINT,
     applications_total BIGINT
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path = catalog, admissions, pg_temp
 AS $$
 BEGIN
     RETURN QUERY
     SELECT
         (SELECT COUNT(*) FROM catalog.colleges
           WHERE deleted_at IS NULL AND partner_status = 'verified'),
         (SELECT COUNT(*) FROM admissions.applications);
 END $$;
 
 ALTER FUNCTION platform.fn_platform_stats() OWNER TO aarvethu;
 GRANT EXECUTE ON FUNCTION platform.fn_platform_stats() TO aarvethu_app;

(End of file - total 27 lines)
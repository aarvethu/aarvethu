 -- 023_security_definer_public_college_metrics.sql
 -- Public social-proof aggregates for college cards (Phase C).
 --
 -- The design intends the student-facing search/list to show honest herd-behavior
 -- metrics ("N applied this month", "N profile views (30d)") computed from real
 -- tables. But admissions.applications and catalog.college_profile_views are both
 -- FORCE-RLS tables whose SELECT policies are scoped to the student (own rows),
 -- the college (own college) or admin/support (all). A public/student-context
 -- lateral subquery in the search query would therefore silently return zero.
 --
 -- Following the established SECURITY DEFINER pattern (017/019/020/022), this
 -- single, narrowly-scoped function returns ONLY aggregate counts — never row
 -- data — for the exact college id(s) passed in. It is deliberately exposed as
 -- public social proof (an aggregate, not private data). It cannot read or return
 -- any individual application/view row.
 --
 -- Runs as superuser (security_definer file) so it can bypass RLS; the app role
 -- is granted EXECUTE.
 
 -- Set-returning aggregate for many college ids (used by search/list).
 CREATE OR REPLACE FUNCTION platform.fn_public_college_metrics(
     p_college_ids UUID[]
 ) RETURNS TABLE (
     college_id     UUID,
     applications_30d BIGINT,
     views_30d      BIGINT,
     courses_count  BIGINT,
     has_open_drive BOOLEAN
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path = catalog, admissions, pg_temp
 AS $$
 BEGIN
     RETURN QUERY
     SELECT
         c.id,
         (SELECT COUNT(*) FROM admissions.applications a
           WHERE a.college_id = c.id AND a.created_at >= now() - interval '30 days'),
         (SELECT COUNT(*) FROM catalog.college_profile_views v
           WHERE v.college_id = c.id AND v.viewed_on >= (CURRENT_DATE - 30)),
         (SELECT COUNT(*) FROM catalog.courses co
           WHERE co.college_id = c.id AND NOT co.archived),
         EXISTS (SELECT 1 FROM catalog.courses co2
                  WHERE co2.college_id = c.id AND NOT co2.archived AND co2.admission_open)
     FROM catalog.colleges c
     WHERE c.id = ANY(p_college_ids)
       AND c.deleted_at IS NULL
       AND c.partner_status = 'verified';
 END $$;
 
 -- Single-id convenience (used by college detail).
 CREATE OR REPLACE FUNCTION platform.fn_public_college_metric(
     p_college_id UUID
 ) RETURNS TABLE (
     applications_30d BIGINT,
     views_30d      BIGINT,
     courses_count  BIGINT,
     has_open_drive BOOLEAN
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path = catalog, admissions, pg_temp
 AS $$
 BEGIN
     RETURN QUERY
     SELECT m.applications_30d, m.views_30d, m.courses_count, m.has_open_drive
     FROM platform.fn_public_college_metrics(ARRAY[p_college_id]) m;
 END $$;
 
 ALTER FUNCTION platform.fn_public_college_metrics(UUID[]) OWNER TO aarvethu;
 ALTER FUNCTION platform.fn_public_college_metric(UUID) OWNER TO aarvethu;
 GRANT EXECUTE ON FUNCTION platform.fn_public_college_metrics(UUID[]) TO aarvethu_app;
 GRANT EXECUTE ON FUNCTION platform.fn_public_college_metric(UUID) TO aarvethu_app;

(End of file - total 76 lines)
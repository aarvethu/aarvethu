 -- 022_security_definer_record_college_view.sql
 -- Anonymous-safe helper to record a college profile view for the analytics tab.
 --
 -- GET /colleges/{id} (public detail) is reachable without authentication, so a
 -- FORCE-RLS INSERT from the app role would be rejected (no current_college_id /
 -- current_user context for anonymous visitors). This SECURITY DEFINER function
 -- is the established mechanism (017/019/020): the caller stays the app role,
 -- but this single, narrowly-scoped privileged operation inserts exactly one
 -- view row for the exact college id + viewer email passed in. It cannot read
 -- or mutate any other data (db-schema.md §11.2 / AGENTS.md §3.4).
 --
 -- Runs as superuser (security_definer file) so it can bypass RLS; the app role
 -- is granted EXECUTE.
 
 CREATE OR REPLACE FUNCTION platform.fn_record_college_view(
     p_college_id UUID,
     p_viewer_email TEXT
 ) RETURNS VOID
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = catalog, pg_temp
 AS $$
 BEGIN
     INSERT INTO catalog.college_profile_views (college_id, viewer_email, viewed_on)
     VALUES (p_college_id, NULLIF(p_viewer_email, ''), CURRENT_DATE)
     ON CONFLICT (college_id, viewer_email, viewed_on) DO NOTHING;
 END $$;
 
 ALTER FUNCTION platform.fn_record_college_view(UUID, TEXT) OWNER TO aarvethu;
 GRANT EXECUTE ON FUNCTION platform.fn_record_college_view(UUID, TEXT) TO aarvethu_app;

(End of file - total 30 lines)
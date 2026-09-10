 -- 019_fn_create_student_profile.sql
 -- Registration helper: create the 1:1 student sub-table stub rows.
 --
 -- Register (identity.service.go) is UNAUTHENTICATED — the RLS middleware sets
 -- no user context, so the FORCE-RLS student tables (student_profiles /
 -- student_personal / student_academic / student_preferences) have no policy
 -- that matches (their policies require user_id = app.current_user_id). Without
 -- this, registration crashes on the first student-table INSERT (SQLSTATE 42501).
 --
 -- A SECURITY DEFINER function is the correct Postgres mechanism here, matching
 -- the established pattern in 017_fn_decrement_seat: the caller stays the app
 -- role, but this single, narrowly-scoped privileged operation creates exactly
 -- the four stub rows for a given user_id. It cannot read or modify any other
 -- row, column, or table. 013_rls_force.sql deliberately exempted platform.users
 -- and platform.sessions for the same reason (unauthenticated registration
 -- writes) but overlooked these student tables; this function resolves that gap.
 -- db-schema.md §11 / AGENTS.md §3.4.
 
 CREATE OR REPLACE FUNCTION platform.fn_create_student_profile(
     p_user_id UUID,
     p_state   TEXT,
     p_city    TEXT,
     p_course  TEXT
 ) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = student, pg_temp
 AS $$
 BEGIN
     INSERT INTO student_profiles (user_id) VALUES (p_user_id);
 
     INSERT INTO student_personal (user_id, state, city)
     VALUES (p_user_id, NULLIF(p_state, ''), NULLIF(p_city, ''));
 
     INSERT INTO student_academic (user_id) VALUES (p_user_id);
 
     INSERT INTO student_preferences (user_id, course, study_mode)
     VALUES (p_user_id, NULLIF(p_course, ''), 'Full-time');
 END $$;
 
 ALTER FUNCTION platform.fn_create_student_profile(UUID, TEXT, TEXT, TEXT) OWNER TO aarvethu;
 GRANT EXECUTE ON FUNCTION platform.fn_create_student_profile(UUID, TEXT, TEXT, TEXT) TO aarvethu_app;

(End of file - total 42 lines)
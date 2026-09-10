 -- 013_rls_force.sql
 -- db-schema.md §11: Make RLS actually bind by FORCING row-level security on
 -- all DATA tables. Without FORCE, the `aarvethu` connection — which owns every
 -- table — bypasses all 80 policies (PostgreSQL owner bypass), so RLS was inert
 -- on 34/35 tables and isolation was only enforced by hand-written WHERE clauses.
 --
 -- EXCLUDED from FORCE (deliberately): platform.users and platform.sessions.
 -- These are the auth trust boundary. They are ENABLED (policies apply to any
 -- non-owner role), but NOT forced, because:
 --   1. Login/refresh are unauthenticated — the RLS middleware sets no user
 --      context, so `users_self`/`users_admin` cannot match. Only the
 --      `users_auth_lookup` policy (WHERE email = app.auth_email) is viable.
 --   2. Registration performs an unauthenticated INSERT into platform.users and
 --      there is NO INSERT policy for a guest; forcing would break sign-up.
 --   3. platform.sessions has no RLS policies at all.
 -- The identity service IS the security boundary for these two tables
 -- (argon2id password verify + JWT), so this is not a trust-rule regression.
 -- AGENTS.md §3.4 / server-architecture.md §4.2.
 
 -- ═══ Catalog (13) ═══
 ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_legal FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_representative FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_bank_details FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_infra FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_admission FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_placement FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_hostel FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_food FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.college_food_menu FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.courses FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.course_fees FORCE ROW LEVEL SECURITY;
 ALTER TABLE catalog.reviews FORCE ROW LEVEL SECURITY;
 
 -- ═══ Student (6) ═══
 ALTER TABLE student.student_profiles FORCE ROW LEVEL SECURITY;
 ALTER TABLE student.student_personal FORCE ROW LEVEL SECURITY;
 ALTER TABLE student.student_academic FORCE ROW LEVEL SECURITY;
 ALTER TABLE student.student_preferences FORCE ROW LEVEL SECURITY;
 ALTER TABLE student.saved_colleges FORCE ROW LEVEL SECURITY;
 ALTER TABLE student.compare_list FORCE ROW LEVEL SECURITY;
 
 -- ═══ Admissions (6) ═══
 ALTER TABLE admissions.applications FORCE ROW LEVEL SECURITY;
 ALTER TABLE admissions.application_documents FORCE ROW LEVEL SECURITY;
 ALTER TABLE admissions.application_timeline FORCE ROW LEVEL SECURITY;
 ALTER TABLE admissions.payments FORCE ROW LEVEL SECURITY;
 ALTER TABLE admissions.refund_requests FORCE ROW LEVEL SECURITY;
 ALTER TABLE admissions.application_drafts FORCE ROW LEVEL SECURITY;
 
 -- ═══ Engagement (6) ═══
 ALTER TABLE engagement.chats FORCE ROW LEVEL SECURITY;
 ALTER TABLE engagement.chat_messages FORCE ROW LEVEL SECURITY;
 ALTER TABLE engagement.notifications FORCE ROW LEVEL SECURITY;
 ALTER TABLE engagement.support_tickets FORCE ROW LEVEL SECURITY;
 ALTER TABLE engagement.questions FORCE ROW LEVEL SECURITY;
 ALTER TABLE engagement.question_responses FORCE ROW LEVEL SECURITY;
 
 -- ═══ System (3) ═══
 ALTER TABLE system.audit_log FORCE ROW LEVEL SECURITY;
 ALTER TABLE system.terms_documents FORCE ROW LEVEL SECURITY;
 ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

(End of file - total 62 lines)
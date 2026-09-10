 -- 015_fix_rls_uuid_cast.sql
 -- CRITICAL fix: policies cast current_setting(...)::uuid. Once any request sets
 -- app.current_user_id / app.current_college_id (SET LOCAL), Postgres keeps the
 -- placeholder DEFINED at session level as '' after the transaction ends. On a
 -- reused pooled connection, ''::uuid raises 22P02 and breaks every query on
 -- the table (e.g. anonymous catalog read after a college-context request).
 -- Fix: wrap every uuid cast in NULLIF(..., '') so '' -> NULL (no match).
 --
 -- This migration DROPS ALL policies in the 6 schemas and recreates them with
 -- the corrected expressions (mirrors 011_rls_policies.sql exactly, which now
 -- carries the same NULLIF expressions). Idempotent: safe to re-run.
 
 -- Drop every existing policy first (covers renamed/removed policies too).
 DO $$
 DECLARE rec RECORD;
 BEGIN
     FOR rec IN
         SELECT schemaname, tablename, policyname
         FROM pg_policies
         WHERE schemaname IN ('platform','catalog','student','admissions','engagement','system')
     LOOP
         EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', rec.policyname, rec.schemaname, rec.tablename);
     END LOOP;
 END $$;
 
 
 -- 011_rls_policies.sql
 -- db-schema.md §11: Row-Level Security policies
 -- The Go server sets session context before each query:
 --   SET LOCAL app.current_user_id = '<uuid>';
 --   SET LOCAL app.current_user_email = '<email>';
 --   SET LOCAL app.current_user_role = '<role>';
 --   SET LOCAL app.current_college_id = '<uuid>';
 
 -- ═══ 11.1 Platform — Users ═══
 ALTER TABLE platform.users ENABLE ROW LEVEL SECURITY;
 
 -- Auth endpoints (login/register) need to look up users by email without
 -- an authenticated session. This policy allows reading a single row by exact
 -- email match — the service layer uses this only for the credential check.
 DROP POLICY IF EXISTS users_auth_lookup ON platform.users;
 CREATE POLICY users_auth_lookup ON platform.users
   FOR SELECT USING (
     email = current_setting('app.auth_email', true)
   );
 
 DROP POLICY IF EXISTS users_self ON platform.users;
 CREATE POLICY users_self ON platform.users
   FOR SELECT USING (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 DROP POLICY IF EXISTS users_admin ON platform.users;
 CREATE POLICY users_admin ON platform.users
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.2 Catalog — Colleges ═══
 ALTER TABLE catalog.colleges ENABLE ROW LEVEL SECURITY;
 ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS colleges_public_read ON catalog.colleges;
 CREATE POLICY colleges_public_read ON catalog.colleges
   FOR SELECT USING (partner_status = 'verified');
 DROP POLICY IF EXISTS colleges_own ON catalog.colleges;
 CREATE POLICY colleges_own ON catalog.colleges
   FOR ALL USING (id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS colleges_admin ON catalog.colleges;
 CREATE POLICY colleges_admin ON catalog.colleges
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.3 Catalog — Extension Tables (college-scoped) ═══
 ALTER TABLE catalog.college_legal ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS legal_college ON catalog.college_legal;
 CREATE POLICY legal_college ON catalog.college_legal
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS legal_admin ON catalog.college_legal;
 CREATE POLICY legal_admin ON catalog.college_legal
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_representative ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS rep_college ON catalog.college_representative;
 CREATE POLICY rep_college ON catalog.college_representative
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS rep_admin ON catalog.college_representative;
 CREATE POLICY rep_admin ON catalog.college_representative
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_bank_details ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS bank_admin_only ON catalog.college_bank_details;
 CREATE POLICY bank_admin_only ON catalog.college_bank_details
   FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
 DROP POLICY IF EXISTS bank_college_manage ON catalog.college_bank_details;
 CREATE POLICY bank_college_manage ON catalog.college_bank_details
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   WITH CHECK (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 
 ALTER TABLE catalog.college_infra ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS infra_college ON catalog.college_infra;
 CREATE POLICY infra_college ON catalog.college_infra
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS infra_admin ON catalog.college_infra;
 CREATE POLICY infra_admin ON catalog.college_infra
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

 ALTER TABLE catalog.college_admission ENABLE ROW LEVEL SECURITY;
 CREATE POLICY adm_college ON catalog.college_admission
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY adm_admin ON catalog.college_admission
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_placement ENABLE ROW LEVEL SECURITY;
 CREATE POLICY place_college ON catalog.college_placement
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY place_admin ON catalog.college_placement
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_hostel ENABLE ROW LEVEL SECURITY;
 CREATE POLICY hostel_college ON catalog.college_hostel
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY hostel_admin ON catalog.college_hostel
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_food ENABLE ROW LEVEL SECURITY;
 CREATE POLICY food_college ON catalog.college_food
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY food_admin ON catalog.college_food
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_food_menu ENABLE ROW LEVEL SECURITY;
 CREATE POLICY menu_college ON catalog.college_food_menu
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY menu_admin ON catalog.college_food_menu
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.8 Catalog — Courses & Fees ═══
 ALTER TABLE catalog.courses ENABLE ROW LEVEL SECURITY;
 CREATE POLICY courses_public ON catalog.courses
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM catalog.colleges c
             WHERE c.id = college_id AND c.partner_status = 'verified')
   );
 CREATE POLICY courses_college ON catalog.courses
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY courses_admin ON catalog.courses
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.course_fees ENABLE ROW LEVEL SECURITY;
 CREATE POLICY fees_public ON catalog.course_fees
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM catalog.colleges c
             JOIN catalog.courses co ON co.id = course_id
             WHERE co.id = course_id AND c.id = co.college_id AND c.partner_status = 'verified')
   );
 CREATE POLICY fees_college ON catalog.course_fees
   FOR ALL USING (
     EXISTS (SELECT 1 FROM catalog.courses co
             WHERE co.id = course_id AND co.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 CREATE POLICY fees_admin ON catalog.course_fees
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.9 Catalog — Reviews ═══
 ALTER TABLE catalog.reviews ENABLE ROW LEVEL SECURITY;
 CREATE POLICY reviews_public ON catalog.reviews
   FOR SELECT USING (status = 'approved');
 CREATE POLICY reviews_author ON catalog.reviews
   FOR ALL USING (student_email = current_setting('app.current_user_email', true));
 CREATE POLICY reviews_college ON catalog.reviews
   FOR SELECT USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY reviews_college_reply ON catalog.reviews
   FOR UPDATE USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   WITH CHECK (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY reviews_admin ON catalog.reviews
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.3 Admissions — Applications ═══
 ALTER TABLE admissions.applications ENABLE ROW LEVEL SECURITY;
 CREATE POLICY apps_student ON admissions.applications
   FOR SELECT USING (student_email = current_setting('app.current_user_email', true));
 CREATE POLICY apps_college ON admissions.applications
   FOR SELECT USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY apps_admin ON admissions.applications
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.5 Document Access ═══
 ALTER TABLE admissions.application_documents ENABLE ROW LEVEL SECURITY;
 CREATE POLICY docs_student ON admissions.application_documents
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.student_email = current_setting('app.current_user_email', true))
   );
 CREATE POLICY docs_college ON admissions.application_documents
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 CREATE POLICY docs_admin ON admissions.application_documents
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.10 Admissions — Timeline, Payments, Refunds, Drafts ═══
 ALTER TABLE admissions.application_timeline ENABLE ROW LEVEL SECURITY;
 CREATE POLICY timeline_student ON admissions.application_timeline
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id AND a.student_email = current_setting('app.current_user_email', true))
   );
 CREATE POLICY timeline_college ON admissions.application_timeline
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id AND a.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 CREATE POLICY timeline_admin ON admissions.application_timeline
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE admissions.payments ENABLE ROW LEVEL SECURITY;
 CREATE POLICY payments_student ON admissions.payments
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id AND a.student_email = current_setting('app.current_user_email', true))
   );
 CREATE POLICY payments_college ON admissions.payments
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id AND a.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 CREATE POLICY payments_admin ON admissions.payments
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE admissions.refund_requests ENABLE ROW LEVEL SECURITY;
 CREATE POLICY refunds_student ON admissions.refund_requests
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id AND a.student_email = current_setting('app.current_user_email', true))
   );
 CREATE POLICY refunds_college ON admissions.refund_requests
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id AND a.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 CREATE POLICY refunds_admin ON admissions.refund_requests
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE admissions.application_drafts ENABLE ROW LEVEL SECURITY;
 CREATE POLICY drafts_self ON admissions.application_drafts
   FOR ALL USING (student_email = current_setting('app.current_user_email', true));
 
 -- ═══ 11.6 Student — Profiles & Preferences ═══
 ALTER TABLE student.student_profiles ENABLE ROW LEVEL SECURITY;
 CREATE POLICY profiles_self ON student.student_profiles
   FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 CREATE POLICY profiles_admin ON student.student_profiles
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE student.student_personal ENABLE ROW LEVEL SECURITY;
 CREATE POLICY personal_self ON student.student_personal
   FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 CREATE POLICY personal_admin ON student.student_personal
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE student.student_academic ENABLE ROW LEVEL SECURITY;
 CREATE POLICY academic_self ON student.student_academic
   FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 CREATE POLICY academic_admin ON student.student_academic
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE student.student_preferences ENABLE ROW LEVEL SECURITY;
 CREATE POLICY prefs_self ON student.student_preferences
   FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 CREATE POLICY prefs_admin ON student.student_preferences
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE student.saved_colleges ENABLE ROW LEVEL SECURITY;
 CREATE POLICY saved_self ON student.saved_colleges
   FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 
 ALTER TABLE student.compare_list ENABLE ROW LEVEL SECURITY;
 CREATE POLICY compare_self ON student.compare_list
   FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 
 -- ═══ 11.11 Engagement ═══
 ALTER TABLE engagement.chats ENABLE ROW LEVEL SECURITY;
 CREATE POLICY chats_student ON engagement.chats
   FOR SELECT USING (student_email = current_setting('app.current_user_email', true));
 CREATE POLICY chats_college ON engagement.chats
   FOR SELECT USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 CREATE POLICY chats_admin ON engagement.chats
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE engagement.chat_messages ENABLE ROW LEVEL SECURITY;
 CREATE POLICY msgs_student ON engagement.chat_messages
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM engagement.chats c
             WHERE c.id = chat_id AND c.student_email = current_setting('app.current_user_email', true))
   );
 CREATE POLICY msgs_college ON engagement.chat_messages
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM engagement.chats c
             WHERE c.id = chat_id AND c.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 CREATE POLICY msgs_admin ON engagement.chat_messages
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE engagement.notifications ENABLE ROW LEVEL SECURITY;
 CREATE POLICY notif_self ON engagement.notifications
   FOR ALL USING (user_email = current_setting('app.current_user_email', true));
 
 ALTER TABLE engagement.support_tickets ENABLE ROW LEVEL SECURITY;
 CREATE POLICY tickets_self ON engagement.support_tickets
   FOR ALL USING (user_email = current_setting('app.current_user_email', true));
 CREATE POLICY tickets_admin ON engagement.support_tickets
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE engagement.questions ENABLE ROW LEVEL SECURITY;
 CREATE POLICY questions_target_user ON engagement.questions
   FOR SELECT USING (to_user_email = current_setting('app.current_user_email', true));
 CREATE POLICY questions_target_college ON engagement.questions
   FOR SELECT USING (
     to_college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
     OR from_email = current_setting('app.current_user_email', true)
   );
 CREATE POLICY questions_admin ON engagement.questions
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE engagement.question_responses ENABLE ROW LEVEL SECURITY;
 CREATE POLICY responses_target_user ON engagement.question_responses
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM engagement.questions q
             WHERE q.id = question_id AND q.to_user_email = current_setting('app.current_user_email', true))
   );
 CREATE POLICY responses_target_college ON engagement.question_responses
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM engagement.questions q
             WHERE q.id = question_id AND q.to_college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 CREATE POLICY responses_admin ON engagement.question_responses
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.12 System ═══
 ALTER TABLE system.audit_log ENABLE ROW LEVEL SECURITY;
 CREATE POLICY audit_admin ON system.audit_log
   FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE system.terms_documents ENABLE ROW LEVEL SECURITY;
 CREATE POLICY terms_public ON system.terms_documents
   FOR SELECT USING (is_current = true);
 CREATE POLICY terms_admin ON system.terms_documents
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE system.app_config ENABLE ROW LEVEL SECURITY;
 CREATE POLICY config_admin ON system.app_config
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

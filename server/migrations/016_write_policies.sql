 -- 016_write_policies.sql
 -- Write-side RLS policies required by the runtime application flow.
 --
 -- The original 011 policy set was read-only for most admissions tables
 -- (FOR SELECT). With FORCE RLS now actually binding (013), every runtime
 -- INSERT/UPDATE was rejected. This migration adds the missing write paths,
 -- each scoped as tightly as the reference business rules allow:
 --
 --   applications        students may INSERT only their own row
 --                       (student_email must equal the session email).
 --   application_timeline students and colleges may append entries for
 --                       applications they can see (status changes + notes).
 --   application_documents students may INSERT docs onto their own
 --                       applications; colleges may UPDATE (verify/reject)
 --                       docs on their own applications. Students may UPDATE
 --                       their own docs (re-upload).
 --   payments            students may INSERT rows for their own applications
 --                       (the service creates them on payment completion).
 --   audit_log           INSERT allowed for any authenticated role — the audit
 --                       trail is append-only (UPDATE/DELETE blocked by trigger
 --                       fn_prevent_modify in 012, trust rule §12.8).
 --   chats               students open their own thread with a college;
 --                       colleges reply on threads they own.
 --   chat_messages       students/colleges append to threads they can see.
 --
 -- All policies use NULLIF(current_setting(...), '')::uuid for GUC-cast safety
 -- (see 015 for why the bare ''::uuid cast breaks pooled connections).
 
 -- ═══ applications: student INSERT ═══
 DROP POLICY IF EXISTS apps_student_insert ON admissions.applications;
 CREATE POLICY apps_student_insert ON admissions.applications
   FOR INSERT WITH CHECK (
     student_email = current_setting('app.current_user_email', true)
   );
 
 -- ═══ applications: student UPDATE (confirm/withdraw own) ═══
 DROP POLICY IF EXISTS apps_student_update ON admissions.applications;
 CREATE POLICY apps_student_update ON admissions.applications
   FOR UPDATE USING (
     student_email = current_setting('app.current_user_email', true)
   ) WITH CHECK (
     student_email = current_setting('app.current_user_email', true)
   );
 
 -- ═══ applications: college UPDATE (status machine on own-college apps) ═══
 DROP POLICY IF EXISTS apps_college_update ON admissions.applications;
 CREATE POLICY apps_college_update ON admissions.applications
   FOR UPDATE USING (
     college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
   ) WITH CHECK (
     college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
   );
 
 -- ═══ application_timeline: append by involved parties ═══
 DROP POLICY IF EXISTS timeline_student_insert ON admissions.application_timeline;
 CREATE POLICY timeline_student_insert ON admissions.application_timeline
   FOR INSERT WITH CHECK (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.student_email = current_setting('app.current_user_email', true))
   );
 DROP POLICY IF EXISTS timeline_college_insert ON admissions.application_timeline;
 CREATE POLICY timeline_college_insert ON admissions.application_timeline
   FOR INSERT WITH CHECK (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 DROP POLICY IF EXISTS timeline_admin_insert ON admissions.application_timeline;
 CREATE POLICY timeline_admin_insert ON admissions.application_timeline
   FOR INSERT WITH CHECK (
     current_setting('app.current_user_role', true) IN ('admin', 'support')
   );
 
 -- ═══ application_documents: student upload + re-upload, college verify ═══
 DROP POLICY IF EXISTS docs_student_insert ON admissions.application_documents;
 CREATE POLICY docs_student_insert ON admissions.application_documents
   FOR INSERT WITH CHECK (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.student_email = current_setting('app.current_user_email', true))
   );
 DROP POLICY IF EXISTS docs_student_update ON admissions.application_documents;
 CREATE POLICY docs_student_update ON admissions.application_documents
   FOR UPDATE USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.student_email = current_setting('app.current_user_email', true))
   );
 DROP POLICY IF EXISTS docs_college_update ON admissions.application_documents;
 CREATE POLICY docs_college_update ON admissions.application_documents
   FOR UPDATE USING (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 
 -- ═══ payments: student-side INSERT (service records completed payments) ═══
 DROP POLICY IF EXISTS payments_student_insert ON admissions.payments;
 CREATE POLICY payments_student_insert ON admissions.payments
   FOR INSERT WITH CHECK (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.student_email = current_setting('app.current_user_email', true))
   );
 DROP POLICY IF EXISTS payments_admin_insert ON admissions.payments;
 CREATE POLICY payments_admin_insert ON admissions.payments
   FOR INSERT WITH CHECK (
     current_setting('app.current_user_role', true) IN ('admin', 'support')
   );
 
 -- ═══ refund_requests: student-side INSERT (withdraw 50% / cancel-admission /
 -- auto-70% flows run in the student's transaction) ═══
 DROP POLICY IF EXISTS refunds_student_insert ON admissions.refund_requests;
 CREATE POLICY refunds_student_insert ON admissions.refund_requests
   FOR INSERT WITH CHECK (
     EXISTS (SELECT 1 FROM admissions.applications a
             WHERE a.id = application_id
             AND a.student_email = current_setting('app.current_user_email', true))
   );;
 
 -- ═══ audit_log: append for any authenticated role (read stays admin-only) ═══
 DROP POLICY IF EXISTS audit_insert ON system.audit_log;
 CREATE POLICY audit_insert ON system.audit_log
   FOR INSERT WITH CHECK (true);
 
 -- ═══ chats + chat_messages: student opens thread, both parties append ═══
 DROP POLICY IF EXISTS chats_student_insert ON engagement.chats;
 CREATE POLICY chats_student_insert ON engagement.chats
   FOR INSERT WITH CHECK (
     student_email = current_setting('app.current_user_email', true)
   );
 DROP POLICY IF EXISTS chat_messages_student_insert ON engagement.chat_messages;
 CREATE POLICY chat_messages_student_insert ON engagement.chat_messages
   FOR INSERT WITH CHECK (
     EXISTS (SELECT 1 FROM engagement.chats c
             WHERE c.id = chat_id
             AND c.student_email = current_setting('app.current_user_email', true))
   );
 DROP POLICY IF EXISTS chat_messages_college_insert ON engagement.chat_messages;
 CREATE POLICY chat_messages_college_insert ON engagement.chat_messages
   FOR INSERT WITH CHECK (
     EXISTS (SELECT 1 FROM engagement.chats c
             WHERE c.id = chat_id
             AND c.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   );
 
 -- ═══ notifications: service inserts on behalf of a user (system events) ═══
 DROP POLICY IF EXISTS notif_insert ON engagement.notifications;
 CREATE POLICY notif_insert ON engagement.notifications
   FOR INSERT WITH CHECK (true);
 
 -- ═══ college_admission: public read on verified colleges ═══
 -- The reference shows admission config (eligibility, deadline, cancellation
 -- window) on the public college profile (L1066) and in the offer modal
 -- (cancellationDays drives the slaCancelWindow display, L917). Without a
 -- public read policy, students got an empty admission tab and the
 -- cancellation-window API could never resolve.
 DROP POLICY IF EXISTS adm_public_read ON catalog.college_admission;
 CREATE POLICY adm_public_read ON catalog.college_admission
   FOR SELECT USING (
     EXISTS (SELECT 1 FROM catalog.colleges c
             WHERE c.id = college_id AND c.partner_status = 'verified')
   );

(End of file - total 164 lines)
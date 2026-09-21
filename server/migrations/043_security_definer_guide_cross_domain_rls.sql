-- 043_security_definer_guide_cross_domain_rls.sql
-- Explicit cross-domain RLS for Consultant Platform act-as operations.
-- Enrollment permits profile/application reads; an active student grant is
-- required for every profile or draft mutation.

CREATE POLICY student_personal_guide_read ON student.student_personal FOR SELECT USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs WHERE cs.student_id=user_id AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY student_personal_guide_update ON student.student_personal FOR UPDATE USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.access_grants ag WHERE ag.student_id=user_id AND ag.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND ag.granted
  )
) WITH CHECK (EXISTS (SELECT 1 FROM crm.access_grants ag WHERE ag.student_id=user_id AND ag.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND ag.granted));

CREATE POLICY student_academic_guide_read ON student.student_academic FOR SELECT USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs WHERE cs.student_id=user_id AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY student_academic_guide_update ON student.student_academic FOR UPDATE USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.access_grants ag WHERE ag.student_id=user_id AND ag.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND ag.granted
  )
) WITH CHECK (EXISTS (SELECT 1 FROM crm.access_grants ag WHERE ag.student_id=user_id AND ag.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND ag.granted));

CREATE POLICY student_preferences_guide_read ON student.student_preferences FOR SELECT USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs WHERE cs.student_id=user_id AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY student_preferences_guide_update ON student.student_preferences FOR UPDATE USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.access_grants ag WHERE ag.student_id=user_id AND ag.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND ag.granted
  )
) WITH CHECK (EXISTS (SELECT 1 FROM crm.access_grants ag WHERE ag.student_id=user_id AND ag.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND ag.granted));

CREATE POLICY applications_guide_crm_read ON admissions.applications FOR SELECT USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs WHERE cs.student_id=applications.student_id AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY users_guide_acquired_contact ON platform.users FOR SELECT USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.leads l JOIN crm.lead_acquisitions a ON a.lead_id=l.id
    WHERE l.student_id=users.id AND a.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY crm_students_student_payment_lock ON crm.crm_students FOR UPDATE USING (
  student_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND stage='payment_pending'
) WITH CHECK (
  student_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid AND stage='locked'
);
CREATE POLICY stage_log_student_payment_insert ON crm.crm_stage_log FOR INSERT WITH CHECK (
  to_stage='locked' AND changed_by=current_setting('app.current_user_email',true) AND EXISTS (
    SELECT 1 FROM crm.crm_students cs WHERE cs.id=crm_student_id AND cs.student_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY drafts_guide_grant_read ON admissions.application_drafts FOR SELECT USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs JOIN crm.access_grants ag ON ag.student_id=cs.student_id AND ag.guide_id=cs.guide_id AND ag.granted
    WHERE cs.student_email=application_drafts.student_email AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY drafts_guide_grant_insert ON admissions.application_drafts FOR INSERT WITH CHECK (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs JOIN crm.access_grants ag ON ag.student_id=cs.student_id AND ag.guide_id=cs.guide_id AND ag.granted
    WHERE cs.student_email=application_drafts.student_email AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
);
CREATE POLICY drafts_guide_grant_update ON admissions.application_drafts FOR UPDATE USING (
  current_setting('app.current_user_role',true)='guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs JOIN crm.access_grants ag ON ag.student_id=cs.student_id AND ag.guide_id=cs.guide_id AND ag.granted
    WHERE cs.student_email=application_drafts.student_email AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid
  )
) WITH CHECK (
  EXISTS (SELECT 1 FROM crm.crm_students cs JOIN crm.access_grants ag ON ag.student_id=cs.student_id AND ag.guide_id=cs.guide_id AND ag.granted
    WHERE cs.student_email=application_drafts.student_email AND cs.guide_id=NULLIF(current_setting('app.current_user_id',true),'')::uuid)
);

CREATE OR REPLACE FUNCTION crm.fn_guide_upsert_application_draft(p_student_id UUID,p_college_id UUID,p_course_id UUID,p_step SMALLINT,p_data JSONB)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, admissions, pg_temp AS $$
DECLARE v_guide UUID:=NULLIF(current_setting('app.current_user_id',true),'')::uuid; v_email public.CITEXT; v_id UUID;
BEGIN
 IF current_setting('app.current_user_role',true)<>'guide' OR NOT EXISTS (SELECT 1 FROM access_grants WHERE student_id=p_student_id AND guide_id=v_guide AND granted) THEN RAISE EXCEPTION 'active student access grant required' USING ERRCODE='42501'; END IF;
 SELECT student_email INTO v_email FROM crm_students WHERE student_id=p_student_id AND guide_id=v_guide;
 IF v_email IS NULL THEN RAISE EXCEPTION 'student is not enrolled with guide' USING ERRCODE='P0002'; END IF;
 INSERT INTO admissions.application_drafts(student_email,college_id,course_id,step,form_data) VALUES(v_email,p_college_id,p_course_id,p_step,COALESCE(p_data,'{}'::jsonb)) ON CONFLICT(student_email,college_id,course_id) DO UPDATE SET step=EXCLUDED.step,form_data=EXCLUDED.form_data,updated_at=now() RETURNING id INTO v_id;
 RETURN v_id;
END $$;
ALTER FUNCTION crm.fn_guide_upsert_application_draft(UUID,UUID,UUID,SMALLINT,JSONB) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION crm.fn_guide_upsert_application_draft(UUID,UUID,UUID,SMALLINT,JSONB) TO aarvethu_app;

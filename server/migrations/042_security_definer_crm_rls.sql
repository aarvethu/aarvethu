-- 042_security_definer_crm_rls.sql
-- Consultant Platform: FORCE-RLS, append-only ledgers/history, and grant-checked act-as functions.

ALTER TABLE crm.guide_profiles ENABLE ROW LEVEL SECURITY; ALTER TABLE crm.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.wallet_txns ENABLE ROW LEVEL SECURITY; ALTER TABLE crm.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.lead_acquisitions ENABLE ROW LEVEL SECURITY; ALTER TABLE crm.contact_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guidance_requests ENABLE ROW LEVEL SECURITY; ALTER TABLE crm.crm_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.crm_notes ENABLE ROW LEVEL SECURITY; ALTER TABLE crm.crm_stage_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.access_grants ENABLE ROW LEVEL SECURITY; ALTER TABLE crm.lead_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY guide_profiles_public_read ON crm.guide_profiles FOR SELECT USING (true);
CREATE POLICY guide_profiles_own_write ON crm.guide_profiles FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY guide_profiles_admin ON crm.guide_profiles FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY wallets_guide_own ON crm.wallets FOR ALL USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY wallets_admin ON crm.wallets FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY wallet_txns_guide_read ON crm.wallet_txns FOR SELECT USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY wallet_txns_guide_insert ON crm.wallet_txns FOR INSERT WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY wallet_txns_admin ON crm.wallet_txns FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');

CREATE POLICY leads_student_own ON crm.leads FOR ALL USING (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY leads_guide_read ON crm.leads FOR SELECT USING (current_setting('app.current_user_role', true) = 'guide' AND (status = 'open' OR EXISTS (SELECT 1 FROM crm.lead_acquisitions a WHERE a.lead_id = id AND a.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)));
CREATE POLICY leads_guide_update ON crm.leads FOR UPDATE USING (current_setting('app.current_user_role', true) = 'guide' AND status = 'open') WITH CHECK (current_setting('app.current_user_role', true) = 'guide');
CREATE POLICY leads_admin ON crm.leads FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY acquisitions_guide_own ON crm.lead_acquisitions FOR ALL USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY acquisitions_admin ON crm.lead_acquisitions FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY unlocks_guide_read ON crm.contact_unlocks FOR SELECT USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY unlocks_guide_insert ON crm.contact_unlocks FOR INSERT WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY unlocks_admin ON crm.contact_unlocks FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');

CREATE POLICY requests_student_own ON crm.guidance_requests FOR ALL USING (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY requests_guide_own ON crm.guidance_requests FOR ALL USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY requests_admin ON crm.guidance_requests FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY crm_students_participant ON crm.crm_students FOR SELECT USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid OR student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY crm_students_guide_write ON crm.crm_students FOR ALL USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY crm_students_admin ON crm.crm_students FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY crm_notes_read ON crm.crm_notes FOR SELECT USING (EXISTS (SELECT 1 FROM crm.crm_students cs WHERE cs.id = crm_student_id AND (cs.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid OR cs.student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)));
CREATE POLICY crm_notes_insert ON crm.crm_notes FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM crm.crm_students cs WHERE cs.id = crm_student_id AND cs.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid));
CREATE POLICY crm_notes_admin ON crm.crm_notes FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY stage_log_read ON crm.crm_stage_log FOR SELECT USING (EXISTS (SELECT 1 FROM crm.crm_students cs WHERE cs.id = crm_student_id AND (cs.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid OR cs.student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)));
CREATE POLICY stage_log_insert ON crm.crm_stage_log FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM crm.crm_students cs WHERE cs.id = crm_student_id AND cs.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid));
CREATE POLICY stage_log_admin ON crm.crm_stage_log FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY grants_student_own ON crm.access_grants FOR ALL USING (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid) WITH CHECK (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY grants_guide_read ON crm.access_grants FOR SELECT USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY grants_admin ON crm.access_grants FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY lead_events_student_insert ON crm.lead_events FOR INSERT WITH CHECK (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY lead_events_student_read ON crm.lead_events FOR SELECT USING (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY lead_events_admin ON crm.lead_events FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
CREATE POLICY notifications_guide_crm_insert ON engagement.notifications FOR INSERT WITH CHECK (
  current_setting('app.current_user_role', true) = 'guide' AND EXISTS (
    SELECT 1 FROM crm.crm_students cs
    WHERE cs.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
      AND cs.student_email = user_email
  )
);

ALTER TABLE crm.guide_profiles FORCE ROW LEVEL SECURITY; ALTER TABLE crm.wallets FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.wallet_txns FORCE ROW LEVEL SECURITY; ALTER TABLE crm.leads FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.lead_acquisitions FORCE ROW LEVEL SECURITY; ALTER TABLE crm.contact_unlocks FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.guidance_requests FORCE ROW LEVEL SECURITY; ALTER TABLE crm.crm_students FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.crm_notes FORCE ROW LEVEL SECURITY; ALTER TABLE crm.crm_stage_log FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.access_grants FORCE ROW LEVEL SECURITY; ALTER TABLE crm.lead_events FORCE ROW LEVEL SECURITY;

CREATE TRIGGER tr_wallet_txns_no_update BEFORE UPDATE ON crm.wallet_txns FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_wallet_txns_no_delete BEFORE DELETE ON crm.wallet_txns FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_contact_unlocks_no_update BEFORE UPDATE ON crm.contact_unlocks FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_contact_unlocks_no_delete BEFORE DELETE ON crm.contact_unlocks FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_crm_notes_no_update BEFORE UPDATE ON crm.crm_notes FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_crm_notes_no_delete BEFORE DELETE ON crm.crm_notes FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_stage_log_no_update BEFORE UPDATE ON crm.crm_stage_log FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_stage_log_no_delete BEFORE DELETE ON crm.crm_stage_log FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_lead_events_no_update BEFORE UPDATE ON crm.lead_events FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_lead_events_no_delete BEFORE DELETE ON crm.lead_events FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

CREATE OR REPLACE FUNCTION crm.fn_guide_update_student_profile(p_student_id UUID, p_section TEXT, p_data JSONB)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, student, pg_temp AS $$
DECLARE v_guide UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
BEGIN
 IF current_setting('app.current_user_role', true) <> 'guide' OR NOT EXISTS (SELECT 1 FROM access_grants WHERE student_id=p_student_id AND guide_id=v_guide AND granted) THEN RAISE EXCEPTION 'active student access grant required' USING ERRCODE='42501'; END IF;
 IF p_section='personal' THEN UPDATE student_personal SET dob=CASE WHEN p_data?'dob' THEN NULLIF(p_data->>'dob','')::date ELSE dob END, gender=CASE WHEN p_data?'gender' THEN p_data->>'gender' ELSE gender END, address=CASE WHEN p_data?'address' THEN p_data->>'address' ELSE address END, state=CASE WHEN p_data?'state' THEN p_data->>'state' ELSE state END, district=CASE WHEN p_data?'district' THEN p_data->>'district' ELSE district END, city=CASE WHEN p_data?'city' THEN p_data->>'city' ELSE city END, pin=CASE WHEN p_data?'pin' THEN p_data->>'pin' ELSE pin END WHERE user_id=p_student_id;
 ELSIF p_section='academic' THEN UPDATE student_academic SET tenth_pct=CASE WHEN p_data?'tenth' THEN NULLIF(p_data->>'tenth','')::numeric ELSE tenth_pct END, tenth_year=CASE WHEN p_data?'tenth_year' THEN NULLIF(p_data->>'tenth_year','')::smallint ELSE tenth_year END, twelfth_pct=CASE WHEN p_data?'twelfth' THEN NULLIF(p_data->>'twelfth','')::numeric ELSE twelfth_pct END, twelfth_year=CASE WHEN p_data?'twelfth_year' THEN NULLIF(p_data->>'twelfth_year','')::smallint ELSE twelfth_year END, degree=CASE WHEN p_data?'degree' THEN p_data->>'degree' ELSE degree END, entrance_exam=CASE WHEN p_data?'entrance_exam' THEN p_data->>'entrance_exam' ELSE entrance_exam END, marks=CASE WHEN p_data?'marks' THEN p_data->>'marks' ELSE marks END WHERE user_id=p_student_id;
 ELSIF p_section='preferences' THEN UPDATE student_preferences SET course=CASE WHEN p_data?'course' THEN p_data->>'course' ELSE course END, stream=CASE WHEN p_data?'stream' THEN p_data->>'stream' ELSE stream END, degree=CASE WHEN p_data?'degree' THEN p_data->>'degree' ELSE degree END, interest_course=CASE WHEN p_data?'interest_course' THEN p_data->>'interest_course' ELSE interest_course END, budget=CASE WHEN p_data?'budget' THEN p_data->>'budget' ELSE budget END, hostel=CASE WHEN p_data?'hostel' THEN p_data->>'hostel' ELSE hostel END, placement=CASE WHEN p_data?'placement' THEN p_data->>'placement' ELSE placement END, study_mode=CASE WHEN p_data?'study_mode' THEN p_data->>'study_mode' ELSE study_mode END, career_interests=CASE WHEN p_data?'career_interests' THEN p_data->>'career_interests' ELSE career_interests END WHERE user_id=p_student_id;
 ELSE RAISE EXCEPTION 'invalid profile section' USING ERRCODE='22023'; END IF;
END $$;

CREATE OR REPLACE FUNCTION crm.fn_guide_student_profile(p_student_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, student, pg_temp AS $$
DECLARE v_guide UUID:=NULLIF(current_setting('app.current_user_id',true),'')::uuid; v_result JSONB;
BEGIN
 IF current_setting('app.current_user_role',true)<>'guide' OR NOT (
   EXISTS (SELECT 1 FROM access_grants WHERE student_id=p_student_id AND guide_id=v_guide AND granted) OR
   EXISTS (SELECT 1 FROM crm_students WHERE student_id=p_student_id AND guide_id=v_guide)
 ) THEN RAISE EXCEPTION 'guide enrollment or active access grant required' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object(
   'user_id',p_student_id,
   'personal',jsonb_build_object('dob',COALESCE(p.dob::text,''),'gender',COALESCE(p.gender,''),'address',COALESCE(p.address,''),'state',COALESCE(p.state,''),'district',COALESCE(p.district,''),'city',COALESCE(p.city,''),'pin',COALESCE(p.pin,'')),
   'academic',jsonb_build_object('tenth',COALESCE(a.tenth_pct::text,''),'tenth_year',COALESCE(a.tenth_year::text,''),'twelfth',COALESCE(a.twelfth_pct::text,''),'twelfth_year',COALESCE(a.twelfth_year::text,''),'degree',COALESCE(a.degree,''),'entrance_exam',COALESCE(a.entrance_exam,''),'marks',COALESCE(a.marks,'')),
   'preferences',jsonb_build_object('course',COALESCE(pr.course,''),'stream',COALESCE(pr.stream,''),'degree',COALESCE(pr.degree,''),'interest_course',COALESCE(pr.interest_course,''),'states',COALESCE(pr.preferred_states,'{}'),'cities',COALESCE(pr.preferred_cities,'{}'),'budget',COALESCE(pr.budget,''),'hostel',COALESCE(pr.hostel,''),'study_mode',COALESCE(pr.study_mode,''),'career_interests',COALESCE(pr.career_interests,''))
 ) INTO v_result FROM student_personal p JOIN student_academic a USING(user_id) JOIN student_preferences pr USING(user_id) WHERE p.user_id=p_student_id;
 RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION crm.fn_guide_upsert_application_draft(p_student_id UUID,p_college_id UUID,p_course_id UUID,p_step SMALLINT,p_data JSONB)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, admissions, platform, pg_temp AS $$
DECLARE v_guide UUID:=NULLIF(current_setting('app.current_user_id',true),'')::uuid; v_email public.CITEXT; v_id UUID;
BEGIN
 IF current_setting('app.current_user_role',true)<>'guide' OR NOT EXISTS (SELECT 1 FROM access_grants WHERE student_id=p_student_id AND guide_id=v_guide AND granted) THEN RAISE EXCEPTION 'active student access grant required' USING ERRCODE='42501'; END IF;
 SELECT email INTO v_email FROM platform.users WHERE id=p_student_id AND role='student' AND NOT suspended;
 IF v_email IS NULL THEN RAISE EXCEPTION 'student not found' USING ERRCODE='P0002'; END IF;
 INSERT INTO admissions.application_drafts(student_email,college_id,course_id,step,form_data) VALUES(v_email,p_college_id,p_course_id,p_step,COALESCE(p_data,'{}'::jsonb)) ON CONFLICT(student_email,college_id,course_id) DO UPDATE SET step=EXCLUDED.step,form_data=EXCLUDED.form_data,updated_at=now() RETURNING id INTO v_id;
 RETURN v_id;
END $$;
CREATE OR REPLACE FUNCTION crm.fn_guide_reveal_contact(p_lead_id UUID,p_kind TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, platform, pg_temp AS $$
DECLARE v_guide UUID:=NULLIF(current_setting('app.current_user_id',true),'')::uuid; v_mobile TEXT;
BEGIN
 IF current_setting('app.current_user_role',true)<>'guide' OR p_kind NOT IN ('call','share') OR NOT EXISTS (SELECT 1 FROM lead_acquisitions WHERE lead_id=p_lead_id AND guide_id=v_guide) THEN RAISE EXCEPTION 'acquired lead required' USING ERRCODE='42501'; END IF;
 SELECT u.mobile INTO v_mobile FROM leads l JOIN platform.users u ON u.id=l.student_id WHERE l.id=p_lead_id;
 IF v_mobile IS NULL THEN RAISE EXCEPTION 'student contact unavailable' USING ERRCODE='P0002'; END IF;
 INSERT INTO contact_unlocks(lead_id,guide_id,kind) VALUES(p_lead_id,v_guide,p_kind);
 UPDATE lead_acquisitions SET contact_revealed=true,revealed_at=COALESCE(revealed_at,now()) WHERE lead_id=p_lead_id AND guide_id=v_guide;
 RETURN v_mobile;
END $$;
CREATE OR REPLACE FUNCTION crm.fn_guide_application_draft(p_student_id UUID,p_draft_id UUID)
RETURNS TABLE(id UUID,student_id UUID,college_id UUID,course_id UUID,step SMALLINT,data JSONB)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, admissions, platform, pg_temp AS $$
DECLARE v_guide UUID:=NULLIF(current_setting('app.current_user_id',true),'')::uuid; v_email public.CITEXT;
BEGIN
 IF current_setting('app.current_user_role',true)<>'guide' OR NOT EXISTS (SELECT 1 FROM access_grants WHERE access_grants.student_id=p_student_id AND guide_id=v_guide AND granted) THEN RAISE EXCEPTION 'active student access grant required' USING ERRCODE='42501'; END IF;
 SELECT email INTO v_email FROM platform.users WHERE platform.users.id=p_student_id AND role='student';
 RETURN QUERY SELECT d.id,p_student_id,d.college_id,d.course_id,d.step,d.form_data FROM admissions.application_drafts d WHERE d.id=p_draft_id AND d.student_email=v_email;
END $$;
CREATE OR REPLACE FUNCTION crm.fn_payment_lock_student(p_student_email public.CITEXT)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, platform, pg_temp AS $$
DECLARE v_user_id UUID:=NULLIF(current_setting('app.current_user_id',true),'')::uuid;
BEGIN
 IF current_setting('app.current_user_role',true)<>'student' OR NOT EXISTS (
   SELECT 1 FROM platform.users WHERE id=v_user_id AND email=p_student_email AND role='student'
 ) THEN RAISE EXCEPTION 'student payment identity mismatch' USING ERRCODE='42501'; END IF;
 WITH moved AS (
   UPDATE crm.crm_students SET stage='locked',last_activity_at=now()
   WHERE student_id=v_user_id AND student_email=p_student_email AND stage='payment_pending'
   RETURNING id
 )
 INSERT INTO crm.crm_stage_log(crm_student_id,from_stage,to_stage,changed_by)
 SELECT id,'payment_pending','locked',p_student_email FROM moved;
END $$;
ALTER FUNCTION crm.fn_guide_update_student_profile(UUID,TEXT,JSONB) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_student_profile(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_upsert_application_draft(UUID,UUID,UUID,SMALLINT,JSONB) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_reveal_contact(UUID,TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_application_draft(UUID,UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_payment_lock_student(public.CITEXT) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION crm.fn_guide_update_student_profile(UUID,TEXT,JSONB) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_student_profile(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_upsert_application_draft(UUID,UUID,UUID,SMALLINT,JSONB) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_reveal_contact(UUID,TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_application_draft(UUID,UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_payment_lock_student(public.CITEXT) TO aarvethu_app;

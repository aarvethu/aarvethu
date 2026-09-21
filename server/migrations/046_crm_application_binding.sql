-- 046_crm_application_binding.sql
-- ARCHITECTURE.md §14 guide act-as and payment handback: bind each CRM row to
-- its real application and lock only the paid application (legacy NULL fallback).

ALTER TABLE crm.crm_students
    ADD COLUMN active_application_id UUID REFERENCES admissions.applications(id);
CREATE INDEX idx_crm_students_active_application ON crm.crm_students(active_application_id)
    WHERE active_application_id IS NOT NULL;

DROP FUNCTION crm.fn_payment_lock_student(public.CITEXT);

CREATE OR REPLACE FUNCTION crm.fn_payment_lock_application(
    p_student_email public.CITEXT,
    p_application_id UUID
)
RETURNS TABLE(crm_student_id UUID, guide_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE v_user_id UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'student' OR NOT EXISTS (
        SELECT 1 FROM platform.users u
        WHERE u.id = v_user_id AND u.email = p_student_email AND u.role = 'student'
    ) OR NOT EXISTS (
        SELECT 1 FROM admissions.applications a
        WHERE a.id = p_application_id AND a.student_id = v_user_id
          AND a.student_email = p_student_email
    ) THEN
        RAISE EXCEPTION 'student payment identity mismatch' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH moved AS (
        UPDATE crm.crm_students cs
        SET stage = 'locked', last_activity_at = now()
        WHERE cs.student_id = v_user_id
          AND cs.student_email = p_student_email
          AND cs.stage = 'payment_pending'
          AND (cs.active_application_id = p_application_id OR cs.active_application_id IS NULL)
        RETURNING cs.id, cs.guide_id
    ), logged AS (
        INSERT INTO crm.crm_stage_log(crm_student_id, from_stage, to_stage, changed_by)
        SELECT m.id, 'payment_pending', 'locked', p_student_email FROM moved m
    )
    SELECT m.id, m.guide_id FROM moved m;
END $$;

CREATE OR REPLACE FUNCTION crm.fn_guide_submit_application(
    p_student_id UUID,
    p_draft_id UUID,
    p_form_data JSONB
)
RETURNS TABLE(application_id UUID, app_number TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_guide UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_crm_id UUID;
    v_email public.CITEXT;
    v_stage public.crm_stage;
    v_college UUID;
    v_course UUID;
    v_number TEXT;
    v_application UUID;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'guide' OR NOT EXISTS (
        SELECT 1 FROM crm.access_grants ag
        WHERE ag.student_id = p_student_id AND ag.guide_id = v_guide AND ag.granted
    ) THEN
        RAISE EXCEPTION 'active student access grant required' USING ERRCODE = '42501';
    END IF;

    SELECT cs.id, cs.student_email, cs.stage
    INTO v_crm_id, v_email, v_stage
    FROM crm.crm_students cs
    WHERE cs.student_id = p_student_id AND cs.guide_id = v_guide
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'student is not enrolled with guide' USING ERRCODE = 'P0002';
    END IF;
    IF v_stage NOT IN ('forms', 'submitted', 'payment_pending') THEN
        RAISE EXCEPTION 'CRM stage must be forms or later' USING ERRCODE = '22023';
    END IF;

    SELECT d.college_id, d.course_id INTO v_college, v_course
    FROM admissions.application_drafts d
    WHERE d.id = p_draft_id AND d.student_email = v_email
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'application draft not found' USING ERRCODE = 'P0002';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM catalog.courses co
        WHERE co.id = v_course AND co.college_id = v_college
          AND NOT co.archived AND co.admission_open
    ) THEN
        RAISE EXCEPTION 'course is not open for applications' USING ERRCODE = '22023';
    END IF;

    UPDATE admissions.application_drafts
    SET form_data = COALESCE(p_form_data, form_data), step = 5, updated_at = now()
    WHERE id = p_draft_id;

    v_number := 'ARV-APP-' || upper(substr(encode(public.gen_random_bytes(6), 'hex'), 1, 8));
    INSERT INTO admissions.applications(
        app_number, student_id, student_email, college_id, course_id, status
    ) VALUES (
        v_number, p_student_id, v_email, v_college, v_course, 'submitted'
    ) RETURNING id INTO v_application;

    INSERT INTO admissions.application_timeline(
        application_id, status, note, actor_email, actor_role
    )
    SELECT v_application, 'submitted', 'Application submitted by Student Guide', u.email, 'guide'
    FROM platform.users u WHERE u.id = v_guide;

    UPDATE crm.crm_students
    SET active_application_id = v_application, stage = 'submitted', last_activity_at = now()
    WHERE id = v_crm_id;
    INSERT INTO crm.crm_stage_log(crm_student_id, from_stage, to_stage, changed_by)
    SELECT v_crm_id, v_stage, 'submitted', u.email FROM platform.users u WHERE u.id = v_guide;
    DELETE FROM admissions.application_drafts WHERE id = p_draft_id;

    RETURN QUERY SELECT v_application, v_number;
END $$;

ALTER FUNCTION crm.fn_payment_lock_application(public.CITEXT, UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_submit_application(UUID, UUID, JSONB) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_payment_lock_application(public.CITEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_guide_submit_application(UUID, UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_payment_lock_application(public.CITEXT, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_submit_application(UUID, UUID, JSONB) TO aarvethu_app;

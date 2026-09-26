-- 058_college_applicant_profile.sql
-- Lazy, ownership-checked applicant profile for the college review popup
-- (user-directed plan 2026-09-26).
--
-- The applications grid needs only ~8 display fields per card; the "View details"
-- dialog needs the full applicant profile. Rather than fatten the list query and
-- load every profile on every page, the dialog fetches ONE application's profile
-- on demand. The function is SECURITY DEFINER and guarded exactly like
-- catalog.fn_college_app_contact (055): it requires the college role AND that the
-- application belongs to the caller's college, otherwise it returns no row.
--
-- The mobile is masked/revealed by the SAME catalog.contact_reveals lookup as
-- 055, so the card and the dialog can never disagree about whether the number was
-- unlocked. No platform.users.id is ever returned — the display code
-- (platform.users.student_id, ARV-STU-…) is.
--
-- Depends on 004 (platform.users), 005 (catalog.colleges), 006 (student),
-- 007 (admissions), 055 (contact_reveals + owner/grant pattern).

CREATE OR REPLACE FUNCTION catalog.fn_college_applicant_profile(p_application UUID)
RETURNS TABLE(
    full_name              TEXT,
    student_code           TEXT,
    email                  TEXT,
    mobile                 TEXT,
    mobile_revealed        BOOLEAN,
    dob                    TEXT,
    gender                 TEXT,
    address                TEXT,
    state                  TEXT,
    district               TEXT,
    city                   TEXT,
    pin                    TEXT,
    tenth_pct              TEXT,
    tenth_year             TEXT,
    twelfth_pct            TEXT,
    twelfth_year           TEXT,
    diploma                TEXT,
    degree_academic        TEXT,
    entrance_exam          TEXT,
    marks                  TEXT,
    profile_completion_pct SMALLINT,
    pref_course            TEXT,
    stream                 TEXT,
    degree_pref            TEXT,
    interest_course        TEXT,
    preferred_states       TEXT[],
    preferred_cities       TEXT[],
    budget                 TEXT,
    hostel                 TEXT,
    placement              TEXT,
    study_mode             TEXT,
    career_interests       TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, student, admissions, pg_temp
AS $$
DECLARE
    v_college UUID := NULLIF(current_setting('app.current_college_id', true), '')::uuid;
    v_user    UUID;
    v_mobile  TEXT;
    v_hidden  BOOLEAN;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'college' THEN
        RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
    END IF;

    -- Resolve the applicant only when the application belongs to this college.
    SELECT a.student_id INTO v_user
    FROM admissions.applications a
    WHERE a.id = p_application AND a.college_id = v_college;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT u.mobile INTO v_mobile FROM platform.users u WHERE u.id = v_user;

    -- Masked by default; revealed only when the college already spent credits on
    -- this application (catalog.contact_reveals) — identical to 055.
    SELECT NOT EXISTS (
        SELECT 1 FROM catalog.contact_reveals
        WHERE application_id = p_application AND college_id = v_college
    ) INTO v_hidden;

    IF v_hidden THEN
        v_mobile := CASE WHEN v_mobile IS NULL OR length(v_mobile) < 4 THEN '••••••'
                         ELSE substr(v_mobile, 1, 2) || '••••••' || right(v_mobile, 2) END;
    END IF;

    RETURN QUERY
    SELECT
        COALESCE(u.name, ''),
        COALESCE(u.student_id, ''),
        COALESCE(u.email::text, ''),
        COALESCE(v_mobile, ''),
        NOT v_hidden,
        COALESCE(p.dob::text, ''),
        COALESCE(p.gender, ''),
        COALESCE(p.address, ''),
        COALESCE(p.state, ''),
        COALESCE(p.district, ''),
        COALESCE(p.city, ''),
        COALESCE(p.pin, ''),
        COALESCE(ac.tenth_pct::text, ''),
        COALESCE(ac.tenth_year::text, ''),
        COALESCE(ac.twelfth_pct::text, ''),
        COALESCE(ac.twelfth_year::text, ''),
        COALESCE(ac.diploma, ''),
        COALESCE(ac.degree, ''),
        COALESCE(ac.entrance_exam, ''),
        COALESCE(ac.marks, ''),
        COALESCE(pr.profile_completion_pct, 0::smallint),
        COALESCE(pf.course, ''),
        COALESCE(pf.stream, ''),
        COALESCE(pf.degree, ''),
        COALESCE(pf.interest_course, ''),
        COALESCE(pf.preferred_states, '{}'),
        COALESCE(pf.preferred_cities, '{}'),
        COALESCE(pf.budget, ''),
        COALESCE(pf.hostel, ''),
        COALESCE(pf.placement, ''),
        COALESCE(pf.study_mode, ''),
        COALESCE(pf.career_interests, '')
    FROM platform.users u
    LEFT JOIN student.student_profiles   pr ON pr.user_id = u.id
    LEFT JOIN student.student_personal   p  ON p.user_id  = u.id
    LEFT JOIN student.student_academic   ac ON ac.user_id = u.id
    LEFT JOIN student.student_preferences pf ON pf.user_id = u.id
    WHERE u.id = v_user;
END $$;

ALTER FUNCTION catalog.fn_college_applicant_profile(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION catalog.fn_college_applicant_profile(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.fn_college_applicant_profile(UUID) TO aarvethu_app;
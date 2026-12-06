-- 105_v4_public_guide_offer_profile.sql
-- V4.0 Batch 1 (user-directed 2026-12-06): the public "Student Guides" table
-- also needs the guide's rating, experience and focus areas so a student can
-- compare concessions meaningfully. A RETURNS TABLE change needs a drop and
-- recreate; 104 is never edited.
DROP FUNCTION IF EXISTS crm.fn_public_guide_offers(UUID);

CREATE FUNCTION crm.fn_public_guide_offers(p_college UUID)
RETURNS TABLE (
    id                  TEXT,
    guide_name          TEXT,
    guide_code          TEXT,
    rating_avg          NUMERIC,
    rating_count        INT,
    experience_years    INT,
    specialties         TEXT[],
    course_label        TEXT,
    department          TEXT,
    official_fee        NUMERIC,
    concession_amount   NUMERIC,
    student_payable_fee NUMERIC,
    validity_to         DATE,
    terms               TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, crm, platform, catalog
AS $$
    SELECT o.id::text,
           COALESCE(gp.display_name, u.display_name, ''),
           COALESCE(gp.guide_code, ''),
           COALESCE(gp.rating_avg, 0),
           COALESCE(gp.rating_count, 0),
           COALESCE(gp.experience_years, 0),
           COALESCE(gp.specialties, '{}'),
           o.course_label,
           o.department,
           o.official_fee,
           o.concession_amount,
           o.student_payable_fee,
           o.validity_to,
           o.terms
      FROM crm.guide_fee_offers o
      JOIN platform.users u ON u.id = o.guide_id
      LEFT JOIN crm.guide_profiles gp ON gp.user_id = o.guide_id
     WHERE o.college_id = p_college
       AND o.status = 'approved'
       AND o.validity_to >= CURRENT_DATE
     ORDER BY o.student_payable_fee ASC, o.created_at DESC;
$$;

ALTER FUNCTION crm.fn_public_guide_offers(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_public_guide_offers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_public_guide_offers(UUID) TO aarvethu_app;

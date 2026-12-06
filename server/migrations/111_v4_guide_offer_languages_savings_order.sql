-- 111_v4_guide_offer_languages_savings_order.sql
-- V4.0 (user-directed 2026-12-07): the public "Student Guides" list must show
-- each guide's spoken languages and an active sponsored label, and it must rank
-- the biggest saving first instead of newest-first. Guide languages and the
-- sponsorship flag are guide-profile attributes; the ordering is applied in the
-- public read function. 105 is never edited (migrations are append-only).

ALTER TABLE crm.guide_profiles
    ADD COLUMN IF NOT EXISTS languages TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE crm.guide_profiles
    ADD COLUMN IF NOT EXISTS sponsored BOOLEAN NOT NULL DEFAULT false;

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
    languages           TEXT[],
    sponsored           BOOLEAN,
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
           COALESCE(gp.languages, '{}'),
           COALESCE(gp.sponsored, false),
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
     ORDER BY (o.official_fee - o.student_payable_fee) DESC,
              COALESCE(gp.sponsored, false) DESC,
              COALESCE(gp.verified, false) DESC,
              o.created_at DESC;
$$;

ALTER FUNCTION crm.fn_public_guide_offers(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_public_guide_offers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_public_guide_offers(UUID) TO aarvethu_app;

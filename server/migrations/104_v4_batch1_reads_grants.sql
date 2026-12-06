-- 104_v4_batch1_reads_grants.sql
-- V4.0 Batch 1 follow-up (user-directed 2026-12-06): read paths and grants for
-- the objects created by 103. Forward-only; 103 is never edited.
--
-- Why definer functions: the mapping lists join platform.users (guide name) and
-- catalog.colleges (college name) while 103 puts FORCE RLS on
-- crm.guide_college_mappings. A college session cannot see a guide's user row,
-- and the anonymous profile has no role setting at all, so the plain joins
-- would return blank names or no rows. Each function projects only the columns
-- the screen shows and is granted to the app role; every write still goes
-- through the RLS-scoped table path.

GRANT SELECT, INSERT, UPDATE, DELETE ON crm.guide_college_mappings TO aarvethu_app;
GRANT SELECT ON crm.guide_fee_offers TO aarvethu_app;

-- ── approved concession table for one public college profile ────────────────
CREATE OR REPLACE FUNCTION crm.fn_public_guide_offers(p_college UUID)
RETURNS TABLE (
    id                  TEXT,
    guide_name          TEXT,
    guide_code          TEXT,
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
    SELECT o.id::text AS id,
           COALESCE(gp.display_name, u.display_name, ''),
           COALESCE(gp.guide_code, ''),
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

-- ── mapping list, guide side ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION crm.fn_guide_mappings(p_guide UUID)
RETURNS TABLE (
    id           TEXT,
    guide_id     TEXT,
    guide_name   TEXT,
    guide_code   TEXT,
    college_id   TEXT,
    college_name TEXT,
    department   TEXT,
    kind         TEXT,
    status       TEXT,
    note         TEXT,
    decided_at   TEXT,
    created_at   TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, crm, platform, catalog
AS $$
    SELECT m.id::text, m.guide_id::text,
           COALESCE(gp.display_name, u.display_name, ''),
           COALESCE(gp.guide_code, ''),
           m.college_id::text, COALESCE(c.name, ''),
           m.department, m.kind, m.status, m.note,
           COALESCE(to_char(m.decided_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), ''),
           to_char(m.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF')
      FROM crm.guide_college_mappings m
      JOIN platform.users u ON u.id = m.guide_id
      LEFT JOIN crm.guide_profiles gp ON gp.user_id = m.guide_id
      LEFT JOIN catalog.colleges c ON c.id = m.college_id
     WHERE m.guide_id = p_guide
     ORDER BY m.created_at DESC;
$$;

ALTER FUNCTION crm.fn_guide_mappings(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_guide_mappings(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_guide_mappings(UUID) TO aarvethu_app;

-- ── mapping list, college side ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION crm.fn_college_mappings(p_college UUID)
RETURNS TABLE (
    id           TEXT,
    guide_id     TEXT,
    guide_name   TEXT,
    guide_code   TEXT,
    college_id   TEXT,
    college_name TEXT,
    department   TEXT,
    kind         TEXT,
    status       TEXT,
    note         TEXT,
    decided_at   TEXT,
    created_at   TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, crm, platform, catalog
AS $$
    SELECT m.id::text, m.guide_id::text,
           COALESCE(gp.display_name, u.display_name, ''),
           COALESCE(gp.guide_code, ''),
           m.college_id::text, COALESCE(c.name, ''),
           m.department, m.kind, m.status, m.note,
           COALESCE(to_char(m.decided_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), ''),
           to_char(m.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF')
      FROM crm.guide_college_mappings m
      JOIN platform.users u ON u.id = m.guide_id
      LEFT JOIN crm.guide_profiles gp ON gp.user_id = m.guide_id
      LEFT JOIN catalog.colleges c ON c.id = m.college_id
     WHERE m.college_id = p_college
     ORDER BY (m.status = 'pending') DESC, m.created_at DESC;
$$;

ALTER FUNCTION crm.fn_college_mappings(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_college_mappings(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_college_mappings(UUID) TO aarvethu_app;

-- ── guide write path on its own mapping rows ────────────────────────────────
-- 103 declared only SELECT policies; without these a guide cannot declare a
-- mapping or re-request one after a college rejects it.
CREATE POLICY guide_mappings_guide_insert ON crm.guide_college_mappings
    FOR INSERT WITH CHECK (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id = current_setting('app.current_user_id', true)::uuid
    );
CREATE POLICY guide_mappings_guide_update ON crm.guide_college_mappings
    FOR UPDATE USING (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id = current_setting('app.current_user_id', true)::uuid
    );

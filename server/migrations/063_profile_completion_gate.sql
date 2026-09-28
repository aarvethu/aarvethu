-- 063_profile_completion_gate.sql
-- 100% visibility gate + materialized profile completion (user-directed plan
-- 2026-09-28). A verified college is only shown in public listings when its
-- profile is 100% complete; direct /colleges/{id} stays reachable so seeded
-- applications, shared links and support review keep working.
--
-- Three moving parts:
--   1. catalog.colleges.completion_percent — a stored SMALLINT kept in sync by
--      triggers. The AARVETHU score, the profile % bar and the visibility gate
--      all read this ONE number, so they can never disagree.
--   2. catalog.fn_profile_completion(uuid) — the 13 checks in the exact order
--      of MissingSectionLabels (college_portal_service.go), STABLE and NOT
--      SECURITY DEFINER: the invoking role's RLS must apply (it only SELECTs).
--   3. Triggers — a BEFORE INSERT/UPDATE on colleges that mutates NEW
--      (never a second UPDATE, so no self-trigger loop), and AFTER triggers on
--      the eight profile tables that refresh the owning college row.
--
-- The public aggregate functions 027/028/030 are re-created with the same
-- `completion_percent = 100` filter so facet/category/landing counts can never
-- disagree with what search returns (030's comment mandates parity with the
-- SearchColleges filter expression).
--
-- Requires the owner DDL role (it replaces owner-owned SECURITY DEFINER
-- functions); the runner routes it through the maintenance pool.

-- ═══ 1. Stored completion + supporting index ═══
ALTER TABLE catalog.colleges ADD COLUMN IF NOT EXISTS completion_percent SMALLINT NOT NULL DEFAULT 0
    CHECK (completion_percent BETWEEN 0 AND 100);

CREATE INDEX IF NOT EXISTS idx_colleges_completion
    ON catalog.colleges (completion_percent)
    WHERE partner_status = 'verified' AND deleted_at IS NULL;

-- ═══ 2. Completion functions (13 checks, MissingSectionLabels order) ═══
-- The row-based core takes the college's own fields as parameters so the
-- BEFORE trigger can score NEW (the stored row is not yet written during a
-- BEFORE UPDATE). fn_profile_completion(uuid) reads the stored row for the
-- extension-table AFTER triggers and the backfill.
CREATE OR REPLACE FUNCTION catalog.fn_profile_completion_row(
    p_college            UUID,
    p_name               TEXT,
    p_institution_type   TEXT,
    p_ownership          TEXT,
    p_established_year   INT,
    p_state              TEXT,
    p_city               TEXT,
    p_address            TEXT,
    p_startup_flags      JSONB,
    p_career_flags       JSONB,
    p_logo_url           TEXT,
    p_image_url          TEXT
) RETURNS SMALLINT
LANGUAGE sql
STABLE
SET search_path = catalog, pg_temp
AS $$
    SELECT COALESCE(ROUND(100.0 * (
        -- 1. Basic details
        CASE WHEN COALESCE(p_name, '') <> '' AND COALESCE(p_institution_type, '') <> ''
                  AND COALESCE(p_ownership, '') <> ''
                  AND p_established_year IS NOT NULL AND p_established_year > 0 THEN 1 ELSE 0 END
        -- 2. Legal & recognition (any)
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.college_legal l WHERE l.college_id = p_college
                  AND (COALESCE(l.aishe, '') <> '' OR COALESCE(l.ugc, '') <> ''
                       OR COALESCE(l.naac, '') <> '' OR COALESCE(l.aicte, '') <> ''))
             THEN 1 ELSE 0 END
        -- 3. Official representative
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.college_representative r WHERE r.college_id = p_college
                  AND COALESCE(r.name, '') <> '') THEN 1 ELSE 0 END
        -- 4. Location
      + CASE WHEN COALESCE(p_state, '') <> '' AND COALESCE(p_city, '') <> ''
                  AND COALESCE(p_address, '') <> '' THEN 1 ELSE 0 END
        -- 5. Infrastructure (any of library/wifi/hostel_boys)
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.college_infra i WHERE i.college_id = p_college
                  AND (i.library OR i.wifi OR i.hostel_boys)) THEN 1 ELSE 0 END
        -- 6. Courses
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.courses co WHERE co.college_id = p_college
                  AND NOT co.archived) THEN 1 ELSE 0 END
        -- 7. Admission process
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.college_admission a WHERE a.college_id = p_college
                  AND COALESCE(a.eligibility, '') <> '') THEN 1 ELSE 0 END
        -- 8. Placement data
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.college_placement p WHERE p.college_id = p_college
                  AND p.avg_package IS NOT NULL AND p.avg_package > 0) THEN 1 ELSE 0 END
        -- 9. Startup & innovation
      + CASE WHEN COALESCE(p_startup_flags->>'available', '') <> ''
                  AND p_startup_flags->>'available' <> 'not_provided' THEN 1 ELSE 0 END
        -- 10. Career support (any flag true)
      + CASE WHEN EXISTS (SELECT 1 FROM jsonb_each_text(COALESCE(p_career_flags, '{}'::jsonb)) kv
                  WHERE kv.value = 'true') THEN 1 ELSE 0 END
        -- 11. Hostel
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.college_hostel h WHERE h.college_id = p_college)
             THEN 1 ELSE 0 END
        -- 12. Food & mess
      + CASE WHEN EXISTS (SELECT 1 FROM catalog.college_food f WHERE f.college_id = p_college)
             THEN 1 ELSE 0 END
        -- 13. Hero & gallery
      + CASE WHEN COALESCE(p_logo_url, '') <> '' AND COALESCE(p_image_url, '') <> ''
             THEN 1 ELSE 0 END
    ) / 13.0), 0)::smallint;
$$;

CREATE OR REPLACE FUNCTION catalog.fn_profile_completion(p_college UUID)
RETURNS SMALLINT
LANGUAGE sql
STABLE
SET search_path = catalog, pg_temp
AS $$
    SELECT catalog.fn_profile_completion_row(
        c.id, c.name, c.institution_type, c.ownership::text, c.established_year,
        c.state, c.city, c.address, c.startup_flags, c.career_flags, c.logo_url, c.image_url)
    FROM catalog.colleges c
    WHERE c.id = p_college;
$$;

-- ═══ 3. Triggers ═══
-- BEFORE on colleges mutates NEW only, so no second UPDATE is issued and the
-- trigger cannot re-fire itself.
CREATE OR REPLACE FUNCTION catalog.fn_set_college_completion() RETURNS trigger
LANGUAGE plpgsql
SET search_path = catalog, pg_temp
AS $$
BEGIN
    NEW.completion_percent := COALESCE(catalog.fn_profile_completion_row(
        NEW.id, NEW.name, NEW.institution_type, NEW.ownership::text, NEW.established_year,
        NEW.state, NEW.city, NEW.address, NEW.startup_flags, NEW.career_flags, NEW.logo_url, NEW.image_url), 0);
    RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_colleges_completion ON catalog.colleges;
CREATE TRIGGER trg_colleges_completion BEFORE INSERT OR UPDATE ON catalog.colleges
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_set_college_completion();

-- AFTER on each profile table refreshes the owning college row. The BEFORE
-- trigger above recomputes on that UPDATE, so the value is always consistent.
CREATE OR REPLACE FUNCTION catalog.fn_refresh_college_completion() RETURNS trigger
LANGUAGE plpgsql
SET search_path = catalog, pg_temp
AS $$
DECLARE v_college UUID;
BEGIN
    v_college := COALESCE(NEW.college_id, OLD.college_id);
    UPDATE catalog.colleges
    SET completion_percent = COALESCE(catalog.fn_profile_completion(v_college), 0)
    WHERE id = v_college;
    RETURN NULL;
END; $$;

DROP TRIGGER IF EXISTS trg_college_legal_completion ON catalog.college_legal;
CREATE TRIGGER trg_college_legal_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.college_legal
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

DROP TRIGGER IF EXISTS trg_college_representative_completion ON catalog.college_representative;
CREATE TRIGGER trg_college_representative_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.college_representative
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

DROP TRIGGER IF EXISTS trg_college_infra_completion ON catalog.college_infra;
CREATE TRIGGER trg_college_infra_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.college_infra
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

DROP TRIGGER IF EXISTS trg_college_admission_completion ON catalog.college_admission;
CREATE TRIGGER trg_college_admission_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.college_admission
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

DROP TRIGGER IF EXISTS trg_college_placement_completion ON catalog.college_placement;
CREATE TRIGGER trg_college_placement_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.college_placement
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

DROP TRIGGER IF EXISTS trg_college_hostel_completion ON catalog.college_hostel;
CREATE TRIGGER trg_college_hostel_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.college_hostel
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

DROP TRIGGER IF EXISTS trg_college_food_completion ON catalog.college_food;
CREATE TRIGGER trg_college_food_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.college_food
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

DROP TRIGGER IF EXISTS trg_courses_completion ON catalog.courses;
CREATE TRIGGER trg_courses_completion AFTER INSERT OR UPDATE OR DELETE ON catalog.courses
    FOR EACH ROW EXECUTE FUNCTION catalog.fn_refresh_college_completion();

-- ═══ 4. Backfill (owner bypasses FORCE only for the duration, 038 pattern) ═══
ALTER TABLE catalog.colleges NO FORCE ROW LEVEL SECURITY;
UPDATE catalog.colleges SET completion_percent = COALESCE(catalog.fn_profile_completion(id), 0);
ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;

-- ═══ 5. Re-create public aggregates with the same 100% gate ═══
CREATE OR REPLACE FUNCTION platform.fn_public_college_cutoffs()
RETURNS TABLE (
    college_id     UUID,
    name           TEXT,
    city           TEXT,
    state          TEXT,
    entrance_exam  TEXT,
    eligibility    TEXT,
    merit_criteria TEXT,
    cutoff         TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
    SELECT
        c.id, c.name, c.city, c.state,
        a.entrance_exam, a.eligibility, a.merit_criteria, a.cutoff
    FROM catalog.colleges c
    LEFT JOIN catalog.college_admission a ON a.college_id = c.id
    WHERE c.deleted_at IS NULL
      AND c.partner_status = 'verified'
      AND c.completion_percent = 100
      AND (a.cutoff IS NOT NULL AND a.cutoff <> '' OR a.entrance_exam IS NOT NULL AND a.entrance_exam <> '');
$$;

ALTER FUNCTION platform.fn_public_college_cutoffs() OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_public_college_cutoffs() TO aarvethu_app;

CREATE OR REPLACE FUNCTION platform.fn_public_platform_stats()
RETURNS TABLE (
    verified_colleges BIGINT,
    students          BIGINT,
    courses           BIGINT,
    applications      BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, platform, admissions, pg_temp
AS $$
    SELECT
        (SELECT COUNT(*) FROM catalog.colleges
         WHERE partner_status = 'verified' AND deleted_at IS NULL AND completion_percent = 100),
        (SELECT COUNT(*) FROM platform.users
         WHERE role = 'student' AND NOT suspended),
        (SELECT COUNT(*) FROM catalog.courses co
         JOIN catalog.colleges c ON c.id = co.college_id
         WHERE co.archived = false
           AND c.partner_status = 'verified' AND c.deleted_at IS NULL AND c.completion_percent = 100),
        (SELECT COUNT(*) FROM admissions.applications);
$$;

ALTER FUNCTION platform.fn_public_platform_stats() OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_public_platform_stats() TO aarvethu_app;

CREATE OR REPLACE FUNCTION platform.fn_public_search_facets(p_group text)
RETURNS TABLE (value text, count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, platform, pg_temp
AS $$
    SELECT
        CASE
            WHEN p_group = 'course_level' THEN lvl
            ELSE ownership::text
        END AS value,
        COUNT(*) AS count
    FROM (
        SELECT c.id,
            CASE
                WHEN EXISTS (
                    SELECT 1 FROM catalog.courses co
                    WHERE co.college_id = c.id AND NOT co.archived
                      AND co.degree ~* '^(ph\.?d|doctor)'
                ) THEN 'phd'
                WHEN EXISTS (
                    SELECT 1 FROM catalog.courses co
                    WHERE co.college_id = c.id AND NOT co.archived
                      AND co.degree ~* '(diploma|polytechnic)'
                ) THEN 'diploma'
                WHEN EXISTS (
                    SELECT 1 FROM catalog.courses co
                    WHERE co.college_id = c.id AND NOT co.archived
                      AND co.degree ~* '^(m|p\.?g)' AND co.degree !~* '^(mbbs)'
                ) THEN 'pg'
                ELSE 'ug'
            END AS lvl,
            c.ownership
        FROM catalog.colleges c
        WHERE c.partner_status = 'verified' AND c.deleted_at IS NULL
          AND c.completion_percent = 100
    ) s
    WHERE
        (p_group = 'course_level' AND lvl IS NOT NULL)
        OR (p_group = 'ownership')
    GROUP BY
        CASE
            WHEN p_group = 'course_level' THEN lvl
            ELSE ownership::text
        END
    ORDER BY COUNT(*) DESC, 1 ASC
$$;

ALTER FUNCTION platform.fn_public_search_facets(text) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_public_search_facets(text) TO aarvethu_app;

-- 097_v4_college_listing_types.sql
-- V4.0 §13 (user-directed 2026-12-05): two public listing types replace the
-- implicit "verified partner only" catalog.
--   * verified_partner      — a Verified College Partner (partner_status =
--                             'verified' and a complete profile). Online
--                             admission apply is available.
--   * information_listing   — an AARVETHU Information Listing curated from
--                             public data. Publicly searchable and labelled;
--                             guidance only, no online admission.
--
-- Both listing types are public reads. Visibility is expressed once, by the
-- generated column catalog.colleges.is_published, instead of the scattered
-- `partner_status = 'verified'` predicates (RLS, dependent section tables and
-- the public facet counts), so a published Information Listing renders exactly
-- like a partner profile minus the Apply CTA.
--
-- Forward migration only: 010/011/015/018/038/063/086/090 stay untouched
-- (AGENTS.md §3.10). Every statement is idempotent and safe to re-run.

BEGIN;

-- ═══ 1. Listing type ═══
DO $$ BEGIN
    CREATE TYPE public.college_listing_type AS ENUM ('verified_partner', 'information_listing');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ═══ 2. Publication policy columns ═══
-- listing_published is the editorial switch for an Information Listing (an
-- admin publishes a curated record). A Verified Partner needs no switch: its
-- publication follows the existing verified + complete-profile gate.
ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS listing_type public.college_listing_type
        NOT NULL DEFAULT 'information_listing',
    ADD COLUMN IF NOT EXISTS listing_published BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

-- The single public-visibility predicate. Generated, so it cannot drift from
-- the policy when partner_status / completion_percent / listing flags change.
ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN
        GENERATED ALWAYS AS (
            deleted_at IS NULL
            AND (
                (
                    listing_type = 'verified_partner'::public.college_listing_type
                    AND partner_status = 'verified'::public.college_status
                    AND completion_percent = 100
                )
                OR (
                    listing_type = 'information_listing'::public.college_listing_type
                    AND listing_published
                )
            )
        ) STORED;

-- ═══ 3. Backfill existing rows ═══
-- Every row that was already a public verified partner keeps that identity and
-- its visibility; the rest stay unpublished Information Listings until an
-- admin publishes them. Neon owners lack BYPASSRLS, so briefly relax only the
-- FORCE flag for this migration-owned backfill and restore it in the same
-- transaction (same pattern as 038/069).
ALTER TABLE catalog.colleges NO FORCE ROW LEVEL SECURITY;
UPDATE catalog.colleges
SET listing_type = 'verified_partner'
WHERE partner_status = 'verified'
  AND listing_type <> 'verified_partner';
UPDATE catalog.colleges
SET published_at = now()
WHERE is_published AND published_at IS NULL;
ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;

-- ═══ 4. Index for the public catalog read ═══
CREATE INDEX IF NOT EXISTS idx_colleges_is_published
    ON catalog.colleges (listing_type, updated_at DESC)
    WHERE is_published;

-- ═══ 5. Public read RLS — both listing types ═══
ALTER TABLE catalog.colleges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS colleges_public_read ON catalog.colleges;
CREATE POLICY colleges_public_read ON catalog.colleges
    FOR SELECT USING (is_published);

-- Contact details are never public (student consent governs disclosure,
-- V4.0 §0.0); this only adds listing-type publicity to the profile sections.
DROP POLICY IF EXISTS infra_public_read ON catalog.college_infra;
CREATE POLICY infra_public_read ON catalog.college_infra
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_infra.college_id AND c.is_published));

DROP POLICY IF EXISTS hostel_public_read ON catalog.college_hostel;
CREATE POLICY hostel_public_read ON catalog.college_hostel
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_hostel.college_id AND c.is_published));

DROP POLICY IF EXISTS place_public_read ON catalog.college_placement;
CREATE POLICY place_public_read ON catalog.college_placement
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_placement.college_id AND c.is_published));

DROP POLICY IF EXISTS food_public_read ON catalog.college_food;
CREATE POLICY food_public_read ON catalog.college_food
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_food.college_id AND c.is_published));

DROP POLICY IF EXISTS menu_public_read ON catalog.college_food_menu;
CREATE POLICY menu_public_read ON catalog.college_food_menu
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_food_menu.college_id AND c.is_published));

DROP POLICY IF EXISTS legal_public_read ON catalog.college_legal;
CREATE POLICY legal_public_read ON catalog.college_legal
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_legal.college_id AND c.is_published));

DROP POLICY IF EXISTS rep_public_read ON catalog.college_representative;
CREATE POLICY rep_public_read ON catalog.college_representative
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_representative.college_id AND c.is_published));

DROP POLICY IF EXISTS college_photos_public_read ON catalog.college_photos;
CREATE POLICY college_photos_public_read ON catalog.college_photos
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_photos.college_id AND c.is_published));

DROP POLICY IF EXISTS courses_public ON catalog.courses;
CREATE POLICY courses_public ON catalog.courses
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = courses.college_id AND c.is_published));

DROP POLICY IF EXISTS fees_public ON catalog.course_fees;
CREATE POLICY fees_public ON catalog.course_fees
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        JOIN catalog.courses co ON co.id = course_fees.course_id
        WHERE c.id = co.college_id AND c.is_published));

-- catalog.reviews keeps its own `status = 'approved'` public policy from 011;
-- visibility of a review is never widened by the college's listing type.

-- ═══ 6. Facet counts — parity with the search predicate ═══
-- Recreated from 086's definition (the latest writer) with is_published in
-- place of partner_status = 'verified', so each badge counts the same colleges
-- the matching filter returns (AGENTS.md §3.10 count/filter parity rule).
CREATE OR REPLACE FUNCTION platform.fn_public_search_facets(p_group text)
RETURNS TABLE (value text, count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, platform, pg_temp
AS $$
    WITH verified AS (
        SELECT c.id
        FROM catalog.colleges c
        WHERE c.is_published
    ),
    offerings AS (
        SELECT v.id AS college_id, d.degree, d.branch, d.level
        FROM verified v
        JOIN catalog.courses co ON co.college_id = v.id AND NOT co.archived
        JOIN catalog.course_definitions d ON d.id = co.course_definition_id
    )
    SELECT value, COUNT(*)::BIGINT AS count
    FROM (
        SELECT v.id AS college_id, c.ownership::text AS value
        FROM catalog.colleges c
        JOIN verified v ON v.id = c.id
        WHERE p_group = 'ownership'

        UNION ALL
        SELECT DISTINCT college_id, level AS value
        FROM offerings
        WHERE p_group = 'course_level'

        UNION ALL
        SELECT DISTINCT college_id, degree AS value
        FROM offerings
        WHERE p_group = 'degree'

        UNION ALL
        SELECT DISTINCT college_id, branch AS value
        FROM offerings
        WHERE p_group = 'branch'
    ) s
    WHERE value IS NOT NULL AND value <> ''
    GROUP BY value
    ORDER BY COUNT(*) DESC, 1 ASC
$$;

ALTER FUNCTION platform.fn_public_search_facets(text) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION platform.fn_public_search_facets(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.fn_public_search_facets(text) TO aarvethu_app;

COMMENT ON COLUMN catalog.colleges.listing_type IS
    'V4.0 §13: verified_partner (online admission) or information_listing (guidance only).';
COMMENT ON COLUMN catalog.colleges.is_published IS
    'V4.0 §13: the single public-visibility predicate (generated; both listing types).';

COMMIT;

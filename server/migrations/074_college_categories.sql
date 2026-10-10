-- 074_college_categories.sql
-- Admin-managed college categories (user-directed plan 2026-10-10).
--
-- Until now a college's classification was a single free-text
-- catalog.colleges.institution_type column, and the 26 "categories" the web
-- client shows lived only in client/web/src/lib/india.ts (INSTITUTION_TYPES).
-- GET /api/colleges/categories derived them by GROUP BY over verified colleges,
-- so a brand-new category could not exist until a college happened to carry its
-- string, and a college could only ever belong to one.
--
-- This migration makes categories a real Super-Admin-authored taxonomy with
-- many-to-many membership, while keeping institution_type as a derived mirror
-- (the same pattern as min_tuition): the column stays and is written only as the
-- NAME of the college's primary category, so the profile-completion gate
-- (063/064), idx_colleges_search, the config allowlist, adapters.go and the
-- compare picker keep working unchanged with zero churn.
--
--   system.college_categories      — the taxonomy (SELECT-open, admin-write)
--   catalog.college_category_links — N:N membership, exactly one is_primary
--   fn_create_college              — now takes p_category_ids UUID[] (was
--                                    p_institution_type TEXT) and derives the
--                                    mirror + inserts the links
--
-- Owner DDL role required (SECURITY DEFINER fn reassignment + FORCE-RLS seeds);
-- the runner routes 074 through the maintenance pool (cmd/migrate/main.go).

-- ═══ 1. system.college_categories (definition table, 064 pattern) ═══
CREATE TABLE IF NOT EXISTS system.college_categories (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        TEXT        NOT NULL,
    name        TEXT        NOT NULL,
    icon        TEXT        NOT NULL DEFAULT 'university',
    color       TEXT,
    active      BOOLEAN     NOT NULL DEFAULT true,
    sort_order  INT         NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_college_categories_slug UNIQUE (slug),
    CONSTRAINT ck_college_categories_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT ck_college_categories_name CHECK (length(btrim(name)) BETWEEN 2 AND 60),
    CONSTRAINT ck_college_categories_color CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_college_categories_name_lower
    ON system.college_categories (lower(name));

ALTER TABLE system.college_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS college_categories_read ON system.college_categories;
CREATE POLICY college_categories_read ON system.college_categories FOR SELECT USING (true);
DROP POLICY IF EXISTS college_categories_admin ON system.college_categories;
CREATE POLICY college_categories_admin ON system.college_categories FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
ALTER TABLE system.college_categories FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON system.college_categories TO aarvethu_app;

-- ═══ 2. catalog.college_category_links (membership, ≥1 per college) ═══
CREATE TABLE IF NOT EXISTS catalog.college_category_links (
    college_id  UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    category_id UUID        NOT NULL REFERENCES system.college_categories(id) ON DELETE RESTRICT,
    is_primary  BOOLEAN     NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (college_id, category_id)
);
-- category → college is the hot path (tab counts, search filter, pickers); the
-- PK covers college → category. Exactly one primary per college.
CREATE INDEX IF NOT EXISTS idx_college_category_links_category
    ON catalog.college_category_links (category_id, college_id);
CREATE UNIQUE INDEX IF NOT EXISTS uk_college_category_primary
    ON catalog.college_category_links (college_id) WHERE is_primary;

ALTER TABLE catalog.college_category_links ENABLE ROW LEVEL SECURITY;
-- Rows are bare UUIDs; every public read joins the verified+not-deleted colleges
-- filter, so the trust rules stay in the JOIN (db-schema.md §11).
DROP POLICY IF EXISTS category_links_read ON catalog.college_category_links;
CREATE POLICY category_links_read ON catalog.college_category_links FOR SELECT USING (true);
DROP POLICY IF EXISTS category_links_college ON catalog.college_category_links;
CREATE POLICY category_links_college ON catalog.college_category_links FOR ALL
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
    WITH CHECK (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS category_links_admin ON catalog.college_category_links;
CREATE POLICY category_links_admin ON catalog.college_category_links FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
ALTER TABLE catalog.college_category_links FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON catalog.college_category_links TO aarvethu_app;

-- ═══ 3. Seed the 26 categories + backfill every college's primary link ═══
-- Seed data needs the owner to bypass FORCE for the duration (Neon has no
-- BYPASSRLS on the owner); policies are never touched (matching 052/057/064).
ALTER TABLE system.college_categories      NO FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_category_links NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.college_categories (slug, name, sort_order) VALUES
    ('engineering-college',            'Engineering College',            1),
    ('arts-science-college',           'Arts & Science College',         2),
    ('medical-college',                'Medical College',                3),
    ('dental-college',                 'Dental College',                 4),
    ('pharmacy-college',               'Pharmacy College',               5),
    ('nursing-college',                'Nursing College',                6),
    ('law-college',                    'Law College',                    7),
    ('agriculture-college',            'Agriculture College',            8),
    ('veterinary-college',             'Veterinary College',             9),
    ('polytechnic',                    'Polytechnic',                    10),
    ('architecture-college',           'Architecture College',           11),
    ('management-college',             'Management College',             12),
    ('hotel-management-college',       'Hotel Management College',       13),
    ('teacher-education-college',      'Teacher Education College',      14),
    ('design-college',                 'Design College',                 15),
    ('fashion-college',                'Fashion College',                16),
    ('allied-health-sciences-college', 'Allied Health Sciences College', 17),
    ('physiotherapy-college',          'Physiotherapy College',          18),
    ('paramedical-college',            'Paramedical College',            19),
    ('computer-it-college',            'Computer/IT College',            20),
    ('university',                     'University',                     21),
    ('deemed-university',              'Deemed University',              22),
    ('autonomous-college',             'Autonomous College',             23),
    ('government-college',             'Government College',             24),
    ('private-college',                'Private College',                25),
    ('other-higher-education-institution', 'Other Higher Education Institution', 26)
ON CONFLICT (slug) DO NOTHING;

-- Primary link = the category whose name matches the legacy free-text value.
INSERT INTO catalog.college_category_links (college_id, category_id, is_primary)
SELECT c.id, cc.id, true
FROM catalog.colleges c
JOIN system.college_categories cc ON lower(cc.name) = lower(c.institution_type)
WHERE NOT EXISTS (
    SELECT 1 FROM catalog.college_category_links l WHERE l.college_id = c.id
);

-- Any college whose legacy string matched no seeded name falls back to "other".
INSERT INTO catalog.college_category_links (college_id, category_id, is_primary)
SELECT c.id, cc.id, true
FROM catalog.colleges c
CROSS JOIN system.college_categories cc
WHERE cc.slug = 'other-higher-education-institution'
  AND NOT EXISTS (
    SELECT 1 FROM catalog.college_category_links l WHERE l.college_id = c.id
);

ALTER TABLE system.college_categories      FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_category_links FORCE ROW LEVEL SECURITY;

-- ═══ 4. Outer wall: a college can never be left with zero categories ═══
-- A deferred CONSTRAINT trigger (fires at commit) lets the replace path delete
-- and re-insert within one transaction; a plain BEFORE DELETE trigger would
-- block the legitimate "delete all, then insert" ordering. A CHECK cannot
-- express "≥1 child row". A college that no longer exists (hard-delete cascade)
-- is exempt.
CREATE OR REPLACE FUNCTION catalog.fn_guard_category_min_one() RETURNS trigger
LANGUAGE plpgsql
SET search_path = catalog, pg_temp
AS $$
DECLARE
    v_college UUID := COALESCE(NEW.college_id, OLD.college_id);
BEGIN
    IF NOT EXISTS (SELECT 1 FROM catalog.colleges WHERE id = v_college) THEN
        RETURN NULL;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM catalog.college_category_links WHERE college_id = v_college
    ) THEN
        RAISE EXCEPTION 'college_category_min_one' USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS tr_college_category_min_one ON catalog.college_category_links;
CREATE CONSTRAINT TRIGGER tr_college_category_min_one
    AFTER INSERT OR DELETE ON catalog.college_category_links
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW
    EXECUTE FUNCTION catalog.fn_guard_category_min_one();

-- ═══ 5. fn_create_college takes category ids; institution_type is derived ═══
-- Drop the prior 19-arg signature (p_institution_type TEXT in position 3) so
-- fresh and existing DBs converge on the new 18-scalar + UUID[] version.
DROP FUNCTION IF EXISTS platform.fn_create_college(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION platform.fn_create_college(
    p_name               TEXT,
    p_short_name         TEXT,
    p_ownership          TEXT,
    p_state              TEXT,
    p_city               TEXT,
    p_district           TEXT,
    p_locality           TEXT,
    p_pin                TEXT,
    p_address            TEXT,
    p_website            TEXT,
    p_official_email     TEXT,
    p_official_phone     TEXT,
    p_alt_phone          TEXT,
    p_established_year   INT,
    p_rep_name           TEXT,
    p_rep_designation    TEXT,
    p_rep_email          TEXT,
    p_rep_mobile         TEXT,
    p_category_ids       UUID[]
) RETURNS TABLE (college_id UUID, college_code TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, system, pg_temp
AS $$
DECLARE
    new_id    UUID;
    new_code  TEXT;
    v_primary TEXT;
    v_valid   INT;
BEGIN
    -- ≥1 and ≤8 categories, all existing and active (the outer wall; the service
    -- validates too and returns a friendly 4xx).
    IF p_category_ids IS NULL OR array_length(p_category_ids, 1) IS NULL THEN
        RAISE EXCEPTION 'college_category_required' USING ERRCODE = '23514';
    END IF;
    IF array_length(p_category_ids, 1) > 8 THEN
        RAISE EXCEPTION 'college_category_too_many' USING ERRCODE = '23514';
    END IF;
    SELECT count(*) INTO v_valid
    FROM system.college_categories cc
    WHERE cc.id = ANY(p_category_ids) AND cc.active;
    IF v_valid <> array_length(p_category_ids, 1) THEN
        RAISE EXCEPTION 'college_category_invalid' USING ERRCODE = '23503';
    END IF;

    -- The mirror is the NAME of the first (primary) category.
    SELECT cc.name INTO v_primary FROM system.college_categories cc WHERE cc.id = p_category_ids[1];

    -- Mirror reference genCode('CLG') -> 'ARV-CLG-XXXXXXXX' (aarvethu-app-v8.html:340).
    new_code := 'ARV-CLG-' || upper(substr(md5(random()::text), 1, 8));

    INSERT INTO catalog.colleges (
        name, short_name, college_code, institution_type, ownership,
        state, city, district, locality, pin, address, website,
        official_email, official_phone, alt_phone, established_year,
        partner_status, rating, reviews_count, score, sponsored
    )
    VALUES (
        p_name, NULLIF(p_short_name, ''), new_code, v_primary, p_ownership::public.ownership_type,
        p_state, p_city, NULLIF(p_district, ''), NULLIF(p_locality, ''), NULLIF(p_pin, ''), NULLIF(p_address, ''),
        NULLIF(p_website, ''), NULLIF(p_official_email, ''), NULLIF(p_official_phone, ''), NULLIF(p_alt_phone, ''),
        NULLIF(p_established_year, 0),
        'draft', 0, 0, 0, false
    )
    RETURNING id INTO new_id;

    INSERT INTO catalog.college_category_links (college_id, category_id, is_primary)
    SELECT new_id, cid, (cid = p_category_ids[1]) FROM unnest(p_category_ids) AS cid;

    INSERT INTO catalog.college_representative (college_id, name, designation, email, mobile)
    VALUES (new_id, p_rep_name, NULLIF(p_rep_designation, ''), NULLIF(p_rep_email, ''), NULLIF(p_rep_mobile, ''));

    RETURN QUERY SELECT new_id, new_code;
END $$;

ALTER FUNCTION platform.fn_create_college(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT, UUID[]
) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION platform.fn_create_college(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT, UUID[]
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.fn_create_college(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT, UUID[]
) TO aarvethu_app;

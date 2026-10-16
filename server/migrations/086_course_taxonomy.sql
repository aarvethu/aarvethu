-- 086_course_taxonomy.sql
-- Strict course identity: degree + branch + shortform, platform-owned
-- (user-directed plan, 2026-10-16).
--
-- The problem this solves
-- ----------------------
-- catalog.courses stored its identity as free TEXT: a college typed
-- `degree='B.Tech'`, `department='Computer Science'`, `name='B.Tech CSE'`. Three
-- separate copies of the same brittle regex then classified that free text into
-- ug/pg/diploma/phd:
--
--   * internal/domain/catalog/repository.go  SearchColleges   (the ?courseLevel filter)
--   * 030_search_facets.sql                 fn_public_search_facets (the sidebar counts)
--   * 063_profile_completion_gate.sql       the same CASE again inside the public aggregates
--
-- so one typo'd degree ("btech ", "B tech", "BTech") silently produced a filter
-- that disagreed with its own count badge — a student could see "PG · 0" beside
-- colleges the PG filter then returned. Guide lead matching had the same problem
-- in a different shape: it did `co.department ILIKE '%'||specialty||'%'`, so a
-- college renaming "Computer Science" to "CSE Dept" silently unmatched every
-- consultant whose specialty was "Computer Science".
--
-- The fix
-- --------
-- One master table, catalog.course_definitions, holds the whole controlled
-- vocabulary. A college may no longer invent a course: it picks a definition, and
-- the display name / level / duration are DERIVED from that row, never typed.
-- Storing `level` at write time is what makes the three regex copies
-- unnecessary — the filter, the counts and the guide matcher all read one
-- platform-owned value.
--
--   catalog.course_definitions           — the taxonomy (SELECT-open, admin-write)
--   catalog.courses.course_definition_id — the college's pick (FK, RESTRICT)
--
-- Cutover is deliberately two-step (086 additive, 087 strict):
--   086 adds the column, backfills, seeds, and replaces the facets function.
--        Old code ignores the new column; nothing breaks.
--   087 (a separate, later release) sets NOT NULL and retires the legacy
--        name/degree/department/specialization columns. Applying that here would
--        break any still-cached web bundle mid-deploy, so it must wait for the
--        client cutover (see client-web-architecture.md §6.1bi).
--
-- Owner DDL role required (SECURITY DEFINER fn reassignment + FORCE-RLS writes
-- to catalog.courses); the runner routes 086/087 through the maintenance pool
-- (cmd/migrate/main.go needsSuperuser).

-- ═══ 1. catalog.course_definitions ═══
CREATE TABLE IF NOT EXISTS catalog.course_definitions (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    degree      TEXT        NOT NULL,
    branch      TEXT        NOT NULL,
    shortform   TEXT        NOT NULL,
    level       TEXT        NOT NULL,
    duration    TEXT        NOT NULL DEFAULT '3 years',
    active      BOOLEAN     NOT NULL DEFAULT true,
    sort_order  INT         NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- A degree/branch/shortform triple is the identity. The second constraint is
    -- the one search leans on: a shortform is unique WITHIN a degree ("B.Tech
    -- CSE" and "BCA CSE" both being CSE is correct and unambiguous), while the
    -- same shortform under a different degree is fine because every consumer
    -- scopes it by degree.
    CONSTRAINT uk_course_definitions_triple UNIQUE (degree, branch, shortform),
    CONSTRAINT uk_course_definitions_shortform UNIQUE (degree, shortform),
    -- level is TEXT + CHECK rather than an enum: it is a closed four-value
    -- vocabulary the search filter and the facets function read as a plain
    -- string. An enum would need a second migration before it could be used in a
    -- later statement (PostgreSQL cannot use a label in the transaction that
    -- adds it), which is the exact trap 081/083 document.
    CONSTRAINT ck_course_definitions_level CHECK (level IN ('ug','pg','diploma','phd')),
    CONSTRAINT ck_course_definitions_degree CHECK (length(btrim(degree)) BETWEEN 1 AND 40),
    CONSTRAINT ck_course_definitions_branch CHECK (length(btrim(branch)) BETWEEN 1 AND 80),
    -- Uppercase, no spaces: the shortform is displayed inline ("B.Tech CSE") and
    -- matched exactly by guide specialties, so its shape must be constrained.
    CONSTRAINT ck_course_definitions_shortform CHECK (shortform ~ '^[A-Z0-9&.+-]{1,12}$'),
    CONSTRAINT ck_course_definitions_duration CHECK (length(btrim(duration)) BETWEEN 1 AND 40)
);

CREATE INDEX IF NOT EXISTS idx_course_definitions_degree ON catalog.course_definitions (degree, sort_order);
CREATE INDEX IF NOT EXISTS idx_course_definitions_level  ON catalog.course_definitions (level);
CREATE INDEX IF NOT EXISTS idx_course_definitions_active ON catalog.course_definitions (active, sort_order);

-- SELECT-open (the college course picker is a college-role read; the public
-- taxonomy endpoint is public), admin-write only — the same policy shape as
-- system.college_categories (074).
ALTER TABLE catalog.course_definitions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS course_definitions_read ON catalog.course_definitions;
CREATE POLICY course_definitions_read ON catalog.course_definitions FOR SELECT USING (true);
DROP POLICY IF EXISTS course_definitions_admin ON catalog.course_definitions;
CREATE POLICY course_definitions_admin ON catalog.course_definitions FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
ALTER TABLE catalog.course_definitions FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON catalog.course_definitions TO aarvethu_app;

-- ═══ 2. The college's pick ═══
-- ON DELETE RESTRICT, deliberately: deleting a definition a college still offers
-- must fail loudly (the admin console maps 23503 to a 409 telling them to
-- deactivate instead) rather than orphan the offering. Deactivation is the soft
-- path — it hides a definition from the picker while keeping every existing
-- offering valid, which is why 087 can rely on the FK rather than on a
-- never-deleted invariant.
ALTER TABLE catalog.courses ADD COLUMN IF NOT EXISTS course_definition_id UUID
    REFERENCES catalog.course_definitions(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_courses_definition ON catalog.courses (course_definition_id);

-- ═══ 3. The starter taxonomy ═══
-- A pragmatic Indian higher-education starter set so a college can offer the
-- courses it actually teaches on day one. This is DATA, not policy: the Super
-- Admin "Course Catalog" console adds, renames, deactivates and reorders rows at
-- any time without a migration, and nothing in the application hardcodes these
-- strings.
--
-- Branch names deliberately reuse the spellings colleges actually type today
-- ("Computer Science", not "Computer Science & Engineering"), because that is what
-- §4's exact-match backfill matches on and what the public profile already reads
-- most naturally.
INSERT INTO catalog.course_definitions (degree, branch, shortform, level, duration, sort_order) VALUES
    -- ── Engineering (UG) ──
    ('B.Tech',  'Computer Science',        'CSE',   'ug', '4 years', 10),
    ('B.Tech',  'Electronics & Communication', 'ECE', 'ug', '4 years', 20),
    ('B.Tech',  'Mechanical Engineering',   'MECH',  'ug', '4 years', 30),
    ('B.Tech',  'Civil Engineering',        'CIVIL', 'ug', '4 years', 40),
    ('B.Tech',  'Electrical Engineering',   'ELEC',  'ug', '4 years', 50),
    ('B.Tech',  'Information Technology',   'IT',    'ug', '4 years', 60),
    ('B.E.',    'Computer Science',         'CSE',   'ug', '4 years', 70),
    ('B.E.',    'Electronics & Communication', 'ECE', 'ug', '4 years', 80),
    ('B.E.',    'Mechanical Engineering',   'MECH',  'ug', '4 years', 90),
    ('B.E.',    'Civil Engineering',        'CIVIL', 'ug', '4 years', 100),
    -- ── Engineering (PG) ──
    ('M.Tech',  'Computer Science',         'CSE',   'pg', '2 years', 110),
    ('M.Tech',  'Electronics & Communication', 'ECE', 'pg', '2 years', 120),
    ('M.Tech',  'Mechanical Engineering',   'MECH',  'pg', '2 years', 130),
    ('M.Tech',  'Civil Engineering',        'CIVIL', 'pg', '2 years', 140),
    ('M.Tech',  'Power Systems Engineering', 'PPE',  'pg', '2 years', 150),
    -- ── Science ──
    ('B.Sc',    'Computer Science',         'CS',    'ug', '3 years', 160),
    ('B.Sc',    'Physics, Chemistry & Mathematics', 'PCM', 'ug', '3 years', 170),
    ('B.Sc',    'Mathematics',              'MATH',  'ug', '3 years', 180),
    ('B.Sc',    'Physics',                  'PHY',   'ug', '3 years', 190),
    ('B.Sc',    'Chemistry',                'CHEM',  'ug', '3 years', 200),
    ('B.Sc',    'Biology',                  'BIO',   'ug', '3 years', 210),
    ('B.Sc',    'Biotechnology',           'BIOT',  'ug', '3 years', 220),
    ('B.Sc',    'Nursing',                  'NURS',  'ug', '4 years', 230),
    ('M.Sc',    'Computer Science',         'CS',    'pg', '2 years', 240),
    ('M.Sc',    'Mathematics',              'MATH',  'pg', '2 years', 250),
    ('M.Sc',    'Physics',                  'PHY',   'pg', '2 years', 260),
    ('M.Sc',    'Chemistry',                'CHEM',  'pg', '2 years', 270),
    ('M.Sc',    'Nursing',                  'NURS',  'pg', '2 years', 280),
    -- ── Commerce & Management ──
    ('B.Com',   'Commerce',                 'BCOM',  'ug', '3 years', 290),
    ('B.Com',   'Accounting & Finance',     'ACCT',  'ug', '3 years', 300),
    ('M.Com',   'Commerce',                 'MCOM',  'pg', '2 years', 310),
    ('BBA',     'Business Administration',  'BBA',   'ug', '3 years', 320),
    ('MBA',     'Post Graduate Management', 'MBA',   'pg', '2 years', 330),
    -- ── Arts, Humanities & Social Sciences ──
    ('BA',      'English Literature',       'ENG',   'ug', '3 years', 340),
    ('BA',      'History',                  'HIST',  'ug', '3 years', 350),
    ('BA',      'Economics',                'ECON',  'ug', '3 years', 360),
    ('BA',      'Political Science',        'POL',   'ug', '3 years', 370),
    ('BA',      'Sociology',                'SOC',   'ug', '3 years', 380),
    ('BA',      'Psychology',               'PSY',   'ug', '3 years', 390),
    ('BA',      'Media Studies',            'JRN',   'ug', '3 years', 400),
    ('BA',      'Mass Communication',       'MC',    'ug', '3 years', 410),
    ('MA',      'English Literature',       'ENG',   'pg', '2 years', 420),
    ('MA',      'Sociology',                'SOC',   'pg', '2 years', 430),
    -- ── Law ──
    ('LLB',     'Law',                      'LLB',   'ug', '3 years', 440),
    ('BA LLB',  'Law',                      'BALLB', 'ug', '5 years', 450),
    ('LLM',     'Law',                      'LLM',   'pg', '2 years', 460),
    -- ── Medical, Dental, Allied Health ──
    ('MBBS',    'General Medicine',         'MBBS',  'ug', '5 years', 470),
    ('MD',      'General Medicine',         'MD',    'pg', '3 years', 480),
    ('MS',      'General Surgery',          'MS',    'pg', '3 years', 490),
    ('BDS',     'Dental Surgery',           'BDS',   'ug', '5 years', 500),
    ('MDS',     'Dental Surgery',           'MDS',   'pg', '3 years', 510),
    ('BAMS',    'Ayurvedic Medicine & Surgery', 'BAMS', 'ug', '5 years', 520),
    ('BHMS',    'Homeopathic Medicine & Surgery', 'BHMS', 'ug', '5 years', 530),
    ('BPT',     'Physiotherapy',            'BPT',   'ug', '4 years', 540),
    -- ── Pharmacy ──
    ('B.Pharm', 'Pharmacy',                 'PHARM', 'ug', '4 years', 550),
    ('Pharm.D', 'Pharmacy',                 'PHARMD', 'pg', '6 years', 560),
    -- ── Vocational / Diploma ──
    ('Diploma', 'Computer Science',         'DCS',   'diploma', '3 years', 570),
    ('Diploma', 'Electronics',              'DEL',   'diploma', '3 years', 580),
    ('Diploma', 'Mechanical Engineering',   'DMECH', 'diploma', '3 years', 590),
    ('Diploma', 'Civil Engineering',        'DCIVIL', 'diploma', '3 years', 600),
    ('ITI',     'Fitter',                   'FIT',   'diploma', '2 years', 610),
    ('ITI',     'Electrician',              'ELEC',  'diploma', '2 years', 620),
    ('ITI',     'Computer Operator',        'COP',   'diploma', '2 years', 630),
    -- ── Doctoral ──
    ('Ph.D',    'Computer Science',         'CSE',   'phd', '3 years', 640),
    ('Ph.D',    'Management Studies',       'MGT',   'phd', '3 years', 650),
    ('Ph.D',    'Education',                'EDU',   'phd', '3 years', 660)
ON CONFLICT ON CONSTRAINT uk_course_definitions_triple DO NOTHING;

-- ═══ 4. Backfill every existing offering onto a definition ═══
-- catalog.courses is a FORCE-RLS table and on Neon the owner has no BYPASSRLS,
-- so FORCE is toggled off around the writes and re-applied before the file ends
-- (the 067/069 pattern; policies are never touched).
ALTER TABLE catalog.courses NO FORCE ROW LEVEL SECURITY;

-- 4a. Exact match on the pair the college actually typed. This is the expected
--     path for every catalog built by the shipped seed data.
UPDATE catalog.courses co
SET course_definition_id = d.id
FROM catalog.course_definitions d
WHERE co.course_definition_id IS NULL
  AND lower(btrim(d.degree)) = lower(btrim(co.degree))
  AND lower(btrim(d.branch)) = lower(btrim(co.department));

-- 4b. Fallback for a catalog whose free text matches no seeded row: MINT a
--     definition from the row's own values rather than leaving it NULL or
--     aborting the whole migration. Level is classified with the legacy regex so
--     the new search filter keeps classifying exactly what it classified before
--     this migration — a college with a typo'd degree keeps the bucket it had,
--     and the Super Admin sees the odd row in the Course Catalog console and
--     fixes it properly there.
--
--     DISTINCT ON collapses several unmapped courses of the same degree to one
--     candidate (they only differ in a branch that no longer exists), and
--     ON CONFLICT DO NOTHING — with no conflict target, so it absorbs EITHER
--     unique index — means a candidate that collides with a live definition is
--     skipped in favour of that existing row, which §4c then links to.
INSERT INTO catalog.course_definitions (degree, branch, shortform, level, duration)
SELECT DISTINCT ON (v_degree, v_shortform) v_degree, v_branch, v_shortform, v_level, v_duration
FROM (
    SELECT
        COALESCE(initcap(NULLIF(btrim(co.degree), '')), 'Unclassified') AS v_degree,
        COALESCE(NULLIF(btrim(co.department), ''), 'General')            AS v_branch,
        -- LEFT(…,12): the shortform CHECK caps the code at 12 characters, and a
        -- CHECK violation is not something ON CONFLICT can absorb, so an
        -- over-long derived code must be truncated rather than allowed to abort
        -- the whole backfill.
        COALESCE(
            NULLIF(left(upper(regexp_replace(btrim(co.department), '[^A-Za-z0-9]', '', 'g')), 12), ''),
            NULLIF(left(upper(regexp_replace(btrim(co.name),        '[^A-Za-z0-9]', '', 'g')), 12), ''),
            'GEN'
        )                                                                 AS v_shortform,
        CASE
            WHEN co.degree ~* '^(ph\.?d|doctor)'                          THEN 'phd'
            WHEN co.degree ~* '(diploma|polytechnic)'                     THEN 'diploma'
            WHEN co.degree ~* '^(m|p\.?g)' AND co.degree !~* '^(mbbs)'   THEN 'pg'
            ELSE 'ug'
        END                                                               AS v_level,
        COALESCE(NULLIF(btrim(co.duration), ''), '3 years')              AS v_duration
    FROM catalog.courses co
    WHERE co.course_definition_id IS NULL
) raw
ORDER BY v_degree, v_shortform
ON CONFLICT DO NOTHING;

-- 4c. Link the minted rows (degree + shortform, the pair the student actually
--     searches by). A candidate skipped by §4b's conflict already has a live
--     definition to attach to.
UPDATE catalog.courses co
SET course_definition_id = d.id
FROM catalog.course_definitions d
WHERE co.course_definition_id IS NULL
  AND lower(btrim(d.degree)) = lower(COALESCE(initcap(NULLIF(btrim(co.degree), '')), 'Unclassified'))
  AND d.shortform = COALESCE(
        NULLIF(left(upper(regexp_replace(btrim(co.department), '[^A-Za-z0-9]', '', 'g')), 12), ''),
        NULLIF(left(upper(regexp_replace(btrim(co.name),        '[^A-Za-z0-9]', '', 'g')), 12), ''),
        'GEN'
      );

-- 4d. Report anything still unmapped. Zero on any catalog this migration has
--     already repaired once; a non-zero number means §4b could not derive a
--     valid identity and those rows need a hand-made definition before 087 can
--     set NOT NULL. Reported, never raised — a partial repair must not block the
--     additive half of the cutover.
DO $$
DECLARE unmapped INT;
BEGIN
    SELECT count(*) INTO unmapped FROM catalog.courses WHERE course_definition_id IS NULL;
    IF unmapped > 0 THEN
        RAISE NOTICE '086_course_taxonomy: % course row(s) could not be mapped to a definition; add them in the Super Admin Course Catalog before applying 087', unmapped;
    END IF;
END $$;

ALTER TABLE catalog.courses FORCE ROW LEVEL SECURITY;

-- ═══ 5. Derived display mirrors ═══
-- catalog.courses.name / .degree / .duration keep working for every reader that
-- has not cut over yet (063's public aggregates, the completeness gate, an older
-- cached bundle). They are now WRITTEN from the definition rather than typed, so
-- they can no longer drift from the taxonomy. The authoritative relationship is
-- course_definition_id; these columns are deprecated mirrors a later release
-- drops.
UPDATE catalog.courses co
SET
    name     = d.degree || ' ' || d.shortform,
    degree   = d.degree,
    duration = d.duration
FROM catalog.course_definitions d
WHERE d.id = co.course_definition_id
  AND (co.name IS DISTINCT FROM d.degree || ' ' || d.shortform
       OR co.degree IS DISTINCT FROM d.degree
       OR co.duration IS DISTINCT FROM d.duration);

COMMENT ON COLUMN catalog.courses.course_definition_id IS
    'FK to catalog.course_definitions — the strict degree+branch+shortform identity (migration 086). Authoritative.';
COMMENT ON COLUMN catalog.courses.name IS
    'DEPRECATED (migration 086): derived mirror of course_definition_id (degree || '' '' || shortform). Do not type; use course_definition_id.';
COMMENT ON COLUMN catalog.courses.degree IS
    'DEPRECATED (migration 086): derived mirror of course_definition_id.degree. Do not type; use course_definition_id.';
COMMENT ON COLUMN catalog.courses.department IS
    'DEPRECATED (migration 086): free text superseded by course_definition_id.branch. Retained for read-compat until the client cutover.';
COMMENT ON COLUMN catalog.courses.specialization IS
    'DEPRECATED: always empty in practice (seed data) and superseded by course_definition_id.branch.';
COMMENT ON COLUMN catalog.courses.course_code IS
    'Internal row key (c1..cN in seed data, CRS-XXXXXXXX in production). NOT the course shortform and not user-facing.';

-- ═══ 6. One facets function, and it can no longer disagree with the filter ═══
-- Same signature (text) — every caller is unchanged — with three real changes:
--
--   1. course_level reads d.level through the FK. The four-way CASE over
--      free-text degree is gone, so "btech" / "B tech" / "BTech" can no longer
--      split one college across buckets.
--   2. Two new groups, 'degree' and 'branch', feed the new search filters.
--   3. COUNTS ARE NOW COUNT(DISTINCT college) PER VALUE rather than "exactly one
--      bucket per college". This is the real fix for the count/filter
--      disagreement: SearchColleges filters with EXISTS(... d.level = $n), i.e.
--      "this college offers AT LEAST ONE course at this level". A college
--      offering both B.Tech and M.Tech therefore matches BOTH the ug and the pg
--      filter, but the old aggregation could only file it under one bucket — so
--      the badge said 2 and the click returned 3. Counting each level
--      independently makes the badge exactly the length of the result set, by
--      construction, for level, degree and branch alike.
--
-- The verified set stays exactly as 030 defined it (partner_status + deleted_at),
-- so the two sides remain comparable.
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
        WHERE c.partner_status = 'verified' AND c.deleted_at IS NULL
    ),
    offerings AS (
        SELECT v.id AS college_id, d.degree, d.branch, d.level
        FROM verified v
        JOIN catalog.courses co ON co.college_id = v.id AND NOT co.archived
        JOIN catalog.course_definitions d ON d.id = co.course_definition_id
    )
    SELECT value, COUNT(*)::BIGINT AS count
    FROM (
        -- Every branch emits DISTINCT (college, value) pairs; the outer GROUP BY
        -- then counts colleges per value. Deduplicating PER COLLEGE (not per
        -- course) is what makes the number equal the length of the result set the
        -- matching EXISTS filter returns — a college offering both B.Tech CSE and
        -- B.Tech ECE is still ONE "B.Tech" result, and offering B.Tech CSE and
        -- M.Tech CSE is ONE college counted under both "ug" and "pg".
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
-- 154_v4_districts_cities_backfill.sql
-- Prod-safe reference seed for system.reference_districts / system.reference_cities
-- derived from the canonical college directory, then nullable FK backfill on mutable
-- tables with trimmed, case-insensitive matching and alias normalisation.
-- Snapshot columns (colleges/student free text) stay untouched; unmatched rows
-- keep NULL. Fully idempotent: re-running changes nothing.

-- ═══ 1. Canonical uniqueness ═══
CREATE UNIQUE INDEX IF NOT EXISTS uq_reference_district
    ON system.reference_districts (state_name, name);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conrelid = 'system.reference_districts'::regclass AND contype = 'p'
    ) THEN
        ALTER TABLE system.reference_districts ADD CONSTRAINT reference_districts_pkey PRIMARY KEY (id);
    END IF;
END $$;

CREATE OR REPLACE FUNCTION system.fn_canonical_place(p_text TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE lower(btrim(coalesce(p_text, '')))
        WHEN 'trichy'           THEN 'tiruchirappalli'
        WHEN 'tiruchi'          THEN 'tiruchirappalli'
        WHEN 'bangalore'        THEN 'bengaluru'
        WHEN 'bangalore urban'  THEN 'bengaluru urban'
        WHEN 'bangalore rural'  THEN 'bengaluru rural'
        WHEN 'bombay'           THEN 'mumbai'
        WHEN 'madras'           THEN 'chennai'
        WHEN 'calcutta'         THEN 'kolkata'
        WHEN 'mysore'           THEN 'mysuru'
        WHEN 'cochin'           THEN 'kochi'
        WHEN 'ernakulam'        THEN 'kochi'
        WHEN 'trivandrum'       THEN 'thiruvananthapuram'
        WHEN 'pondicherry'      THEN 'puducherry'
        WHEN 'baroda'           THEN 'vadodara'
        WHEN 'poona'            THEN 'pune'
        WHEN 'allahabad'        THEN 'prayagraj'
        WHEN 'gurgaon'          THEN 'gurugram'
        WHEN 'orissa'           THEN 'odisha'
        WHEN 'uttaranchal'      THEN 'uttarakhand'
        ELSE lower(btrim(coalesce(p_text, '')))
    END;
$$;

-- ═══ 2. Seed canonical districts ═══
INSERT INTO system.reference_districts (state_name, name)
SELECT DISTINCT
    initcap(btrim(c.state)) AS state_name,
    initcap(system.fn_canonical_place(c.district)) AS name
FROM catalog.colleges c
WHERE nullif(btrim(c.state), '') IS NOT NULL
  AND nullif(btrim(c.district), '') IS NOT NULL
ON CONFLICT (state_name, name) DO NOTHING;

-- ═══ 3. Seed canonical cities ═══
INSERT INTO system.reference_cities (state_name, district_name, name, is_active)
SELECT DISTINCT
    initcap(btrim(c.state)) AS state_name,
    initcap(system.fn_canonical_place(c.district)) AS district_name,
    initcap(system.fn_canonical_place(c.city)) AS name,
    true
FROM catalog.colleges c
WHERE nullif(btrim(c.state), '') IS NOT NULL
  AND nullif(btrim(c.district), '') IS NOT NULL
  AND nullif(btrim(c.city), '') IS NOT NULL
ON CONFLICT (state_name, district_name, name) DO NOTHING;

-- ═══ 4. Nullable FK columns on mutable tables ═══
ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS district_id INTEGER REFERENCES system.reference_districts(id),
    ADD COLUMN IF NOT EXISTS city_id     INTEGER REFERENCES system.reference_cities(id);

ALTER TABLE student.student_personal
    ADD COLUMN IF NOT EXISTS district_id INTEGER REFERENCES system.reference_districts(id),
    ADD COLUMN IF NOT EXISTS city_id     INTEGER REFERENCES system.reference_cities(id);

CREATE INDEX IF NOT EXISTS idx_colleges_district_id ON catalog.colleges (district_id) WHERE district_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_colleges_city_id ON catalog.colleges (city_id) WHERE city_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_student_personal_district_id ON student.student_personal (district_id) WHERE district_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_student_personal_city_id ON student.student_personal (city_id) WHERE city_id IS NOT NULL;

-- ═══ 5. Backfill catalog.colleges (only NULL targets -> idempotent) ═══
UPDATE catalog.colleges c
SET district_id = d.id
FROM system.reference_districts d
WHERE c.district_id IS NULL
  AND lower(btrim(d.name)) = system.fn_canonical_place(c.district)
  AND lower(btrim(d.state_name)) = lower(btrim(c.state));

UPDATE catalog.colleges c
SET city_id = ci.id
FROM system.reference_cities ci, system.reference_districts rd
WHERE c.city_id IS NULL
  AND rd.id = c.district_id
  AND ci.district_name = rd.name
  AND lower(btrim(ci.name)) = system.fn_canonical_place(c.city)
  AND lower(btrim(ci.state_name)) = lower(btrim(c.state));

-- ═══ 6. Backfill student.student_personal ═══
UPDATE student.student_personal sp
SET district_id = d.id
FROM system.reference_districts d
WHERE sp.district_id IS NULL
  AND lower(btrim(d.name)) = system.fn_canonical_place(sp.district)
  AND (nullif(btrim(sp.state), '') IS NULL OR lower(btrim(d.state_name)) = lower(btrim(sp.state)));

UPDATE student.student_personal sp
SET city_id = ci.id
FROM system.reference_cities ci, system.reference_districts rd
WHERE sp.city_id IS NULL
  AND rd.id = sp.district_id
  AND ci.district_name = rd.name
  AND lower(btrim(ci.name)) = system.fn_canonical_place(sp.city)
  AND (nullif(btrim(sp.state), '') IS NULL OR lower(btrim(ci.state_name)) = lower(btrim(sp.state)));

-- ═══ 8. Public read grants (152 enabled RLS with an open SELECT policy but did
-- not grant the app role; reference data is SELECT-open, admin-only writes) ═══
GRANT SELECT ON system.reference_districts TO aarvethu_app;
GRANT SELECT ON system.reference_cities TO aarvethu_app;

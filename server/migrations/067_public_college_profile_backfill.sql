-- 067_public_college_profile_backfill.sql
-- Repair the public college profiles that the 100% completion visibility gate
-- (063_profile_completion_gate.sql) hides, without touching any real college.
--
-- WHY THIS EXISTS
--   dd26925 ("admission fee cap + 100% completion visibility gate") introduced
--   the `completion_percent = 100` public gate AND fixed server/seed/seed.sql so
--   the four seeded verified colleges reach 100%. But seed.sql is dev-only — its
--   first statement TRUNCATEs the catalog and platform.users — so it can never
--   run against Neon without destroying the one real student, applications,
--   wallets and audit rows. Production was seeded ONCE, before dd26925, with the
--   old profile values. The schema migration went live; the matching data change
--   had no production channel, so every gated list endpoint returned 200 with an
--   empty array (verified_colleges: 0) and the landing/search catalog went dark
--   with zero errors logged.
--
--   This migration is that channel: a numbered, tracked, manually-applicable,
--   production-safe data migration. A data backfill has no guard-tracked schema
--   object, so it is invisible to --verify/--apply-pending — apply it explicitly
--   with --only=067_public_college_profile_backfill.sql (docs/DEPLOYMENT.md §5).
--
-- WHAT IT WRITES (only the four seeded verified demo colleges)
--   1 = 11111111-…01  Meridian Institute of Technology   (hero media)
--   2 = 22222222-…02  Government College of Engineering   (hero media)
--   3 = 33333333-…03  Sundaram Arts & Science College     (hero, location,
--                       representative, placement, hostel, food, startup/career
--                       flags)
--   4 = 44444444-…04  Coastal University of Sciences      (hero, location,
--                       representative, food, startup/career flags)
--   5 = 55555555-…05  New Horizon College of Arts is DELIBERATELY UNTOUCHED — it
--                       is the submitted/unverified incomplete example (54%).
--   Values mirror server/seed/seed.sql (post-dd26925) exactly so the two sources
--   cannot silently drift; keep them in sync when the seed changes.
--
-- SAFETY
--   * Non-destructive and idempotent: every college field is a COALESCE/`IS NULL`
--     on empty, every dependent row is INSERT … WHERE NOT EXISTS, so a real
--     college's console edits (a real value) are never overwritten and a re-run
--     is a no-op. Representative rows with a blank name are repaired in place;
--     a non-blank name is left alone.
--   * RLS: 013_rls_force.sql FORCEs RLS on all five written tables, which binds
--     even the table owner on Neon (no BYPASSRLS). A migration run has no
--     app.current_college_id GUC, so colleges_own / rep_college / … would match
--     0 rows and the "fix" would silently do nothing. FORCE is toggled off for
--     the duration and re-applied at the end (the 063 pattern; never a policy or
--     audit-log change).
--   * Ends with a WARNING (never an abort) listing any verified college still
--     below 100%: a genuine real-world college may legitimately be incomplete,
--     and that must be visible to the operator without failing the run.
--
-- Owner DDL role required (FORCE toggles / writes to owner-owned FORCE-RLS
-- tables); the runner routes 067 through the maintenance pool
-- (cmd/migrate/main.go needsSuperuser).

-- ═══ 1. Un-force RLS so the owner role can write (re-applied in §8) ═══
ALTER TABLE catalog.colleges               NO FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_representative NO FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_placement      NO FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_hostel         NO FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_food           NO FORCE ROW LEVEL SECURITY;

-- ═══ 2. Core fields: hero media + location/content (COALESCE = keep real edits) ═══
UPDATE catalog.colleges AS c
SET image_url      = COALESCE(NULLIF(btrim(c.image_url), ''), v.image_url),
    logo_url       = COALESCE(NULLIF(btrim(c.logo_url), ''), v.logo_url),
    address        = COALESCE(NULLIF(btrim(c.address), ''), v.address),
    locality       = COALESCE(NULLIF(btrim(c.locality), ''), v.locality),
    pin            = COALESCE(NULLIF(btrim(c.pin), ''), v.pin),
    district       = COALESCE(NULLIF(btrim(c.district), ''), v.district),
    description    = COALESCE(NULLIF(btrim(c.description), ''), v.description),
    students_count = COALESCE(NULLIF(c.students_count, 0), v.students_count)
FROM (VALUES
    ('11111111-0000-0000-0000-000000000001'::uuid,
     'https://images.unsplash.com/photo-1564981797816-1043664bf78d?auto=format&fit=crop&w=600&q=80',
     '/images/colleges/mit.svg',
     'NH-544, Kalapatti Road, Coimbatore', 'Kalapatti', '641048', 'Coimbatore',
     'Meridian Institute of Technology is a premier private engineering institution in Coimbatore, Tamil Nadu, established in 1998. We offer UGC-recognized, AICTE-approved undergraduate and postgraduate programs in engineering, technology and management, with state-of-the-art labs, a dedicated placement cell and a thriving innovation ecosystem.',
     2500),
    ('22222222-0000-0000-0000-000000000002'::uuid,
     'https://images.unsplash.com/photo-1607237138185-eedd9c632b0b?auto=format&fit=crop&w=600&q=80',
     '/images/colleges/gce.svg',
     'Salem-Bengaluru Highway, Ammapettai, Salem', 'Ammapettai', '636011', 'Salem',
     NULL::text, NULL::integer),
    ('33333333-0000-0000-0000-000000000003'::uuid,
     'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=600&q=80',
     '/images/colleges/sasc.svg',
     'Thiruparankundram, Madurai', 'Thiruparankundram', '625005', 'Madurai',
     'Sundaram Arts & Science College is a private arts and science college in Madurai, Tamil Nadu, offering undergraduate programmes in commerce, science and the humanities with an active placement and counselling cell.',
     1200),
    ('44444444-0000-0000-0000-000000000004'::uuid,
     'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=600&q=80',
     '/images/colleges/cus.svg',
     'Rushikonda, Visakhapatnam', 'Rushikonda', '530045', 'Visakhapatnam',
     'Coastal University of Sciences is a private university on the Visakhapatnam coast offering science, technology and management programmes with strong industry linkages.',
     1800)
) AS v(id, image_url, logo_url, address, locality, pin, district, description, students_count)
WHERE c.id = v.id;

-- ═══ 3. Startup / career flags: only heal a row whose completion check fails ═══
-- 063's checks: #9 startup_flags->>'available' must be non-empty and not
-- 'not_provided'; #10 career_flags must contain at least one `true`. The old
-- SASC seed had '{"available":"not_provided"}' + '{}' (both fail); CUS was
-- already valid, so it is a harmless no-op.
UPDATE catalog.colleges AS c
SET startup_flags = v.startup_flags
FROM (VALUES
    ('33333333-0000-0000-0000-000000000003'::uuid,
     '{"available":"available","incubation":false,"lab":true,"eCell":true,"mentorship":true,"funding":false,"hackathons":false,"programs":true,"collaboration":false}'::jsonb),
    ('44444444-0000-0000-0000-000000000004'::uuid,
     '{"available":"not_available"}'::jsonb)
) AS v(id, startup_flags)
WHERE c.id = v.id
  AND COALESCE(c.startup_flags->>'available', '') IN ('', 'not_provided');

UPDATE catalog.colleges AS c
SET career_flags = v.career_flags
FROM (VALUES
    ('33333333-0000-0000-0000-000000000003'::uuid,
     '{"counselling":true,"higherStudies":true,"examSupport":true,"internshipAssistance":false,"industryProjects":false,"alumniNetwork":true}'::jsonb),
    ('44444444-0000-0000-0000-000000000004'::uuid,
     '{"counselling":true}'::jsonb)
) AS v(id, career_flags)
WHERE c.id = v.id
  AND NOT EXISTS (
      SELECT 1 FROM jsonb_each_text(COALESCE(c.career_flags, '{}'::jsonb)) kv
      WHERE kv.value = 'true');

-- ═══ 4. Representative rows: repair a blank name in place ═══
UPDATE catalog.college_representative AS r
SET name        = v.name,
    designation = COALESCE(NULLIF(btrim(r.designation), ''), v.designation),
    email       = COALESCE(NULLIF(btrim(r.email), ''), v.email),
    mobile      = COALESCE(NULLIF(btrim(r.mobile), ''), v.mobile),
    department  = COALESCE(NULLIF(btrim(r.department), ''), v.department)
FROM (VALUES
    ('33333333-0000-0000-0000-000000000003'::uuid,
     'Dr. K. Sundaram', 'Principal', 'principal@sasc.demo', '9843312211', 'Administration'),
    ('44444444-0000-0000-0000-000000000004'::uuid,
     'Dr. P. Ramesh', 'Registrar', 'registrar@cus.demo', '9866712345', 'Admissions Office')
) AS v(college_id, name, designation, email, mobile, department)
WHERE r.college_id = v.college_id AND btrim(r.name) = '';

-- ═══ 5. Representative rows: insert when there is no row at all ═══
INSERT INTO catalog.college_representative (college_id, name, designation, email, mobile, department)
SELECT v.college_id, v.name, v.designation, v.email, v.mobile, v.department
FROM (VALUES
    ('33333333-0000-0000-0000-000000000003'::uuid,
     'Dr. K. Sundaram', 'Principal', 'principal@sasc.demo', '9843312211', 'Administration'),
    ('44444444-0000-0000-0000-000000000004'::uuid,
     'Dr. P. Ramesh', 'Registrar', 'registrar@cus.demo', '9866712345', 'Admissions Office')
) AS v(college_id, name, designation, email, mobile, department)
WHERE NOT EXISTS (
    SELECT 1 FROM catalog.college_representative r WHERE r.college_id = v.college_id);

-- ═══ 6. Placement: SASC only (old seed had avg_package NULL → check #8 fails) ═══
INSERT INTO catalog.college_placement (
    college_id, percentage, avg_package, median_package, highest_package, lowest_package,
    students_placed, recruiters, year,
    training_mock_interviews, training_resume_support, training_aptitude,
    training_soft_skills, training_industry_interaction)
SELECT v.college_id, v.percentage, v.avg_package, v.median_package, v.highest_package, v.lowest_package,
       v.students_placed, v.recruiters, v.year,
       v.training_mock_interviews, v.training_resume_support, v.training_aptitude,
       v.training_soft_skills, v.training_industry_interaction
FROM (VALUES
    ('33333333-0000-0000-0000-000000000003'::uuid, 68.00::numeric, 320000::numeric, 300000::numeric,
     900000::numeric, 240000::numeric, 142, ARRAY['TCS','Infosys','Zoho']::text[], '2025-26',
     true, true, false, false, true)
) AS v(college_id, percentage, avg_package, median_package, highest_package, lowest_package,
       students_placed, recruiters, year,
       training_mock_interviews, training_resume_support, training_aptitude,
       training_soft_skills, training_industry_interaction)
WHERE NOT EXISTS (
    SELECT 1 FROM catalog.college_placement p WHERE p.college_id = v.college_id);

-- ═══ 7a. Hostel: SASC only (old seed had no hostel row → check #11 fails) ═══
INSERT INTO catalog.college_hostel (
    college_id, boys_available, boys_capacity, boys_room_types,
    girls_available, girls_capacity, girls_room_types,
    fee, deposit, mess_fee, electricity, laundry, amenities, visitor_rules, curfew,
    distance_from_academic, last_updated, verification_status)
SELECT v.college_id, v.boys_available, v.boys_capacity, v.boys_room_types,
       v.girls_available, v.girls_capacity, v.girls_room_types,
       v.fee, v.deposit, v.mess_fee, v.electricity, v.laundry, v.amenities, v.visitor_rules, v.curfew,
       v.distance_from_academic, v.last_updated, v.verification_status
FROM (VALUES
    ('33333333-0000-0000-0000-000000000003'::uuid, true, 200, ARRAY['Double','Triple']::text[],
     true, 150, ARRAY['Double','Triple']::text[],
     40000::numeric, 5000::numeric, 24000::numeric, 'Included in mess fee', false,
     ARRAY['Study room','CCTV','Security','Resident warden']::text[],
     'Visitors allowed weekends only', '9:30 PM', '8 min walk', '2026-06-15'::date, 'College Provided')
) AS v(college_id, boys_available, boys_capacity, boys_room_types,
       girls_available, girls_capacity, girls_room_types,
       fee, deposit, mess_fee, electricity, laundry, amenities, visitor_rules, curfew,
       distance_from_academic, last_updated, verification_status)
WHERE NOT EXISTS (
    SELECT 1 FROM catalog.college_hostel h WHERE h.college_id = v.college_id);

-- ═══ 7b. Food: SASC + CUS (old seed had no row → check #12 fails) ═══
INSERT INTO catalog.college_food (college_id, options, last_updated)
SELECT v.college_id, v.options, v.last_updated
FROM (VALUES
    ('33333333-0000-0000-0000-000000000003'::uuid, ARRAY['Vegetarian','Non-Vegetarian']::text[], '2026-06-15'::date),
    ('44444444-0000-0000-0000-000000000004'::uuid, ARRAY['Vegetarian','Non-Vegetarian','Egg']::text[], '2026-05-30'::date)
) AS v(college_id, options, last_updated)
WHERE NOT EXISTS (
    SELECT 1 FROM catalog.college_food f WHERE f.college_id = v.college_id);

-- ═══ 8. Re-force RLS (never a policy change; trust rule §3.4) ═══
ALTER TABLE catalog.colleges               FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_representative FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_placement      FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_hostel         FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_food           FORCE ROW LEVEL SECURITY;

-- ═══ 9. Recompute completion and warn (never abort) about any college still hidden ═══
-- The BEFORE trigger recomputes on the UPDATE; the explicit SET is auditable and
-- guarantees a consistent stored value even if a future seed adds a field.
UPDATE catalog.colleges
SET completion_percent = COALESCE(catalog.fn_profile_completion(id), 0)
WHERE id IN (
    '11111111-0000-0000-0000-000000000001',
    '22222222-0000-0000-0000-000000000002',
    '33333333-0000-0000-0000-000000000003',
    '44444444-0000-0000-0000-000000000004');

DO $$
DECLARE
    r         RECORD;
    v_hidden  TEXT := '';
BEGIN
    FOR r IN
        SELECT name, completion_percent
        FROM catalog.colleges
        WHERE partner_status = 'verified' AND deleted_at IS NULL AND completion_percent <> 100
        ORDER BY name
    LOOP
        v_hidden := v_hidden || format(E'\n    %s (%s%%)', r.name, r.completion_percent);
    END LOOP;
    IF v_hidden <> '' THEN
        RAISE WARNING 'migration 067: verified colleges still below 100%% completion (hidden from public listings):%', v_hidden;
    END IF;
END $$;

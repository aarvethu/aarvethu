-- 070_repair_sasc_placement.sql
-- Repair the one production profile check 067 could not: SASC's placement.
--
-- WHY THIS EXISTS
--   067 §6 repairs placement with INSERT … WHERE NOT EXISTS, so it only creates
--   a row when none exists. Production's SASC had a *placeholder*
--   catalog.college_placement row whose every column was NULL (percentage,
--   avg_package, … , year = ''), so the insert was skipped and completion check
--   #8 (`avg_package IS NOT NULL AND avg_package > 0`) kept SASC at 92%. The
--   2026-09-30c repair then left the catalog partially dark (verified 4,
--   public 3). This migration heals the existing row in place.
--
--   This is the matching data fix for the profile-field check, appended (never
--   edit an applied migration; rule §3.10) because 070 is a new file.
--
-- WHAT IT WRITES (only the SASC demo college)
--   33333333-…03  Sundaram Arts & Science College
--   Values mirror 067 §6 / server/seed/seed.sql exactly so the sources cannot
--   drift; keep them in sync when the seed changes.
--
-- SAFETY
--   * Non-destructive and idempotent: every field uses COALESCE/NULLIF, so a
--     real value is never overwritten and a re-run is a no-op; the INSERT (for a
--     database where the row is absent entirely) is guarded by NOT EXISTS.
--   * RLS: 013_rls_force.sql FORCEs RLS on catalog.colleges and
--     catalog.college_placement, which binds even the table owner on Neon (no
--     BYPASSRLS). A migration run has no app.current_college_id GUC, so both the
--     UPDATE and the AFTER-trigger refresh of catalog.colleges would match 0
--     rows. FORCE is toggled off for both tables and re-applied at the end (the
--     063/067/069 pattern; never a policy or audit-log change).
--   * Recomputes completion explicitly in the un-forced window (067 §9's
--     original intent; 069 generalized it) so the stored value is guaranteed
--     consistent, then warns (never aborts) about any verified college still
--     below 100%.
--
-- Owner DDL role required (FORCE toggles + writes to owner-owned FORCE-RLS
-- tables); the runner routes 070 through the maintenance pool
-- (cmd/migrate/main.go needsSuperuser).

-- ═══ 1. Un-force RLS so the owner role can write (re-applied in §4) ═══
ALTER TABLE catalog.colleges            NO FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_placement   NO FORCE ROW LEVEL SECURITY;

-- ═══ 2. Repair an existing SASC placement row whose fields are NULL/0 ═══
UPDATE catalog.college_placement AS p
SET percentage                    = COALESCE(NULLIF(p.percentage, 0), 68.00),
    avg_package                   = COALESCE(NULLIF(p.avg_package, 0), 320000),
    median_package                = COALESCE(NULLIF(p.median_package, 0), 300000),
    highest_package               = COALESCE(NULLIF(p.highest_package, 0), 900000),
    lowest_package                = COALESCE(NULLIF(p.lowest_package, 0), 240000),
    students_placed               = COALESCE(NULLIF(p.students_placed, 0), 142),
    recruiters                    = COALESCE(NULLIF(p.recruiters, '{}'::text[]), ARRAY['TCS','Infosys','Zoho']::text[]),
    year                          = COALESCE(NULLIF(btrim(p.year), ''), '2025-26'),
    training_mock_interviews      = true,
    training_resume_support       = true,
    training_aptitude             = false,
    training_soft_skills          = false,
    training_industry_interaction = true,
    updated_at                    = now()
WHERE p.college_id = '33333333-0000-0000-0000-000000000003'
  AND (p.avg_package IS NULL OR p.avg_package <= 0);

-- ═══ 3. Insert the row for a database that has none (fresh / replayed) ═══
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

-- ═══ 4. Recompute completion, re-force RLS, then warn (never abort) ═══
UPDATE catalog.colleges
SET completion_percent = COALESCE(catalog.fn_profile_completion(id), 0)
WHERE id = '33333333-0000-0000-0000-000000000003';

ALTER TABLE catalog.colleges            FORCE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_placement   FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
    r        RECORD;
    v_hidden TEXT := '';
BEGIN
    FOR r IN
        SELECT name, completion_percent
        FROM catalog.colleges
        WHERE partner_status = 'verified' AND deleted_at IS NULL AND completion_percent < 100
        ORDER BY completion_percent, name
    LOOP
        v_hidden := v_hidden || format(E'\n    %s (%s%%)', r.name, r.completion_percent);
    END LOOP;
    IF v_hidden <> '' THEN
        RAISE WARNING 'migration 070: verified colleges still below 100%% completion (hidden from public listings):%', v_hidden;
    END IF;
END $$;

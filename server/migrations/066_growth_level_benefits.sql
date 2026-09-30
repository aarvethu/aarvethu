-- 066_growth_level_benefits.sql
-- Super-Admin-authored growth benefits list (user-directed plan 2026-09-30).
-- Replaces the single system.growth_levels.unlock_text line (064) with a
-- bounded JSONB array of benefit strings so the admin can author a list per
-- tier and the college Growth tab can render chips. One source of truth: the
-- old column is backfilled then dropped (the 064 precedent).
--
-- Safety:
--   * Every step is idempotent: ADD COLUMN IF NOT EXISTS covers the column,
--     DROP CONSTRAINT IF EXISTS + ADD CONSTRAINT makes the array-shape wall
--     re-runnable, the backfill only touches still-empty lists, and the final
--     DROP COLUMN IF EXISTS is a no-op when the column is already gone. A
--     re-run therefore completes instead of aborting the single implicit tx on
--     an "already exists" error (the runner would otherwise report it skipped).
--   * The backfill toggles FORCE off briefly so the owner role can read the
--     old column and write the new one on a FORCE-RLS table, then re-applies
--     FORCE (never a policy change; trust rule §3.4).
--   * The array-shape CHECK is the DB outer wall; element bounds are validated
--     in Go (configschema.ValidateGrowthLevels).
--
-- Owner DDL role required (ALTER on the owner-owned table + FORCE toggle);
-- the runner routes 066 through the maintenance pool (cmd/migrate/main.go).

ALTER TABLE system.growth_levels
    ADD COLUMN IF NOT EXISTS benefits JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE system.growth_levels
    DROP CONSTRAINT IF EXISTS ck_growth_levels_benefits_array;

ALTER TABLE system.growth_levels
    ADD CONSTRAINT ck_growth_levels_benefits_array
    CHECK (jsonb_typeof(benefits) = 'array');

-- Preserve any admin edits already made to the old single line. Guarded on the
-- old column still existing so a re-run (after unlock_text is dropped below)
-- does not fail on a reference to a missing column; the FORCE toggle stays
-- inside the same guarded block so it can never be left off (trust rule §3.4).
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'system'
          AND table_name = 'growth_levels'
          AND column_name = 'unlock_text'
    ) THEN
        ALTER TABLE system.growth_levels NO FORCE ROW LEVEL SECURITY;
        UPDATE system.growth_levels
            SET benefits = jsonb_build_array(unlock_text)
            WHERE unlock_text <> '' AND benefits = '[]'::jsonb;
        ALTER TABLE system.growth_levels FORCE ROW LEVEL SECURITY;
    END IF;
END $$;

ALTER TABLE system.growth_levels DROP COLUMN IF EXISTS unlock_text;

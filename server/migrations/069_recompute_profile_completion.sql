-- 069_recompute_profile_completion.sql
-- Turn 067 §9's silent no-op into a real, repeatable recompute — WITHOUT
-- editing the already-applied 067 (rule: never edit an applied migration;
-- append a new one, docs/DEPLOYMENT.md §5).
--
-- WHY THIS EXISTS (latent trap, not the 2026-09-30b outage cause)
--   067 §8 re-forces RLS on catalog.colleges (and the four profile extension
--   tables) and only THEN runs its §9
--       UPDATE catalog.colleges SET completion_percent = catalog.fn_profile_completion(id) …
--   For an UPDATE, FORCE ROW LEVEL SECURITY binds even the table owner, and a
--   migration run has no app.current_college_id GUC, so no UPDATE-permitting
--   RLS policy matches: §9 updates 0 rows and silently does nothing. The stored
--   completion values were nonetheless correct in the 2026-09-30b repair only
--   because the 063 AFTER/BEFORE triggers recomputed them during §§4–7b. That
--   is an unstated dependency 067 §9's comment wrongly calls "auditable …
--   guarantees a consistent stored value". Drift was measured at 0 rows on
--   production, so this is not an active bug — it is a trap that will bite the
--   next data repair written in the same shape.
--
-- WHAT IT DOES
--   Recompute catalog.colleges.completion_percent from the 063 (or 064
--   schema-driven) function for every non-deleted college, with the correct
--   FORCE-RLS window: un-force → UPDATE → re-force. Idempotent: a rerun writes
--   the same values. Ends with a WARNING (never an abort) naming any verified
--   college still below 100%, exactly like 067.
--
-- SAFETY
--   * Only touches completion_percent, a derived column kept in sync by
--     triggers; it never edits profile content.
--   * FORCE is toggled for the duration and re-applied, even on failure of the
--     statements (the 063/067 pattern; never a policy or audit-log change;
--     trust rule §3.4).
--   * Owner DDL role required (FORCE toggles + writes to an owner-owned
--     FORCE-RLS table); the runner routes 069 through the maintenance pool
--     (cmd/migrate/main.go needsSuperuser).

-- ═══ 1. Un-force RLS so the owner role's UPDATE can match rows ═══
ALTER TABLE catalog.colleges NO FORCE ROW LEVEL SECURITY;

-- ═══ 2. Recompute every live college's completion from the source of truth ═══
UPDATE catalog.colleges
SET completion_percent = COALESCE(catalog.fn_profile_completion(id), 0)
WHERE deleted_at IS NULL;

-- ═══ 3. Re-force RLS (never a policy change; trust rule §3.4) ═══
ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;

-- ═══ 4. Warn (never abort) about any verified college still hidden ═══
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
        RAISE WARNING 'migration 069: verified colleges still below 100%% completion (hidden from public listings):%', v_hidden;
    END IF;
END $$;

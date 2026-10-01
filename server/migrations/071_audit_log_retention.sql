-- 071_audit_log_retention.sql — 7-day rolling retention for system.audit_log.
--
-- Trust rule §12.8 is NARROWED (user-directed deviation, 2026-10-01): a row is
-- still never UPDATEd — the audit trail keeps its integrity property (immutable
-- rows). DELETE is now permitted for exactly one path: rows older than the
-- retention window, removed only by the API's nightly 00:00 IST scheduler via
-- system.fn_prune_audit_log. See docs/db-schema.md §1.5.
--
-- WHY THIS IS A NEW FILE
--   009/012/011/016 are already applied; the rule is "never edit an applied
--   migration; append a new one" (AGENTS.md §3.10). This migration swaps only
--   the audit_log DELETE trigger's function, adds a GUC-gated DELETE policy, and
--   creates the SECURITY DEFINER prune. It does NOT touch fn_prevent_modify(),
--   which still guards 12+ other append-only tables.

-- ═══ 1. Retention guard: the ONLY DELETE path, and only for old rows ═══
-- fn_prevent_modify() is deliberately left untouched (other append-only tables
-- depend on it). This function is substantively the same wall, with one narrow
-- escape hatch: the prune function sets app.audit_prune='on' and
-- app.audit_prune_cutoff transaction-locally before deleting.
CREATE OR REPLACE FUNCTION system.fn_audit_retention_guard()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE'
       AND current_setting('app.audit_prune', true) = 'on'
       AND OLD.created_at < NULLIF(current_setting('app.audit_prune_cutoff', true), '')::timestamptz
    THEN
        RETURN OLD;                       -- retention window reached this row
    END IF;
    RAISE EXCEPTION 'system.audit_log is append-only: only the nightly retention job may delete rows older than the window';
END $$;

-- ═══ 2. Swap ONLY the delete trigger's function ═══
-- tr_audit_no_update keeps fn_prevent_modify() — rows are never edited.
DROP TRIGGER IF EXISTS tr_audit_no_delete ON system.audit_log;
CREATE TRIGGER tr_audit_no_delete BEFORE DELETE ON system.audit_log
    FOR EACH ROW EXECUTE FUNCTION system.fn_audit_retention_guard();

-- ═══ 3. RLS: GUC-gated DELETE policy ═══
-- 013_rls_force.sql FORCEs RLS on system.audit_log. The runtime role
-- aarvethu_app is non-owner, and today the table has no DELETE policy, so a raw
-- DELETE would silently affect 0 rows and the job would look successful while
-- deleting nothing. This permissive policy matches only when the prune GUC is
-- on, so normal sessions (and aarvethu_app without the GUC) still see no
-- deletable rows.
DROP POLICY IF EXISTS audit_prune_delete ON system.audit_log;
CREATE POLICY audit_prune_delete ON system.audit_log
    FOR DELETE USING (current_setting('app.audit_prune', true) = 'on');

-- ═══ 4. SECURITY DEFINER prune (same shape as system.fn_prune_incidents, 068) ═══
CREATE OR REPLACE FUNCTION system.fn_prune_audit_log(before_ts TIMESTAMPTZ)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = system, pg_catalog AS $$
DECLARE
    deleted INTEGER := 0;
BEGIN
    -- Transaction-local (the `true` third arg): the GUC can never leak to the
    -- next request that reuses this pooled connection.
    PERFORM set_config('app.audit_prune', 'on', true);
    PERFORM set_config('app.audit_prune_cutoff', before_ts::text, true);
    DELETE FROM system.audit_log WHERE created_at < before_ts;
    GET DIAGNOSTICS deleted = ROW_COUNT;
    PERFORM set_config('app.audit_prune', 'off', true);
    RETURN deleted;
END $$;

ALTER FUNCTION system.fn_prune_audit_log(TIMESTAMPTZ) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION system.fn_prune_audit_log(TIMESTAMPTZ) TO aarvethu_app;

COMMENT ON FUNCTION system.fn_prune_audit_log(TIMESTAMPTZ) IS
  '7-day retention (user-directed §12.8 narrowing). Called only by the API''s 00:00 IST scheduler.';

COMMENT ON FUNCTION system.fn_audit_retention_guard() IS
  'Append-only wall for system.audit_log: raises on every UPDATE/DELETE except the GUC-gated nightly prune.';

-- 096_v4_audit_log_retention.sql
-- V4.0 §13 (user-directed 2026-12-05) supersedes the 7-day audit purge of 071.
--
-- Policy: a row is still NEVER updated (append-only integrity is untouched).
-- DELETE remains possible through exactly one path — the nightly 00:00 IST
-- scheduler — but only for **non-sensitive operational** rows past the
-- retention window. Financial, consent, credit, moderation and authentication
-- records are **retained permanently** and the guard refuses to delete them.
--
-- Forward migration only: 071 stays untouched (AGENTS.md §3.10). This file
-- replaces the classification, the guard and the prune function.

BEGIN;

-- ═══ 1. Permanent-record classification ═══
-- Whitelist by action / resource / metadata text. Conservative by design:
-- anything that looks financial, consent-bearing, credit-related, moderation-
-- related or authentication-related is permanent. An unknown action is
-- therefore prunable only if it matches none of these patterns, and the
-- default retention window is a year (see AUDIT_LOG_RETENTION_DAYS).
CREATE OR REPLACE FUNCTION system.fn_audit_row_is_permanent(
    p_action TEXT,
    p_resource TEXT,
    p_metadata JSONB
) RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT
        concat_ws(' ', p_action, p_resource, p_metadata::text) ILIKE ANY (ARRAY[
            -- financial (V4 §11, 094)
            '%payment%', '%razorpay%', '%refund%', '%invoice%', '%settlement%',
            '%payout%', '%fee%', '%earnings%', '%billing%', '%transaction%',
            -- consent and legal acceptance (V4 §12/§15)
            '%consent%', '%agreement%', '%terms%', '%privacy%', '%gdpr%',
            '%dpdp%', '%registration%', '%digilocker%', '%document_verification%',
            -- credits and sponsorship ledger
            '%credit%', '%wallet%', '%sponsor%', '%topup%', '%top-up%',
            '%lead_purchase%', '%escrow%',
            -- moderation and account lifecycle
            '%suspend%', '%restore%', '%ban%', '%delete%', '%deactivate%',
            '%moderation%', '%reject%', '%correction%', '%status%',
            '%verification%', '%verified%', '%approve%',
            -- authentication and session security
            '%login%', '%logout%', '%session%', '%otp%', '%password%',
            '%mobile%', '%google%'
        ]);
$$;

-- ═══ 2. Guard: old rows AND non-permanent only ═══
CREATE OR REPLACE FUNCTION system.fn_audit_retention_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE'
       AND current_setting('app.audit_prune', true) = 'on'
       AND OLD.created_at < NULLIF(current_setting('app.audit_prune_cutoff', true), '')::timestamptz
       AND NOT system.fn_audit_row_is_permanent(OLD.action, OLD.resource, OLD.metadata)
    THEN
        RETURN OLD;                       -- operational row, window reached
    END IF;
    IF TG_OP = 'DELETE'
       AND system.fn_audit_row_is_permanent(OLD.action, OLD.resource, OLD.metadata)
    THEN
        RAISE EXCEPTION 'system.audit_log: financial, consent, credit, moderation and authentication rows are retained permanently (V4.0 §13)';
    END IF;
    RAISE EXCEPTION 'system.audit_log is append-only: only the nightly retention job may delete non-sensitive rows older than the window';
END $$;

-- ═══ 3. Prune only non-permanent rows ═══
CREATE OR REPLACE FUNCTION system.fn_prune_audit_log(before_ts TIMESTAMPTZ)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_catalog
AS $$
DECLARE
    deleted INTEGER := 0;
BEGIN
    PERFORM set_config('app.audit_prune', 'on', true);
    PERFORM set_config('app.audit_prune_cutoff', before_ts::text, true);
    DELETE FROM system.audit_log a
    WHERE a.created_at < before_ts
      AND NOT system.fn_audit_row_is_permanent(a.action, a.resource, a.metadata);
    GET DIAGNOSTICS deleted = ROW_COUNT;
    PERFORM set_config('app.audit_prune', 'off', true);
    RETURN deleted;
END $$;

-- 071 set the owner and grant; re-affirm both after CREATE OR REPLACE (ownership
-- survives, the grant is idempotent).
ALTER FUNCTION system.fn_prune_audit_log(TIMESTAMPTZ) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION system.fn_prune_audit_log(TIMESTAMPTZ) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_audit_row_is_permanent(TEXT, TEXT, JSONB) TO aarvethu_app;

COMMENT ON FUNCTION system.fn_prune_audit_log(TIMESTAMPTZ) IS
  'V4.0 §13: prunes non-sensitive operational audit rows older than the window only. Financial, consent, credit, moderation and auth rows are permanent.';
COMMENT ON FUNCTION system.fn_audit_row_is_permanent(TEXT, TEXT, JSONB) IS
  'V4.0 §13 classification: true when an audit row belongs to a permanently retained class.';
COMMENT ON FUNCTION system.fn_audit_retention_guard() IS
  'Append-only wall for system.audit_log: raises on every UPDATE and on every DELETE except the GUC-gated nightly prune of a non-permanent row.';

COMMIT;

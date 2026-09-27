-- 061_college_growth_tiers.sql
-- College Growth Portal — horizontal tier matrix (user-directed plan 2026-09-27).
--
-- Four tiers (Basic / Standard / Advanced / Premium) are gated on CONFIRMED
-- ADMISSIONS made (0 / 100 / 1000 / 10000). Reaching a threshold organically
-- auto-completes the milestone and grants the tier's AARVETHU Credits to the
-- college's shared wallet ONCE; a college may also pay the internal mock gateway
-- to skip straight to the next tier and receive its credits immediately.
--
-- catalog.college_growth_unlocks is the append-only idempotency guard: the
-- PRIMARY KEY (college_id, level) means a tier can never pay out twice. All
-- grants flow through catalog.fn_record_growth_unlock (SECURITY DEFINER, single
-- mutation path §3.5) so the wallet write and the unlock row are atomic and
-- RLS-safe. Growth tiers NEVER affect the AARVETHU Score (trust rule §12.2).
--
-- Depends on 005 (catalog.colleges), 041/044 (crm wallets), 052
-- (system.fn_get_app_config), 057 (owner/RLS/definer pattern).

-- ═══ 1. catalog.college_growth_unlocks (append-only, idempotency guard) ═══
CREATE TABLE IF NOT EXISTS catalog.college_growth_unlocks (
    college_id      UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    level           INT         NOT NULL CHECK (level > 0),
    source          TEXT        NOT NULL CHECK (source IN ('earned', 'paid')),
    credits_granted INT         NOT NULL DEFAULT 0 CHECK (credits_granted >= 0),
    txn_id          TEXT,
    granted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (college_id, level)
);
CREATE INDEX IF NOT EXISTS idx_growth_unlocks_college
    ON catalog.college_growth_unlocks(college_id, granted_at DESC);

DROP TRIGGER IF EXISTS tr_growth_unlocks_no_update ON catalog.college_growth_unlocks;
DROP TRIGGER IF EXISTS tr_growth_unlocks_no_delete ON catalog.college_growth_unlocks;
CREATE TRIGGER tr_growth_unlocks_no_update BEFORE UPDATE ON catalog.college_growth_unlocks
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_growth_unlocks_no_delete BEFORE DELETE ON catalog.college_growth_unlocks
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

ALTER TABLE catalog.college_growth_unlocks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS growth_unlocks_college ON catalog.college_growth_unlocks;
CREATE POLICY growth_unlocks_college ON catalog.college_growth_unlocks FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS growth_unlocks_admin ON catalog.college_growth_unlocks;
CREATE POLICY growth_unlocks_admin ON catalog.college_growth_unlocks FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE catalog.college_growth_unlocks FORCE ROW LEVEL SECURITY;

-- Runtime app-role read access (the table is owned by the migration owner role,
-- matching the 041/059 pattern for owner-created catalog objects).
GRANT SELECT ON catalog.college_growth_unlocks TO aarvethu_app;

-- ═══ 2. Growth unlock recorder (atomic + idempotent) ═══
-- Returns whether THIS call granted the level, the credits tied to it, and the
-- resulting college wallet balance. The college owner wallet is resolved from
-- p_college — never from client input. A paid unlock carries the mock gateway
-- txn id; an earned unlock passes NULL.
CREATE OR REPLACE FUNCTION catalog.fn_record_growth_unlock(
    p_college UUID, p_level INT, p_source TEXT, p_txn TEXT)
RETURNS TABLE(r_granted BOOLEAN, r_credits INT, r_balance INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_role     TEXT := current_setting('app.current_user_role', true);
    v_owner    UUID;
    v_credits  INTEGER := 0;
    v_existing INTEGER;
    v_balance  INTEGER := 0;
    v_inserted BOOLEAN := false;
BEGIN
    IF v_role NOT IN ('college', 'admin', 'support') THEN
        RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
    END IF;
    IF v_role = 'college'
       AND p_college IS DISTINCT FROM NULLIF(current_setting('app.current_college_id', true), '')::uuid THEN
        RAISE EXCEPTION 'college growth identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF p_source NOT IN ('earned', 'paid') THEN
        RAISE EXCEPTION 'invalid growth unlock source' USING ERRCODE = '22023';
    END IF;

    -- Configured credits for this level (Super Admin retunable; default 0).
    BEGIN
        SELECT COALESCE((t->>'credits')::int, 0) INTO v_credits
        FROM jsonb_array_elements(
                 COALESCE(system.fn_get_app_config('growth_tiers'), '[]'::jsonb)) t
        WHERE (t->>'level')::int = p_level;
    EXCEPTION WHEN OTHERS THEN
        v_credits := 0;
    END;
    v_credits := COALESCE(v_credits, 0);

    -- Resolve the college-owner user (the shared wallet is keyed by this user).
    SELECT u.id INTO v_owner FROM platform.users u
    WHERE u.college_id = p_college AND u.role = 'college' AND u.deleted_at IS NULL
    ORDER BY u.created_at LIMIT 1;

    -- Idempotency guard: the first insert wins; a repeat is a no-op grant.
    INSERT INTO catalog.college_growth_unlocks
        (college_id, level, source, credits_granted, txn_id)
    VALUES (p_college, p_level, p_source, v_credits, NULLIF(p_txn, ''))
    ON CONFLICT (college_id, level) DO NOTHING;

    IF FOUND THEN
        v_inserted := true;
        IF v_owner IS NOT NULL AND v_credits > 0 THEN
            INSERT INTO crm.wallets(user_id, balance) VALUES (v_owner, 0)
            ON CONFLICT (user_id) DO NOTHING;
            SELECT w.balance INTO v_balance FROM crm.wallets w WHERE w.user_id = v_owner FOR UPDATE;
            UPDATE crm.wallets SET balance = v_balance + v_credits WHERE user_id = v_owner;
            INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
            VALUES (v_owner, 'growth_bonus', v_credits, v_balance + v_credits, 'college', p_college,
                    'Growth tier milestone credits');
            v_balance := v_balance + v_credits;
        END IF;
    ELSE
        SELECT u.credits_granted INTO v_existing FROM catalog.college_growth_unlocks u
        WHERE u.college_id = p_college AND u.level = p_level;
        v_credits := COALESCE(v_existing, v_credits);
        SELECT COALESCE(w.balance, 0) INTO v_balance FROM crm.wallets w WHERE w.user_id = v_owner;
    END IF;

    RETURN QUERY SELECT v_inserted, v_credits, COALESCE(v_balance, 0);
END $$;

ALTER FUNCTION catalog.fn_record_growth_unlock(UUID, INT, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION catalog.fn_record_growth_unlock(UUID, INT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.fn_record_growth_unlock(UUID, INT, TEXT, TEXT) TO aarvethu_app;

-- ═══ 3. growth_tiers config (data-driven, Super Admin retunable) ═══
-- Seeding config needs the owner to bypass FORCE for the duration (Neon has no
-- BYPASSRLS on the owner); policies are never touched (matching 052/057/059).
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.app_config (key, value, description) VALUES
    ('growth_tiers', '[
        {"level": 1, "key": "basic",    "name": "Basic",    "min": 0,     "credits": 10,    "price_inr": 0,     "unlock": "Standard listing"},
        {"level": 2, "key": "standard", "name": "Standard", "min": 100,   "credits": 100,   "price_inr": 999,   "unlock": "Enhanced search visibility"},
        {"level": 3, "key": "advanced", "name": "Advanced", "min": 1000,  "credits": 1000,  "price_inr": 4999,  "unlock": "Priority search placement"},
        {"level": 4, "key": "premium",  "name": "Premium",  "min": 10000, "credits": 10000, "price_inr": 24999, "unlock": "Top visibility + priority support"}
    ]'::jsonb, 'College growth tiers (admissions gate, milestone credits, skip price)')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

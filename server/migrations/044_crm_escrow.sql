-- 044_crm_escrow.sql
-- ARCHITECTURE.md §14 guide workflow: shared AARVETHU Credits wallets and
-- debit-at-request guidance escrow with atomic capture/refund settlement.

-- Re-runnable guards: the migrate tool replays every file on every run and
-- hard-fails on anything except "already exists" errors. Bare renames and bare
-- DROP POLICY abort the replay on any database where 044 already applied,
-- blocking every later migration (including targeted --only runs). Guarded
-- forms keep the replay idempotent.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'crm' AND table_name = 'wallets'
                 AND column_name = 'guide_id') THEN
        ALTER TABLE crm.wallets RENAME COLUMN guide_id TO user_id;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'crm' AND table_name = 'wallet_txns'
                 AND column_name = 'guide_id') THEN
        ALTER TABLE crm.wallet_txns RENAME COLUMN guide_id TO user_id;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_indexes
               WHERE schemaname = 'crm' AND indexname = 'idx_wallet_txns_guide_created') THEN
        ALTER INDEX crm.idx_wallet_txns_guide_created RENAME TO idx_wallet_txns_user_created;
    END IF;
END $$;

DROP POLICY IF EXISTS wallets_guide_own ON crm.wallets;
DROP POLICY IF EXISTS wallet_txns_guide_read ON crm.wallet_txns;
DROP POLICY IF EXISTS wallet_txns_guide_insert ON crm.wallet_txns;

CREATE POLICY wallets_user_own ON crm.wallets
    FOR ALL
    USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY wallet_txns_user_read ON crm.wallet_txns
    FOR SELECT
    USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
CREATE POLICY wallet_txns_user_insert ON crm.wallet_txns
    FOR INSERT
    WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

-- A guide may send their own contact to a student whose lead they acquired,
-- even before that student becomes a CRM enrollment.
CREATE POLICY notifications_guide_acquired_insert ON engagement.notifications
    FOR INSERT
    WITH CHECK (
        current_setting('app.current_user_role', true) = 'guide'
        AND EXISTS (
            SELECT 1
            FROM crm.leads l
            JOIN crm.lead_acquisitions a ON a.lead_id = l.id
            WHERE l.student_email = engagement.notifications.user_email
              AND a.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );

CREATE TYPE crm.crm_credit_hold_status AS ENUM ('held', 'captured', 'refunded');

CREATE TABLE crm.credit_holds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    request_id UUID NOT NULL UNIQUE REFERENCES crm.guidance_requests(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL CHECK (amount > 0),
    status crm.crm_credit_hold_status NOT NULL DEFAULT 'held',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    settled_at TIMESTAMPTZ
);
CREATE INDEX idx_credit_holds_student_created ON crm.credit_holds(student_id, created_at DESC);
CREATE INDEX idx_credit_holds_guide_created ON crm.credit_holds(guide_id, created_at DESC);

ALTER TABLE crm.credit_holds ENABLE ROW LEVEL SECURITY;
CREATE POLICY credit_holds_participant_read ON crm.credit_holds
    FOR SELECT
    USING (
        student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
CREATE POLICY credit_holds_admin ON crm.credit_holds
    FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin');
ALTER TABLE crm.credit_holds FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION crm.fn_hold_credits(p_student UUID, p_request UUID, p_amount INTEGER)
RETURNS crm.credit_holds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_balance INTEGER;
    v_hold crm.credit_holds;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'student' OR v_actor IS DISTINCT FROM p_student THEN
        RAISE EXCEPTION 'student wallet identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF p_amount <= 0 OR NOT EXISTS (
        SELECT 1 FROM crm.guidance_requests r
        WHERE r.id = p_request AND r.student_id = p_student
          AND r.fee_credits = p_amount AND r.status = 'requested'
    ) THEN
        RAISE EXCEPTION 'invalid guidance credit hold' USING ERRCODE = '22023';
    END IF;

    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_student FOR UPDATE;
    IF v_balance IS NULL OR v_balance < p_amount THEN
        RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;

    UPDATE crm.wallets SET balance = v_balance - p_amount WHERE user_id = p_student;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (p_student, 'guidance_escrow', -p_amount, v_balance - p_amount,
            'guidance_request', p_request, 'Guidance credits placed in escrow');
    INSERT INTO crm.credit_holds(student_id, guide_id, request_id, amount)
    SELECT r.student_id, r.guide_id, r.id, p_amount
    FROM crm.guidance_requests r WHERE r.id = p_request
    RETURNING * INTO v_hold;
    RETURN v_hold;
END $$;

CREATE OR REPLACE FUNCTION crm.fn_refund_hold(p_request UUID)
RETURNS crm.credit_holds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role TEXT := current_setting('app.current_user_role', true);
    v_hold crm.credit_holds;
    v_balance INTEGER;
BEGIN
    SELECT * INTO v_hold FROM crm.credit_holds WHERE request_id = p_request FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'guidance credit hold not found' USING ERRCODE = 'P0002';
    END IF;
    IF NOT ((v_role = 'student' AND v_hold.student_id = v_actor)
        OR (v_role = 'guide' AND v_hold.guide_id = v_actor)
        OR v_role = 'admin') THEN
        RAISE EXCEPTION 'credit hold participant required' USING ERRCODE = '42501';
    END IF;
    IF v_hold.status <> 'held' THEN
        RAISE EXCEPTION 'guidance credit hold already settled' USING ERRCODE = '23505';
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES (v_hold.student_id, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = v_hold.student_id FOR UPDATE;
    UPDATE crm.wallets SET balance = v_balance + v_hold.amount WHERE user_id = v_hold.student_id;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (v_hold.student_id, 'refund', v_hold.amount, v_balance + v_hold.amount,
            'guidance_request', p_request, 'Guidance escrow refunded');
    UPDATE crm.credit_holds SET status = 'refunded', settled_at = now()
    WHERE id = v_hold.id RETURNING * INTO v_hold;
    RETURN v_hold;
END $$;

CREATE OR REPLACE FUNCTION crm.fn_capture_hold(p_request UUID)
RETURNS crm.credit_holds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_hold crm.credit_holds;
    v_balance INTEGER;
BEGIN
    SELECT * INTO v_hold FROM crm.credit_holds WHERE request_id = p_request FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'guidance credit hold not found' USING ERRCODE = 'P0002';
    END IF;
    IF current_setting('app.current_user_role', true) <> 'guide' OR v_hold.guide_id IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'guide credit hold owner required' USING ERRCODE = '42501';
    END IF;
    IF v_hold.status <> 'held' THEN
        RAISE EXCEPTION 'guidance credit hold already settled' USING ERRCODE = '23505';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM crm.guidance_requests r
        WHERE r.id = p_request AND r.guide_id = v_actor AND r.status = 'accepted'
    ) THEN
        RAISE EXCEPTION 'accepted guidance request required' USING ERRCODE = '22023';
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES (v_hold.guide_id, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = v_hold.guide_id FOR UPDATE;
    UPDATE crm.wallets SET balance = v_balance + v_hold.amount WHERE user_id = v_hold.guide_id;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (v_hold.guide_id, 'guidance_payout', v_hold.amount, v_balance + v_hold.amount,
            'guidance_request', p_request, 'Completed guidance payout');
    UPDATE crm.credit_holds SET status = 'captured', settled_at = now()
    WHERE id = v_hold.id RETURNING * INTO v_hold;
    RETURN v_hold;
END $$;

ALTER FUNCTION crm.fn_hold_credits(UUID, UUID, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_refund_hold(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_capture_hold(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_hold_credits(UUID, UUID, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_refund_hold(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_capture_hold(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_hold_credits(UUID, UUID, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_refund_hold(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_capture_hold(UUID) TO aarvethu_app;
GRANT SELECT ON crm.credit_holds TO aarvethu_app;

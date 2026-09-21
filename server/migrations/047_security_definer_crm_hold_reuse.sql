-- 047_security_definer_crm_hold_reuse.sql
-- ARCHITECTURE.md §14 guide workflow: a student who re-requests guidance after
-- a refunded/rejected engagement reuses the same crm.guidance_requests row
-- (CreateGuidanceRequest upserts on student_id+guide_id+college_id). Because
-- credit_holds.request_id is UNIQUE, the second fn_hold_credits must reuse the
-- settled hold row instead of inserting a duplicate. Wallet history stays
-- append-only in crm.wallet_txns; credit_holds is current escrow state.
--
-- Idempotency: when a 'held' hold already exists for the request (e.g. a
-- double submit), this returns it without debiting the student again.

CREATE OR REPLACE FUNCTION crm.fn_hold_credits(p_student UUID, p_request UUID, p_amount INTEGER)
RETURNS crm.credit_holds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_balance INTEGER;
    v_existing crm.credit_holds;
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

    SELECT * INTO v_existing FROM crm.credit_holds WHERE request_id = p_request FOR UPDATE;
    IF FOUND AND v_existing.status = 'held' THEN
        RETURN v_existing;
    END IF;

    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_student FOR UPDATE;
    IF v_balance IS NULL OR v_balance < p_amount THEN
        RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;

    UPDATE crm.wallets SET balance = v_balance - p_amount WHERE user_id = p_student;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (p_student, 'guidance_escrow', -p_amount, v_balance - p_amount,
            'guidance_request', p_request, 'Guidance credits placed in escrow');

    INSERT INTO crm.credit_holds(student_id, guide_id, request_id, amount, status, created_at, settled_at)
    SELECT r.student_id, r.guide_id, r.id, p_amount, 'held', now(), NULL
    FROM crm.guidance_requests r WHERE r.id = p_request
    ON CONFLICT (request_id) DO UPDATE
        SET amount = EXCLUDED.amount, status = 'held', created_at = now(), settled_at = NULL
    RETURNING * INTO v_hold;
    RETURN v_hold;
END $$;

ALTER FUNCTION crm.fn_hold_credits(UUID, UUID, INTEGER) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_hold_credits(UUID, UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_hold_credits(UUID, UUID, INTEGER) TO aarvethu_app;

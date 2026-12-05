-- 095_v4_remove_legacy_guidance_escrow.sql
-- V4.0 §13 (user-directed 2026-12-05) supersedes the V1.10 guidance credit
-- economy. Student guidance is 100% free:
--   * no 100-credit student escrow hold on a guidance request;
--   * no 100-credit charge for a consultant to acquire a guidance lead;
--   * no 100-credit charge to reveal the student's phone;
--   * no guidance_payout capture to a consultant on completion;
--   * contact disclosure is governed by STUDENT CONSENT, not by a fee.
--
-- Forward migration only: 041/044/051/073 stay untouched (AGENTS.md §3.10).
-- Every waiver here is idempotent and safe to re-run.

BEGIN;

-- ═══ 1. Leads may be free ═══
-- 041/051 hard-code price_credits > 0. A guidance/landing lead costs nothing,
-- so the constraint relaxes to >= 0 (V4 partner lead tiers are a later step).
ALTER TABLE crm.leads DROP CONSTRAINT IF EXISTS leads_price_credits_check;
ALTER TABLE crm.leads ADD CONSTRAINT leads_price_credits_check
    CHECK (price_credits >= 0);

ALTER TABLE crm.lead_acquisitions DROP CONSTRAINT IF EXISTS lead_acquisitions_price_credits_check;
ALTER TABLE crm.lead_acquisitions ADD CONSTRAINT lead_acquisitions_price_credits_check
    CHECK (price_credits >= 0);

-- ═══ 2. Refund every legacy escrow still held ═══
-- The student paid for a 100-credit request the platform no longer charges for.
-- Held credits are returned once, with an append-only ledger row, then the hold
-- is marked refunded so no later capture can pay a consultant from it.
DO $$
DECLARE
    r RECORD;
    v_balance INTEGER;
BEGIN
    FOR r IN
        SELECT h.id, h.student_id, h.amount
        FROM crm.credit_holds h
        WHERE h.status = 'held'
        ORDER BY h.created_at
        FOR UPDATE
    LOOP
        INSERT INTO crm.wallets(user_id, balance) VALUES (r.student_id, 0)
        ON CONFLICT (user_id) DO NOTHING;
        UPDATE crm.wallets
        SET balance = balance + r.amount, updated_at = now()
        WHERE user_id = r.student_id
        RETURNING balance INTO v_balance;
        INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
        VALUES (r.student_id, 'refund', r.amount, v_balance, 'credit_hold', r.id,
                'V4.0: legacy guidance escrow refunded — guidance is free');
        UPDATE crm.credit_holds
        SET status = 'refunded', settled_at = now()
        WHERE id = r.id;
    END LOOP;
END $$;

-- Live guidance requests carry no fee; completed/cancelled rows keep their
-- historical value (the ledger, not the request, is the money record).
UPDATE crm.guidance_requests
SET fee_credits = 0
WHERE fee_credits <> 0
  AND status IN ('requested', 'accepted', 'acquired');

-- ═══ 3. Escrow holds are retired ═══
-- Make the retired write path fail loudly instead of silently re-enabling the
-- forbidden student charge. Reads of historical holds keep working.
-- The return type stays crm.credit_holds (its 044 signature): a retired
-- function must not need a DROP to be replaced, and no caller receives a row.
CREATE OR REPLACE FUNCTION crm.fn_hold_credits(p_student UUID, p_request UUID, p_amount INTEGER)
RETURNS crm.credit_holds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
BEGIN
    RAISE EXCEPTION 'guidance is free: credit escrow holds are retired (V4.0 §13)'
        USING ERRCODE = 'P0001';
END $$;

-- ═══ 4. Lead acquisition without credit escrow ═══
-- Redefines crm.fn_acquire_lead (last definition in 073). A free lead (price 0)
-- is acquired without a wallet debit and without the insufficient-credits
-- error; a priced lead keeps the existing partner-paid path for the V4 lead
-- tiers. The guidance-request assignment and CRM enrolment are unchanged.
CREATE OR REPLACE FUNCTION crm.fn_acquire_lead(p_guide UUID, p_lead UUID)
RETURNS TABLE(balance INTEGER, student_email public.CITEXT, guidance_request_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_status TEXT;
    v_price INTEGER;
    v_req UUID;
    v_email public.CITEXT;
    v_name TEXT;
    v_sid UUID;
    v_balance INTEGER;
    v_next INTEGER;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'guide' OR v_actor IS DISTINCT FROM p_guide THEN
        RAISE EXCEPTION 'guide acquisition identity mismatch' USING ERRCODE = '42501';
    END IF;

    SELECT l.status::text, l.price_credits, l.guidance_request_id, l.student_email, l.student_name, l.student_id
    INTO v_status, v_price, v_req, v_email, v_name, v_sid
    FROM crm.leads l WHERE l.id = p_lead FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'lead not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'open' THEN
        RAISE EXCEPTION 'lead is no longer available' USING ERRCODE = '23505';
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES(p_guide, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT w.balance INTO v_balance FROM crm.wallets w WHERE w.user_id = p_guide FOR UPDATE;

    v_price := COALESCE(v_price, 0);
    IF v_price <= 0 THEN
        -- V4.0: guidance leads are free to acquire. No debit, no ledger row.
        v_next := v_balance;
    ELSE
        IF v_balance < v_price THEN
            RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
        END IF;
        v_next := v_balance - v_price;
        UPDATE crm.wallets SET balance = v_next WHERE user_id = p_guide;
        INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
        VALUES (p_guide, 'lead_purchase', -v_price, v_next, 'lead', p_lead,
                CASE WHEN v_req IS NULL THEN 'Single lead acquisition' ELSE 'Guidance lead acquisition' END);
    END IF;

    INSERT INTO crm.lead_acquisitions(lead_id, guide_id, price_credits)
    VALUES (p_lead, p_guide, v_price);
    UPDATE crm.leads SET status = 'acquired' WHERE id = p_lead;

    IF v_req IS NOT NULL THEN
        UPDATE crm.guidance_requests
        SET guide_id = p_guide, status = 'acquired', decided_at = now()
        WHERE id = v_req AND status = 'requested' AND guide_id IS NULL;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'guidance request no longer available' USING ERRCODE = '23505';
        END IF;
        IF v_sid IS NOT NULL THEN
            INSERT INTO crm.crm_students(guide_id, student_id, student_name, student_email, request_id)
            VALUES (p_guide, v_sid, v_name, v_email, v_req)
            ON CONFLICT (guide_id, student_id) DO UPDATE
                SET request_id = EXCLUDED.request_id, last_activity_at = now();
        END IF;
        -- No escrow exists to reassign: V4.0 creates no guidance hold.
    END IF;

    RETURN QUERY SELECT v_next, v_email, v_req;
END $$;

-- ═══ 5. Contact reveal: consent-governed, free ═══
-- Redefines crm.fn_guide_reveal_contact (last definition in 073). Disclosure of
-- the student's phone now requires STUDENT CONSENT:
--   * the lead belongs to a guidance request the student submitted, or
--   * the student granted this guide access (crm.access_grants, not revoked).
-- No credits are debited and no wallet row is written. The unlock row is kept
-- as an audit trail of who saw the contact and when.
CREATE OR REPLACE FUNCTION crm.fn_guide_reveal_contact(p_lead_id UUID, p_kind TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, platform, pg_temp
AS $$
DECLARE
    v_guide UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_mobile TEXT;
    v_student UUID;
    v_guidance UUID;
    v_consent BOOLEAN;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'guide'
       OR p_kind NOT IN ('call', 'share')
       OR NOT EXISTS (SELECT 1 FROM lead_acquisitions WHERE lead_id = p_lead_id AND guide_id = v_guide) THEN
        RAISE EXCEPTION 'acquired lead required' USING ERRCODE = '42501';
    END IF;

    SELECT l.student_id, l.guidance_request_id,
           COALESCE(
               (SELECT u.mobile FROM platform.users u WHERE u.id = l.student_id),
               (SELECT r.student_mobile FROM crm.guidance_requests r WHERE r.id = l.guidance_request_id)
           )
    INTO v_student, v_guidance, v_mobile
    FROM crm.leads l WHERE l.id = p_lead_id;
    IF v_mobile IS NULL THEN
        RAISE EXCEPTION 'student contact unavailable' USING ERRCODE = 'P0002';
    END IF;

    IF p_kind = 'call' THEN
        v_consent := v_guidance IS NOT NULL
            OR (v_student IS NOT NULL AND EXISTS (
                    SELECT 1 FROM crm.access_grants g
                    WHERE g.student_id = v_student AND g.guide_id = v_guide
                      AND g.granted AND g.revoked_at IS NULL));
        IF NOT v_consent THEN
            RAISE EXCEPTION 'student consent required to reveal contact' USING ERRCODE = '42501';
        END IF;
    END IF;

    INSERT INTO crm.contact_unlocks(lead_id, guide_id, kind) VALUES(p_lead_id, v_guide, p_kind)
    ON CONFLICT DO NOTHING;
    UPDATE crm.lead_acquisitions SET contact_revealed = true, revealed_at = COALESCE(revealed_at, now())
    WHERE lead_id = p_lead_id AND guide_id = v_guide;
    RETURN v_mobile;
END $$;

-- ═══ 6. Anonymous landing capture may create a free lead ═══
-- Redefines crm.fn_capture_landing_request (last definition in 073) so p_price
-- 0 is valid. The rest of the capture contract is unchanged (idempotent on
-- mobile + college, one request + one open lead + one lead event).
CREATE OR REPLACE FUNCTION crm.fn_capture_landing_request(
    p_mobile    TEXT,
    p_name      TEXT,
    p_email     TEXT,
    p_message   TEXT,
    p_college_id UUID,
    p_price     INTEGER
) RETURNS TABLE(request_id UUID, lead_id UUID, created BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_req UUID;
    v_lead UUID;
BEGIN
    IF p_mobile IS NULL OR p_mobile !~ '^[6-9]\d{9}$' THEN
        RAISE EXCEPTION 'invalid mobile' USING ERRCODE = '22023';
    END IF;
    IF p_name IS NULL OR length(btrim(p_name)) = 0 THEN
        RAISE EXCEPTION 'invalid name' USING ERRCODE = '22023';
    END IF;
    IF p_email IS NULL OR p_email !~ '^[^@]+@[^@]+\.[^@]+$' THEN
        RAISE EXCEPTION 'invalid email' USING ERRCODE = '22023';
    END IF;
    IF p_price IS NULL OR p_price < 0 THEN
        RAISE EXCEPTION 'invalid price' USING ERRCODE = '22023';
    END IF;

    BEGIN
        INSERT INTO crm.guidance_requests(
            student_id, student_name, student_email, student_mobile,
            guide_id, college_id, fee_credits, student_note)
        VALUES (
            NULL, btrim(p_name), p_email::public.CITEXT, p_mobile,
            NULL, p_college_id, 0, COALESCE(btrim(p_message), ''))
        RETURNING id INTO v_req;

        created := true;
    EXCEPTION WHEN unique_violation THEN
        -- One live unbound request per mobile+college (idx_guidance_anonymous_unique).
        SELECT r.id INTO v_req
        FROM crm.guidance_requests r
        WHERE r.student_id IS NULL
          AND r.student_mobile = p_mobile
          AND r.college_id IS NOT DISTINCT FROM p_college_id;
        created := false;
    END;

    IF created THEN
        INSERT INTO crm.leads(
            student_id, student_email, student_name, student_city, mobile_last4,
            college_id, course_id, source, tier, price_credits, guidance_request_id)
        VALUES (
            NULL, p_email::public.CITEXT, btrim(p_name), '', right(p_mobile, 4),
            p_college_id, NULL, 'landing_request', 'standard', p_price, v_req)
        RETURNING id INTO v_lead;

        INSERT INTO crm.lead_events(student_id, college_id, course_id, source)
        VALUES (NULL, p_college_id, NULL, 'landing_request');
    ELSE
        SELECT l.id INTO v_lead FROM crm.leads l WHERE l.guidance_request_id = v_req;
    END IF;

    RETURN QUERY SELECT v_req, v_lead, created;
END $$;

COMMENT ON FUNCTION crm.fn_acquire_lead(UUID, UUID) IS
    'V4.0 §13: guidance leads are free to acquire; priced leads keep the partner-paid path. No escrow.';
COMMENT ON FUNCTION crm.fn_guide_reveal_contact(UUID, TEXT) IS
    'V4.0 §13: contact reveal is free and governed by student consent (guidance request or access grant).';
COMMENT ON FUNCTION crm.fn_hold_credits(UUID, UUID, INTEGER) IS
    'Retired by V4.0 §13: guidance is free; no escrow holds are created.';

COMMIT;

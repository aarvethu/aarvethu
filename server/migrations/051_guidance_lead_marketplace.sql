-- 051_guidance_lead_marketplace.sql
-- ARCHITECTURE.md §14 guide workflow (user-directed deviation 2026-09-24):
-- guidance is now a marketplace lead. A student submits ONE guide-agnostic
-- request (100 credits, escrow-held), which is broadcast as an open lead to
-- EVERY consultant. The first consultant to acquire it (100 credits) is
-- assigned + enrolled and immediately receives the student's email; revealing
-- the student's phone costs a further 100 credits (once per lead). On
-- completion the student's held 100 credits are captured and paid out to the
-- acquiring consultant. Students and consultants each receive 500 free
-- AARVETHU Credits at account opening; consultant top-up stays the only
-- gateway surface.
--
-- Depends on 050 for the new enum labels ('signup_bonus', 'contact_unlock',
-- 'acquired'). Run as the owner role (SECURITY DEFINER ownership + enum/policy
-- ownership), matching 041/044/045/046.

-- ═══ 1. Guide-agnostic request + ownerless escrow ═══
-- Historical 'accepted' rows are migrated to the new 'acquired' state.
UPDATE crm.guidance_requests SET status = 'acquired' WHERE status = 'accepted';
ALTER TABLE crm.guidance_requests ALTER COLUMN guide_id DROP NOT NULL;
ALTER TABLE crm.credit_holds     ALTER COLUMN guide_id DROP NOT NULL;

-- ═══ 2. Guidance leads in the lead marketplace ═══
ALTER TABLE crm.leads
    ADD COLUMN IF NOT EXISTS guidance_request_id UUID REFERENCES crm.guidance_requests(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_leads_guidance_request
    ON crm.leads(guidance_request_id) WHERE guidance_request_id IS NOT NULL;

-- Replace the browsing-lead uniqueness with two partial unique indexes so a
-- guide-agnostic request always gets its OWN lead (even when the student
-- already has a browsing lead for the same college/source/day), while browsing
-- leads keep their one-per-day upsert semantics.
ALTER TABLE crm.leads DROP CONSTRAINT IF EXISTS leads_student_id_college_id_source_announced_date_key;
DROP INDEX IF EXISTS crm.leads_student_id_college_id_source_announced_date_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_browse_unique
    ON crm.leads(student_id, college_id, source, announced_date)
    WHERE guidance_request_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_guidance_unique
    ON crm.leads(guidance_request_id)
    WHERE guidance_request_id IS NOT NULL;

ALTER TABLE crm.leads DROP CONSTRAINT IF EXISTS leads_source_check;
ALTER TABLE crm.leads ADD CONSTRAINT leads_source_check
    CHECK (source IN ('college_card', 'profile_view', 'apply_start', 'guidance_request'));
ALTER TABLE crm.lead_events DROP CONSTRAINT IF EXISTS lead_events_source_check;
ALTER TABLE crm.lead_events ADD CONSTRAINT lead_events_source_check
    CHECK (source IN ('college_card', 'profile_view', 'apply_start', 'guidance_request'));

-- ═══ 3. RLS: every consultant can read open, unacquired guidance requests ═══
-- Guides no longer decide requests (acquisition assigns them), so the write
-- policy is replaced by a read policy for open requests plus their own.
DROP POLICY IF EXISTS requests_guide_own ON crm.guidance_requests;
DROP POLICY IF EXISTS requests_guide_read ON crm.guidance_requests;
CREATE POLICY requests_guide_read ON crm.guidance_requests
    FOR SELECT
    USING (
        current_setting('app.current_user_role', true) = 'guide'
        AND (
            (guide_id IS NULL AND status = 'requested')
            OR guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );

-- ═══ 4. Signup grant (500 free AARVETHU Credits, once per user) ═══
CREATE OR REPLACE FUNCTION crm.fn_grant_signup_credits(p_user UUID, p_amount INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_balance INTEGER;
BEGIN
    IF p_amount <= 0 THEN
        RAISE EXCEPTION 'invalid signup credit amount' USING ERRCODE = '22023';
    END IF;
    -- Idempotent: exactly one opening grant per user, ever (append-only ledger).
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_user;
    IF EXISTS (SELECT 1 FROM crm.wallet_txns WHERE user_id = p_user AND kind = 'signup_bonus') THEN
        RETURN COALESCE(v_balance, 0);
    END IF;
    IF v_balance IS NULL THEN
        INSERT INTO crm.wallets(user_id, balance) VALUES(p_user, 0)
        ON CONFLICT (user_id) DO NOTHING;
        SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_user FOR UPDATE;
    ELSE
        SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_user FOR UPDATE;
    END IF;
    UPDATE crm.wallets SET balance = v_balance + p_amount WHERE user_id = p_user;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (p_user, 'signup_bonus', p_amount, v_balance + p_amount, 'signup', NULL,
            'AARVETHU opening credits');
    RETURN v_balance + p_amount;
END $$;

-- Consultants receive their opening grant on first guide profile creation
-- (covers public registration, admin-created accounts and seeds from one place).
CREATE OR REPLACE FUNCTION crm.fn_guide_profile_signup_bonus()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
BEGIN
    PERFORM crm.fn_grant_signup_credits(NEW.user_id, 500);
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS tr_guide_profiles_signup_bonus ON crm.guide_profiles;
CREATE TRIGGER tr_guide_profiles_signup_bonus
    AFTER INSERT ON crm.guide_profiles
    FOR EACH ROW EXECUTE FUNCTION crm.fn_guide_profile_signup_bonus();

-- ═══ 5. Atomic acquisition: debit, assign, enroll (was Enroll-on-accept) ═══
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
    IF v_balance < v_price THEN
        RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;
    v_next := v_balance - v_price;
    UPDATE crm.wallets SET balance = v_next WHERE user_id = p_guide;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (p_guide, 'lead_purchase', -v_price, v_next, 'lead', p_lead,
            CASE WHEN v_req IS NULL THEN 'Single lead acquisition' ELSE 'Guidance lead acquisition' END);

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
        INSERT INTO crm.crm_students(guide_id, student_id, student_name, student_email, request_id)
        VALUES (p_guide, v_sid, v_name, v_email, v_req)
        ON CONFLICT (guide_id, student_id) DO UPDATE
            SET request_id = EXCLUDED.request_id, last_activity_at = now();
        -- Escrow becomes ownerful so fn_capture_hold can pay this consultant.
        UPDATE crm.credit_holds SET guide_id = p_guide
        WHERE request_id = v_req AND status = 'held';
    END IF;

    RETURN QUERY SELECT v_next, v_email, v_req;
END $$;

-- ═══ 6. Capture requires the new acquired state ═══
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
        WHERE r.id = p_request AND r.guide_id = v_actor AND r.status = 'acquired'
    ) THEN
        RAISE EXCEPTION 'acquired guidance request required' USING ERRCODE = '22023';
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES(v_hold.guide_id, 0)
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

-- ═══ 7. Paid student-contact reveal (100 credits, once per lead) ═══
-- 'call' reveals the student's phone and costs 100 credits the first time;
-- 'share' (consultant shares their own contact with the student) stays free.
-- Idempotent by the append-only crm.contact_unlocks ledger: a repeat call
-- returns the number without charging again.
CREATE OR REPLACE FUNCTION crm.fn_guide_reveal_contact(p_lead_id UUID, p_kind TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, platform, pg_temp
AS $$
DECLARE
    v_guide UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_mobile TEXT;
    v_price CONSTANT INTEGER := 100;
    v_balance INTEGER;
    v_already BOOLEAN;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'guide'
       OR p_kind NOT IN ('call', 'share')
       OR NOT EXISTS (SELECT 1 FROM lead_acquisitions WHERE lead_id = p_lead_id AND guide_id = v_guide) THEN
        RAISE EXCEPTION 'acquired lead required' USING ERRCODE = '42501';
    END IF;
    SELECT u.mobile INTO v_mobile FROM leads l JOIN platform.users u ON u.id = l.student_id WHERE l.id = p_lead_id;
    IF v_mobile IS NULL THEN
        RAISE EXCEPTION 'student contact unavailable' USING ERRCODE = 'P0002';
    END IF;

    IF p_kind = 'call' THEN
        SELECT EXISTS (
            SELECT 1 FROM contact_unlocks
            WHERE lead_id = p_lead_id AND guide_id = v_guide AND kind = 'call'
        ) INTO v_already;
        IF NOT v_already THEN
            INSERT INTO wallets(user_id, balance) VALUES(v_guide, 0)
            ON CONFLICT (user_id) DO NOTHING;
            SELECT balance INTO v_balance FROM wallets WHERE user_id = v_guide FOR UPDATE;
            IF v_balance < v_price THEN
                RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
            END IF;
            UPDATE wallets SET balance = v_balance - v_price WHERE user_id = v_guide;
            INSERT INTO wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
            VALUES (v_guide, 'contact_unlock', -v_price, v_balance - v_price, 'lead', p_lead_id,
                    'Student contact unlock');
        END IF;
    END IF;

    INSERT INTO contact_unlocks(lead_id, guide_id, kind) VALUES(p_lead_id, v_guide, p_kind);
    UPDATE lead_acquisitions SET contact_revealed = true, revealed_at = COALESCE(revealed_at, now())
    WHERE lead_id = p_lead_id AND guide_id = v_guide;
    RETURN v_mobile;
END $$;

-- ═══ 8. Ownership + grants (SECURITY DEFINER owner role) ═══
ALTER FUNCTION crm.fn_grant_signup_credits(UUID, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_profile_signup_bonus() OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_acquire_lead(UUID, UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_capture_hold(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_reveal_contact(UUID, TEXT) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION crm.fn_grant_signup_credits(UUID, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_acquire_lead(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_capture_hold(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_guide_reveal_contact(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION crm.fn_grant_signup_credits(UUID, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_acquire_lead(UUID, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_capture_hold(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_reveal_contact(UUID, TEXT) TO aarvethu_app;

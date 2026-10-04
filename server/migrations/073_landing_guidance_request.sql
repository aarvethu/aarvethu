-- 073_landing_guidance_request.sql
-- "Ask a Guide" landing capture → consultant lead marketplace (user-directed
-- 2026-10-04).
--
-- An anonymous landing enquiry becomes a real crm.guidance_requests row with
-- student_id IS NULL, announced as an open lead with source='landing_request'.
-- Consultants see and acquire it through the existing GET /guide/leads +
-- POST /guide/leads/{id}/acquire. When the visitor later registers/logs in with
-- that mobile, the request is claimed (student_id set) and becomes a full
-- guidance request (fn_claim_landing_requests, called from identity
-- Register/VerifyOTP through a narrow Claimer interface).
--
-- Deviation (user-directed 2026-10-04): a landing request holds NO escrow
-- (nothing was charged, fee_credits = 0), so no crm.credit_holds row is ever
-- written for it. Contact reveal stays the standard flat 100 credits, no
-- pricing branch. The existing RLS policies (requests_guide_read, leads_guide_read,
-- leads_guide_update) already admit unbound/open rows — zero new policies.
--
-- Run as the owner role (SECURITY DEFINER ownership + constraint/index/policy
-- ownership), matching 041/044/051. Routed through the owner pool by
-- cmd/migrate needsSuperuser.

-- ═══ 1. Replace the NULLS NOT DISTINCT unique with two partial unique indexes ═══
-- 041 created UNIQUE NULLS NOT DISTINCT (student_id, guide_id, college_id).
-- Now that anonymous rows have student_id NULL and would ALL collide on that one
-- key, split the constraint into a bound index (today's upsert semantics,
-- unchanged — NULLS NOT DISTINCT because guide_id is NULL for guide-agnostic
-- requests) and an anonymous index (one live unbound request per mobile+college).
ALTER TABLE crm.guidance_requests
    DROP CONSTRAINT IF EXISTS guidance_requests_student_id_guide_id_college_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_guidance_bound_unique
    ON crm.guidance_requests (student_id, guide_id, college_id)
    NULLS NOT DISTINCT
    WHERE student_id IS NOT NULL;

-- ═══ 2. Anonymous capture columns + nullable bindings ═══
ALTER TABLE crm.guidance_requests ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE crm.guidance_requests
    ADD COLUMN IF NOT EXISTS student_mobile TEXT
        CHECK (student_mobile IS NULL OR student_mobile ~ '^[6-9]\d{9}$');
ALTER TABLE crm.guidance_requests
    ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_guidance_anonymous_unique
    ON crm.guidance_requests (student_mobile, college_id)
    NULLS NOT DISTINCT
    WHERE student_id IS NULL;

-- crm.leads / crm.lead_events: an unbound lead has no student and (because the
-- landing form has no college field) may have no college. Both are optional now.
ALTER TABLE crm.leads        ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE crm.leads        ALTER COLUMN college_id DROP NOT NULL;
ALTER TABLE crm.lead_events  ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE crm.lead_events  ALTER COLUMN college_id DROP NOT NULL;

ALTER TABLE crm.leads DROP CONSTRAINT IF EXISTS leads_source_check;
ALTER TABLE crm.leads ADD CONSTRAINT leads_source_check
    CHECK (source IN ('college_card', 'profile_view', 'apply_start', 'guidance_request', 'landing_request'));
ALTER TABLE crm.lead_events DROP CONSTRAINT IF EXISTS lead_events_source_check;
ALTER TABLE crm.lead_events ADD CONSTRAINT lead_events_source_check
    CHECK (source IN ('college_card', 'profile_view', 'apply_start', 'guidance_request', 'landing_request'));

-- ═══ 3. fn_acquire_lead (B2): branch on bound vs unbound ═══
-- The original always inserted crm_students (student_id NOT NULL). For an
-- unbound lead (student_id NULL) acquisition records the acquisition + assigns
-- the request only; the enrolment is created later by fn_claim_landing_requests.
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
        IF v_sid IS NOT NULL THEN
            INSERT INTO crm.crm_students(guide_id, student_id, student_name, student_email, request_id)
            VALUES (p_guide, v_sid, v_name, v_email, v_req)
            ON CONFLICT (guide_id, student_id) DO UPDATE
                SET request_id = EXCLUDED.request_id, last_activity_at = now();
            -- Escrow becomes ownerful so fn_capture_hold can pay this consultant.
            UPDATE crm.credit_holds SET guide_id = p_guide
            WHERE request_id = v_req AND status = 'held';
        END IF;
        -- Unbound: no escrow exists, so there is no hold to reassign.
    END IF;

    RETURN QUERY SELECT v_next, v_email, v_req;
END $$;

-- ═══ 4. fn_guide_reveal_contact (B3): one mobile source, uniform 100 credits ═══
-- Bound leads resolve the student mobile from platform.users; anonymous landing
-- leads resolve it from the captured student_mobile on the request. Pricing is
-- untouched — the standard flat 100 credits, no branch.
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
    SELECT COALESCE(
        (SELECT u.mobile FROM platform.users u WHERE u.id = l.student_id),
        (SELECT r.student_mobile FROM crm.guidance_requests r WHERE r.id = l.guidance_request_id)
    ) INTO v_mobile
    FROM crm.leads l WHERE l.id = p_lead_id;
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

-- ═══ 5. Anonymous landing capture (SECURITY DEFINER — route is unauthenticated) ═══
-- Mirrors platform.fn_create_student_profile (019): the caller stays the app
-- role; this single narrowly-scoped privileged operation creates one request +
-- one open lead + one lead event, or returns the existing unbound request
-- (created = false) so a duplicate popup submit is idempotent.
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
    IF p_price IS NULL OR p_price <= 0 THEN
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

-- ═══ 6. Bind anonymous requests when the visitor registers / logs in ═══
-- Binds every unbound request for that mobile, backfills leads.student_id, and
-- creates the crm_students enrolment if a consultant already acquired it
-- (closes B2 retroactively). Idempotent.
CREATE OR REPLACE FUNCTION crm.fn_claim_landing_requests(p_user UUID, p_mobile TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_count INTEGER := 0;
    r RECORD;
BEGIN
    IF p_user IS NULL OR p_mobile IS NULL OR p_mobile !~ '^[6-9]\d{9}$' THEN
        RETURN 0;
    END IF;

    FOR r IN
        SELECT id, guide_id, student_name, student_email
        FROM crm.guidance_requests
        WHERE student_id IS NULL AND student_mobile = p_mobile
    LOOP
        UPDATE crm.guidance_requests
        SET student_id = p_user, claimed_at = now()
        WHERE id = r.id;

        UPDATE crm.leads SET student_id = p_user WHERE guidance_request_id = r.id;

        IF r.guide_id IS NOT NULL THEN
            INSERT INTO crm.crm_students(guide_id, student_id, student_name, student_email, request_id)
            VALUES (r.guide_id, p_user, r.student_name, r.student_email, r.id)
            ON CONFLICT (guide_id, student_id) DO UPDATE
                SET request_id = EXCLUDED.request_id, last_activity_at = now();
        END IF;

        v_count := v_count + 1;
    END LOOP;

    RETURN v_count;
END $$;

-- ═══ 7. Ownership + grants (SECURITY DEFINER owner role) ═══
ALTER FUNCTION crm.fn_acquire_lead(UUID, UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_reveal_contact(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_capture_landing_request(TEXT, TEXT, TEXT, TEXT, UUID, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_claim_landing_requests(UUID, TEXT) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION crm.fn_capture_landing_request(TEXT, TEXT, TEXT, TEXT, UUID, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_claim_landing_requests(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION crm.fn_capture_landing_request(TEXT, TEXT, TEXT, TEXT, UUID, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_claim_landing_requests(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_acquire_lead(UUID, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_reveal_contact(UUID, TEXT) TO aarvethu_app;

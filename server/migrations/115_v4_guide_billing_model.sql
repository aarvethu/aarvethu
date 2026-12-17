-- 115_v4_guide_billing_model.sql
-- AARVETHU Student Guide — Billing & Revenue Model (AY 2027–2028).
-- User-directed 2026-12-13: implement the proposal end to end.
--
-- What the model says and where it lives:
--   1. Four priced lead tiers:
--        standard (broadcast guidance request)  ₹500
--        high_intent (apply_start)             ₹1,000
--        exclusive (college-authorised routing) ₹1,500
--        priority_exclusive (student picks a guide) ₹2,000
--      Prices are read from system.app_config `pricing_master.lead_credit_tiers`
--      so the Super Admin changes them without a deploy.
--   2. Pilot Programme: the first `guide_free_leads_per_month` (10) STANDARD
--      leads a guide acquires each calendar month cost nothing, for the first
--      `pilot_months` (3) months from `pilot_start_date`. No monthly
--      subscription exists anywhere, so that benefit needs no code.
--   3. 1 Credit = ₹1 (already in sponsor_config); purchased credit validity
--      is `credit_validity_days` (365) — tracked per top-up in
--      crm.credit_lots and expired by crm.fn_expire_credit_lots.
--   4. Student-selected Guide (priority_exclusive): the student names one
--      guide on the guidance request; the lead is dedicated to that guide and
--      is visible only to them.
--   5. Student guidance stays 100% free (no student wallet, no escrow) — the
--      guide pays for the lead, not the student.
--
-- Forward-only: 103/104/etc. are never edited. Run as the owner role
-- (SECURITY DEFINER functions, new FORCE-RLS table, owner ALTERs, app_config
-- seed); cmd/migrate routes 115 through the maintenance pool.

BEGIN;

-- ═══ 1. Four lead tiers + dedicated routing columns ═══
-- 041 created `tier CHECK (tier IN ('standard','priority'))`. 'priority' is
-- kept for historical rows only; every new lead uses one of the four tiers.
ALTER TABLE crm.leads DROP CONSTRAINT IF EXISTS leads_tier_check;
ALTER TABLE crm.leads ADD CONSTRAINT leads_tier_check
    CHECK (tier IN ('standard', 'high_intent', 'exclusive', 'priority_exclusive', 'priority'));

-- dedicated_guide_id is set only for a student-selected guide lead
-- (priority_exclusive). Exclusive college-authorised leads stay dedicated to
-- the authorised pool and are resolved from crm.guide_college_mappings.
ALTER TABLE crm.leads
    ADD COLUMN IF NOT EXISTS dedicated_guide_id UUID REFERENCES platform.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_leads_dedicated_guide
    ON crm.leads (dedicated_guide_id) WHERE dedicated_guide_id IS NOT NULL;

-- The student's pick on the guidance request is the source of truth; the lead
-- copies it into dedicated_guide_id when it is announced.
ALTER TABLE crm.guidance_requests
    ADD COLUMN IF NOT EXISTS selected_guide_id UUID REFERENCES platform.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_guidance_selected_guide
    ON crm.guidance_requests (selected_guide_id) WHERE selected_guide_id IS NOT NULL;

-- ═══ 2. Seed / migrate the pricing_master row ═══
-- The admin console already reads and writes this key with code defaults;
-- seeding it gives the SQL money path one truth from the first migration.
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.app_config (key, value, description) VALUES (
    'pricing_master',
    '{
        "student_platform_fee": 15,
        "guidance_fee_to_student": 0,
        "cancellation_refund_pct": 60,
        "credit_validity_days": 365,
        "guide_free_leads_per_month": 10,
        "pilot_start_date": "2027-04-01",
        "pilot_months": 3,
        "lead_credit_tiers": {
            "standard": 500,
            "high_intent": 1000,
            "exclusive": 1500,
            "priority_exclusive": 2000
        }
    }'::jsonb,
    'Platform pricing master: student fee, refund, credit validity, pilot window and lead tier prices'
) ON CONFLICT (key) DO NOTHING;

-- An older row may store the tiers as an ordered array
-- [standard, high_intent, exclusive, priority_exclusive]; convert it to the
-- named object so the SQL pricing helper has one shape.
UPDATE system.app_config
SET value = value || jsonb_build_object(
        'lead_credit_tiers',
        jsonb_build_object(
            'standard', COALESCE((value->'lead_credit_tiers'->>0)::int, 500),
            'high_intent', COALESCE((value->'lead_credit_tiers'->>1)::int, 1000),
            'exclusive', COALESCE((value->'lead_credit_tiers'->>2)::int, 1500),
            'priority_exclusive', COALESCE((value->'lead_credit_tiers'->>3)::int, 2000)
        )
    ),
    updated_at = now()
WHERE key = 'pricing_master'
  AND jsonb_typeof(value->'lead_credit_tiers') = 'array';

-- Existing rows written before this migration lack the pilot window keys;
-- default them so the pilot is armed (an empty pilot_start_date disables it).
UPDATE system.app_config
SET value = value || '{"pilot_start_date": "2027-04-01", "pilot_months": 3}'::jsonb,
    updated_at = now()
WHERE key = 'pricing_master'
  AND NOT (value ? 'pilot_start_date');

UPDATE system.app_config
SET value = value || '{"pilot_months": 3}'::jsonb,
    updated_at = now()
WHERE key = 'pricing_master'
  AND NOT (value ? 'pilot_months');

ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

-- ═══ 3. Pricing + pilot helpers (SECURITY DEFINER reads) ═══
-- system.app_config is FORCE-RLS and admin-only (config_admin), so a guide or
-- student session cannot read it directly. These helpers project only the
-- pricing_master keys the money path needs.

CREATE OR REPLACE FUNCTION crm.fn_lead_tier_price(p_tier TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_tiers JSONB;
    v_price INTEGER;
BEGIN
    v_tiers := system.fn_get_app_config('pricing_master')->'lead_credit_tiers';
    IF v_tiers IS NOT NULL THEN
        IF jsonb_typeof(v_tiers) = 'object' THEN
            v_price := NULLIF(
                v_tiers->>(CASE WHEN p_tier = 'priority' THEN 'high_intent' ELSE p_tier END),
                '')::int;
        ELSIF jsonb_typeof(v_tiers) = 'array' THEN
            v_price := NULLIF(
                v_tiers->>(CASE p_tier
                    WHEN 'standard' THEN 0
                    WHEN 'high_intent' THEN 1
                    WHEN 'priority' THEN 1
                    WHEN 'exclusive' THEN 2
                    ELSE 3 END),
                '')::int;
        END IF;
    END IF;
    IF v_price IS NULL OR v_price < 0 THEN
        v_price := CASE p_tier
            WHEN 'standard' THEN 500
            WHEN 'high_intent' THEN 1000
            WHEN 'priority' THEN 1000
            WHEN 'exclusive' THEN 1500
            ELSE 2000 END;
    END IF;
    RETURN v_price;
END $$;

-- The pilot window is platform-wide: from pilot_start_date for pilot_months
-- months (3), the same for every guide. An empty start date (or 0 months)
-- means no pilot: every standard lead is priced.
CREATE OR REPLACE FUNCTION crm.fn_pilot_window()
RETURNS TABLE(active BOOLEAN, starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_cfg JSONB;
    v_start DATE;
    v_months INTEGER;
    v_from TIMESTAMPTZ;
BEGIN
    v_cfg := system.fn_get_app_config('pricing_master');
    BEGIN
        v_start := NULLIF(btrim(COALESCE(v_cfg->>'pilot_start_date', '')), '')::date;
    EXCEPTION WHEN others THEN
        v_start := NULL;
    END;
    BEGIN
        v_months := COALESCE(NULLIF(v_cfg->>'pilot_months', '')::int, 3);
    EXCEPTION WHEN others THEN
        v_months := 3;
    END;
    IF v_start IS NULL OR v_months <= 0 THEN
        RETURN QUERY SELECT false, NULL::timestamptz, NULL::timestamptz;
        RETURN;
    END IF;
    v_from := v_start::timestamptz;
    RETURN QUERY SELECT
        now() >= v_from AND now() < (v_from + make_interval(months => v_months)),
        v_from,
        v_from + make_interval(months => v_months);
END $$;

CREATE OR REPLACE FUNCTION crm.fn_pilot_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
    SELECT active FROM crm.fn_pilot_window()
$$;

CREATE OR REPLACE FUNCTION crm.fn_lead_free_limit()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
    SELECT GREATEST(0, COALESCE(
        NULLIF(system.fn_get_app_config('pricing_master')->>'guide_free_leads_per_month', '')::int,
        10))
$$;

-- A guide can be chosen by a student only when its profile is approved.
CREATE OR REPLACE FUNCTION crm.fn_guide_is_approved(p_guide UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM crm.guide_profiles
        WHERE user_id = p_guide
          AND verification_status = 'approved'
    )
$$;

-- Tier precedence for a new lead:
--   1. student picked this guide   -> priority_exclusive (₹2,000)
--   2. college authorises guides   -> exclusive          (₹1,500)
--   3. apply_start                 -> high_intent        (₹1,000)
--   4. everything else             -> standard           (₹500)
CREATE OR REPLACE FUNCTION crm.fn_resolve_lead_tier(
    p_source TEXT,
    p_college UUID,
    p_selected_guide UUID
) RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
BEGIN
    IF p_selected_guide IS NOT NULL THEN
        RETURN 'priority_exclusive';
    END IF;
    IF p_college IS NOT NULL AND EXISTS (
        SELECT 1 FROM crm.guide_college_mappings
        WHERE college_id = p_college
          AND kind = 'college_authorised'
          AND status = 'approved'
    ) THEN
        RETURN 'exclusive';
    END IF;
    IF p_source = 'apply_start' THEN
        RETURN 'high_intent';
    END IF;
    RETURN 'standard';
END $$;

-- ═══ 4. Pilot quota: 10 free standard leads per guide per month ═══
-- Redefines crm.fn_guide_free_leads_used (last definition in 103). The quota
-- counts only inside the platform-wide pilot window, and only standard leads
-- (a priority_exclusive/high_intent/exclusive lead always costs credits).
CREATE OR REPLACE FUNCTION crm.fn_guide_free_leads_used(p_guide UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
    SELECT CASE WHEN crm.fn_pilot_active() THEN
        (SELECT COALESCE(count(*), 0)::int
           FROM crm.lead_acquisitions a
           JOIN crm.leads l ON l.id = a.lead_id
          WHERE a.guide_id = p_guide
            AND a.price_credits = 0
            AND l.tier = 'standard'
            AND a.acquired_at >= GREATEST(
                date_trunc('month', now()),
                (SELECT starts_at FROM crm.fn_pilot_window())
            )
        )
    ELSE 0 END
$$;

-- ═══ 5. Credit lots: purchased credits expire after 365 days ═══
-- 1 Credit = ₹1; a top-up buys credits valid for `credit_validity_days`.
-- Signup/growth/refund credits never expire, so they are not lotted. The
-- wallet balance stays the materialized total; lots only track which part of
-- it is purchased and when it lapses. Spending consumes the soonest-expiring
-- lot first (fn_consume_credit_lots).
CREATE TABLE IF NOT EXISTS crm.credit_lots (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    credits     INTEGER     NOT NULL CHECK (credits > 0),
    remaining   INTEGER     NOT NULL CHECK (remaining >= 0),
    source      TEXT        NOT NULL DEFAULT 'topup'
                            CHECK (source IN ('topup', 'sponsor_topup')),
    expires_at  TIMESTAMPTZ,
    txn_id      UUID,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_credit_lots_remaining CHECK (remaining <= credits)
);

CREATE INDEX IF NOT EXISTS idx_credit_lots_user_expiry
    ON crm.credit_lots (user_id, expires_at NULLS LAST)
    WHERE remaining > 0;

ALTER TABLE crm.credit_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.credit_lots FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS credit_lots_user_own ON crm.credit_lots;
CREATE POLICY credit_lots_user_own ON crm.credit_lots
    FOR ALL USING (
        user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    ) WITH CHECK (
        user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );

DROP POLICY IF EXISTS credit_lots_admin ON crm.credit_lots;
CREATE POLICY credit_lots_admin ON crm.credit_lots
    FOR ALL USING (
        current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

GRANT SELECT, INSERT, UPDATE, DELETE ON crm.credit_lots TO aarvethu_app;

-- Backfill lots for purchased credits still in the wallet. Consumed credits
-- are assumed to have come from the oldest lots first, so the newest lots get
-- the remaining allocation (bounded by the live wallet balance). Lots that
-- would already be expired stay as zero-remaining history rows.
INSERT INTO crm.credit_lots (user_id, credits, remaining, source, expires_at, txn_id, created_at)
SELECT user_id, credits, remaining, source, expires_at, txn_id, created_at
FROM (
    SELECT t.user_id,
           t.amount AS credits,
           GREATEST(0, LEAST(
               t.amount,
               COALESCE(w.balance, 0) - COALESCE(
                   SUM(t.amount) OVER (
                       PARTITION BY t.user_id
                       ORDER BY t.created_at DESC, t.id DESC
                       ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                   ), 0)
           )) AS remaining,
           t.kind::text AS source,
           t.created_at + make_interval(days => GREATEST(1, COALESCE(
               NULLIF(system.fn_get_app_config('pricing_master')->>'credit_validity_days', '')::int,
               365))) AS expires_at,
           t.id AS txn_id,
           t.created_at
      FROM crm.wallet_txns t
      LEFT JOIN crm.wallets w ON w.user_id = t.user_id
     WHERE t.kind IN ('topup', 'sponsor_topup')
       AND t.amount > 0
       AND NOT EXISTS (SELECT 1 FROM crm.credit_lots lot WHERE lot.txn_id = t.id)
) backfill
WHERE remaining > 0;

-- Consume lots soonest-expiring first when a guide pays for a lead.
CREATE OR REPLACE FUNCTION crm.fn_consume_credit_lots(p_user UUID, p_amount INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_left INTEGER := p_amount;
    v_take INTEGER;
    r RECORD;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN 0;
    END IF;
    FOR r IN
        SELECT id, remaining
          FROM crm.credit_lots
         WHERE user_id = p_user
           AND remaining > 0
         ORDER BY expires_at NULLS LAST, created_at, id
         FOR UPDATE
    LOOP
        EXIT WHEN v_left <= 0;
        v_take := LEAST(r.remaining, v_left);
        UPDATE crm.credit_lots SET remaining = remaining - v_take WHERE id = r.id;
        v_left := v_left - v_take;
    END LOOP;
    RETURN p_amount - v_left;
END $$;

-- Expire every lapsed lot (or only one user's when p_user is given). The
-- wallet is debited by at most its balance, the append-only ledger gets an
-- 'adjustment' row, and the lot is zeroed so the sweep is idempotent.
CREATE OR REPLACE FUNCTION crm.fn_expire_credit_lots(p_user UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    r RECORD;
    v_total INTEGER := 0;
    v_balance INTEGER;
    v_expired INTEGER;
    v_next INTEGER;
BEGIN
    FOR r IN
        SELECT id, user_id, remaining
          FROM crm.credit_lots
         WHERE remaining > 0
           AND expires_at IS NOT NULL
           AND expires_at <= now()
           AND (p_user IS NULL OR user_id = p_user)
         ORDER BY user_id, expires_at, id
         FOR UPDATE
    LOOP
        INSERT INTO crm.wallets(user_id, balance) VALUES (r.user_id, 0)
        ON CONFLICT (user_id) DO NOTHING;
        SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = r.user_id FOR UPDATE;
        v_expired := LEAST(r.remaining, GREATEST(v_balance, 0));
        UPDATE crm.credit_lots SET remaining = 0 WHERE id = r.id;
        IF v_expired > 0 THEN
            v_next := v_balance - v_expired;
            UPDATE crm.wallets SET balance = v_next WHERE user_id = r.user_id;
            INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
            VALUES (r.user_id, 'adjustment', -v_expired, v_next, 'credit_lot', r.id,
                    'Purchased AARVETHU Credits expired after validity window');
            v_total := v_total + v_expired;
        END IF;
    END LOOP;
    RETURN v_total;
END $$;

-- ═══ 6. Lead acquisition: routing guard + pilot quota ═══
-- Redefines crm.fn_acquire_lead (last definition in 103). A dedicated lead
-- (student-selected guide) can be acquired only by that guide; an exclusive
-- lead only by a guide the college authorised for that college. A standard
-- lead is free for the first N acquisitions each calendar month while the
-- platform pilot window is active; every other lead charges its stamped
-- tier price and consumes credit lots.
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
    v_tier TEXT;
    v_free_used INTEGER;
    v_free_limit INTEGER;
    v_req UUID;
    v_email public.CITEXT;
    v_name TEXT;
    v_sid UUID;
    v_dedicated UUID;
    v_college UUID;
    v_balance INTEGER;
    v_next INTEGER;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'guide' OR v_actor IS DISTINCT FROM p_guide THEN
        RAISE EXCEPTION 'guide acquisition identity mismatch' USING ERRCODE = '42501';
    END IF;

    SELECT l.status::text, l.price_credits, l.tier::text, l.guidance_request_id,
           l.student_email, l.student_name, l.student_id,
           l.dedicated_guide_id, l.college_id
    INTO v_status, v_price, v_tier, v_req, v_email, v_name, v_sid,
         v_dedicated, v_college
    FROM crm.leads l WHERE l.id = p_lead FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'lead not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'open' THEN
        RAISE EXCEPTION 'lead is no longer available' USING ERRCODE = '23505';
    END IF;

    -- Routing precedence: student-selected guide, then college-authorised
    -- guides, then the open marketplace.
    IF v_dedicated IS NOT NULL AND v_dedicated <> p_guide THEN
        RAISE EXCEPTION 'lead is reserved for the selected guide' USING ERRCODE = '23505';
    END IF;
    IF v_dedicated IS NULL AND v_tier = 'exclusive' THEN
        IF NOT EXISTS (
            SELECT 1 FROM crm.guide_college_mappings m
            WHERE m.guide_id = p_guide
              AND m.college_id = v_college
              AND m.kind = 'college_authorised'
              AND m.status = 'approved'
        ) THEN
            RAISE EXCEPTION 'lead is routed to college-authorised guides' USING ERRCODE = '23505';
        END IF;
    END IF;

    -- Pilot Programme: the first `guide_free_leads_per_month` standard leads
    -- each calendar month cost nothing while the platform-wide window is open.
    -- Every other tier always consumes credits.
    IF v_tier = 'standard' AND v_price > 0 THEN
        IF crm.fn_pilot_active() THEN
            v_free_limit := crm.fn_lead_free_limit();
            v_free_used := crm.fn_guide_free_leads_used(p_guide);
            IF v_free_used < v_free_limit THEN
                v_price := 0;
            END IF;
        END IF;
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES(p_guide, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT w.balance INTO v_balance FROM crm.wallets w WHERE w.user_id = p_guide FOR UPDATE;
    IF v_balance < v_price THEN
        RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;
    v_next := v_balance - v_price;
    IF v_price > 0 THEN
        UPDATE crm.wallets SET balance = v_next WHERE user_id = p_guide;
        INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
        VALUES (p_guide, 'lead_purchase', -v_price, v_next, 'lead', p_lead,
                CASE WHEN v_req IS NULL THEN 'Single lead acquisition' ELSE 'Guidance lead acquisition' END);
        PERFORM crm.fn_consume_credit_lots(p_guide, v_price);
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
    END IF;

    RETURN QUERY SELECT v_next, v_email, v_req;
END $$;

-- ═══ 7. Anonymous landing capture advertises the Standard tier price ═══
-- Redefines crm.fn_capture_landing_request (last definition in 095). The
-- landing enquiry is a broadcast guidance request: it is stamped with the
-- resolved tier and its pricing_master price. p_price is kept for signature
-- compatibility and ignored — the price is never trusted from the client.
CREATE OR REPLACE FUNCTION crm.fn_capture_landing_request(
    p_mobile     TEXT,
    p_name       TEXT,
    p_email      TEXT,
    p_message    TEXT,
    p_college_id UUID,
    p_price      INTEGER
) RETURNS TABLE(request_id UUID, lead_id UUID, created BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_req UUID;
    v_lead UUID;
    v_tier TEXT;
    v_tier_price INTEGER;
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

    v_tier := crm.fn_resolve_lead_tier('landing_request', p_college_id, NULL);
    v_tier_price := crm.fn_lead_tier_price(v_tier);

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
            p_college_id, NULL, 'landing_request', v_tier, v_tier_price, v_req)
        RETURNING id INTO v_lead;

        INSERT INTO crm.lead_events(student_id, college_id, course_id, source)
        VALUES (NULL, p_college_id, NULL, 'landing_request');
    ELSE
        SELECT l.id INTO v_lead FROM crm.leads l WHERE l.guidance_request_id = v_req;
    END IF;

    RETURN QUERY SELECT v_req, v_lead, created;
END $$;

-- ═══ 8. Public Student Guides table exposes the guide id ═══
-- "Choose this guide" needs the guide's user id, so the approved-offer read
-- gains guide_id. A RETURNS TABLE change requires drop + recreate (105/111
-- pattern).
DROP FUNCTION IF EXISTS crm.fn_public_guide_offers(UUID);

CREATE FUNCTION crm.fn_public_guide_offers(p_college UUID)
RETURNS TABLE (
    id                  TEXT,
    guide_id            TEXT,
    guide_name          TEXT,
    guide_code          TEXT,
    rating_avg          NUMERIC,
    rating_count        INT,
    experience_years    INT,
    specialties         TEXT[],
    languages           TEXT[],
    sponsored           BOOLEAN,
    course_label        TEXT,
    department          TEXT,
    official_fee        NUMERIC,
    concession_amount   NUMERIC,
    student_payable_fee NUMERIC,
    validity_to         DATE,
    terms               TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, crm, platform, catalog
AS $$
    SELECT o.id::text,
           o.guide_id::text,
           COALESCE(gp.display_name, u.display_name, ''),
           COALESCE(gp.guide_code, ''),
           COALESCE(gp.rating_avg, 0),
           COALESCE(gp.rating_count, 0),
           COALESCE(gp.experience_years, 0),
           COALESCE(gp.specialties, '{}'),
           COALESCE(gp.languages, '{}'),
           COALESCE(gp.sponsored, false),
           o.course_label,
           o.department,
           o.official_fee,
           o.concession_amount,
           o.student_payable_fee,
           o.validity_to,
           o.terms
      FROM crm.guide_fee_offers o
      JOIN platform.users u ON u.id = o.guide_id
      LEFT JOIN crm.guide_profiles gp ON gp.user_id = o.guide_id
     WHERE o.college_id = p_college
       AND o.status = 'approved'
       AND o.validity_to >= CURRENT_DATE
     ORDER BY (o.official_fee - o.student_payable_fee) DESC,
              COALESCE(gp.sponsored, false) DESC,
              COALESCE(gp.verified, false) DESC,
              o.created_at DESC;
$$;

ALTER FUNCTION crm.fn_public_guide_offers(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_public_guide_offers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_public_guide_offers(UUID) TO aarvethu_app;

-- ═══ 9. Ownership + grants (SECURITY DEFINER owner role) ═══
ALTER FUNCTION crm.fn_lead_tier_price(TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_pilot_window() OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_pilot_active() OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_lead_free_limit() OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_is_approved(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_resolve_lead_tier(TEXT, UUID, UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_guide_free_leads_used(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_consume_credit_lots(UUID, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_expire_credit_lots(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_acquire_lead(UUID, UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_capture_landing_request(TEXT, TEXT, TEXT, TEXT, UUID, INTEGER) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION crm.fn_lead_tier_price(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_pilot_window() FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_pilot_active() FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_lead_free_limit() FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_guide_is_approved(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_resolve_lead_tier(TEXT, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_guide_free_leads_used(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_consume_credit_lots(UUID, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_expire_credit_lots(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_acquire_lead(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_capture_landing_request(TEXT, TEXT, TEXT, TEXT, UUID, INTEGER) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION crm.fn_lead_tier_price(TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_pilot_window() TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_pilot_active() TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_lead_free_limit() TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_is_approved(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_resolve_lead_tier(TEXT, UUID, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_free_leads_used(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_consume_credit_lots(UUID, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_expire_credit_lots(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_acquire_lead(UUID, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_capture_landing_request(TEXT, TEXT, TEXT, TEXT, UUID, INTEGER) TO aarvethu_app;

COMMENT ON FUNCTION crm.fn_resolve_lead_tier(TEXT, UUID, UUID) IS
    'AY 2027–28 billing: priority_exclusive (student pick) > exclusive (college-authorised) > high_intent (apply_start) > standard.';
COMMENT ON FUNCTION crm.fn_lead_tier_price(TEXT) IS
    'Reads pricing_master.lead_credit_tiers; 1 Credit = ₹1 (defaults 500/1000/1500/2000).';
COMMENT ON FUNCTION crm.fn_pilot_window() IS
    'Platform-wide pilot: pilot_start_date + pilot_months from pricing_master.';
COMMENT ON FUNCTION crm.fn_guide_free_leads_used(UUID) IS
    'Standard leads acquired free this calendar month during the pilot window.';
COMMENT ON FUNCTION crm.fn_acquire_lead(UUID, UUID) IS
    'AY 2027–28 billing: routing guard + pilot quota + lot-consuming credit debit.';
COMMENT ON FUNCTION crm.fn_expire_credit_lots(UUID) IS
    'Expires lapsed purchased-credit lots and debits the wallet with an adjustment ledger row.';
COMMENT ON TABLE crm.credit_lots IS
    'Purchased-credit validity lots (1 Credit = ₹1, valid credit_validity_days). Never-expiring credits are not lotted.';

COMMIT;

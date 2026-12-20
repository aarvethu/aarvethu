-- 119_v4_partner_contract_terms.sql
-- AARVETHU – College Partner Commercial Model 2027–28:
-- "Existing Founding 100 partners retain their agreed contractual benefits."
--
-- User-directed: the platform prices from pricing_master (migration 118), and
-- a Founding 100 college partner that signed earlier terms keeps the terms it
-- agreed. That needs one contract registry: catalog.college_contract_terms,
-- one row per college partner, holding only the money terms that were agreed
-- (a NULL column means "use the platform price"). Nothing is re-priced
-- retroactively: existing leads, campaigns, payments and earnings rows keep
-- the price they were stamped with, and a contract only changes what the
-- NEXT transaction resolves.
--
-- Resolution order for every money reader: active college contract (today
-- inside effective_from..effective_to) -> pricing_master platform default.
--
--   118 readers                119 college-aware readers
--   crm.fn_platform_charge     crm.fn_platform_charge_for(college, kind)
--   crm.fn_min_credit_purchase crm.fn_min_credit_purchase_for(college)
--   catalog.fn_ad_click_price  catalog.fn_ad_click_price_for(college, p)
--   catalog.fn_ad_placements   catalog.fn_ad_placements_for(college)
--   catalog.fn_settlement_days catalog.fn_settlement_days_for(college, fee)
--
-- catalog.fn_sponsor_campaign_create is redefined (last definition in 118)
-- so a campaign of a contracted partner is priced by its contract.
--
-- Forward-only: 118 is never edited. Owner pool (new FORCE-RLS table with a
-- FK to an owner-owned table, SECURITY DEFINER functions reassigned to
-- neondb_owner); cmd/migrate routes 119 through the maintenance pool.

BEGIN;

-- ═══ 1. The contract registry ═══
CREATE TABLE IF NOT EXISTS catalog.college_contract_terms (
    college_id                 UUID PRIMARY KEY
                               REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    contract_ref               TEXT NOT NULL DEFAULT 'FOUNDING-100'
                               CHECK (char_length(btrim(contract_ref)) BETWEEN 2 AND 60),
    -- NULL means "use the platform price from pricing_master".
    application_service_charge INT CHECK (application_service_charge >= 0),
    confirmed_admission_charge INT CHECK (confirmed_admission_charge >= 0),
    min_credit_purchase        INT CHECK (min_credit_purchase >= 0),
    ad_click_prices            JSONB
                               CHECK (ad_click_prices IS NULL OR jsonb_typeof(ad_click_prices) = 'object'),
    settlement_days            JSONB
                               CHECK (settlement_days IS NULL OR jsonb_typeof(settlement_days) = 'object'),
    effective_from             DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to               DATE,
    note                       TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
    created_by                 public.CITEXT,
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_college_contract_window
        CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE INDEX IF NOT EXISTS idx_college_contract_terms_window
    ON catalog.college_contract_terms (effective_from, effective_to);

-- ═══ 2. RLS: the college reads its own contract; staff manage it ═══
ALTER TABLE catalog.college_contract_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_contract_terms FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS college_contract_terms_college ON catalog.college_contract_terms;
CREATE POLICY college_contract_terms_college ON catalog.college_contract_terms
    FOR SELECT USING (
        college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
    );

DROP POLICY IF EXISTS college_contract_terms_staff ON catalog.college_contract_terms;
CREATE POLICY college_contract_terms_staff ON catalog.college_contract_terms
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

GRANT SELECT ON catalog.college_contract_terms TO aarvethu_app;

-- ═══ 3. Reader: one college's active contract (SECURITY DEFINER) ═══
-- The money path runs as the student, guide or college role; a college may
-- only read its own row through the policy above, and the student paying a
-- fee is not that college. This reader projects the active contract only and
-- returns NULL when there is none (or when it is outside its window).
CREATE OR REPLACE FUNCTION catalog.fn_college_contract_terms(p_college UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
    SELECT jsonb_build_object(
               'contract_ref', t.contract_ref,
               'application_service_charge', t.application_service_charge,
               'confirmed_admission_charge', t.confirmed_admission_charge,
               'min_credit_purchase', t.min_credit_purchase,
               'ad_click_prices', t.ad_click_prices,
               'settlement_days', t.settlement_days,
               'effective_from', t.effective_from,
               'effective_to', t.effective_to)
      FROM catalog.college_contract_terms t
     WHERE p_college IS NOT NULL
       AND t.college_id = p_college
       AND CURRENT_DATE >= t.effective_from
       AND (t.effective_to IS NULL OR CURRENT_DATE <= t.effective_to)
$$;

-- ═══ 4. College-aware money readers (contract first, platform second) ═══

-- The AARVETHU charge deducted from a paid college fee, per the college's
-- contract when one is active. p_kind: 'application' | 'admission'.
CREATE OR REPLACE FUNCTION crm.fn_platform_charge_for(p_college UUID, p_kind TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm, catalog, system, pg_temp
AS $$
DECLARE
    v_terms  JSONB := catalog.fn_college_contract_terms(p_college);
    v_charge INTEGER;
BEGIN
    IF v_terms IS NOT NULL THEN
        v_charge := NULLIF(v_terms->>(CASE WHEN p_kind = 'admission'
                                          THEN 'confirmed_admission_charge'
                                          ELSE 'application_service_charge' END), '')::int;
        IF v_charge IS NOT NULL AND v_charge >= 0 THEN
            RETURN v_charge;
        END IF;
    END IF;
    RETURN crm.fn_platform_charge(p_kind);
END $$;

-- Minimum credit purchase / recharge for a college partner.
CREATE OR REPLACE FUNCTION crm.fn_min_credit_purchase_for(p_college UUID)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm, catalog, system, pg_temp
AS $$
DECLARE
    v_terms  JSONB := catalog.fn_college_contract_terms(p_college);
    v_min    INTEGER;
BEGIN
    IF v_terms IS NOT NULL THEN
        v_min := NULLIF(v_terms->>'min_credit_purchase', '')::int;
        IF v_min IS NOT NULL AND v_min >= 0 THEN
            RETURN v_min;
        END IF;
    END IF;
    RETURN crm.fn_min_credit_purchase();
END $$;

-- Per-click price of an advertisement placement, per the college's contract.
-- NULL means the placement is unknown (campaign creation rejects it).
CREATE OR REPLACE FUNCTION catalog.fn_ad_click_price_for(p_college UUID, p_placement TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = catalog, system, pg_temp
AS $$
DECLARE
    v_key    TEXT;
    v_terms  JSONB := catalog.fn_college_contract_terms(p_college);
    v_price  INTEGER;
BEGIN
    v_key := CASE p_placement
        WHEN 'search_top'       THEN 'sponsored_search'
        WHEN 'college_card'     THEN 'sponsored_search'
        WHEN 'homepage_premium' THEN 'premium_homepage_banner'
        ELSE p_placement END;
    IF v_terms IS NOT NULL AND jsonb_typeof(v_terms->'ad_click_prices') = 'object' THEN
        v_price := NULLIF(v_terms->'ad_click_prices'->>v_key, '')::int;
        IF v_price IS NOT NULL AND v_price >= 0 THEN
            RETURN v_price;
        END IF;
    END IF;
    RETURN catalog.fn_ad_click_price(p_placement);
END $$;

-- The advertisement products priced for one college partner.
DROP FUNCTION IF EXISTS catalog.fn_ad_placements_for(UUID);

CREATE FUNCTION catalog.fn_ad_placements_for(p_college UUID)
RETURNS TABLE (placement TEXT, label TEXT, click_price INT, legacy BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
    SELECT p.placement,
           p.label,
           catalog.fn_ad_click_price_for(p_college, p.placement),
           p.legacy
      FROM catalog.fn_ad_placements() p
$$;

-- Settlement lock length, per the college's contract.
CREATE OR REPLACE FUNCTION catalog.fn_settlement_days_for(p_college UUID, p_fee_type TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = catalog, system, pg_temp
AS $$
DECLARE
    v_terms JSONB := catalog.fn_college_contract_terms(p_college);
    v_days  INTEGER;
BEGIN
    IF v_terms IS NOT NULL AND jsonb_typeof(v_terms->'settlement_days') = 'object' THEN
        v_days := NULLIF(v_terms->'settlement_days'->>(CASE WHEN p_fee_type = 'admission_fee'
                                                            THEN 'admission' ELSE 'application' END), '')::int;
        IF v_days IS NOT NULL AND v_days >= 0 THEN
            RETURN v_days;
        END IF;
    END IF;
    RETURN catalog.fn_settlement_days(p_fee_type);
END $$;

-- ═══ 5. Campaign create prices from the college's contract ═══
-- Redefines catalog.fn_sponsor_campaign_create (last definition in 118). The
-- only change is the price reader: the college's contract first, platform
-- price second.
CREATE OR REPLACE FUNCTION catalog.fn_sponsor_campaign_create(
    p_college UUID, p_user UUID, p_name TEXT, p_placement TEXT,
    p_target_state TEXT, p_target_course TEXT, p_budget INT,
    p_start DATE, p_end DATE)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_role    TEXT := current_setting('app.current_user_role', true);
    v_college UUID := NULLIF(current_setting('app.current_college_id', true), '')::uuid;
    v_actor   UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_owner   UUID;
    v_balance INT;
    v_price   INT;
    v_name    TEXT := btrim(COALESCE(p_name, ''));
    v_state   TEXT := btrim(COALESCE(p_target_state, ''));
    v_course  TEXT := btrim(COALESCE(p_target_course, ''));
    v_id      UUID;
BEGIN
    IF v_role IS DISTINCT FROM 'college' THEN
        RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
    END IF;
    IF v_college IS NULL OR v_college IS DISTINCT FROM p_college THEN
        RAISE EXCEPTION 'college scope mismatch' USING ERRCODE = '42501';
    END IF;
    IF v_actor IS NULL OR v_actor IS DISTINCT FROM p_user THEN
        RAISE EXCEPTION 'identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF char_length(v_name) < 2 OR char_length(v_name) > 120 THEN
        RAISE EXCEPTION 'campaign name must be 2-120 characters' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_state) > 80 OR char_length(v_course) > 80 THEN
        RAISE EXCEPTION 'audience fields must be 80 characters or fewer' USING ERRCODE = '22023';
    END IF;
    IF p_budget IS NULL OR p_budget < 50 OR p_budget > 1000000 THEN
        RAISE EXCEPTION 'budget must be between 50 and 1000000 credits' USING ERRCODE = '22023';
    END IF;
    IF p_start IS NULL OR p_end IS NULL THEN
        RAISE EXCEPTION 'start and end dates are required' USING ERRCODE = '22023';
    END IF;
    IF p_start < CURRENT_DATE THEN
        RAISE EXCEPTION 'start date cannot be in the past' USING ERRCODE = '22023';
    END IF;
    IF p_end < p_start THEN
        RAISE EXCEPTION 'end date must be on or after the start date' USING ERRCODE = '22023';
    END IF;
    IF (p_end - p_start) > 365 THEN
        RAISE EXCEPTION 'campaigns can run for at most 365 days' USING ERRCODE = '22023';
    END IF;

    -- Only the five current products can be reserved; the legacy placements
    -- stay readable for stored campaigns and are never newly creatable.
    IF p_placement IS NULL OR NOT EXISTS (
        SELECT 1 FROM catalog.fn_ad_placements() p
        WHERE p.placement = p_placement AND NOT p.legacy
    ) THEN
        RAISE EXCEPTION 'invalid placement' USING ERRCODE = '22023';
    END IF;
    v_price := catalog.fn_ad_click_price_for(p_college, p_placement);

    IF EXISTS (
        SELECT 1 FROM catalog.sponsor_campaigns sc
        WHERE sc.college_id = p_college AND sc.placement = p_placement
          AND sc.status IN ('pending_moderation', 'scheduled', 'active', 'paused')
    ) THEN
        RAISE EXCEPTION 'a campaign is already reserved or live for this placement'
            USING ERRCODE = '23505', CONSTRAINT = 'uq_sponsor_campaign_live';
    END IF;

    SELECT u.id INTO v_owner
    FROM platform.users u
    WHERE u.college_id = p_college AND u.role = 'college' AND u.deleted_at IS NULL
    ORDER BY u.created_at LIMIT 1;
    IF v_owner IS NULL THEN
        RAISE EXCEPTION 'college owner not found' USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES (v_owner, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT w.balance INTO v_balance FROM crm.wallets w WHERE w.user_id = v_owner FOR UPDATE;
    IF v_balance < p_budget THEN
        RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;

    v_balance := v_balance - p_budget;
    UPDATE crm.wallets SET balance = v_balance WHERE user_id = v_owner;

    INSERT INTO catalog.sponsor_campaigns
        (college_id, name, placement, target_state, target_course, budget_credits,
         spent_credits, click_price, start_date, end_date, status, created_by)
    VALUES
        (p_college, v_name, p_placement, v_state, v_course, p_budget,
         0, v_price, p_start, p_end, 'pending_moderation', p_user)
    RETURNING id INTO v_id;

    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (v_owner, 'sponsor_reserve', -p_budget, v_balance, 'sponsor_campaign', v_id,
            'Campaign budget reserved: ' || left(v_name, 60));

    RETURN v_id;
END $$;

-- ═══ 6. Staff writes: set / clear one college's contract ═══
-- Super Admin only (role 'admin'). The Go console validates every field
-- first; the function re-validates the money types as defence in depth and
-- refuses an unknown JSON key.
CREATE OR REPLACE FUNCTION catalog.fn_college_contract_terms_set(
    p_college UUID,
    p_ref TEXT,
    p_app_charge INT,
    p_adm_charge INT,
    p_min_purchase INT,
    p_prices JSONB,
    p_days JSONB,
    p_from DATE,
    p_to DATE,
    p_note TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, system, pg_temp
AS $$
DECLARE
    v_role  TEXT := current_setting('app.current_user_role', true);
    v_email public.CITEXT := NULLIF(current_setting('app.current_user_email', true), '');
    v_ref   TEXT := btrim(COALESCE(p_ref, ''));
    v_note  TEXT := btrim(COALESCE(p_note, ''));
    v_key   TEXT;
BEGIN
    IF v_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'super admin role required' USING ERRCODE = '42501';
    END IF;
    IF p_college IS NULL OR NOT EXISTS (SELECT 1 FROM catalog.colleges c WHERE c.id = p_college) THEN
        RAISE EXCEPTION 'college not found' USING ERRCODE = 'P0002';
    END IF;
    IF char_length(v_ref) < 2 OR char_length(v_ref) > 60 THEN
        RAISE EXCEPTION 'contract_ref must be 2-60 characters' USING ERRCODE = '22023';
    END IF;
    IF (p_app_charge IS NOT NULL AND p_app_charge < 0)
       OR (p_adm_charge IS NOT NULL AND p_adm_charge < 0)
       OR (p_min_purchase IS NOT NULL AND p_min_purchase < 0) THEN
        RAISE EXCEPTION 'contract charges cannot be negative' USING ERRCODE = '22023';
    END IF;
    IF p_from IS NULL THEN
        RAISE EXCEPTION 'effective_from is required' USING ERRCODE = '22023';
    END IF;
    IF p_to IS NOT NULL AND p_to < p_from THEN
        RAISE EXCEPTION 'effective_to must be on or after effective_from' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_note) > 500 THEN
        RAISE EXCEPTION 'note must be 500 characters or fewer' USING ERRCODE = '22023';
    END IF;
    IF p_prices IS NOT NULL THEN
        IF jsonb_typeof(p_prices) <> 'object' THEN
            RAISE EXCEPTION 'ad_click_prices must be an object' USING ERRCODE = '22023';
        END IF;
        FOR v_key IN SELECT jsonb_object_keys(p_prices) LOOP
            IF v_key NOT IN ('sponsored_search', 'course_promotion', 'regional_promotion',
                             'homepage_featured', 'premium_homepage_banner') THEN
                RAISE EXCEPTION 'unknown ad placement: %', v_key USING ERRCODE = '22023';
            END IF;
            IF jsonb_typeof(p_prices->v_key) <> 'number' OR (p_prices->>v_key)::int < 0 THEN
                RAISE EXCEPTION 'ad_click_prices.% must be a non-negative whole number', v_key
                    USING ERRCODE = '22023';
            END IF;
        END LOOP;
    END IF;
    IF p_days IS NOT NULL THEN
        IF jsonb_typeof(p_days) <> 'object' THEN
            RAISE EXCEPTION 'settlement_days must be an object' USING ERRCODE = '22023';
        END IF;
        FOR v_key IN SELECT jsonb_object_keys(p_days) LOOP
            IF v_key NOT IN ('application', 'admission') THEN
                RAISE EXCEPTION 'unknown settlement window: %', v_key USING ERRCODE = '22023';
            END IF;
            IF jsonb_typeof(p_days->v_key) <> 'number' OR (p_days->>v_key)::int < 0 THEN
                RAISE EXCEPTION 'settlement_days.% must be a non-negative whole number', v_key
                    USING ERRCODE = '22023';
            END IF;
        END LOOP;
    END IF;

    INSERT INTO catalog.college_contract_terms
        (college_id, contract_ref, application_service_charge,
         confirmed_admission_charge, min_credit_purchase, ad_click_prices,
         settlement_days, effective_from, effective_to, note, created_by)
    VALUES
        (p_college, v_ref, p_app_charge, p_adm_charge, p_min_purchase, p_prices,
         p_days, p_from, p_to, v_note, v_email)
    ON CONFLICT (college_id) DO UPDATE SET
        contract_ref = EXCLUDED.contract_ref,
        application_service_charge = EXCLUDED.application_service_charge,
        confirmed_admission_charge = EXCLUDED.confirmed_admission_charge,
        min_credit_purchase = EXCLUDED.min_credit_purchase,
        ad_click_prices = EXCLUDED.ad_click_prices,
        settlement_days = EXCLUDED.settlement_days,
        effective_from = EXCLUDED.effective_from,
        effective_to = EXCLUDED.effective_to,
        note = EXCLUDED.note,
        created_by = EXCLUDED.created_by,
        updated_at = now();
END $$;

-- Remove a college's contract: the college falls back to the platform price.
CREATE OR REPLACE FUNCTION catalog.fn_college_contract_terms_clear(p_college UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
DECLARE
    v_role TEXT := current_setting('app.current_user_role', true);
    v_rows INT;
BEGIN
    IF v_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'super admin role required' USING ERRCODE = '42501';
    END IF;
    DELETE FROM catalog.college_contract_terms WHERE college_id = p_college;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RETURN v_rows > 0;
END $$;

-- ═══ 7. Ownership + runtime grants ═══
ALTER TABLE catalog.college_contract_terms OWNER TO neondb_owner;

ALTER FUNCTION catalog.fn_college_contract_terms(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_platform_charge_for(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_min_credit_purchase_for(UUID) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_ad_click_price_for(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_ad_placements_for(UUID) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_settlement_days_for(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_sponsor_campaign_create(UUID, UUID, TEXT, TEXT, TEXT, TEXT, INT, DATE, DATE) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_college_contract_terms_set(UUID, TEXT, INT, INT, INT, JSONB, JSONB, DATE, DATE, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_college_contract_terms_clear(UUID) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION catalog.fn_college_contract_terms(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_platform_charge_for(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_min_credit_purchase_for(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_ad_click_price_for(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_ad_placements_for(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_settlement_days_for(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_college_contract_terms_set(UUID, TEXT, INT, INT, INT, JSONB, JSONB, DATE, DATE, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_college_contract_terms_clear(UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION catalog.fn_college_contract_terms(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_platform_charge_for(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_min_credit_purchase_for(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_ad_click_price_for(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_ad_placements_for(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_settlement_days_for(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_college_contract_terms_set(UUID, TEXT, INT, INT, INT, JSONB, JSONB, DATE, DATE, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_college_contract_terms_clear(UUID) TO aarvethu_app;

COMMENT ON TABLE catalog.college_contract_terms IS
    'Agreed per-college money terms (Founding 100 grandfathering): a NULL column falls back to pricing_master.';
COMMENT ON FUNCTION crm.fn_platform_charge_for(UUID, TEXT) IS
    'AARVETHU charge deducted from a paid fee: the college contract first, pricing_master second.';
COMMENT ON FUNCTION crm.fn_min_credit_purchase_for(UUID) IS
    'Minimum credit purchase / recharge: the college contract first, pricing_master second.';
COMMENT ON FUNCTION catalog.fn_ad_click_price_for(UUID, TEXT) IS
    'Ad click price: the college contract first, pricing_master second.';
COMMENT ON FUNCTION catalog.fn_ad_placements_for(UUID) IS
    'Advertisement products priced for one college partner (contract first).';
COMMENT ON FUNCTION catalog.fn_settlement_days_for(UUID, TEXT) IS
    'Settlement lock: the college contract first, pricing_master second.';

COMMIT;

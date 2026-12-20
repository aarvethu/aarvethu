-- 118_v4_college_partner_commercial_model.sql
-- AARVETHU – College Partner Commercial Model 2027–28 (deduction model).
-- User-directed: the student pays the college's listed fee only; AARVETHU
-- deducts its own charge out of that fee before settling the rest to the college.
--
-- What this migration adds on top of 115 (guide billing model):
--   1. pricing_master gains the policy's money keys so the Super Admin changes
--      them without a deploy:
--        min_credit_purchase          ₹2,000  minimum credit purchase / recharge
--        application_service_charge   ₹250    deducted from a paid application fee
--        confirmed_admission_charge   ₹750    deducted from a paid admission fee
--        ad_click_prices              ₹25 / ₹40 / ₹50 / ₹75 / ₹100 per valid click
--        settlement_days              application 5 days · admission 3 days
--      The retired ₹15 student platform fee is set to 0 — under the deduction
--      model there is no student-side charge at all ("Additional Student
--      Charges – NIL"); the college's fee is the whole amount the student pays.
--   2. Five advertisement products replace the single legacy click price:
--        sponsored_search         ₹25/click
--        course_promotion         ₹40/click
--        regional_promotion       ₹50/click
--        homepage_featured        ₹75/click
--        premium_homepage_banner  ₹100/click
--      catalog.fn_ad_click_price(placement) is the one price reader and
--      catalog.fn_ad_placements() is the one list the console renders. The
--      three legacy placements (search_top, college_card, homepage_premium)
--      stay accepted as aliases so no stored campaign is orphaned.
--   3. campaign creation prices the campaign from the placement card instead
--      of sponsor_config.click_price.
--
-- What it does NOT do (deliberately):
--   • No campaign budget floor change. The ₹2,000 minimum is a minimum CREDIT
--     PURCHASE / RECHARGE (§1); how a college splits credits it already holds
--     between campaigns stays at the existing ₹50 floor.
--   • No re-pricing of existing rows. Every price is stamped at creation
--     (crm.leads.price_credits, catalog.sponsor_campaigns.click_price,
--     admissions.payments, catalog.college_earnings) and is never recomputed,
--     which is what keeps "existing Founding 100 partners retain their agreed
--     contractual benefits" true without a partner override table.
--
-- Forward-only: 115/117 are never edited. Owner pool (FORCE RLS toggles, ALTER
-- of owner-created tables, SECURITY DEFINER function ownership); cmd/migrate
-- routes 118 through the maintenance pool.

BEGIN;

-- ═══ 1. pricing_master: the 2027–28 college-partner money keys ═══
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.app_config (key, value, description) VALUES (
    'pricing_master',
    '{
        "student_platform_fee": 0,
        "guidance_fee_to_student": 0,
        "cancellation_refund_pct": 60,
        "credit_validity_days": 365,
        "min_credit_purchase": 2000,
        "application_service_charge": 250,
        "confirmed_admission_charge": 750,
        "guide_free_leads_per_month": 10,
        "pilot_start_date": "2027-04-01",
        "pilot_months": 3,
        "settlement_days": {"application": 5, "admission": 3},
        "ad_click_prices": {
            "sponsored_search": 25,
            "course_promotion": 40,
            "regional_promotion": 50,
            "homepage_featured": 75,
            "premium_homepage_banner": 100
        },
        "lead_credit_tiers": {
            "standard": 500,
            "high_intent": 1000,
            "exclusive": 1500,
            "priority_exclusive": 2000
        }
    }'::jsonb,
    'Platform pricing master: platform charges, credit purchase floor, click price card, settlement days, refund, credit validity, pilot window and lead tier prices'
) ON CONFLICT (key) DO NOTHING;

-- Rows written before this migration keep every existing key; only the new
-- ones are added (a college's agreed terms are never overwritten).
UPDATE system.app_config
SET value = value || '{
        "min_credit_purchase": 2000,
        "application_service_charge": 250,
        "confirmed_admission_charge": 750,
        "student_platform_fee": 0
    }'::jsonb,
    updated_at = now()
WHERE key = 'pricing_master';

UPDATE system.app_config
SET value = value || '{
        "settlement_days": {"application": 5, "admission": 3}
    }'::jsonb,
    updated_at = now()
WHERE key = 'pricing_master'
  AND NOT (value ? 'settlement_days');

UPDATE system.app_config
SET value = value || '{
        "ad_click_prices": {
            "sponsored_search": 25,
            "course_promotion": 40,
            "regional_promotion": 50,
            "homepage_featured": 75,
            "premium_homepage_banner": 100
        }
    }'::jsonb,
    updated_at = now()
WHERE key = 'pricing_master'
  AND NOT (value ? 'ad_click_prices');

ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

-- ═══ 2. Money readers (SECURITY DEFINER; pricing_master is admin-only) ═══

-- The AARVETHU service charge deducted from a paid college fee.
-- p_kind: 'application' (₹250) | 'admission' (₹750).
CREATE OR REPLACE FUNCTION crm.fn_platform_charge(p_kind TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = crm, system, pg_temp
AS $$
DECLARE
    v_cfg    JSONB;
    v_charge INTEGER;
BEGIN
    v_cfg := system.fn_get_app_config('pricing_master');
    IF p_kind = 'admission' THEN
        v_charge := NULLIF(v_cfg->>'confirmed_admission_charge', '')::int;
        IF v_charge IS NULL OR v_charge < 0 THEN
            v_charge := 750;
        END IF;
    ELSE
        v_charge := NULLIF(v_cfg->>'application_service_charge', '')::int;
        IF v_charge IS NULL OR v_charge < 0 THEN
            v_charge := 250;
        END IF;
    END IF;
    RETURN v_charge;
END $$;

-- Minimum credit purchase / recharge (₹2,000 = 2,000 credits at ₹1 each).
CREATE OR REPLACE FUNCTION crm.fn_min_credit_purchase()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm, system, pg_temp
AS $$
    SELECT GREATEST(0, COALESCE(
        NULLIF(system.fn_get_app_config('pricing_master')->>'min_credit_purchase', '')::int,
        2000))
$$;

-- The per-click price of an advertisement placement. NULL means the placement
-- is unknown (campaign creation rejects it). Legacy placements resolve through
-- the 2027–28 product they map to.
CREATE OR REPLACE FUNCTION catalog.fn_ad_click_price(p_placement TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = catalog, system, pg_temp
AS $$
DECLARE
    v_key    TEXT;
    v_prices JSONB;
    v_price  INTEGER;
BEGIN
    v_key := CASE p_placement
        WHEN 'search_top'       THEN 'sponsored_search'
        WHEN 'college_card'     THEN 'sponsored_search'
        WHEN 'homepage_premium' THEN 'premium_homepage_banner'
        ELSE p_placement END;
    v_prices := system.fn_get_app_config('pricing_master')->'ad_click_prices';
    IF v_prices IS NOT NULL AND jsonb_typeof(v_prices) = 'object' THEN
        v_price := NULLIF(v_prices->>v_key, '')::int;
    END IF;
    IF v_price IS NULL OR v_price < 0 THEN
        v_price := CASE v_key
            WHEN 'sponsored_search'        THEN 25
            WHEN 'course_promotion'        THEN 40
            WHEN 'regional_promotion'      THEN 50
            WHEN 'homepage_featured'       THEN 75
            WHEN 'premium_homepage_banner' THEN 100
            ELSE NULL END;
    END IF;
    RETURN v_price;
END $$;

-- The five 2027–28 advertisement products plus the three legacy placements
-- (legacy = true) the console still has to render for stored campaigns.
DROP FUNCTION IF EXISTS catalog.fn_ad_placements();

CREATE FUNCTION catalog.fn_ad_placements()
RETURNS TABLE (placement TEXT, label TEXT, click_price INT, legacy BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
    SELECT p.placement,
           p.label,
           catalog.fn_ad_click_price(p.placement),
           p.legacy
      FROM (VALUES
        (1, 'sponsored_search',        'Sponsored search',           false),
        (2, 'course_promotion',        'Course promotion',           false),
        (3, 'regional_promotion',      'Regional promotion',         false),
        (4, 'homepage_featured',       'Homepage featured college',  false),
        (5, 'premium_homepage_banner', 'Premium homepage banner',    false),
        (6, 'search_top',              'Search top (legacy)',        true),
        (7, 'college_card',            'College card (legacy)',      true),
        (8, 'homepage_premium',        'Homepage premium (legacy)',  true)
      ) AS p(ord, placement, label, legacy)
     ORDER BY p.ord
$$;

-- Settlement lock length for a paid fee (policy §5): an application fee
-- settles within 5 days, an admission fee reserves for 3 days.
CREATE OR REPLACE FUNCTION catalog.fn_settlement_days(p_fee_type TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = catalog, system, pg_temp
AS $$
DECLARE
    v_days JSONB;
    v_n    INTEGER;
BEGIN
    v_days := system.fn_get_app_config('pricing_master')->'settlement_days';
    IF v_days IS NOT NULL AND jsonb_typeof(v_days) = 'object' THEN
        v_n := NULLIF(v_days->>(CASE WHEN p_fee_type = 'admission_fee'
                                     THEN 'admission' ELSE 'application' END), '')::int;
    END IF;
    IF v_n IS NULL OR v_n < 0 THEN
        v_n := CASE WHEN p_fee_type = 'admission_fee' THEN 3 ELSE 5 END;
    END IF;
    RETURN v_n;
END $$;

-- ═══ 3. Campaign placements: the five ad products join the three legacy ones ═══
ALTER TABLE catalog.sponsor_campaigns DROP CONSTRAINT IF EXISTS sponsor_campaigns_placement_check;
ALTER TABLE catalog.sponsor_campaigns DROP CONSTRAINT IF EXISTS ck_sponsor_campaign_placement;
ALTER TABLE catalog.sponsor_campaigns ADD CONSTRAINT ck_sponsor_campaign_placement
    CHECK (placement IN (
        'sponsored_search', 'course_promotion', 'regional_promotion',
        'homepage_featured', 'premium_homepage_banner',
        'search_top', 'college_card', 'homepage_premium'));

-- ═══ 4. Campaign create prices the campaign from the ad price card ═══
-- Redefines catalog.fn_sponsor_campaign_create (last definition in 117).
-- Same signature; the only change is where click_price comes from: the
-- placement's 2027–28 click price instead of sponsor_config.click_price, and
-- the placement itself is accepted exactly when that price exists.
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

    -- The 2027–28 ad price card is the only click price: sponsored search
    -- ₹25, course promotion ₹40, regional promotion ₹50, homepage featured
    -- ₹75, premium homepage banner ₹100 (read from pricing_master). Only the
    -- five current products can be reserved; the legacy placements stay
    -- readable for stored campaigns and are never newly creatable.
    IF p_placement IS NULL OR NOT EXISTS (
        SELECT 1 FROM catalog.fn_ad_placements() p
        WHERE p.placement = p_placement AND NOT p.legacy
    ) THEN
        RAISE EXCEPTION 'invalid placement' USING ERRCODE = '22023';
    END IF;
    v_price := catalog.fn_ad_click_price(p_placement);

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

-- ═══ 5. Ownership + runtime grants ═══
ALTER FUNCTION crm.fn_platform_charge(TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_min_credit_purchase() OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_ad_click_price(TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_ad_placements() OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_settlement_days(TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_sponsor_campaign_create(UUID, UUID, TEXT, TEXT, TEXT, TEXT, INT, DATE, DATE) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION crm.fn_platform_charge(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_min_credit_purchase() FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_ad_click_price(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_ad_placements() FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_settlement_days(TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION crm.fn_platform_charge(TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_min_credit_purchase() TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_ad_click_price(TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_ad_placements() TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_settlement_days(TEXT) TO aarvethu_app;

COMMENT ON FUNCTION crm.fn_platform_charge(TEXT) IS
    'AY 2027–28 deduction model: AARVETHU charge deducted from a paid college fee (application ₹250, admission ₹750).';
COMMENT ON FUNCTION crm.fn_min_credit_purchase() IS
    'AY 2027–28 minimum credit purchase / recharge (₹2,000 = 2,000 credits at ₹1).';
COMMENT ON FUNCTION catalog.fn_ad_click_price(TEXT) IS
    'AY 2027–28 ad price card per click (₹25/₹40/₹50/₹75/₹100); legacy placements map to their 2027–28 product.';
COMMENT ON FUNCTION catalog.fn_ad_placements() IS
    'The five 2027–28 advertisement products plus the three legacy placements, each with its click price.';
COMMENT ON FUNCTION catalog.fn_settlement_days(TEXT) IS
    'Settlement lock length: application fee 5 days, admission fee 3 days (pricing_master.settlement_days).';

COMMIT;

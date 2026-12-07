-- 103_v4_batch1_ui_completion.sql
-- V4.0 Batch 1 (user-directed 2026-12-06): schema support for the UI completion
-- pass. Every change is forward-only; 097/098/099/102 are never edited.
--
-- Contents:
--   1. College listing provenance + explicit publish gate
--   2. Guide public ID, correction loop and resubmission
--   3. Approved guide offers readable on the public college profile
--   4. 7-day Assist Access expiry
--   5. Guide free-monthly-pilot quota in crm.fn_acquire_lead
--   6. Guide college-mapping requests
--   7. T+3 / T+5 settlement locks + maker-checker payouts
--   8. 16-state application lifecycle
--   9. 7-factor AARVETHU score weights

-- ═══ 1. Listing provenance + explicit publish ═══
ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS source_provenance TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;

-- The generated predicate gains listing_published for both listing types, so
-- account approval (partner_status) can never publish a record by itself.
-- Drop the dependent policies explicitly first, then rebuild them below.
DROP POLICY IF EXISTS colleges_public_read ON catalog.colleges;
DROP POLICY IF EXISTS infra_public_read ON catalog.college_infra;
DROP POLICY IF EXISTS hostel_public_read ON catalog.college_hostel;
DROP POLICY IF EXISTS place_public_read ON catalog.college_placement;
DROP POLICY IF EXISTS food_public_read ON catalog.college_food;
DROP POLICY IF EXISTS menu_public_read ON catalog.college_food_menu;
DROP POLICY IF EXISTS legal_public_read ON catalog.college_legal;
DROP POLICY IF EXISTS rep_public_read ON catalog.college_representative;
DROP POLICY IF EXISTS college_photos_public_read ON catalog.college_photos;
DROP POLICY IF EXISTS courses_public ON catalog.courses;
DROP POLICY IF EXISTS fees_public ON catalog.course_fees;
DROP INDEX IF EXISTS catalog.idx_colleges_is_published;

ALTER TABLE catalog.colleges NO FORCE ROW LEVEL SECURITY;

-- Preserve today's visible set: every verified, complete partner was public.
UPDATE catalog.colleges
SET listing_published = true
WHERE listing_type = 'verified_partner'::public.college_listing_type
  AND partner_status = 'verified'::public.college_status
  AND completion_percent = 100
  AND NOT listing_published;

ALTER TABLE catalog.colleges DROP COLUMN IF EXISTS is_published;
ALTER TABLE catalog.colleges
    ADD COLUMN is_published BOOLEAN
        GENERATED ALWAYS AS (
            deleted_at IS NULL
            AND listing_published
            AND (
                (
                    listing_type = 'verified_partner'::public.college_listing_type
                    AND partner_status = 'verified'::public.college_status
                    AND completion_percent = 100
                )
                OR (
                    listing_type = 'information_listing'::public.college_listing_type
                    AND source_provenance <> ''
                    AND last_checked_at IS NOT NULL
                )
            )
        ) STORED;

CREATE INDEX IF NOT EXISTS idx_colleges_is_published
    ON catalog.colleges (listing_type, updated_at DESC)
    WHERE is_published;

ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;

CREATE POLICY colleges_public_read ON catalog.colleges
    FOR SELECT USING (is_published);

CREATE POLICY infra_public_read ON catalog.college_infra
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_infra.college_id AND c.is_published));
CREATE POLICY hostel_public_read ON catalog.college_hostel
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_hostel.college_id AND c.is_published));
CREATE POLICY place_public_read ON catalog.college_placement
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_placement.college_id AND c.is_published));
CREATE POLICY food_public_read ON catalog.college_food
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_food.college_id AND c.is_published));
CREATE POLICY menu_public_read ON catalog.college_food_menu
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_food_menu.college_id AND c.is_published));
CREATE POLICY legal_public_read ON catalog.college_legal
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_legal.college_id AND c.is_published));
CREATE POLICY rep_public_read ON catalog.college_representative
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_representative.college_id AND c.is_published));
CREATE POLICY college_photos_public_read ON catalog.college_photos
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = college_photos.college_id AND c.is_published));
CREATE POLICY courses_public ON catalog.courses
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        WHERE c.id = courses.college_id AND c.is_published));
CREATE POLICY fees_public ON catalog.course_fees
    FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
        JOIN catalog.courses co ON co.id = course_fees.course_id
        WHERE c.id = co.college_id AND c.is_published));

-- ═══ 2. Guide public ID + correction loop ═══
ALTER TYPE public.crm_guide_verification_status ADD VALUE IF NOT EXISTS 'correction_requested';

ALTER TABLE crm.guide_profiles
    ADD COLUMN IF NOT EXISTS guide_code TEXT,
    ADD COLUMN IF NOT EXISTS correction_note TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

CREATE SEQUENCE IF NOT EXISTS crm.guide_code_seq START 1;

WITH numbered AS (
    SELECT user_id, row_number() OVER (ORDER BY created_at, user_id) AS n
    FROM crm.guide_profiles
    WHERE guide_code IS NULL
)
UPDATE crm.guide_profiles gp
SET guide_code = 'GD-' || lpad((1000 + numbered.n)::text, 4, '0')
FROM numbered
WHERE gp.user_id = numbered.user_id;

SELECT setval('crm.guide_code_seq',
              GREATEST(1000, COALESCE((SELECT max(right(guide_code, 4)::int) FROM crm.guide_profiles), 1000)),
              true);

CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_profiles_code
    ON crm.guide_profiles (guide_code)
    WHERE guide_code IS NOT NULL;

ALTER TABLE crm.guide_review_verdicts DROP CONSTRAINT IF EXISTS guide_review_verdicts_verdict_check;
ALTER TABLE crm.guide_review_verdicts ADD CONSTRAINT guide_review_verdicts_verdict_check
    CHECK (verdict IN ('approve', 'reject', 'flag', 'correction'));

-- ═══ 3. Public read of approved guide offers ═══
ALTER TABLE crm.guide_fee_offers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guide_offer_public_read ON crm.guide_fee_offers;
CREATE POLICY guide_offer_public_read ON crm.guide_fee_offers
    FOR SELECT USING (
        status = 'approved'
        AND validity_to >= CURRENT_DATE
    );

-- ═══ 4. 7-day Assist Access expiry ═══
ALTER TABLE crm.access_grants
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS granted_by CITEXT;

UPDATE crm.access_grants
SET expires_at = granted_at + interval '7 days'
WHERE granted AND expires_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_access_grants_active
    ON crm.access_grants (student_id, guide_id, expires_at)
    WHERE granted;

-- ═══ 5. Guide free monthly pilot (10 standard leads) ═══
CREATE OR REPLACE FUNCTION crm.fn_guide_free_leads_used(p_guide UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
    SELECT COALESCE(count(*), 0)::int
    FROM crm.lead_acquisitions a
    JOIN crm.leads l ON l.id = a.lead_id
    WHERE a.guide_id = p_guide
      AND a.price_credits = 0
      AND l.tier = 'standard'
      AND a.acquired_at >= date_trunc('month', now())
$$;

ALTER FUNCTION crm.fn_guide_free_leads_used(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_guide_free_leads_used(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_guide_free_leads_used(UUID) TO aarvethu_app;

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

    SELECT l.status::text, l.price_credits, l.tier::text, l.guidance_request_id, l.student_email, l.student_name, l.student_id
    INTO v_status, v_price, v_tier, v_req, v_email, v_name, v_sid
    FROM crm.leads l WHERE l.id = p_lead FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'lead not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'open' THEN
        RAISE EXCEPTION 'lead is no longer available' USING ERRCODE = '23505';
    END IF;

    -- V4.0 free monthly pilot: the first 10 standard leads each calendar month
    -- cost a guide nothing. Priority leads always consume credits.
    IF v_tier = 'standard' THEN
        v_free_used := crm.fn_guide_free_leads_used(p_guide);
        IF v_free_used < 10 THEN
            v_price := 0;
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
        INSERT INTO crm.crm_students(guide_id, student_id, student_name, student_email, request_id)
        VALUES (p_guide, v_sid, v_name, v_email, v_req)
        ON CONFLICT (guide_id, student_id) DO UPDATE
            SET request_id = EXCLUDED.request_id, last_activity_at = now();
    END IF;

    RETURN QUERY SELECT v_next, v_email, v_req;
END $$;

ALTER FUNCTION crm.fn_acquire_lead(UUID, UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_acquire_lead(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_acquire_lead(UUID, UUID) TO aarvethu_app;

-- ═══ 6. Guide college-mapping requests ═══
CREATE TABLE IF NOT EXISTS crm.guide_college_mappings (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id    UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_id  UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    department  TEXT        NOT NULL DEFAULT '',
    kind        TEXT        NOT NULL DEFAULT 'declared'
                CHECK (kind IN ('declared', 'college_authorised')),
    status      TEXT        NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected')),
    note        TEXT        NOT NULL DEFAULT '',
    decided_by  CITEXT,
    decided_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_guide_college_mapping UNIQUE (guide_id, college_id, department)
);
CREATE INDEX IF NOT EXISTS idx_guide_mappings_guide
    ON crm.guide_college_mappings (guide_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_guide_mappings_college
    ON crm.guide_college_mappings (college_id, status);

ALTER TABLE crm.guide_college_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_college_mappings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS guide_mappings_guide ON crm.guide_college_mappings;
CREATE POLICY guide_mappings_guide ON crm.guide_college_mappings
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );

DROP POLICY IF EXISTS guide_mappings_college ON crm.guide_college_mappings;
CREATE POLICY guide_mappings_college ON crm.guide_college_mappings
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'college'
        AND college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
    );

DROP POLICY IF EXISTS guide_mappings_college_update ON crm.guide_college_mappings;
CREATE POLICY guide_mappings_college_update ON crm.guide_college_mappings
    FOR UPDATE USING (
        current_setting('app.current_user_role', true) = 'college'
        AND college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
    );

DROP POLICY IF EXISTS guide_mappings_admin ON crm.guide_college_mappings;
CREATE POLICY guide_mappings_admin ON crm.guide_college_mappings
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- Declared mappings are self-attested and active immediately.
UPDATE crm.guide_college_mappings
SET status = 'approved', decided_at = now()
WHERE kind = 'declared' AND status = 'pending';

-- ═══ 7. T+3 / T+5 settlement + maker-checker ═══
ALTER TABLE catalog.college_payouts
    ADD COLUMN IF NOT EXISTS payment_kind TEXT NOT NULL DEFAULT 'application_fee'
        CHECK (payment_kind IN ('application_fee', 'admission_fee')),
    ADD COLUMN IF NOT EXISTS available_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS approved_by CITEXT,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

UPDATE catalog.college_payouts
SET available_at = created_at + CASE WHEN payment_kind = 'admission_fee'
    THEN interval '5 days' ELSE interval '3 days' END
WHERE available_at IS NULL;

ALTER TABLE catalog.college_payouts DROP CONSTRAINT IF EXISTS college_payouts_status_check;
ALTER TABLE catalog.college_payouts ADD CONSTRAINT college_payouts_status_check
    CHECK (status IN ('pending', 'approved', 'settled'));

-- ═══ 8. 16-state application lifecycle ═══
ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'resubmitted';
ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'accepted';
ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'paid';
ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'refund_pending';
ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'refunded';
ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'expired';

ALTER TABLE admissions.applications
    ADD COLUMN IF NOT EXISTS cancelled_by TEXT
        CHECK (cancelled_by IS NULL OR cancelled_by IN ('student', 'college', 'platform'));

UPDATE admissions.applications
SET cancelled_by = 'student'
WHERE cancelled_by IS NULL
  AND status IN ('withdrawn', 'offer_unavailable');

-- ═══ 9. 7-factor AARVETHU score weights ═══
UPDATE system.app_config
SET value = (value - 'rating_weight' - 'completion_weight' - 'engagement_weight' - 'verified_weight')
    || jsonb_build_object(
        'sla_compliance_weight', 25,
        'admission_conversion_weight', 20,
        'lead_engagement_weight', 15,
        'low_cancellations_weight', 15,
        'profile_engagement_weight', 10,
        'student_feedback_weight', 10,
        'profile_completeness_weight', 5
    ),
    updated_at = now()
WHERE key = 'score_bonus_config';

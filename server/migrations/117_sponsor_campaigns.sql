-- 117_sponsor_campaigns.sql
-- Sponsor campaign engine (V16, user-directed 2026-12-10).
--
-- Per-click budget campaigns: college creates campaign -> selects placement,
-- location and course audience -> sets budget and dates -> budget is reserved
-- from the shared AARVETHU Credits wallet -> admin/support moderation ->
-- scheduled/live -> each valid click consumes click_price from the reserved
-- budget -> at zero the campaign pauses -> unused budget is released on
-- reject/cancel/expiry. One campaign per college + placement may be reserved
-- or live at a time (no oversell).
--
-- The legacy per-click flag (catalog.colleges.sponsored funded by a sponsor
-- top-up with no campaign) stays as the fallback when a college has no live
-- campaign. All writes go through SECURITY DEFINER functions (single mutation
-- path §3.5); sponsor_campaign_clicks is append-only; no student identity is
-- ever exposed to the college console.
--
-- Depends on 005 (catalog.colleges), 057 (college_card_clicks + billing
-- pattern), 041/044 (crm wallets), 116 (wallet kinds).

-- ═══ 1. catalog.sponsor_campaigns ═══
CREATE TABLE IF NOT EXISTS catalog.sponsor_campaigns (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id      UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    name            TEXT        NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
    placement       TEXT        NOT NULL CHECK (placement IN ('search_top', 'college_card', 'homepage_premium')),
    target_state    TEXT        NOT NULL DEFAULT '',
    target_course   TEXT        NOT NULL DEFAULT '',
    budget_credits  INT         NOT NULL CHECK (budget_credits BETWEEN 50 AND 1000000),
    spent_credits   INT         NOT NULL DEFAULT 0 CHECK (spent_credits >= 0),
    click_price     INT         NOT NULL DEFAULT 1 CHECK (click_price >= 1),
    start_date      DATE        NOT NULL,
    end_date        DATE        NOT NULL,
    status          TEXT        NOT NULL DEFAULT 'pending_moderation'
                    CHECK (status IN ('pending_moderation', 'scheduled', 'active', 'paused', 'rejected', 'completed', 'cancelled')),
    moderation_note TEXT        NOT NULL DEFAULT '',
    moderated_by    UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    moderated_at    TIMESTAMPTZ,
    created_by      UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_sponsor_campaign_dates CHECK (end_date >= start_date),
    CONSTRAINT ck_sponsor_campaign_spent CHECK (spent_credits <= budget_credits)
);
CREATE INDEX IF NOT EXISTS idx_sponsor_campaigns_college_created
    ON catalog.sponsor_campaigns(college_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sponsor_campaigns_status_dates
    ON catalog.sponsor_campaigns(status, start_date, end_date);
-- Prevent oversell: one campaign per placement may be reserved or live.
CREATE UNIQUE INDEX IF NOT EXISTS uq_sponsor_campaign_live
    ON catalog.sponsor_campaigns(college_id, placement)
    WHERE status IN ('pending_moderation', 'scheduled', 'active', 'paused');

-- ═══ 2. catalog.sponsor_campaign_clicks (append-only) ═══
CREATE TABLE IF NOT EXISTS catalog.sponsor_campaign_clicks (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id   UUID        NOT NULL REFERENCES catalog.sponsor_campaigns(id) ON DELETE CASCADE,
    college_id    UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    student_id    UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    course_id     UUID        REFERENCES catalog.courses(id) ON DELETE SET NULL,
    source        TEXT        NOT NULL CHECK (source IN ('college_card', 'profile_view', 'apply_start')),
    credits_spent INT         NOT NULL DEFAULT 0 CHECK (credits_spent >= 0),
    click_date    DATE        NOT NULL DEFAULT CURRENT_DATE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_sponsor_campaign_click_day UNIQUE (campaign_id, student_id, click_date)
);
CREATE INDEX IF NOT EXISTS idx_sponsor_campaign_clicks_college
    ON catalog.sponsor_campaign_clicks(college_id, created_at DESC);

DROP TRIGGER IF EXISTS tr_sponsor_campaign_clicks_no_update ON catalog.sponsor_campaign_clicks;
DROP TRIGGER IF EXISTS tr_sponsor_campaign_clicks_no_delete ON catalog.sponsor_campaign_clicks;
CREATE TRIGGER tr_sponsor_campaign_clicks_no_update BEFORE UPDATE ON catalog.sponsor_campaign_clicks
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_sponsor_campaign_clicks_no_delete BEFORE DELETE ON catalog.sponsor_campaign_clicks
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

-- ═══ 3. RLS ═══
ALTER TABLE catalog.sponsor_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sponsor_campaigns_college ON catalog.sponsor_campaigns;
CREATE POLICY sponsor_campaigns_college ON catalog.sponsor_campaigns FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS sponsor_campaigns_staff ON catalog.sponsor_campaigns;
CREATE POLICY sponsor_campaigns_staff ON catalog.sponsor_campaigns FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
ALTER TABLE catalog.sponsor_campaigns FORCE ROW LEVEL SECURITY;

ALTER TABLE catalog.sponsor_campaign_clicks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sponsor_campaign_clicks_college ON catalog.sponsor_campaign_clicks;
CREATE POLICY sponsor_campaign_clicks_college ON catalog.sponsor_campaign_clicks FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS sponsor_campaign_clicks_staff ON catalog.sponsor_campaign_clicks;
CREATE POLICY sponsor_campaign_clicks_staff ON catalog.sponsor_campaign_clicks FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
ALTER TABLE catalog.sponsor_campaign_clicks FORCE ROW LEVEL SECURITY;

GRANT SELECT ON catalog.sponsor_campaigns TO aarvethu_app;
GRANT SELECT ON catalog.sponsor_campaign_clicks TO aarvethu_app;

-- ═══ 4. Release helper: return unused reserved budget to the college wallet ═══
CREATE OR REPLACE FUNCTION catalog.fn_sponsor_release_credits(
    p_college UUID, p_amount INT, p_campaign UUID, p_note TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_owner   UUID;
    v_balance INT;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
        SELECT COALESCE(w.balance, 0) INTO v_balance
        FROM crm.wallets w
        JOIN platform.users u ON u.id = w.user_id
        WHERE u.college_id = p_college AND u.role = 'college'
        ORDER BY u.created_at LIMIT 1;
        RETURN COALESCE(v_balance, 0);
    END IF;

    SELECT u.id INTO v_owner
    FROM platform.users u
    WHERE u.college_id = p_college AND u.role = 'college' AND u.deleted_at IS NULL
    ORDER BY u.created_at LIMIT 1;
    IF v_owner IS NULL THEN
        RETURN 0;
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES (v_owner, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT w.balance INTO v_balance FROM crm.wallets w WHERE w.user_id = v_owner FOR UPDATE;
    v_balance := v_balance + p_amount;
    UPDATE crm.wallets SET balance = v_balance WHERE user_id = v_owner;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (v_owner, 'sponsor_release', p_amount, v_balance, 'sponsor_campaign', p_campaign, COALESCE(p_note, ''));
    RETURN v_balance;
END $$;

-- ═══ 5. Keep catalog.colleges.sponsored in sync with campaign state ═══
-- When a college has campaigns, sponsored mirrors "has an active campaign".
-- A college with no campaign keeps its legacy top-up flag untouched.
CREATE OR REPLACE FUNCTION catalog.fn_sponsor_sync_college(p_college UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
BEGIN
    UPDATE catalog.colleges c
       SET sponsored = EXISTS (
           SELECT 1 FROM catalog.sponsor_campaigns sc
           WHERE sc.college_id = p_college
             AND sc.status = 'active'
             AND CURRENT_DATE BETWEEN sc.start_date AND sc.end_date
       )
     WHERE c.id = p_college
       AND EXISTS (SELECT 1 FROM catalog.sponsor_campaigns sc WHERE sc.college_id = p_college);
END $$;

-- ═══ 6. Campaign create: validate + reserve budget atomically ═══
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
    v_price   INT := 1;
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
    IF p_placement IS NULL OR p_placement NOT IN ('search_top', 'college_card', 'homepage_premium') THEN
        RAISE EXCEPTION 'invalid placement' USING ERRCODE = '22023';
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

    BEGIN
        SELECT COALESCE((system.fn_get_app_config('sponsor_config')->>'click_price')::int, 1)
          INTO v_price;
    EXCEPTION WHEN OTHERS THEN
        v_price := 1;
    END;
    IF v_price IS NULL OR v_price < 1 THEN
        v_price := 1;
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

-- ═══ 7. College actions: pause / resume / cancel (release remainder) ═══
CREATE OR REPLACE FUNCTION catalog.fn_sponsor_campaign_action(
    p_campaign UUID, p_college UUID, p_action TEXT)
RETURNS TABLE(r_status TEXT, r_released INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_role      TEXT := current_setting('app.current_user_role', true);
    v_scope     UUID := NULLIF(current_setting('app.current_college_id', true), '')::uuid;
    v_c         RECORD;
    v_remaining INT := 0;
    v_released  INT := 0;
    v_next      TEXT;
BEGIN
    IF v_role IS DISTINCT FROM 'college' THEN
        RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
    END IF;
    IF v_scope IS NULL OR v_scope IS DISTINCT FROM p_college THEN
        RAISE EXCEPTION 'college scope mismatch' USING ERRCODE = '42501';
    END IF;
    IF p_action IS NULL OR p_action NOT IN ('pause', 'resume', 'cancel') THEN
        RAISE EXCEPTION 'invalid campaign action' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_c
    FROM catalog.sponsor_campaigns c
    WHERE c.id = p_campaign AND c.college_id = p_college
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
    END IF;

    IF p_action = 'pause' THEN
        IF v_c.status NOT IN ('scheduled', 'active') THEN
            RAISE EXCEPTION 'only scheduled or live campaigns can be paused' USING ERRCODE = '22023';
        END IF;
        v_next := 'paused';
        UPDATE catalog.sponsor_campaigns SET status = v_next, updated_at = now() WHERE id = v_c.id;
        PERFORM catalog.fn_sponsor_sync_college(p_college);
        RETURN QUERY SELECT v_next, 0;
        RETURN;
    END IF;

    IF p_action = 'resume' THEN
        IF v_c.status <> 'paused' THEN
            RAISE EXCEPTION 'only paused campaigns can be resumed' USING ERRCODE = '22023';
        END IF;
        IF v_c.spent_credits >= v_c.budget_credits THEN
            RAISE EXCEPTION 'campaign budget is exhausted; cancel it and start a new campaign' USING ERRCODE = '22023';
        END IF;
        IF v_c.end_date < CURRENT_DATE THEN
            v_remaining := v_c.budget_credits - v_c.spent_credits;
            IF v_remaining > 0 THEN
                PERFORM catalog.fn_sponsor_release_credits(p_college, v_remaining, v_c.id, 'Unused campaign budget released');
                v_released := v_remaining;
            END IF;
            UPDATE catalog.sponsor_campaigns SET status = 'completed', updated_at = now() WHERE id = v_c.id;
            PERFORM catalog.fn_sponsor_sync_college(p_college);
            RETURN QUERY SELECT 'completed'::TEXT, v_released;
            RETURN;
        END IF;
        v_next := CASE WHEN v_c.start_date > CURRENT_DATE THEN 'scheduled' ELSE 'active' END;
        UPDATE catalog.sponsor_campaigns SET status = v_next, updated_at = now() WHERE id = v_c.id;
        PERFORM catalog.fn_sponsor_sync_college(p_college);
        RETURN QUERY SELECT v_next, 0;
        RETURN;
    END IF;

    -- cancel
    IF v_c.status IN ('completed', 'cancelled', 'rejected') THEN
        RAISE EXCEPTION 'campaign is already closed' USING ERRCODE = '22023';
    END IF;
    v_remaining := v_c.budget_credits - v_c.spent_credits;
    IF v_remaining > 0 THEN
        PERFORM catalog.fn_sponsor_release_credits(p_college, v_remaining, v_c.id, 'Unused campaign budget released');
        v_released := v_remaining;
    END IF;
    UPDATE catalog.sponsor_campaigns SET status = 'cancelled', updated_at = now() WHERE id = v_c.id;
    PERFORM catalog.fn_sponsor_sync_college(p_college);
    RETURN QUERY SELECT 'cancelled'::TEXT, v_released;
END $$;

-- ═══ 8. Staff moderation: approve / reject (reject releases the budget) ═══
CREATE OR REPLACE FUNCTION catalog.fn_sponsor_campaign_moderate(
    p_campaign UUID, p_decision TEXT, p_note TEXT)
RETURNS TABLE(r_status TEXT, r_released INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_role      TEXT := current_setting('app.current_user_role', true);
    v_actor     UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_c         RECORD;
    v_remaining INT := 0;
    v_released  INT := 0;
    v_next      TEXT;
    v_note      TEXT := btrim(COALESCE(p_note, ''));
BEGIN
    IF v_role IS NULL OR v_role NOT IN ('admin', 'support') THEN
        RAISE EXCEPTION 'admin or support role required' USING ERRCODE = '42501';
    END IF;
    IF p_decision IS NULL OR p_decision NOT IN ('approve', 'reject') THEN
        RAISE EXCEPTION 'decision must be approve or reject' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_note) > 500 THEN
        RAISE EXCEPTION 'moderation note must be 500 characters or fewer' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_c
    FROM catalog.sponsor_campaigns c
    WHERE c.id = p_campaign
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_c.status <> 'pending_moderation' THEN
        RAISE EXCEPTION 'campaign is not awaiting moderation' USING ERRCODE = '22023';
    END IF;

    IF p_decision = 'approve' THEN
        IF v_c.end_date < CURRENT_DATE THEN
            v_remaining := v_c.budget_credits - v_c.spent_credits;
            IF v_remaining > 0 THEN
                PERFORM catalog.fn_sponsor_release_credits(v_c.college_id, v_remaining, v_c.id, 'Campaign expired before approval');
                v_released := v_remaining;
            END IF;
            UPDATE catalog.sponsor_campaigns
               SET status = 'completed',
                   moderation_note = COALESCE(NULLIF(v_note, ''), 'Campaign window already ended'),
                   moderated_by = v_actor, moderated_at = now(), updated_at = now()
             WHERE id = v_c.id;
            PERFORM catalog.fn_sponsor_sync_college(v_c.college_id);
            RETURN QUERY SELECT 'completed'::TEXT, v_released;
            RETURN;
        END IF;
        v_next := CASE WHEN v_c.start_date > CURRENT_DATE THEN 'scheduled' ELSE 'active' END;
        UPDATE catalog.sponsor_campaigns
           SET status = v_next, moderation_note = v_note, moderated_by = v_actor,
               moderated_at = now(), updated_at = now()
         WHERE id = v_c.id;
        PERFORM catalog.fn_sponsor_sync_college(v_c.college_id);
        RETURN QUERY SELECT v_next, 0;
        RETURN;
    END IF;

    v_remaining := v_c.budget_credits - v_c.spent_credits;
    IF v_remaining > 0 THEN
        PERFORM catalog.fn_sponsor_release_credits(v_c.college_id, v_remaining, v_c.id, 'Campaign rejected - budget released');
        v_released := v_remaining;
    END IF;
    UPDATE catalog.sponsor_campaigns
       SET status = 'rejected', moderation_note = v_note, moderated_by = v_actor,
           moderated_at = now(), updated_at = now()
     WHERE id = v_c.id;
    PERFORM catalog.fn_sponsor_sync_college(v_c.college_id);
    RETURN QUERY SELECT 'rejected'::TEXT, v_released;
END $$;

-- ═══ 9. Lifecycle sweep: activate scheduled, complete expired, release ═══
-- p_college NULL sweeps every college (staff queue); otherwise scoped to the
-- caller's college.
CREATE OR REPLACE FUNCTION catalog.fn_sponsor_campaign_sweep(p_college UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    r          RECORD;
    v_remaining INT;
    v_college  UUID;
BEGIN
    UPDATE catalog.sponsor_campaigns
       SET status = 'active', updated_at = now()
     WHERE status = 'scheduled'
       AND start_date <= CURRENT_DATE AND end_date >= CURRENT_DATE
       AND (p_college IS NULL OR college_id = p_college);

    FOR r IN
        SELECT * FROM catalog.sponsor_campaigns
         WHERE status IN ('scheduled', 'active', 'paused')
           AND end_date < CURRENT_DATE
           AND (p_college IS NULL OR college_id = p_college)
         FOR UPDATE
    LOOP
        v_remaining := r.budget_credits - r.spent_credits;
        IF v_remaining > 0 THEN
            PERFORM catalog.fn_sponsor_release_credits(r.college_id, v_remaining, r.id, 'Unused campaign budget released');
        END IF;
        UPDATE catalog.sponsor_campaigns SET status = 'completed', updated_at = now() WHERE id = r.id;
        PERFORM catalog.fn_sponsor_sync_college(r.college_id);
    END LOOP;

    IF p_college IS NOT NULL THEN
        PERFORM catalog.fn_sponsor_sync_college(p_college);
    ELSE
        FOR v_college IN SELECT DISTINCT college_id FROM catalog.sponsor_campaigns LOOP
            PERFORM catalog.fn_sponsor_sync_college(v_college);
        END LOOP;
    END IF;
END $$;

-- ═══ 10. Billable campaign click (student role; idempotent per day) ═══
CREATE OR REPLACE FUNCTION catalog.fn_record_sponsor_campaign_click(
    p_campaign UUID, p_student UUID, p_course UUID, p_source TEXT)
RETURNS TABLE(r_sponsored BOOLEAN, r_credits_spent INT, r_balance INT, r_status TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_actor   UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role    TEXT := current_setting('app.current_user_role', true);
    v_camp    RECORD;
    v_prev    RECORD;
    v_owner   UUID;
    v_balance INT := 0;
    v_spent   INT := 0;
    v_price   INT := 1;
    v_status  TEXT;
    v_next    TEXT := 'paused';
BEGIN
    IF v_role NOT IN ('student', 'admin', 'support') THEN
        RAISE EXCEPTION 'student role required' USING ERRCODE = '42501';
    END IF;
    IF v_role = 'student' AND p_student IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'click identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF p_source IS NULL OR p_source NOT IN ('college_card', 'profile_view', 'apply_start') THEN
        RAISE EXCEPTION 'invalid click source' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_camp
    FROM catalog.sponsor_campaigns sc
    WHERE sc.id = p_campaign
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT u.id INTO v_owner
    FROM platform.users u
    WHERE u.college_id = v_camp.college_id AND u.role = 'college' AND u.deleted_at IS NULL
    ORDER BY u.created_at LIMIT 1;
    SELECT COALESCE((SELECT w.balance FROM crm.wallets w WHERE w.user_id = v_owner), 0) INTO v_balance;

    -- Idempotent per (college, student, day): return the first click outcome.
    SELECT c.sponsored, c.credits_spent INTO v_prev
    FROM catalog.college_card_clicks c
    WHERE c.college_id = v_camp.college_id AND c.student_id = p_student
      AND c.click_date = CURRENT_DATE;
    IF FOUND THEN
        RETURN QUERY SELECT v_prev.sponsored, v_prev.credits_spent, v_balance, v_camp.status;
        RETURN;
    END IF;

    SELECT c.credits_spent INTO v_prev
    FROM catalog.sponsor_campaign_clicks c
    WHERE c.campaign_id = v_camp.id AND c.student_id = p_student
      AND c.click_date = CURRENT_DATE;
    IF FOUND THEN
        RETURN QUERY SELECT true, v_prev.credits_spent, v_balance, v_camp.status;
        RETURN;
    END IF;

    v_status := v_camp.status;
    IF v_status = 'scheduled' AND CURRENT_DATE >= v_camp.start_date THEN
        v_status := 'active';
    END IF;

    IF v_status = 'active'
       AND CURRENT_DATE BETWEEN v_camp.start_date AND v_camp.end_date
       AND v_camp.spent_credits + v_camp.click_price <= v_camp.budget_credits THEN
        v_price := v_camp.click_price;
        v_spent := v_camp.spent_credits + v_price;
        v_next := CASE WHEN v_spent >= v_camp.budget_credits THEN 'paused' ELSE 'active' END;

        UPDATE catalog.sponsor_campaigns
           SET spent_credits = v_spent, status = v_next, updated_at = now()
         WHERE id = v_camp.id;

        INSERT INTO catalog.sponsor_campaign_clicks
            (campaign_id, college_id, student_id, course_id, source, credits_spent)
        VALUES
            (v_camp.id, v_camp.college_id, p_student, p_course, p_source, v_price);

        INSERT INTO catalog.college_card_clicks
            (college_id, student_id, course_id, source, sponsored, credits_spent)
        VALUES
            (v_camp.college_id, p_student, p_course, p_source, true, v_price)
        ON CONFLICT (college_id, student_id, click_date) DO NOTHING;

        IF v_next = 'paused' THEN
            PERFORM catalog.fn_sponsor_sync_college(v_camp.college_id);
        END IF;

        RETURN QUERY SELECT true, v_price, v_balance, v_next;
        RETURN;
    END IF;

    -- Not billable right now (paused, out of window or exhausted): record as
    -- an organic click so the college ledger is honest and never bill.
    INSERT INTO catalog.college_card_clicks
        (college_id, student_id, course_id, source, sponsored, credits_spent)
    VALUES
        (v_camp.college_id, p_student, p_course, p_source, false, 0)
    ON CONFLICT (college_id, student_id, click_date) DO NOTHING;

    RETURN QUERY SELECT false, 0, v_balance, v_status;
END $$;

-- ═══ 11. Replace the click recorder so a live campaign bills first ═══
CREATE OR REPLACE FUNCTION catalog.fn_record_college_card_click(
    p_college UUID, p_student UUID, p_course UUID, p_source TEXT)
RETURNS TABLE(r_sponsored BOOLEAN, r_credits_spent INT, r_balance INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_actor     UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role      TEXT := current_setting('app.current_user_role', true);
    v_sponsored BOOLEAN;
    v_owner     UUID;
    v_balance   INTEGER := 0;
    v_price     INTEGER := 1;
    v_prev      RECORD;
    v_campaign  UUID;
    v_result    RECORD;
BEGIN
    IF v_role NOT IN ('student', 'admin', 'support') THEN
        RAISE EXCEPTION 'student role required' USING ERRCODE = '42501';
    END IF;
    IF v_role = 'student' AND p_student IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'click identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF p_source NOT IN ('college_card', 'profile_view', 'apply_start') THEN
        RAISE EXCEPTION 'invalid click source' USING ERRCODE = '22023';
    END IF;

    -- Idempotent per (college, student, day): return the first click's outcome.
    SELECT c.sponsored, c.credits_spent INTO v_prev
    FROM catalog.college_card_clicks c
    WHERE c.college_id = p_college AND c.student_id = p_student
      AND c.click_date = CURRENT_DATE;
    IF FOUND THEN
        SELECT COALESCE(w.balance, 0) INTO v_balance
        FROM crm.wallets w
        JOIN platform.users u ON u.id = w.user_id
        WHERE u.college_id = p_college AND u.role = 'college'
        ORDER BY u.created_at LIMIT 1;
        RETURN QUERY SELECT v_prev.sponsored, v_prev.credits_spent, COALESCE(v_balance, 0);
        RETURN;
    END IF;

    -- V16 campaign mode: a scheduled/active campaign covering today bills
    -- from its reserved budget; legacy per-click billing is the fallback.
    SELECT sc.id INTO v_campaign
    FROM catalog.sponsor_campaigns sc
    WHERE sc.college_id = p_college
      AND sc.status IN ('scheduled', 'active')
      AND CURRENT_DATE BETWEEN sc.start_date AND sc.end_date
    ORDER BY sc.created_at DESC
    LIMIT 1
    FOR UPDATE;
    IF v_campaign IS NOT NULL THEN
        SELECT * INTO v_result
        FROM catalog.fn_record_sponsor_campaign_click(v_campaign, p_student, p_course, p_source);
        RETURN QUERY SELECT v_result.r_sponsored, v_result.r_credits_spent, v_result.r_balance;
        RETURN;
    END IF;

    -- Legacy path (057): bill 1 credit from the shared wallet while the
    -- college's sponsored flag is true; auto-pause at zero.
    BEGIN
        SELECT COALESCE((system.fn_get_app_config('sponsor_config')->>'click_price')::int, 1)
          INTO v_price;
    EXCEPTION WHEN OTHERS THEN
        v_price := 1;
    END;

    SELECT c.sponsored INTO v_sponsored FROM catalog.colleges c WHERE c.id = p_college;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'college not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT u.id INTO v_owner FROM platform.users u
    WHERE u.college_id = p_college AND u.role = 'college' AND u.deleted_at IS NULL
    ORDER BY u.created_at LIMIT 1;

    IF v_sponsored AND v_owner IS NOT NULL THEN
        INSERT INTO crm.wallets(user_id, balance) VALUES (v_owner, 0)
        ON CONFLICT (user_id) DO NOTHING;
        SELECT w.balance INTO v_balance FROM crm.wallets w WHERE w.user_id = v_owner FOR UPDATE;
        IF v_balance >= v_price THEN
            UPDATE crm.wallets SET balance = v_balance - v_price WHERE user_id = v_owner;
            INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
            VALUES (v_owner, 'sponsor_click', -v_price, v_balance - v_price, 'college', p_college,
                    'Sponsored listing click');
            INSERT INTO catalog.college_card_clicks
                (college_id, student_id, course_id, source, sponsored, credits_spent)
            VALUES (p_college, p_student, p_course, p_source, true, v_price);
            RETURN QUERY SELECT true, v_price, v_balance - v_price;
            RETURN;
        END IF;
        -- Budget exhausted: auto-pause and record this click as organic.
        UPDATE catalog.colleges SET sponsored = false WHERE id = p_college;
    END IF;

    INSERT INTO catalog.college_card_clicks
        (college_id, student_id, course_id, source, sponsored, credits_spent)
    VALUES (p_college, p_student, p_course, p_source, false, 0);
    RETURN QUERY SELECT false, 0, COALESCE(v_balance, 0);
END $$;

-- ═══ 12. Ownership + runtime grants ═══
ALTER TABLE catalog.sponsor_campaigns OWNER TO neondb_owner;
ALTER TABLE catalog.sponsor_campaign_clicks OWNER TO neondb_owner;

ALTER FUNCTION catalog.fn_sponsor_release_credits(UUID, INT, UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_sponsor_sync_college(UUID) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_sponsor_campaign_create(UUID, UUID, TEXT, TEXT, TEXT, TEXT, INT, DATE, DATE) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_sponsor_campaign_action(UUID, UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_sponsor_campaign_moderate(UUID, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_sponsor_campaign_sweep(UUID) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_record_sponsor_campaign_click(UUID, UUID, UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_record_college_card_click(UUID, UUID, UUID, TEXT) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION catalog.fn_sponsor_release_credits(UUID, INT, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_sponsor_sync_college(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_sponsor_campaign_create(UUID, UUID, TEXT, TEXT, TEXT, TEXT, INT, DATE, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_sponsor_campaign_action(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_sponsor_campaign_moderate(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_sponsor_campaign_sweep(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_record_sponsor_campaign_click(UUID, UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_record_college_card_click(UUID, UUID, UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION catalog.fn_sponsor_campaign_create(UUID, UUID, TEXT, TEXT, TEXT, TEXT, INT, DATE, DATE) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_sponsor_campaign_action(UUID, UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_sponsor_campaign_moderate(UUID, TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_sponsor_campaign_sweep(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_record_sponsor_campaign_click(UUID, UUID, UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_record_college_card_click(UUID, UUID, UUID, TEXT) TO aarvethu_app;

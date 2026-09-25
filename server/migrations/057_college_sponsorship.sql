-- 057_college_sponsorship.sql
-- Sponsored college placement (user-directed plan 2026-09-25).
--
-- A college tops up AARVETHU Credits on the sponsor console; while its
-- catalog.colleges.sponsored flag is true it may appear first in Search and
-- Recommended as a LABELED paid placement. The first click by a given student on
-- a given day bills exactly 1 credit from the college's shared wallet; repeat
-- clicks the same day are no-ops. At zero balance the placement auto-pauses
-- (sponsored flips false) so a listing can never run a negative budget.
--
-- All writes go through catalog.fn_record_college_card_click (SECURITY DEFINER,
-- single mutation path §3.5); college_card_clicks is append-only and the click
-- is recorded in the SAME transaction as the existing crm lead event that
-- college.Service.FireLead already writes. No student identity is ever exposed
-- to the college console.
--
-- Depends on 005 (catalog.colleges), 041/044 (crm wallets), 055 (owner pattern).

-- ═══ 1. catalog.college_card_clicks (append-only click ledger) ═══
CREATE TABLE IF NOT EXISTS catalog.college_card_clicks (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id    UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    student_id    UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    course_id     UUID        REFERENCES catalog.courses(id) ON DELETE SET NULL,
    source        TEXT        NOT NULL CHECK (source IN ('college_card', 'profile_view', 'apply_start')),
    sponsored     BOOLEAN     NOT NULL DEFAULT false,
    credits_spent INT         NOT NULL DEFAULT 0 CHECK (credits_spent >= 0),
    click_date    DATE        NOT NULL DEFAULT CURRENT_DATE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- One billable/organic unit per student, per college, per day (mirrors the
    -- crm.leads per-day dedupe, 041): a repeat click cannot double-charge.
    CONSTRAINT uk_college_card_click_day UNIQUE (college_id, student_id, click_date)
);
CREATE INDEX IF NOT EXISTS idx_card_clicks_college_created
    ON catalog.college_card_clicks(college_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_card_clicks_college_sponsored
    ON catalog.college_card_clicks(college_id, sponsored, click_date);

DROP TRIGGER IF EXISTS tr_card_clicks_no_update ON catalog.college_card_clicks;
DROP TRIGGER IF EXISTS tr_card_clicks_no_delete ON catalog.college_card_clicks;
CREATE TRIGGER tr_card_clicks_no_update BEFORE UPDATE ON catalog.college_card_clicks
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_card_clicks_no_delete BEFORE DELETE ON catalog.college_card_clicks
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

ALTER TABLE catalog.college_card_clicks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS clicks_college ON catalog.college_card_clicks;
CREATE POLICY clicks_college ON catalog.college_card_clicks FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS clicks_admin ON catalog.college_card_clicks;
CREATE POLICY clicks_admin ON catalog.college_card_clicks FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE catalog.college_card_clicks FORCE ROW LEVEL SECURITY;

-- ═══ 2. Billable click recorder ═══
-- Returns the click outcome (sponsored, credits_spent) and the college wallet's
-- resulting balance. Guarded to the clicker's own identity; the owner is
-- resolved from p_college, never from client input.
CREATE OR REPLACE FUNCTION catalog.fn_record_college_card_click(
    p_college UUID, p_student UUID, p_course UUID, p_source TEXT)
RETURNS TABLE(r_sponsored BOOLEAN, r_credits_spent INT, r_balance INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_actor    UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role     TEXT := current_setting('app.current_user_role', true);
    v_sponsored BOOLEAN;
    v_owner    UUID;
    v_balance  INTEGER := 0;
    v_price    INTEGER := 1;
    v_prev     RECORD;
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

    -- Config-driven click price (Super Admin retunable); default 1.
    BEGIN
        SELECT COALESCE((system.fn_get_app_config('sponsor_config')->>'click_price')::int, 1)
          INTO v_price;
    EXCEPTION WHEN OTHERS THEN
        v_price := 1;
    END;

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

    SELECT c.sponsored INTO v_sponsored FROM catalog.colleges c WHERE c.id = p_college;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'college not found' USING ERRCODE = 'P0002';
    END IF;

    -- Resolve the college-owner user (the shared wallet is keyed by this user).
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

ALTER FUNCTION catalog.fn_record_college_card_click(UUID, UUID, UUID, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION catalog.fn_record_college_card_click(UUID, UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.fn_record_college_card_click(UUID, UUID, UUID, TEXT) TO aarvethu_app;

-- ═══ 3. sponsor_config (data-driven, Super Admin retunable) ═══
-- Seeding config needs the owner to bypass FORCE for the duration (Neon has no
-- BYPASSRLS on the owner); policies are never touched (matching 052/054).
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.app_config (key, value, description) VALUES
    ('sponsor_config', '{"click_price": 1, "min_topup": 50, "max_topup": 10000}'::jsonb,
     'Sponsored placement billing (per-click price + top-up bounds)')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

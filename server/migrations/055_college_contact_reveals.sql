-- 055_college_contact_reveals.sql
-- Applications table trust rule + reveal mechanic (user-directed plan 2026-09-24).
--
-- "Student mobile numbers masked from colleges" is a platform trust rule
-- (AGENTS §3.4 / About page). The applications table therefore shows a MASKED
-- mobile by default. A college may spend 100 AARVETHU Credits to reveal a
-- single application's phone once (a sandbox ledger like the guidance-lead
-- contact unlock). Unlock rows are append-only and unique per application.
--
-- Depends on 007 (admissions), 041/044 (crm wallets), 050 (contact_unlock enum).

-- ═══ 1. catalog.contact_reveals (append-only unlock ledger) ═══
CREATE TABLE IF NOT EXISTS catalog.contact_reveals (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id     UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    application_id UUID        NOT NULL REFERENCES admissions.applications(id) ON DELETE CASCADE,
    credits_spent  INT         NOT NULL DEFAULT 0 CHECK (credits_spent >= 0),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_contact_reveal UNIQUE (college_id, application_id)
);

DROP TRIGGER IF EXISTS tr_contact_reveals_no_update ON catalog.contact_reveals;
DROP TRIGGER IF EXISTS tr_contact_reveals_no_delete ON catalog.contact_reveals;
CREATE TRIGGER tr_contact_reveals_no_update BEFORE UPDATE ON catalog.contact_reveals
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_contact_reveals_no_delete BEFORE DELETE ON catalog.contact_reveals
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

ALTER TABLE catalog.contact_reveals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contact_reveals_college ON catalog.contact_reveals;
CREATE POLICY contact_reveals_college ON catalog.contact_reveals FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS contact_reveals_admin ON catalog.contact_reveals;
CREATE POLICY contact_reveals_admin ON catalog.contact_reveals FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE catalog.contact_reveals FORCE ROW LEVEL SECURITY;

-- ═══ 2. Masked/full contact lookup for the college's own applications ═══
CREATE OR REPLACE FUNCTION catalog.fn_college_app_contact(p_application UUID)
RETURNS TABLE(mobile TEXT, revealed BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, pg_temp
AS $$
DECLARE
    v_college UUID := NULLIF(current_setting('app.current_college_id', true), '')::uuid;
    v_mobile  TEXT;
    v_hidden  BOOLEAN;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'college' THEN
        RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
    END IF;
    SELECT u.mobile INTO v_mobile
    FROM admissions.applications a
    JOIN platform.users u ON u.id = a.student_id
    WHERE a.id = p_application AND a.college_id = v_college;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    v_hidden := NOT EXISTS (
        SELECT 1 FROM catalog.contact_reveals
        WHERE application_id = p_application AND college_id = v_college
    );
    IF v_hidden THEN
        RETURN QUERY SELECT
            CASE WHEN v_mobile IS NULL OR length(v_mobile) < 4 THEN '••••••'
                 ELSE substr(v_mobile, 1, 2) || '••••••' || right(v_mobile, 2) END,
            false;
    ELSE
        RETURN QUERY SELECT COALESCE(v_mobile, ''), true;
    END IF;
END $$;

-- ═══ 3. Paid reveal: 100 AARVETHU Credits, once per application ═══
CREATE OR REPLACE FUNCTION catalog.fn_college_reveal_contact(p_application UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, pg_temp
AS $$
DECLARE
    v_college UUID := NULLIF(current_setting('app.current_college_id', true), '')::uuid;
    v_user    UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_mobile  TEXT;
    v_price   CONSTANT INTEGER := 100;
    v_balance INTEGER;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'college' THEN
        RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM admissions.applications
        WHERE id = p_application AND college_id = v_college
    ) THEN
        RAISE EXCEPTION 'application not found for college' USING ERRCODE = 'P0002';
    END IF;

    -- Idempotent: a repeat reveal returns the number without charging again.
    IF EXISTS (SELECT 1 FROM catalog.contact_reveals
               WHERE application_id = p_application AND college_id = v_college) THEN
        SELECT u.mobile INTO v_mobile
        FROM admissions.applications a JOIN platform.users u ON u.id = a.student_id
        WHERE a.id = p_application;
        RETURN COALESCE(v_mobile, '');
    END IF;

    SELECT u.mobile INTO v_mobile
    FROM admissions.applications a JOIN platform.users u ON u.id = a.student_id
    WHERE a.id = p_application;

    -- One opening grant so a college can try the sandbox unlock.
    PERFORM crm.fn_grant_signup_credits(v_user, 500);

    INSERT INTO crm.wallets(user_id, balance) VALUES(v_user, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = v_user FOR UPDATE;
    IF v_balance < v_price THEN
        RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;
    UPDATE crm.wallets SET balance = v_balance - v_price WHERE user_id = v_user;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (v_user, 'contact_unlock', -v_price, v_balance - v_price, 'application',
            p_application, 'Student contact unlock');

    INSERT INTO catalog.contact_reveals(college_id, application_id, credits_spent)
    VALUES (v_college, p_application, v_price);

    RETURN COALESCE(v_mobile, '');
END $$;

ALTER FUNCTION catalog.fn_college_app_contact(UUID) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_college_reveal_contact(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION catalog.fn_college_app_contact(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_college_reveal_contact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.fn_college_app_contact(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_college_reveal_contact(UUID) TO aarvethu_app;

-- 053_college_earnings.sql
-- College earnings + payout sandbox ledger (user-directed plan 2026-09-24).
--
-- The application fee a student pays is split into the college's portion (the
-- college-set application fee, ₹0–750) and the AARVETHU platform fee (₹250).
-- This is a sandbox ledger exactly like AARVETHU Credits: the gateway is the
-- internal mock (MOCK_TXN), no money moves. Rows are append-only; the payment
-- service writes an earning inside the SAME transaction as the payment insert
-- (single mutation path, §3.5).
--
-- Depends on 005 (catalog.colleges), 007 (admissions), 013 (FORCE RLS).

-- ═══ 1. catalog.college_earnings (append-only) ═══
CREATE TABLE IF NOT EXISTS catalog.college_earnings (
    id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id      UUID          NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    application_id  UUID          NOT NULL REFERENCES admissions.applications(id) ON DELETE CASCADE,
    payment_id      UUID          REFERENCES admissions.payments(id) ON DELETE SET NULL,
    college_amount  NUMERIC(12,2) NOT NULL CHECK (college_amount >= 0),
    platform_amount NUMERIC(12,2) NOT NULL CHECK (platform_amount >= 0),
    txn_id          TEXT          NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uk_earnings_payment UNIQUE (payment_id)
);
CREATE INDEX IF NOT EXISTS idx_earnings_college_created
    ON catalog.college_earnings(college_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_earnings_payout_open
    ON catalog.college_earnings(college_id, created_at) WHERE payment_id IS NOT NULL;

DROP TRIGGER IF EXISTS tr_earnings_no_update ON catalog.college_earnings;
DROP TRIGGER IF EXISTS tr_earnings_no_delete ON catalog.college_earnings;
CREATE TRIGGER tr_earnings_no_update BEFORE UPDATE ON catalog.college_earnings
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_earnings_no_delete BEFORE DELETE ON catalog.college_earnings
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

ALTER TABLE catalog.college_earnings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS earnings_college ON catalog.college_earnings;
CREATE POLICY earnings_college ON catalog.college_earnings FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS earnings_student_insert ON catalog.college_earnings;
CREATE POLICY earnings_student_insert ON catalog.college_earnings FOR INSERT
    WITH CHECK (
        current_setting('app.current_user_role', true) = 'student'
        AND EXISTS (
            SELECT 1 FROM admissions.applications a
            WHERE a.id = application_id
              AND a.student_email = NULLIF(current_setting('app.current_user_email', true), '')::citext
        )
    );
DROP POLICY IF EXISTS earnings_admin ON catalog.college_earnings;
CREATE POLICY earnings_admin ON catalog.college_earnings FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE catalog.college_earnings FORCE ROW LEVEL SECURITY;

-- ═══ 2. catalog.college_payouts (cycle settlement state) ═══
CREATE TABLE IF NOT EXISTS catalog.college_payouts (
    id           UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id   UUID          NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    cycle_start  TIMESTAMPTZ   NOT NULL,
    cycle_end    TIMESTAMPTZ   NOT NULL,
    amount       NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    status       TEXT          NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settled')),
    settled_by   CITEXT,
    settled_at   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payouts_college_created
    ON catalog.college_payouts(college_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payouts_status ON catalog.college_payouts(status);

ALTER TABLE catalog.college_payouts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payouts_college ON catalog.college_payouts;
CREATE POLICY payouts_college ON catalog.college_payouts FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS payouts_admin ON catalog.college_payouts;
CREATE POLICY payouts_admin ON catalog.college_payouts FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE catalog.college_payouts FORCE ROW LEVEL SECURITY;

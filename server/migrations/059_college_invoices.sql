-- 059_college_invoices.sql
-- College AARVETHU Credits purchase invoices (user-directed plan 2026-09-26).
--
-- A college tops up its shared sandbox wallet on the sponsor console. One
-- invoice row is written INSIDE THE SAME transaction as the top-up (single
-- mutation path §3.5), 1:1 with the wallet top-up txn, so the invoice number is
-- stable and referenceable — never a derived/synthesised value.
--
-- Honesty (AGENTS §3.4 / §3.8c): the internal mock gateway collects no money, so
-- every invoice carries status='paid', gateway='internal_mock', tax_amount=0 and
-- the printed sandbox line. inr_per_credit is a configured rate (default ₹1),
-- not a silently invented price — the invoice prints the rate it used.
--
-- Depends on 005 (catalog.colleges), 041/044 (crm wallets), 053 (owner/RLS
-- pattern), 057 (sponsor_config key).

-- ═══ 1. catalog.college_invoice_seq (stable, gap-tolerant number source) ═══
CREATE SEQUENCE IF NOT EXISTS catalog.college_invoice_seq;

-- ═══ 2. catalog.college_invoices (append-only) ═══
CREATE TABLE IF NOT EXISTS catalog.college_invoices (
    id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number  TEXT          NOT NULL UNIQUE,
    college_id      UUID          NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    credits         INTEGER       NOT NULL CHECK (credits > 0),
    inr_per_credit  NUMERIC(10,2) NOT NULL CHECK (inr_per_credit >= 0),
    subtotal        NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
    tax_amount      NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount    NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
    status          TEXT          NOT NULL DEFAULT 'paid' CHECK (status IN ('issued','paid','void')),
    gateway         TEXT          NOT NULL DEFAULT 'internal_mock',
    txn_id          TEXT          NOT NULL UNIQUE,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_college_invoices_college_created
    ON catalog.college_invoices(college_id, created_at DESC);

DROP TRIGGER IF EXISTS tr_college_invoices_no_update ON catalog.college_invoices;
DROP TRIGGER IF EXISTS tr_college_invoices_no_delete ON catalog.college_invoices;
CREATE TRIGGER tr_college_invoices_no_update BEFORE UPDATE ON catalog.college_invoices
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_college_invoices_no_delete BEFORE DELETE ON catalog.college_invoices
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

ALTER TABLE catalog.college_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS invoices_college ON catalog.college_invoices;
CREATE POLICY invoices_college ON catalog.college_invoices FOR SELECT
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
-- The top-up runs as the college user: it may insert its own college's invoice
-- (append-only; no UPDATE/DELETE policy exists).
DROP POLICY IF EXISTS invoices_college_insert ON catalog.college_invoices;
CREATE POLICY invoices_college_insert ON catalog.college_invoices FOR INSERT
    WITH CHECK (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS invoices_admin ON catalog.college_invoices;
CREATE POLICY invoices_admin ON catalog.college_invoices FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE catalog.college_invoices FORCE ROW LEVEL SECURITY;

-- Runtime app-role privileges (the table/sequence are owned by the migration
-- owner role, matching the 041 pattern for owner-created catalog objects).
-- college_earnings/college_payouts were created by the owner-owned 053 run, so
-- the billing read path needs the same explicit grant the portal needs.
GRANT SELECT, INSERT ON catalog.college_invoices TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE catalog.college_invoice_seq TO aarvethu_app;
GRANT SELECT ON catalog.college_earnings TO aarvethu_app;
GRANT SELECT ON catalog.college_payouts TO aarvethu_app;

-- ═══ 3. sponsor_config gains the invoice rate (Super Admin retunable) ═══
-- Seeding config needs the owner to bypass FORCE for the duration (Neon has no
-- BYPASSRLS on the owner); policies are never touched (matching 052/054/057).
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.app_config (key, value, description) VALUES
    ('sponsor_config', '{"click_price": 1, "min_topup": 50, "max_topup": 10000, "inr_per_credit": 1}'::jsonb,
     'Sponsored placement billing (per-click price + top-up bounds + invoice ₹/credit)')
ON CONFLICT (key) DO UPDATE
    SET value = system.app_config.value || '{"inr_per_credit": 1}'::jsonb;

ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;
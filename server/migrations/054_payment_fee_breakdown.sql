-- 054_payment_fee_breakdown.sql
-- Application-fee model change (user-directed deviation 2026-09-24).
--
-- The application fee is no longer the tuition formula
-- (ROUND(tuition*0.005)+300). It is now the college's own application fee
-- (₹0–750, set in the Admission section) plus a flat AARVETHU platform fee
-- (₹250). The split is stored on the payment row so receipts show it
-- transparently (trust rule §12 — never hide the split).
--
-- Depends on 007 (admissions.payments).

ALTER TABLE admissions.payments
    ADD COLUMN IF NOT EXISTS college_fee  NUMERIC(12,2) CHECK (college_fee >= 0);
ALTER TABLE admissions.payments
    ADD COLUMN IF NOT EXISTS platform_fee NUMERIC(12,2) CHECK (platform_fee >= 0);

-- Seed the tunable platform fee + retire the old formula label.
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;
INSERT INTO system.app_config (key, value, description) VALUES
    ('platform_application_fee', '250'::jsonb, 'Flat AARVETHU platform application fee (₹)'),
    ('college_application_fee_max', '750'::jsonb, 'Maximum college-set application fee (₹)')
ON CONFLICT (key) DO NOTHING;
ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

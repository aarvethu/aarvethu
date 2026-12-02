-- 094_refund_pct_check.sql
-- Widen admissions.refund_requests.pct beyond the retired 50/70 pair.
--
-- Target flow guide §10 sets one flat 60% application-fee refund for an
-- eligible voluntary cancellation and for "another admission secured", so the
-- 007 inline CHECK (pct IN (50, 70)) rejects every new refund row. The column
-- keeps its meaning (a percentage of the application fee) and now accepts any
-- 0–100 value, with NULL still meaning "no percentage" (admission-fee refunds).
--
-- Data repair: none required — existing rows hold 50/70, which stay valid.
-- Migrations are manual (§3.10):
--   go run ./cmd/migrate/ --only=094_refund_pct_check.sql --confirm-host=<host>

ALTER TABLE admissions.refund_requests
    DROP CONSTRAINT IF EXISTS refund_requests_pct_check;

ALTER TABLE admissions.refund_requests
    ADD CONSTRAINT refund_requests_pct_check
    CHECK (pct IS NULL OR (pct >= 0 AND pct <= 100));

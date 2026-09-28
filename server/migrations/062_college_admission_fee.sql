-- 062_college_admission_fee.sql
-- Admission-process fee fields for the college profile (user-directed plan
-- 2026-09-28). Two independent fees are published on the public Admission tab:
--   * application_fee   — the college's own application fee (already existed),
--                         bounded ₹0–750 (the platform adds a flat ₹250 on top).
--   * admission_fee     — a NEW informational profile/catalog field, bounded
--                         ₹0–10,000. It is DISPLAY ONLY: the student admission
--                         payment keeps round(tuition × 0.1) (payment_service.go),
--                         so this column never drives a charge.
--
-- Column-only migration: idempotent under the runner's re-exec model, no RLS
-- change (policies on catalog.college_admission already cover it), no schema.go
-- entry (VerifySchema tracks relations/functions/enum labels, not columns).

ALTER TABLE catalog.college_admission
    ADD COLUMN IF NOT EXISTS admission_fee NUMERIC(12,2)
    CHECK (admission_fee IS NULL OR (admission_fee >= 0 AND admission_fee <= 10000));

ALTER TABLE catalog.college_admission DROP CONSTRAINT IF EXISTS ck_college_admission_application_fee;
ALTER TABLE catalog.college_admission ADD CONSTRAINT ck_college_admission_application_fee
    CHECK (application_fee IS NULL OR (application_fee >= 0 AND application_fee <= 750));

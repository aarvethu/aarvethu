-- 121_v4_college_earnings_insert_grant.sql
-- catalog.college_earnings is written by the payment service in the same
-- transaction as the payment, as the student session: 053 gave that path the
-- RLS policy earnings_student_insert, but no migration ever granted the
-- table privilege. 059 granted SELECT only (for the billing reads), so a
-- database built from the migration chain alone refuses the insert with
-- "permission denied for table college_earnings" (SQLSTATE 42501) on the
-- first paid fee.
--
-- Additive and idempotent: INSERT only. The ledger stays append-only —
-- UPDATE and DELETE are still blocked by the 053 fn_prevent_modify triggers.
--
-- Forward-only: 053/059 are never edited. Runs as the app role that owns
-- catalog.college_earnings (created by the owner-run 053), so no owner-pool
-- routing is needed.

BEGIN;

GRANT INSERT ON catalog.college_earnings TO aarvethu_app;

COMMIT;

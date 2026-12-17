-- 123_v4_college_score_events_grants.sql
-- catalog.college_score_events is written through the SECURITY DEFINER
-- catalog.fn_record_score_event (052) and checked for an existing related
-- event (and the weekly cap) before recording. 052 gave the table the
-- student INSERT policy (score_events_student_insert) but no migration ever
-- granted the runtime app role a table privilege, so the student's payment
-- path failed at the dedup SELECT with "permission denied for table
-- college_score_events" (SQLSTATE 42501) right after an admission fee was
-- paid.
--
-- Additive and idempotent: SELECT + INSERT only — the ledger stays
-- append-only (the 052 fn_prevent_modify triggers block UPDATE/DELETE).
--
-- Forward-only: 052 is never edited. The 052 table is owner-created (052 runs
-- through the owner pool), so cmd/migrate routes 123 through that pool too.

BEGIN;

GRANT SELECT, INSERT ON catalog.college_score_events TO aarvethu_app;

COMMIT;

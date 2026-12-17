-- 123_v4_college_score_events_grants.sql
-- Two owner-created ledger tables that the runtime app role reads but that
-- never received a table privilege:
--   * catalog.college_score_events — written through the SECURITY DEFINER
--     catalog.fn_record_score_event (052) and checked for an existing
--     related event before recording. 052 gave the table the student INSERT
--     policy (score_events_student_insert) but no grant, so the student's
--     payment path failed at the dedup SELECT with "permission denied for
--     table college_score_events" (SQLSTATE 42501) right after an admission
--     fee was paid.
--   * catalog.college_card_clicks — the sponsor console (GET
--     /api/college/sponsor) aggregates the college's clicks; 057 created
--     the table under the owner pool and granted only its SECURITY DEFINER
--     click writer, so the console failed with "permission denied for
--     table college_card_clicks" (SQLSTATE 42501).
--
-- Additive and idempotent: SELECT only on card clicks; SELECT + INSERT on
-- score events (both are append-only ledgers: the 052/057 fn_prevent_modify
-- triggers block UPDATE/DELETE).
--
-- Forward-only: 052/057 are never edited. Both tables are owner-created
-- (052/057 run through the owner pool), so cmd/migrate routes 123 through
-- that pool too.

BEGIN;

GRANT SELECT, INSERT ON catalog.college_score_events TO aarvethu_app;
GRANT SELECT ON catalog.college_card_clicks TO aarvethu_app;

COMMIT;


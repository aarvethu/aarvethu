-- 026_drop_platform_stats.sql
-- Removes the landing-page trust-strip aggregate introduced by the now-deleted
-- migration 024 (fn_platform_stats). The landing page no longer shows
-- "verified colleges / applications processed / DigiLocker · API Setu", so the
-- endpoint, handler, repository method, and aggregate are all removed.
-- DROP FUNCTION IF EXISTS also cleans up databases that already applied 024.

DROP FUNCTION IF EXISTS platform.fn_platform_stats();

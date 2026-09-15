-- 032_college_media.sql
-- College profile Media editability (image-ditto §6.1k): the college must be
-- able to upload a building image and have every field be editable from day one
-- (colleges start with empty columns).
--
-- Two changes:
--   1. DROP tagline — the profile hero no longer shows the tagline quote; it is
--      replaced by the real accreditation lines (institution type / ownership /
--      AICTE / NAAC). The column is removed entirely (user-directed, confirmed).
--   2. ADD image_url — the college's uploaded building photo (R2 object key).
--      Stored as the R2 object key, not a public URL; the server presigns GETs.
--      Nullable so a fresh college has an empty state (upload CTA). No new RLS
--      policy needed: colleges_own (migration 011) already scopes UPDATE and
--      colleges_public_read already scopes SELECT to the verified set.
--
-- Both statements are idempotent (IF EXISTS / IF NOT EXISTS) so the migrate
-- runner can re-apply them safely.

ALTER TABLE catalog.colleges DROP COLUMN IF EXISTS tagline;

ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS image_url TEXT;

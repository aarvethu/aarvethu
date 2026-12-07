-- 112_v4_college_dataset_import.sql
-- V4.0 (user-directed 2026-12-07): external identifier + provenance support for
-- the bulk AISHE college-directory import (server/cmd/importcolleges).
--
-- Nothing here changes an existing rule: 097 owns listing_type/listing_published,
-- 103 owns source_provenance/last_checked_at and the public-visibility
-- predicate. This migration only adds the deduplication key the importer needs
-- so re-runs never duplicate a college.
--
-- Append-only: 005-111 are never edited.

ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS external_source TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS external_code   TEXT;

-- Adopt the AISHE code that partner colleges already recorded in
-- catalog.college_legal, so the importer matches the existing partner row
-- instead of inserting a second Information Listing for the same institution.
-- Only an unambiguous code is adopted; a code held by two legal rows is left
-- alone (the unique index below must never fail on pre-existing data).
ALTER TABLE catalog.colleges NO FORCE ROW LEVEL SECURITY;
UPDATE catalog.colleges c
   SET external_source = 'aishe',
       external_code   = btrim(l.aishe)
  FROM catalog.college_legal l
 WHERE l.college_id = c.id
   AND btrim(coalesce(l.aishe, '')) <> ''
   AND c.external_code IS NULL
   AND (SELECT count(*)
          FROM catalog.college_legal x
         WHERE btrim(coalesce(x.aishe, '')) = btrim(l.aishe)) = 1;
ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;

-- The idempotency guarantee: one college row per (source, code).
CREATE UNIQUE INDEX IF NOT EXISTS uq_colleges_external_code
    ON catalog.colleges (external_source, external_code)
    WHERE external_code IS NOT NULL AND external_code <> '';

-- Name + district matching against the directory when no external code is held
-- yet (e.g. a partner college seeded before this import).
CREATE INDEX IF NOT EXISTS idx_colleges_norm_name_district
    ON catalog.colleges (lower(btrim(name)), lower(btrim(coalesce(district, ''))))
    WHERE deleted_at IS NULL;

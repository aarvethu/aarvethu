-- 038_college_logo_gallery.sql
-- Public college profile media and name-only canonical URLs.

ALTER TABLE catalog.colleges ADD COLUMN IF NOT EXISTS logo_url TEXT;

CREATE TABLE IF NOT EXISTS catalog.college_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id UUID NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    object_key TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_college_photos_college_position
    ON catalog.college_photos (college_id, position, created_at);

ALTER TABLE catalog.college_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_photos FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS college_photos_public_read ON catalog.college_photos;
CREATE POLICY college_photos_public_read ON catalog.college_photos FOR SELECT USING (
    EXISTS (SELECT 1 FROM catalog.colleges c WHERE c.id = college_id
            AND c.deleted_at IS NULL AND c.partner_status = 'verified'));
DROP POLICY IF EXISTS college_photos_own ON catalog.college_photos;
CREATE POLICY college_photos_own ON catalog.college_photos FOR ALL
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
    WITH CHECK (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS college_photos_admin ON catalog.college_photos;
CREATE POLICY college_photos_admin ON catalog.college_photos FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- Duplicate names receive a deterministic numeric suffix ordered by stable UUID.
-- Neon owners do not have BYPASSRLS, so briefly relax only the FORCE flag for
-- this migration-owned backfill; policies remain unchanged and FORCE is restored
-- in the same migration transaction.
ALTER TABLE catalog.colleges NO FORCE ROW LEVEL SECURITY;
DROP INDEX IF EXISTS catalog.idx_colleges_seo_slug;
WITH ranked AS (
    SELECT id,
      COALESCE(NULLIF(trim(both '-' FROM regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), ''), 'college') AS base,
      row_number() OVER (PARTITION BY COALESCE(NULLIF(trim(both '-' FROM regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), ''), 'college') ORDER BY id) AS occurrence
    FROM catalog.colleges
)
UPDATE catalog.colleges c
SET seo_slug = CASE WHEN ranked.occurrence = 1 THEN ranked.base ELSE ranked.base || '-' || ranked.occurrence::text END
FROM ranked WHERE ranked.id = c.id;
CREATE UNIQUE INDEX idx_colleges_seo_slug ON catalog.colleges (seo_slug);
ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION platform.fn_college_seo_slug() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE base_slug TEXT; candidate TEXT; suffix INTEGER := 1;
BEGIN
  IF NEW.seo_slug IS NULL OR NEW.seo_slug = '' THEN
    base_slug := COALESCE(NULLIF(trim(both '-' FROM regexp_replace(lower(NEW.name), '[^a-z0-9]+', '-', 'g')), ''), 'college');
    -- Serialize generation for the same normalized name so concurrent partner
    -- registrations cannot both choose the same free numeric suffix.
    PERFORM pg_advisory_xact_lock(hashtextextended(base_slug, 0));
    candidate := base_slug;
    WHILE EXISTS (SELECT 1 FROM catalog.colleges WHERE seo_slug = candidate AND id <> NEW.id) LOOP
      suffix := suffix + 1; candidate := base_slug || '-' || suffix::text;
    END LOOP;
    NEW.seo_slug := candidate;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_colleges_seo_slug ON catalog.colleges;
CREATE TRIGGER trg_colleges_seo_slug BEFORE INSERT ON catalog.colleges
    FOR EACH ROW EXECUTE FUNCTION platform.fn_college_seo_slug();

GRANT SELECT, INSERT, UPDATE, DELETE ON catalog.college_photos TO aarvethu_app;

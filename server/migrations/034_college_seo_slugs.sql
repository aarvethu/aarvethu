-- 034_college_seo_slugs.sql — stable, human-readable URLs for public college pages.
-- A slug is assigned once and never changes when a college edits its display name,
-- preserving the canonical URL that search engines and applicants have already seen.

ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS seo_slug TEXT;

CREATE OR REPLACE FUNCTION platform.fn_college_seo_slug()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.seo_slug IS NULL OR NEW.seo_slug = '' THEN
        NEW.seo_slug := trim(both '-' FROM regexp_replace(lower(NEW.name), '[^a-z0-9]+', '-', 'g'))
            || '-' || left(NEW.id::text, 8);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_colleges_seo_slug ON catalog.colleges;
CREATE TRIGGER trg_colleges_seo_slug
    BEFORE INSERT ON catalog.colleges
    FOR EACH ROW EXECUTE FUNCTION platform.fn_college_seo_slug();

UPDATE catalog.colleges
SET seo_slug = trim(both '-' FROM regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g'))
    || '-' || left(id::text, 8)
WHERE seo_slug IS NULL OR seo_slug = '';

ALTER TABLE catalog.colleges
    ALTER COLUMN seo_slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_colleges_seo_slug
    ON catalog.colleges (seo_slug);

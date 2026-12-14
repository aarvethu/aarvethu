-- 114_v4_college_street_view_360.sql
-- Zero-cost "Campus 360°" tour for a college profile (user-directed 2026-12-09).
--
-- Three ways a profile can show a 360° campus view, in the order the client
-- renders them:
--   1. street_view_embed_url — a Google Maps Embed URL the college pastes in
--      (either the bare URL or a full <iframe src="..."> snippet; the server
--      extracts and validates it — see internal/domain/catalog/streetview.go).
--      Preferred because it needs no API key on the client.
--   2. street_view_pano_id / campus_latitude + campus_longitude — rendered via
--      the Maps Embed API streetview/view endpoints using the deployment's
--      NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY.
--   3. Nothing stored — the client hides the tab instead of rendering a broken
--      map box.
--
-- Column-only migration (no new table), so it is idempotent under the runner's
-- re-exec model. The CHECK constraints are the outer wall behind the Go
-- validator, which returns a friendly 400 before this ever fires.
--
-- Item-31 naming note: the pre-existing `panorama_scenes TEXT[]` (005_catalog)
-- is the dormant prototype hook and stays untouched; it is never written.

ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS street_view_embed_url TEXT,
    ADD COLUMN IF NOT EXISTS street_view_pano_id TEXT,
    ADD COLUMN IF NOT EXISTS street_view_heading SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS street_view_pitch SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS campus_latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS campus_longitude DOUBLE PRECISION;

-- Bounded ranges. Heading mirrors Google's 0–360° yaw (360 == 0); pitch is the
-- -90 (straight down) .. 90 (straight up) tilt.
ALTER TABLE catalog.colleges DROP CONSTRAINT IF EXISTS ck_colleges_street_view_heading;
ALTER TABLE catalog.colleges ADD CONSTRAINT ck_colleges_street_view_heading
    CHECK (street_view_heading >= 0 AND street_view_heading <= 360);

ALTER TABLE catalog.colleges DROP CONSTRAINT IF EXISTS ck_colleges_street_view_pitch;
ALTER TABLE catalog.colleges ADD CONSTRAINT ck_colleges_street_view_pitch
    CHECK (street_view_pitch >= -90 AND street_view_pitch <= 90);

ALTER TABLE catalog.colleges DROP CONSTRAINT IF EXISTS ck_colleges_campus_latitude;
ALTER TABLE catalog.colleges ADD CONSTRAINT ck_colleges_campus_latitude
    CHECK (campus_latitude IS NULL OR (campus_latitude >= -90 AND campus_latitude <= 90));

ALTER TABLE catalog.colleges DROP CONSTRAINT IF EXISTS ck_colleges_campus_longitude;
ALTER TABLE catalog.colleges ADD CONSTRAINT ck_colleges_campus_longitude
    CHECK (campus_longitude IS NULL OR (campus_longitude >= -180 AND campus_longitude <= 180));

-- A stored embed URL is always a Google Maps Embed URL. The length bound keeps
-- a pasted <iframe> blob or a data URI from being stored as-is.
ALTER TABLE catalog.colleges DROP CONSTRAINT IF EXISTS ck_colleges_street_view_embed_url;
ALTER TABLE catalog.colleges ADD CONSTRAINT ck_colleges_street_view_embed_url
    CHECK (
        street_view_embed_url IS NULL
        OR (
            length(street_view_embed_url) <= 2048
            AND street_view_embed_url LIKE 'https://www.google.com/maps/embed%'
        )
    );

-- A panorama id is an opaque Google token; bound its shape like the validator.
ALTER TABLE catalog.colleges DROP CONSTRAINT IF EXISTS ck_colleges_street_view_pano_id;
ALTER TABLE catalog.colleges ADD CONSTRAINT ck_colleges_street_view_pano_id
    CHECK (
        street_view_pano_id IS NULL
        OR (length(street_view_pano_id) BETWEEN 1 AND 128 AND street_view_pano_id ~ '^[A-Za-z0-9_-]+$')
    );

COMMENT ON COLUMN catalog.colleges.street_view_embed_url IS
    'Google Maps Embed URL pasted by the college/admin (validated https://www.google.com/maps/embed…).';
COMMENT ON COLUMN catalog.colleges.street_view_pano_id IS
    'Optional Google Street View panorama id; rendered with the deployment embed key when no URL is stored.';
COMMENT ON COLUMN catalog.colleges.street_view_heading IS
    'Street View camera yaw in degrees, 0–360 (0 == 360). Default 0.';
COMMENT ON COLUMN catalog.colleges.street_view_pitch IS
    'Street View camera pitch in degrees, -90..90. Default 0.';
COMMENT ON COLUMN catalog.colleges.campus_latitude IS
    'Campus latitude for the 360°/satellite fallback view. Paired with campus_longitude.';
COMMENT ON COLUMN catalog.colleges.campus_longitude IS
    'Campus longitude for the 360°/satellite fallback view. Paired with campus_latitude.';

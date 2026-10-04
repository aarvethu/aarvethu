-- 072_landing_hero_image.sql
-- Landing hero image, DB-backed and Super-Admin managed.
--
-- The home-page hero background was a hardcoded /images/hero-campus.webp. It is
-- now an admin-managed asset so the Super Admin can swap it from the console
-- without a code deploy. The hero is the first (and only) slot; the table is
-- keyed by slot so future landing assets can reuse it without new DDL.
--
-- system.landing_assets is public marketing data: RLS is ENABLED + FORCED with a
-- public SELECT policy (landing_assets_public_read) plus an admin-only ALL
-- policy (landing_assets_admin), exactly the 049_landing_partners posture.
-- object_key holds an uploaded R2 WEBP; a NULL/absent row means the client falls
-- back to the static default, so a fresh database never renders a broken hero.
--
-- Deliberately no width/height CHECKs: the hero accepts any dimensions,
-- including portrait 9:16, and the CSS cover crop handles arbitrary ratios.
--
-- No seed row is written (the client owns the fallback), so there is no FORCE
-- toggle window here and cmd/migrate/rls_unforce.go needs no change.
--
-- Traceability: landing hero image → this table
-- (docs/client-web-architecture.md §6.1b, docs/db-schema.md §8.3).

CREATE TABLE system.landing_assets (
    -- Only the hero slot exists today; the CHECK is the outer wall for typos.
    slot       TEXT        PRIMARY KEY CHECK (slot IN ('hero')),
    -- R2 key (landing/hero/<timestamp>.webp). NULL → client static fallback.
    object_key TEXT,
    -- Real dimensions parsed at upload (header only); informational.
    width      INTEGER,
    height     INTEGER,
    updated_by TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══ RLS: public read, admin write ═══
ALTER TABLE system.landing_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.landing_assets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS landing_assets_public_read ON system.landing_assets;
CREATE POLICY landing_assets_public_read ON system.landing_assets
    FOR SELECT USING (true);

DROP POLICY IF EXISTS landing_assets_admin ON system.landing_assets;
CREATE POLICY landing_assets_admin ON system.landing_assets FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

GRANT SELECT, INSERT, UPDATE, DELETE ON system.landing_assets TO aarvethu_app;

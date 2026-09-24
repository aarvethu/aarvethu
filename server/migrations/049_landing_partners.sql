-- 049_landing_partners.sql
-- Landing partner rails (Learning + Career), DB-backed and Super-Admin managed.
--
-- The landing page's partner tiles were previously hardcoded in
-- client/web/src/app/page.tsx. Content now lives here so the rails are edited
-- through the Super Admin console behind RLS (§3.4) instead of a code deploy.
--
-- system.landing_partners is public marketing data: RLS is ENABLED + FORCED
-- with a public SELECT policy (partners_public_read) plus an admin-only ALL
-- policy (partners_admin). object_key holds an uploaded R2 logo; until one is
-- uploaded, image_path serves the seeded static placeholder so the landing
-- never renders a broken tile.
--
-- Traceability: landing partner rails → this table
-- (docs/client-web-architecture.md §6.1y, docs/db-schema.md §5.x).

CREATE TABLE system.landing_partners (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    kind        TEXT        NOT NULL CHECK (kind IN ('learning', 'career')),
    -- Alt text / admin identification only — never rendered as a caption.
    title       TEXT        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    website_url TEXT        NOT NULL CHECK (website_url ~* '^https?://'),
    -- R2 key (partners/<kind>/<id>/<timestamp>.webp). NULL → static image_path.
    object_key  TEXT,
    -- Static public fallback used only while no logo is uploaded.
    image_path  TEXT,
    -- Real dimensions parsed at upload; NULL for seeded/placeholder rows.
    width       INTEGER     CHECK (width IS NULL OR width >= 640),
    height      INTEGER     CHECK (height IS NULL OR height >= 400),
    position    INTEGER     NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_landing_partners_kind_position
    ON system.landing_partners (kind, position, created_at);

-- ═══ RLS: public read, admin write ═══
ALTER TABLE system.landing_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.landing_partners FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS partners_public_read ON system.landing_partners;
CREATE POLICY partners_public_read ON system.landing_partners
    FOR SELECT USING (true);

DROP POLICY IF EXISTS partners_admin ON system.landing_partners;
CREATE POLICY partners_admin ON system.landing_partners FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

-- ═══ Seed the founding rails ═══
-- Neon owners do not have BYPASSRLS, so briefly relax only the FORCE flag for
-- this migration-owned seed; policies are untouched and FORCE is restored in the
-- same implicit transaction (038 precedent).
ALTER TABLE system.landing_partners NO FORCE ROW LEVEL SECURITY;
INSERT INTO system.landing_partners (kind, title, website_url, image_path, position) VALUES
    ('learning', 'Learning Partner A', 'https://gardengreensenterprises.in/',   '/images/founding-learning-01.webp', 0),
    ('learning', 'Learning Partner B', 'https://www.hicoretech.in/',            '/images/founding-learning-02.webp', 1),
    ('career',   'Career Partner 1',   'https://gardengreensenterprises.in/',   '/images/founding-career-01.webp',   0),
    ('career',   'Career Partner 2',   'https://upcraftsolitions.com/',         '/images/founding-career-02.webp',   1),
    ('career',   'Career Partner 3',   'https://infixhitechinnovations.com/',   '/images/founding-career-03.webp',   2),
    ('career',   'Career Partner 4',   'https://www.ecometrixsolutions.co.in/', '/images/founding-career-04.webp',   3),
    ('career',   'Career Partner 5',   'https://scoutedge.in/',                 '/images/founding-career-05.webp',   4);
ALTER TABLE system.landing_partners FORCE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON system.landing_partners TO aarvethu_app;

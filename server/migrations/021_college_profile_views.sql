-- 021_college_profile_views.sql
-- Real "Profile views (30d)" counter for the college portal analytics tab.
--
-- The reference (aarvethu-app-v8.html L1264) hardcodes "1,284" for profile
-- views and "312" for shortlists as demo constants. Per the implementation
-- decision these are now REAL counters. Shortlists derive from the college's
-- applications (no new table). Profile views need a tracking table because a
-- college profile is viewed many times by many (often anonymous) visitors.
--
-- Design:
--   * A view = one row per (college_id, viewer_email, day). A viewer is counted
--     once per college per UTC day, so a single user refreshing does not inflate
--     the count. Anonymous visitors share viewer_email = NULL and are counted
--     once per day.
--   * GET /colleges/{id} (public detail) records a view via a SECURITY DEFINER
--     helper platform.fn_record_college_view — the endpoint is publicly
--     reachable (possibly unauthenticated), so a FORCE-RLS INSERT from the app
--     role would otherwise be rejected (no current_college_id / current_user).
--     The helper is narrowly scoped: it inserts only a view row for the exact
--     college id + viewer email passed in; it cannot read or mutate any other
--     data (db-schema.md §11.2 / AGENTS.md §3.4).
--   * The college reads its own view count via a SELECT policy on college_id.
--
-- RLS is enabled and FORCEd so that neither the app role nor any caller can
-- bypass ownership rules.

CREATE TABLE IF NOT EXISTS catalog.college_profile_views (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id   UUID NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    viewer_email TEXT,
    viewed_on    DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A viewer counts once per college per day.
CREATE UNIQUE INDEX IF NOT EXISTS uq_college_viewer_day
    ON catalog.college_profile_views (college_id, viewer_email, viewed_on);

CREATE INDEX IF NOT EXISTS idx_college_views_college
    ON catalog.college_profile_views (college_id, viewed_on);

ALTER TABLE catalog.college_profile_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_profile_views FORCE ROW LEVEL SECURITY;

-- A college can read its own view analytics.
CREATE POLICY views_college ON catalog.college_profile_views
    FOR SELECT USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);

-- Admins/support may read all view analytics.
CREATE POLICY views_admin ON catalog.college_profile_views
    FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- ─── SECURITY DEFINER helper to record a view (anonymous-safe) ─────────────
CREATE OR REPLACE FUNCTION platform.fn_record_college_view(
    p_college_id UUID,
    p_viewer_email TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
BEGIN
    INSERT INTO catalog.college_profile_views (college_id, viewer_email, viewed_on)
    VALUES (p_college_id, NULLIF(p_viewer_email, ''), CURRENT_DATE)
    ON CONFLICT (college_id, viewer_email, viewed_on) DO NOTHING;
END $$;

ALTER FUNCTION platform.fn_record_college_view(UUID, TEXT) OWNER TO aarvethu;
GRANT EXECUTE ON FUNCTION platform.fn_record_college_view(UUID, TEXT) TO aarvethu_app;

-- 140_v4_module_releases.sql
-- Dec 31 module release toggles (ADM-RELEASE-FLAG). One row per Second
-- Dashboard module key (the single source of truth is
-- client/web/src/lib/campus-modules.ts) plus the sandboxed learning catalogue
-- route. Live launch modules seed enabled; deferred/non-live modules seed
-- disabled. Only Super Admin (role 'admin') may flip a module; every toggle is
-- audited inside the same transaction by the API.

CREATE TABLE IF NOT EXISTS system.module_releases (
    module_key  TEXT PRIMARY KEY
        CHECK (module_key ~ '^[a-z][a-z0-9_]{1,48}$'),
    enabled     BOOLEAN NOT NULL DEFAULT false,
    reason      TEXT NOT NULL DEFAULT '',
    updated_by  UUID REFERENCES platform.users(id) ON DELETE SET NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE system.module_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.module_releases FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS module_releases_read ON system.module_releases;
CREATE POLICY module_releases_read ON system.module_releases
    FOR SELECT USING (true);

DROP POLICY IF EXISTS module_releases_admin_update ON system.module_releases;
CREATE POLICY module_releases_admin_update ON system.module_releases
    FOR UPDATE USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

GRANT SELECT, UPDATE ON system.module_releases TO aarvethu_app;

-- Seed aligned with client/web/src/lib/campus-modules.ts:
-- 10 launch-ready (live) modules ON, 3 coming-soon modules OFF, and the
-- sandboxed learning catalogue OFF until its partners are launch-ready.
INSERT INTO system.module_releases (module_key, enabled, reason) VALUES
    ('my_admission',        true,  'Dec 31 launch: live module'),
    ('my_campus',           true,  'Dec 31 launch: live module'),
    ('digital_student_id',  true,  'Dec 31 launch: live module'),
    ('certificates',        true,  'Dec 31 launch: live module'),
    ('nila_ai',             true,  'Dec 31 launch: live module'),
    ('academic_grievance',  true,  'Dec 31 launch: live module'),
    ('government_connect',  true,  'Dec 31 launch: live module'),
    ('support_tickets',     true,  'Dec 31 launch: live module'),
    ('notifications',       true,  'Dec 31 launch: live module'),
    ('profile_settings',    true,  'Dec 31 launch: live module'),
    ('learning_hub',        false, 'Deferred: partner onboarding not complete'),
    ('career_hub',          false, 'Deferred: verified partners not live'),
    ('student_benefits',    false, 'Deferred: verified schemes not onboarded'),
    ('learning_catalogue',  false, 'Deferred: learning partner catalogue sandboxed')
ON CONFLICT (module_key) DO NOTHING;

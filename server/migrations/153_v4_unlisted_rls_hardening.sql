-- 153_v4_unlisted_rls_hardening.sql
-- Tighten crm.unlisted_college_requests RLS after 152: a guide may INSERT and
-- SELECT only their own requests — never UPDATE status/support fields. Support
-- and admin keep full read/update. Append-only forward file.

ALTER TABLE crm.unlisted_college_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.unlisted_college_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS unlisted_requests_guide ON crm.unlisted_college_requests;
CREATE POLICY unlisted_requests_guide_select ON crm.unlisted_college_requests
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
CREATE POLICY unlisted_requests_guide_insert ON crm.unlisted_college_requests
    FOR INSERT WITH CHECK (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );

DROP POLICY IF EXISTS unlisted_requests_admin ON crm.unlisted_college_requests;
CREATE POLICY unlisted_requests_staff ON crm.unlisted_college_requests
    FOR ALL USING (
        current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

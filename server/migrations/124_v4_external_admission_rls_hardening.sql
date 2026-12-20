-- 124_v4_external_admission_rls_hardening.sql
-- Phase 1 security hardening of crm.guide_external_admissions (the guide-
-- recorded external-admission evidence table created by 107). Decision-
-- independent: it changes no schema, no API contract and no behaviour the
-- approved business decisions have not already fixed.
--
--   CR-1  A guide could self-approve: 107's single FOR ALL USING policy has no
--         WITH CHECK, so the owning guide was RLS-permitted to write status on
--         their own row. The review endpoint's role gate was the only guard.
--         The guide update policy below pins USING and WITH CHECK to
--         status = 'pending', so a guide write can never move a row out of
--         pending — the decision stays with admin/support.
--   CR-2  FORCE ROW LEVEL SECURITY was missing (107 only ENABLEs it).
--
-- Append-only: 107 is never edited. Idempotent: the policies are dropped and
-- recreated, so a re-run (the runner re-executes every file) is safe.

ALTER TABLE crm.guide_external_admissions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS guide_external_owner ON crm.guide_external_admissions;
DROP POLICY IF EXISTS guide_external_select ON crm.guide_external_admissions;
DROP POLICY IF EXISTS guide_external_insert ON crm.guide_external_admissions;
DROP POLICY IF EXISTS guide_external_update_guide ON crm.guide_external_admissions;
DROP POLICY IF EXISTS guide_external_update_reviewer ON crm.guide_external_admissions;

-- Read: the owning guide sees their own rows; admin/support see every row.
CREATE POLICY guide_external_select ON crm.guide_external_admissions
    FOR SELECT USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

-- Insert: a guide may only create a row they own.
CREATE POLICY guide_external_insert ON crm.guide_external_admissions
    FOR INSERT WITH CHECK (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

-- Update (guide): own rows only, pending rows only, and the row must still be
-- pending after the write — status/reviewer columns cannot be set by the guide.
CREATE POLICY guide_external_update_guide ON crm.guide_external_admissions
    FOR UPDATE
    USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status = 'pending'
    )
    WITH CHECK (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status = 'pending'
    );

-- Update (reviewer): admin/support record the decision.
CREATE POLICY guide_external_update_reviewer ON crm.guide_external_admissions
    FOR UPDATE
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

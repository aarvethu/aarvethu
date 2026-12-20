-- 125_v4_external_admission_insert_guard.sql
-- Phase 1a follow-up review of 124: the guide branch of the INSERT policy had
-- no status restriction, so a guide could create a row that was already
-- 'verified' (status is a column default, not a protected field). A guide may
-- only create a 'pending' submission; admin/support keep every status.
--
-- Additive and append-only: 124 is not edited. Idempotent: the policy is
-- dropped and recreated, so a re-run is safe.

DROP POLICY IF EXISTS guide_external_insert ON crm.guide_external_admissions;

CREATE POLICY guide_external_insert ON crm.guide_external_admissions
    FOR INSERT WITH CHECK (
        (
            guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            AND status = 'pending'
        )
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

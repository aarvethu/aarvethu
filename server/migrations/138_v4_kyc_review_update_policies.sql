-- 138_v4_kyc_review_update_policies.sql
-- Support/Admin KYC review updates student and guide KYC document rows.
-- 091 and 098 added staff SELECT policies only, so the real RLS-enforced app
-- role could read the review queue but could not persist verify/reject state.
-- Keep the existing SELECT and owner policies; add narrowly scoped UPDATE
-- policies for the two staff roles.

DROP POLICY IF EXISTS kyc_admin_update ON student.student_kyc_documents;
CREATE POLICY kyc_admin_update ON student.student_kyc_documents
    FOR UPDATE
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

DROP POLICY IF EXISTS guide_kyc_admin_update ON crm.guide_kyc_documents;
CREATE POLICY guide_kyc_admin_update ON crm.guide_kyc_documents
    FOR UPDATE
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

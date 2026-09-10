 -- 014_fix_bank_rls.sql
 -- Fix a policy gap: catalog.college_bank_details had only a SELECT policy for
 -- admin and an UPDATE policy for the college — no INSERT path existed, so
 -- neither a college submitting its bank details nor the seed (admin context)
 -- could create the row (RLS violation). db-schema.md §5.4 / trust rule §12.6.
 --
 -- Final policy set:
 --   bank_admin_only     — Super Admin full access (oversight + seed).
 --   bank_college_manage — college manages its OWN bank row (INSERT/UPDATE/SELECT).
 -- Colleges can never SELECT or modify another college's bank details (the
 -- college_own USING/CHECK is scoped to app.current_college_id).
 
 DROP POLICY IF EXISTS bank_college_update ON catalog.college_bank_details;
 DROP POLICY IF EXISTS bank_college_manage ON catalog.college_bank_details;
 DROP POLICY IF EXISTS bank_admin_only ON catalog.college_bank_details;
 
 CREATE POLICY bank_admin_only ON catalog.college_bank_details
   FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
 CREATE POLICY bank_college_manage ON catalog.college_bank_details
   FOR ALL USING (college_id = current_setting('app.current_college_id', true)::uuid)
   WITH CHECK (college_id = current_setting('app.current_college_id', true)::uuid);

(End of file - total 21 lines)
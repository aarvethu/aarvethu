-- 133_fix_college_admission_rls.sql
-- College Hub unification: catalog.college_admission's public read policy
-- (adm_public_read, migration 016) gated on partner_status = 'verified', which
-- hid admission details for published information_listing colleges. Gate on
-- is_published instead, matching infra/hostel/place (migration 103).
-- Forward-only fix; no applied migration is edited.
BEGIN;

DROP POLICY IF EXISTS adm_public_read ON catalog.college_admission;

CREATE POLICY adm_public_read ON catalog.college_admission
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM catalog.colleges c
            WHERE c.id = college_admission.college_id
              AND c.is_published
        )
    );

COMMIT;

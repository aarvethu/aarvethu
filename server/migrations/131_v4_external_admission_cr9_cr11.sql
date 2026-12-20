-- 131_v4_external_admission_cr9_cr11.sql
-- CR-9 / CR-11 (readiness report §3): closing the two remaining external-
-- admission lifecycle gaps. Forward migration only (AGENTS.md §3.10).
-- The CR-11 check is a BEFORE INSERT trigger, not a rewrite of
-- fn_submit_external_admission, so 129's function body is never duplicated.

BEGIN;

-- ═══ CR-9: a guide with external-admission history cannot be deleted ═══
-- CASCADE would silently destroy submission, reservation and membership rows
-- (and with them the credit trail). RESTRICT makes the delete fail loudly.
ALTER TABLE crm.guide_external_admissions
    DROP CONSTRAINT IF EXISTS guide_external_admissions_guide_id_fkey;
ALTER TABLE crm.guide_external_admissions
    ADD CONSTRAINT guide_external_admissions_guide_id_fkey
    FOREIGN KEY (guide_id) REFERENCES platform.users(id) ON DELETE RESTRICT;

ALTER TABLE crm.external_admission_reservations
    DROP CONSTRAINT IF EXISTS external_admission_reservations_guide_id_fkey;
ALTER TABLE crm.external_admission_reservations
    ADD CONSTRAINT external_admission_reservations_guide_id_fkey
    FOREIGN KEY (guide_id) REFERENCES platform.users(id) ON DELETE RESTRICT;

ALTER TABLE crm.external_admission_memberships
    DROP CONSTRAINT IF EXISTS external_admission_memberships_guide_id_fkey;
ALTER TABLE crm.external_admission_memberships
    ADD CONSTRAINT external_admission_memberships_guide_id_fkey
    FOREIGN KEY (guide_id) REFERENCES platform.users(id) ON DELETE RESTRICT;

-- ═══ CR-11: a suspended guide cannot submit new external admissions ═══
-- Claims already submitted stay reviewable (fn_review_external_admission only
-- UPDATEs); this trigger blocks the INSERT path the submit function uses.
CREATE OR REPLACE FUNCTION crm.fn_block_suspended_guide_submission() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM crm.guide_profiles
         WHERE user_id = NEW.guide_id
           AND verification_status = 'suspended'
    ) THEN
        RAISE EXCEPTION 'a suspended guide cannot submit external admissions' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_block_suspended_guide_submission ON crm.guide_external_admissions;
CREATE TRIGGER trg_block_suspended_guide_submission
    BEFORE INSERT ON crm.guide_external_admissions
    FOR EACH ROW EXECUTE FUNCTION crm.fn_block_suspended_guide_submission();

COMMIT;

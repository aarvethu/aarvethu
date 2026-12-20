-- 126_v4_external_admission_review_trail.sql
-- Phase 2 database foundation (decision-independent): the review trail the
-- existing review endpoint never recorded. Additive only.
--
--   * reviewed_by / reviewed_at: who decided a submission and when. Both are
--     NULL until an admin/support review sets them.
--   * crm.fn_guard_external_admission + its trigger: the guide branch of the
--     RLS policies only pins status; this pins every review field, so a guide
--     cannot write status, reviewed_by or reviewed_at on their own row in any
--     direct SQL path (the 124/125 WITH CHECK stays as the outer wall).
--
-- Append-only: 107/124/125 are not edited. Idempotent: columns use IF NOT
-- EXISTS, the function is replaced and the trigger re-created.

ALTER TABLE crm.guide_external_admissions
    ADD COLUMN IF NOT EXISTS reviewed_by CITEXT,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION crm.fn_guard_external_admission() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('app.current_user_role', true) = 'guide' THEN
        IF TG_OP = 'INSERT' THEN
            IF NEW.status <> 'pending' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN
                RAISE EXCEPTION 'guides may only insert a pending external admission (SQLSTATE P0001)';
            END IF;
        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.status IS DISTINCT FROM OLD.status
               OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
               OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
                RAISE EXCEPTION 'guides cannot change the review fields of an external admission (SQLSTATE P0001)';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_external_admission ON crm.guide_external_admissions;
CREATE TRIGGER trg_guard_external_admission
    BEFORE INSERT OR UPDATE ON crm.guide_external_admissions
    FOR EACH ROW EXECUTE FUNCTION crm.fn_guard_external_admission();

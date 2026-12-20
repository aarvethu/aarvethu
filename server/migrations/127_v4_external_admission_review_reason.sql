-- 127_v4_external_admission_review_reason.sql
-- Phase 2 foundation (decision-independent): an optional review reason.
--
-- The review endpoint never captured why a submission was rejected, so the
-- guide's rejection notification could not say anything useful beyond "it was
-- rejected". This adds an OPTIONAL free-text reason:
--
--   * review_reason TEXT NOT NULL DEFAULT '' — '' when the reviewer gave none.
--     Whether a reason is REQUIRED is still an unapproved business decision,
--     so this migration and the endpoint accept both cases.
--   * the 126 guard trigger is extended so a guide cannot write review_reason
--     either (it is one of the review fields).
--
-- Append-only: 107/124/125/126 are not edited. Idempotent.

ALTER TABLE crm.guide_external_admissions
    ADD COLUMN IF NOT EXISTS review_reason TEXT NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION crm.fn_guard_external_admission() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('app.current_user_role', true) = 'guide' THEN
        IF TG_OP = 'INSERT' THEN
            IF NEW.status <> 'pending'
               OR NEW.reviewed_by IS NOT NULL
               OR NEW.reviewed_at IS NOT NULL
               OR COALESCE(NEW.review_reason, '') <> '' THEN
                RAISE EXCEPTION 'guides may only insert a pending external admission (SQLSTATE P0001)';
            END IF;
        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.status IS DISTINCT FROM OLD.status
               OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
               OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
               OR NEW.review_reason IS DISTINCT FROM OLD.review_reason THEN
                RAISE EXCEPTION 'guides cannot change the review fields of an external admission (SQLSTATE P0001)';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END $$;

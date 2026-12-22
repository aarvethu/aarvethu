-- 136_v4_second_dashboard_policies.sql
-- Dec 31 Second Dashboard follow-up: students may attach/replace a proof file
-- on their own open or under_review academic grievance (migration 135 granted
-- only SELECT + INSERT to students). Staff policy (FOR ALL, support/admin)
-- from 135 already covers review.
-- Additive only; no existing policy or row is edited.

ALTER TABLE engagement.academic_grievances ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.academic_grievances FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS academic_grievances_student_update ON engagement.academic_grievances;
CREATE POLICY academic_grievances_student_update ON engagement.academic_grievances
    FOR UPDATE
    USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('open', 'under_review')
    )
    WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('open', 'under_review')
    );

-- Students read access to their own attachment presign lookup is covered by
-- academic_grievances_student (SELECT, FORCE applies to owner too).

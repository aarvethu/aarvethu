-- 130_v4_external_admission_pagination_indexes.sql
-- P1-4 (CR-8): keyset-pagination indexes for the guide, support-queue and
-- student external-admission lists. Append-only, no data change.

CREATE INDEX IF NOT EXISTS idx_guide_ext_adm_guide_created
    ON crm.guide_external_admissions (guide_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_guide_ext_adm_status_created
    ON crm.guide_external_admissions (status, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_guide_ext_adm_student_created
    ON crm.guide_external_admissions (student_user_id, created_at DESC, id DESC)
    WHERE student_user_id IS NOT NULL;

-- 132_guide_crm_followups.sql
-- Guide CRM follow-ups, call notes and timeline support (user-directed 2026-12-21).
-- Additive only: the guide now records a next follow-up date and reason on each
-- student, and notes can be marked as calls. No money, consent or RLS change.
BEGIN;

ALTER TABLE crm.crm_students
    ADD COLUMN IF NOT EXISTS next_follow_up_at timestamptz,
    ADD COLUMN IF NOT EXISTS next_follow_up_reason text NOT NULL DEFAULT '';

ALTER TABLE crm.crm_students
    DROP CONSTRAINT IF EXISTS crm_students_follow_up_reason_len;
ALTER TABLE crm.crm_students
    ADD CONSTRAINT crm_students_follow_up_reason_len
    CHECK (char_length(next_follow_up_reason) <= 280);

CREATE INDEX IF NOT EXISTS idx_crm_students_guide_follow_up
    ON crm.crm_students (guide_id, next_follow_up_at);

ALTER TABLE crm.crm_notes
    ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'note';

ALTER TABLE crm.crm_notes
    DROP CONSTRAINT IF EXISTS crm_notes_kind_check;
ALTER TABLE crm.crm_notes
    ADD CONSTRAINT crm_notes_kind_check
    CHECK (kind IN ('note', 'call'));

COMMIT;

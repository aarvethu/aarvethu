-- 134_v4_launch_audit_membership_notifications.sql
-- Launch-audit fixes (approved 2026-12-31):
--   1. Direct AARVETHU admissions gain free student membership on confirm,
--      deduped against external-admission memberships on (student_user_id, college_id).
--   2. engagement.notifications carries a typed event_code for the 5-role
--      external-claim notifications.
-- Forward migration only (AGENTS.md §3.10).

-- ═══ 1. Membership schema: direct path + canonical college key ═══
ALTER TABLE crm.external_admission_memberships
    ALTER COLUMN submission_id DROP NOT NULL,
    ALTER COLUMN guide_id DROP NOT NULL;

ALTER TABLE crm.external_admission_memberships
    ADD COLUMN IF NOT EXISTS college_id UUID REFERENCES catalog.colleges(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS college_name TEXT,
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'external';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conname = 'external_admission_memberships_source_check'
           AND conrelid = 'crm.external_admission_memberships'::regclass
    ) THEN
        ALTER TABLE crm.external_admission_memberships
            ADD CONSTRAINT external_admission_memberships_source_check
            CHECK (source IN ('external', 'direct'));
    END IF;
END $$;

-- Backfill existing external memberships with their college + college name.
UPDATE crm.external_admission_memberships m
   SET college_name = COALESCE(m.college_name, a.college_name),
       college_id = COALESCE(
           m.college_id,
           (SELECT c.id FROM catalog.colleges c
             WHERE lower(c.name) = lower(a.college_name)
             LIMIT 1)
       )
  FROM crm.guide_external_admissions a
 WHERE m.submission_id = a.id
   AND (m.college_name IS NULL OR m.college_id IS NULL);

-- Drop pre-existing duplicate memberships for the same student + college before
-- adding the unique index (keeps the earliest row).
DELETE FROM crm.external_admission_memberships m
 USING crm.external_admission_memberships keep
 WHERE m.student_user_id IS NOT NULL
   AND m.college_id IS NOT NULL
   AND m.student_user_id = keep.student_user_id
   AND m.college_id = keep.college_id
   AND (m.created_at, m.id) > (keep.created_at, keep.id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_external_memberships_student_college
    ON crm.external_admission_memberships (student_user_id, college_id)
    WHERE student_user_id IS NOT NULL AND college_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_external_memberships_college
    ON crm.external_admission_memberships (college_id)
    WHERE college_id IS NOT NULL;

-- Trigger fills college metadata and silently skips duplicate memberships.
CREATE OR REPLACE FUNCTION crm.fn_external_membership_defaults() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, catalog, pg_temp AS $$
DECLARE
    v_college_name TEXT;
    v_college_id UUID;
BEGIN
    IF NEW.submission_id IS NOT NULL THEN
        IF NEW.source IS NULL THEN
            NEW.source := 'external';
        END IF;
        SELECT a.college_name INTO v_college_name
          FROM crm.guide_external_admissions a
         WHERE a.id = NEW.submission_id;
        IF v_college_name IS NOT NULL THEN
            NEW.college_name := COALESCE(NEW.college_name, v_college_name);
            IF NEW.college_id IS NULL THEN
                SELECT c.id INTO v_college_id
                  FROM catalog.colleges c
                 WHERE lower(c.name) = lower(v_college_name)
                 LIMIT 1;
                NEW.college_id := v_college_id;
            END IF;
        END IF;
    ELSIF NEW.source IS NULL THEN
        NEW.source := 'direct';
    END IF;

    IF NEW.student_user_id IS NOT NULL AND NEW.college_id IS NOT NULL THEN
        IF EXISTS (
            SELECT 1 FROM crm.external_admission_memberships m
             WHERE m.student_user_id = NEW.student_user_id
               AND m.college_id = NEW.college_id
               AND m.id <> NEW.id
        ) THEN
            RETURN NULL;
        END IF;
    ELSIF NEW.student_user_id IS NOT NULL AND NEW.college_name IS NOT NULL THEN
        IF EXISTS (
            SELECT 1 FROM crm.external_admission_memberships m
             WHERE m.student_user_id = NEW.student_user_id
               AND m.college_id IS NULL
               AND lower(m.college_name) = lower(NEW.college_name)
               AND m.id <> NEW.id
        ) THEN
            RETURN NULL;
        END IF;
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_external_membership_defaults ON crm.external_admission_memberships;
CREATE TRIGGER trg_external_membership_defaults
    BEFORE INSERT ON crm.external_admission_memberships
    FOR EACH ROW EXECUTE FUNCTION crm.fn_external_membership_defaults();

-- Direct AARVETHU admission confirmation (zero charge) activates membership.
CREATE OR REPLACE FUNCTION crm.fn_activate_direct_membership(p_application_id UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, catalog, pg_temp AS $$
DECLARE
    v_student_id UUID;
    v_college_id UUID;
    v_college_name TEXT;
    v_role TEXT := current_setting('app.current_user_role', true);
    v_actor TEXT := current_setting('app.current_user_id', true);
    v_membership_id UUID;
BEGIN
    SELECT a.student_id, a.college_id, c.name
      INTO v_student_id, v_college_id, v_college_name
      FROM admissions.applications a
      JOIN catalog.colleges c ON c.id = a.college_id
     WHERE a.id = p_application_id
       AND a.status = 'confirmed';
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    PERFORM set_config('app.current_user_role', 'student', true);
    PERFORM set_config('app.current_user_id', v_student_id::text, true);
    INSERT INTO crm.external_admission_memberships
        (student_user_id, college_id, college_name, source, status, activated_at)
    VALUES (v_student_id, v_college_id, v_college_name, 'direct', 'active', now())
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_membership_id;
    IF v_membership_id IS NULL THEN
        SELECT m.id INTO v_membership_id
          FROM crm.external_admission_memberships m
         WHERE m.student_user_id = v_student_id
           AND m.college_id = v_college_id
         LIMIT 1;
    END IF;
    PERFORM set_config('app.current_user_role', v_role, true);
    PERFORM set_config('app.current_user_id', v_actor, true);
    RETURN v_membership_id;
END $$;

GRANT EXECUTE ON FUNCTION crm.fn_activate_direct_membership(UUID) TO aarvethu_app;

-- ═══ 2. Typed notification event codes ═══
ALTER TABLE engagement.notifications
    ADD COLUMN IF NOT EXISTS event_code TEXT;

CREATE INDEX IF NOT EXISTS idx_notif_event_code
    ON engagement.notifications (event_code)
    WHERE event_code IS NOT NULL;

-- 142_v4_grievance_triage_and_nila_handoff.sql
-- Slice 6 launch-critical flows (ADR-0003 terms):
--   1. Student grievance escalation (mediation / escalation / government),
--      tracked under the ticket with a preview step.
--   2. Student grievance reopen — reason retained as history rows.
--   3. Support restricted triage of sensitive grievances — notes visible to
--      support/admin only (never to students or colleges), safe notice to the
--      student, evidence share block recorded.
--   4. NILA human handoff — student consents to send a redacted (scrubbed)
--      unmatched question to the support review queue.
-- Append-only forward migration: never edits 095/134/135/136/137/138/139/140/141.

-- ═══════════════════════════════════════════════════════════════════════
-- 0. 135 gave students SELECT + INSERT only; escalation (-> escalated) and
-- reopen (-> under_review) are the two student-driven status writes. The
-- policy allows only those target statuses; the handler enforces the exact
-- source-status transition (409 otherwise).
-- ═══════════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS academic_grievances_student_update ON engagement.academic_grievances;
CREATE POLICY academic_grievances_student_update ON engagement.academic_grievances
    FOR UPDATE
    USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'student'
    )
    WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('under_review', 'escalated')
    );

-- ═══════════════════════════════════════════════════════════════════════
-- A. Grievance escalation requests (mediation | escalation | government)
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS engagement.grievance_escalations (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    grievance_id   UUID        NOT NULL REFERENCES engagement.academic_grievances(id) ON DELETE CASCADE,
    student_user_id UUID       NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    destination    TEXT        NOT NULL CHECK (destination IN ('mediation', 'escalation', 'government')),
    note           TEXT        NOT NULL DEFAULT '' CHECK (char_length(note) <= 2000),
    status         TEXT        NOT NULL DEFAULT 'requested'
                   CHECK (status IN ('requested', 'acknowledged', 'declined')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    handled_at     TIMESTAMPTZ,
    handled_by     CITEXT
);
CREATE INDEX IF NOT EXISTS idx_grievance_escalations_grievance
    ON engagement.grievance_escalations (grievance_id, created_at DESC);
-- One open request per ticket per destination: a concurrent/duplicate submit
-- lands on the same row instead of duplicating notifications.
CREATE UNIQUE INDEX IF NOT EXISTS uq_grievance_escalations_open
    ON engagement.grievance_escalations (grievance_id, destination)
    WHERE status = 'requested';

ALTER TABLE engagement.grievance_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.grievance_escalations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grievance_escalations_own ON engagement.grievance_escalations;
CREATE POLICY grievance_escalations_own ON engagement.grievance_escalations
    FOR SELECT USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('support', 'admin')
    );
DROP POLICY IF EXISTS grievance_escalations_student_insert ON engagement.grievance_escalations;
CREATE POLICY grievance_escalations_student_insert ON engagement.grievance_escalations
    FOR INSERT WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'student'
    );
DROP POLICY IF EXISTS grievance_escalations_staff ON engagement.grievance_escalations;
CREATE POLICY grievance_escalations_staff ON engagement.grievance_escalations
    FOR UPDATE USING (current_setting('app.current_user_role', true) IN ('support', 'admin'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('support', 'admin'));
GRANT SELECT, INSERT, UPDATE ON engagement.grievance_escalations TO aarvethu_app;

-- ═══════════════════════════════════════════════════════════════════════
-- B. Grievance reopen history (student disagrees with a response)
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS engagement.grievance_reopen_requests (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    grievance_id   UUID        NOT NULL REFERENCES engagement.academic_grievances(id) ON DELETE CASCADE,
    student_user_id UUID       NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    reason         TEXT        NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 2000),
    status         TEXT        NOT NULL DEFAULT 'applied'
                   CHECK (status IN ('applied', 'declined')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_by    CITEXT,
    reviewed_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_grievance_reopens_grievance
    ON engagement.grievance_reopen_requests (grievance_id, created_at DESC);

ALTER TABLE engagement.grievance_reopen_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.grievance_reopen_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grievance_reopens_own ON engagement.grievance_reopen_requests;
CREATE POLICY grievance_reopens_own ON engagement.grievance_reopen_requests
    FOR SELECT USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('support', 'admin')
    );
DROP POLICY IF EXISTS grievance_reopens_student_insert ON engagement.grievance_reopen_requests;
CREATE POLICY grievance_reopens_student_insert ON engagement.grievance_reopen_requests
    FOR INSERT WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'student'
    );
GRANT SELECT, INSERT ON engagement.grievance_reopen_requests TO aarvethu_app;

-- ═══════════════════════════════════════════════════════════════════════
-- C. Restricted triage notes — support/admin only. Students, guides and
-- colleges have NO policy and therefore see nothing (FORCE RLS denies all).
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS engagement.grievance_triage_notes (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    grievance_id   UUID        NOT NULL REFERENCES engagement.academic_grievances(id) ON DELETE CASCADE,
    author_user_id UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    action         TEXT        NOT NULL
                   CHECK (action IN ('flag_sensitive', 'safe_next_step', 'block_evidence_share')),
    note           TEXT        NOT NULL CHECK (char_length(note) BETWEEN 3 AND 2000),
    sensitive      BOOLEAN     NOT NULL DEFAULT false,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_grievance_triage_grievance
    ON engagement.grievance_triage_notes (grievance_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_grievance_triage_sensitive
    ON engagement.grievance_triage_notes (grievance_id)
    WHERE sensitive;

ALTER TABLE engagement.grievance_triage_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.grievance_triage_notes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grievance_triage_staff ON engagement.grievance_triage_notes;
CREATE POLICY grievance_triage_staff ON engagement.grievance_triage_notes
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('support', 'admin'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('support', 'admin'));
GRANT SELECT, INSERT ON engagement.grievance_triage_notes TO aarvethu_app;

-- ═══════════════════════════════════════════════════════════════════════
-- D. NILA human handoff — consented redacted question sent for review.
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS engagement.nila_human_requests (
    id                 BIGSERIAL   PRIMARY KEY,
    student_user_id    UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    unanswered_id      BIGINT      REFERENCES engagement.nila_unanswered_queries(id) ON DELETE SET NULL,
    scrubbed_question  TEXT        NOT NULL,
    consent            BOOLEAN     NOT NULL CHECK (consent),
    status             TEXT        NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'in_review', 'answered')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_by        CITEXT,
    reviewed_at        TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_nila_human_pending
    ON engagement.nila_human_requests (student_user_id, lower(scrubbed_question))
    WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_nila_human_staff_queue
    ON engagement.nila_human_requests (status, created_at ASC);

ALTER TABLE engagement.nila_human_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.nila_human_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nila_human_own ON engagement.nila_human_requests;
CREATE POLICY nila_human_own ON engagement.nila_human_requests
    FOR SELECT USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('support', 'admin')
    );
DROP POLICY IF EXISTS nila_human_student_insert ON engagement.nila_human_requests;
CREATE POLICY nila_human_student_insert ON engagement.nila_human_requests
    FOR INSERT WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'student'
        AND consent
    );
DROP POLICY IF EXISTS nila_human_staff ON engagement.nila_human_requests;
CREATE POLICY nila_human_staff ON engagement.nila_human_requests
    FOR UPDATE USING (current_setting('app.current_user_role', true) IN ('support', 'admin'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('support', 'admin'));
GRANT SELECT, INSERT, UPDATE ON engagement.nila_human_requests TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE engagement.nila_human_requests_id_seq TO aarvethu_app;

-- ═══════════════════════════════════════════════════════════════════════
-- E. Role notification fan-out (same security-definer pattern as 139's
-- crm.fn_notify_external_claim): student transactions cannot see support
-- emails through platform.users RLS, so the helper resolves recipients and
-- writes one typed notification per role holder, deduplicated by text.
-- ═══════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION engagement.fn_notify_role(
    p_role TEXT,
    p_event_code TEXT,
    p_text TEXT
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = engagement, platform, pg_temp
AS $$
DECLARE
    v_count INTEGER := 0;
BEGIN
    INSERT INTO engagement.notifications (user_email, text, event_code)
    SELECT u.email, p_text, p_event_code
      FROM platform.users u
     WHERE u.role::text = p_role
       AND NOT EXISTS (
           SELECT 1 FROM engagement.notifications n
            WHERE n.user_email = u.email
              AND n.event_code = p_event_code
              AND n.text = p_text
       );
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION engagement.fn_notify_role(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engagement.fn_notify_role(TEXT, TEXT, TEXT) TO aarvethu_app;

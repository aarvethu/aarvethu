-- 148_v4_wave5_sla_engine.sql
-- Wave 5 SLA engine: versioned service-level policies, task clocks with
-- pause/resume, breach claims + support findings, and admin remedy decisions
-- that refuse to change money without an active remedy policy and a recorded
-- financial authorisation. Append-only forward migration.

CREATE TABLE IF NOT EXISTS system.sla_policies (
    id              BIGSERIAL   PRIMARY KEY,
    policy_key      TEXT        NOT NULL CHECK (policy_key IN (
                        'college_decision', 'college_confirmation',
                        'guide_ack', 'guide_counselling', 'college_grievance_reply')),
    version         INTEGER     NOT NULL DEFAULT 1 CHECK (version > 0),
    due_hours       INTEGER     NOT NULL CHECK (due_hours BETWEEN 1 AND 2160),
    working_days    INTEGER[]   NOT NULL DEFAULT '{1,2,3,4,5}',
    workday_start   TIME        NOT NULL DEFAULT '09:00',
    workday_end     TIME        NOT NULL DEFAULT '18:00',
    timezone        TEXT        NOT NULL DEFAULT 'Asia/Kolkata',
    effective_from  DATE        NOT NULL DEFAULT CURRENT_DATE,
    status          TEXT        NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'active', 'superseded')),
    created_by      TEXT        NOT NULL DEFAULT '',
    activated_by    TEXT        NOT NULL DEFAULT '',
    activated_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (policy_key, version)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sla_policies_one_active
    ON system.sla_policies (policy_key) WHERE status = 'active';

ALTER TABLE system.sla_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.sla_policies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sla_policies_admin ON system.sla_policies;
CREATE POLICY sla_policies_admin ON system.sla_policies
    FOR ALL USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
DROP POLICY IF EXISTS sla_policies_read ON system.sla_policies;
CREATE POLICY sla_policies_read ON system.sla_policies
    FOR SELECT USING (current_setting('app.current_user_role', true) IN ('student', 'guide', 'college', 'support'));
GRANT SELECT, INSERT, UPDATE ON system.sla_policies TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE system.sla_policies_id_seq TO aarvethu_app;

-- Tasks snapshot the policy version and deadline at creation, so publishing a
-- new version never moves an old task's deadline.
CREATE TABLE IF NOT EXISTS system.sla_tasks (
    id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    task_type         TEXT        NOT NULL CHECK (task_type IN (
                        'college_decision', 'college_confirmation',
                        'guide_ack', 'guide_counselling', 'college_grievance_reply')),
    subject_kind      TEXT        NOT NULL CHECK (subject_kind IN ('application', 'lead', 'grievance')),
    subject_id        UUID        NOT NULL,
    assignee_user_id  UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    college_id        UUID        REFERENCES catalog.colleges(id) ON DELETE SET NULL,
    guide_id          UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    policy_id         BIGINT      REFERENCES system.sla_policies(id) ON DELETE SET NULL,
    policy_version    INTEGER     NOT NULL DEFAULT 1,
    due_at            TIMESTAMPTZ NOT NULL,
    state             TEXT        NOT NULL DEFAULT 'open'
                      CHECK (state IN ('open', 'acknowledged', 'completed', 'paused', 'breached')),
    acknowledged_at   TIMESTAMPTZ,
    acknowledgement   TEXT        NOT NULL DEFAULT '',
    completed_at      TIMESTAMPTZ,
    paused_at         TIMESTAMPTZ,
    paused_remaining_seconds BIGINT,
    pause_reason      TEXT        NOT NULL DEFAULT '',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (task_type, subject_id)
);
CREATE INDEX IF NOT EXISTS idx_sla_tasks_assignee ON system.sla_tasks (assignee_user_id, due_at);
CREATE INDEX IF NOT EXISTS idx_sla_tasks_college ON system.sla_tasks (college_id, due_at);
CREATE INDEX IF NOT EXISTS idx_sla_tasks_subject ON system.sla_tasks (subject_kind, subject_id);

ALTER TABLE system.sla_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.sla_tasks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sla_tasks_admin ON system.sla_tasks;
CREATE POLICY sla_tasks_admin ON system.sla_tasks
    FOR ALL USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
DROP POLICY IF EXISTS sla_tasks_support ON system.sla_tasks;
CREATE POLICY sla_tasks_support ON system.sla_tasks
    FOR ALL USING (current_setting('app.current_user_role', true) = 'support')
    WITH CHECK (current_setting('app.current_user_role', true) = 'support');
DROP POLICY IF EXISTS sla_tasks_college ON system.sla_tasks;
CREATE POLICY sla_tasks_college ON system.sla_tasks
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'college'
        AND college_id::text = NULLIF(current_setting('app.current_college_id', true), '')
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'college'
        AND college_id::text = NULLIF(current_setting('app.current_college_id', true), '')
    );
DROP POLICY IF EXISTS sla_tasks_guide ON system.sla_tasks;
CREATE POLICY sla_tasks_guide ON system.sla_tasks
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    );
DROP POLICY IF EXISTS sla_tasks_student ON system.sla_tasks;
CREATE POLICY sla_tasks_student ON system.sla_tasks
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND subject_kind = 'application'
        AND EXISTS (
            SELECT 1 FROM admissions.applications a
             WHERE a.id = subject_id
               AND a.student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );
DROP POLICY IF EXISTS sla_tasks_student_insert ON system.sla_tasks;
CREATE POLICY sla_tasks_student_insert ON system.sla_tasks
    FOR INSERT WITH CHECK (
        current_setting('app.current_user_role', true) = 'student'
        AND subject_kind = 'application'
        AND EXISTS (
            SELECT 1 FROM admissions.applications a
             WHERE a.id = subject_id
               AND a.student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );
GRANT SELECT, INSERT, UPDATE ON system.sla_tasks TO aarvethu_app;

CREATE TABLE IF NOT EXISTS system.sla_breaches (
    id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id           UUID        NOT NULL REFERENCES system.sla_tasks(id) ON DELETE CASCADE,
    status            TEXT        NOT NULL DEFAULT 'open'
                      CHECK (status IN ('open', 'verified', 'rejected', 'finding_submitted',
                                        'remedy_approved', 'remedy_declined')),
    claim_note        TEXT        NOT NULL DEFAULT '',
    verified_by       TEXT        NOT NULL DEFAULT '',
    verified_at       TIMESTAMPTZ,
    support_note      TEXT        NOT NULL DEFAULT '',
    finding           TEXT        NOT NULL DEFAULT '',
    finding_evidence  TEXT        NOT NULL DEFAULT '',
    finding_by        TEXT        NOT NULL DEFAULT '',
    finding_at        TIMESTAMPTZ,
    reject_reason     TEXT        NOT NULL DEFAULT '',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sla_breaches_status ON system.sla_breaches (status, created_at);
CREATE INDEX IF NOT EXISTS idx_sla_breaches_task ON system.sla_breaches (task_id);

ALTER TABLE system.sla_breaches ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.sla_breaches FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sla_breaches_staff ON system.sla_breaches;
CREATE POLICY sla_breaches_staff ON system.sla_breaches
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));
DROP POLICY IF EXISTS sla_breaches_student_read ON system.sla_breaches;
CREATE POLICY sla_breaches_student_read ON system.sla_breaches
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND EXISTS (
            SELECT 1 FROM system.sla_tasks t
              JOIN admissions.applications a ON a.id = t.subject_id
             WHERE t.id = task_id
               AND t.subject_kind = 'application'
               AND a.student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );
GRANT SELECT, INSERT, UPDATE ON system.sla_breaches TO aarvethu_app;

CREATE TABLE IF NOT EXISTS system.sla_remedy_policies (
    id                           BIGSERIAL PRIMARY KEY,
    breach_code                  TEXT      NOT NULL DEFAULT 'default',
    remedy_type                  TEXT      NOT NULL CHECK (remedy_type IN ('credit_compensation', 'refund', 'waiver', 'apology')),
    amount_credits               INTEGER   NOT NULL DEFAULT 0 CHECK (amount_credits >= 0),
    amount_inr                   NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (amount_inr >= 0),
    financial_authorisation_ref  TEXT      NOT NULL DEFAULT '',
    status                       TEXT      NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active')),
    updated_by                   TEXT      NOT NULL DEFAULT '',
    created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (breach_code)
);
ALTER TABLE system.sla_remedy_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.sla_remedy_policies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sla_remedy_policies_admin ON system.sla_remedy_policies;
CREATE POLICY sla_remedy_policies_admin ON system.sla_remedy_policies
    FOR ALL USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
DROP POLICY IF EXISTS sla_remedy_policies_support_read ON system.sla_remedy_policies;
CREATE POLICY sla_remedy_policies_support_read ON system.sla_remedy_policies
    FOR SELECT USING (current_setting('app.current_user_role', true) = 'support');
GRANT SELECT, INSERT, UPDATE ON system.sla_remedy_policies TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE system.sla_remedy_policies_id_seq TO aarvethu_app;

CREATE TABLE IF NOT EXISTS system.sla_remedy_decisions (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    breach_id        UUID        NOT NULL UNIQUE REFERENCES system.sla_breaches(id) ON DELETE CASCADE,
    remedy_policy_id BIGINT      REFERENCES system.sla_remedy_policies(id) ON DELETE SET NULL,
    action           TEXT        NOT NULL CHECK (action IN ('approved', 'declined')),
    remedy_type      TEXT        NOT NULL DEFAULT '',
    amount_credits   INTEGER     NOT NULL DEFAULT 0,
    amount_inr       NUMERIC(10, 2) NOT NULL DEFAULT 0,
    authorisation_ref TEXT       NOT NULL DEFAULT '',
    note             TEXT        NOT NULL DEFAULT '',
    decided_by       TEXT        NOT NULL DEFAULT '',
    decided_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE system.sla_remedy_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.sla_remedy_decisions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sla_remedy_decisions_staff ON system.sla_remedy_decisions;
CREATE POLICY sla_remedy_decisions_staff ON system.sla_remedy_decisions
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
GRANT SELECT, INSERT ON system.sla_remedy_decisions TO aarvethu_app;

-- ---- Functions ----

-- Activate a policy version (admin only). Older tasks keep their snapshots.
CREATE OR REPLACE FUNCTION system.fn_activate_sla_policy(p_policy_id BIGINT)
RETURNS TABLE (status TEXT, reason TEXT, version_no INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, platform, public, pg_temp
AS $$
DECLARE
    v system.sla_policies%ROWTYPE;
    v_actor TEXT;
BEGIN
    IF current_setting('app.current_user_role', true) IS DISTINCT FROM 'admin' THEN
        RETURN QUERY SELECT 'refused', 'not_admin', NULL::integer; RETURN;
    END IF;
    SELECT * INTO v FROM system.sla_policies WHERE id = p_policy_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found', NULL::integer; RETURN;
    END IF;
    IF v.status = 'superseded' THEN
        RETURN QUERY SELECT 'refused', 'superseded', v.version; RETURN;
    END IF;
    IF v.status = 'active' THEN
        RETURN QUERY SELECT 'refused', 'already_active', v.version; RETURN;
    END IF;
    SELECT email::text INTO v_actor FROM platform.users
     WHERE id = NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    UPDATE system.sla_policies p SET status = 'superseded', updated_at = now()
     WHERE p.policy_key = v.policy_key AND p.status = 'active';
    UPDATE system.sla_policies
       SET status = 'active', activated_by = COALESCE(v_actor, ''),
           activated_at = now(), updated_at = now()
     WHERE id = p_policy_id;
    RETURN QUERY SELECT 'active', '', v.version;
END $$;

-- Create a task from the active policy snapshot (idempotent per type+subject).
CREATE OR REPLACE FUNCTION system.fn_sla_ensure_task(
    p_task_type TEXT, p_subject_kind TEXT, p_subject_id UUID,
    p_assignee UUID, p_college UUID, p_guide UUID
) RETURNS TABLE (task_id UUID, due_at TIMESTAMPTZ, task_state TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, platform, public, pg_temp
AS $$
DECLARE
    v_task system.sla_tasks%ROWTYPE;
    v_pol system.sla_policies%ROWTYPE;
BEGIN
    SELECT * INTO v_task FROM system.sla_tasks
     WHERE task_type = p_task_type AND subject_id = p_subject_id;
    IF FOUND THEN
        RETURN QUERY SELECT v_task.id, v_task.due_at, v_task.state; RETURN;
    END IF;
    SELECT * INTO v_pol FROM system.sla_policies
     WHERE policy_key = p_task_type AND status = 'active' LIMIT 1;
    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::uuid, NULL::timestamptz, 'no_policy'::text; RETURN;
    END IF;
    INSERT INTO system.sla_tasks
        (task_type, subject_kind, subject_id, assignee_user_id, college_id, guide_id,
         policy_id, policy_version, due_at)
    VALUES (p_task_type, p_subject_kind, p_subject_id, p_assignee, p_college, p_guide,
            v_pol.id, v_pol.version, now() + make_interval(hours => v_pol.due_hours))
    RETURNING * INTO v_task;
    RETURN QUERY SELECT v_task.id, v_task.due_at, v_task.state;
END $$;

-- Pause a clock (student correction pending) keeping the remaining time.
CREATE OR REPLACE FUNCTION system.fn_sla_pause_task(p_task_id UUID, p_reason TEXT)
RETURNS TABLE (status TEXT, reason TEXT, remaining_seconds BIGINT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, public, pg_temp
AS $$
DECLARE
    v system.sla_tasks%ROWTYPE;
BEGIN
    SELECT * INTO v FROM system.sla_tasks WHERE id = p_task_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found', NULL::bigint; RETURN;
    END IF;
    IF current_setting('app.current_user_role', true) = 'college'
       AND v.college_id::text IS DISTINCT FROM NULLIF(current_setting('app.current_college_id', true), '') THEN
        RETURN QUERY SELECT 'refused', 'wrong_college', NULL::bigint; RETURN;
    END IF;
    IF current_setting('app.current_user_role', true) NOT IN ('college', 'support', 'admin') THEN
        RETURN QUERY SELECT 'refused', 'not_allowed', NULL::bigint; RETURN;
    END IF;
    IF char_length(btrim(COALESCE(p_reason, ''))) < 3 THEN
        RETURN QUERY SELECT 'refused', 'reason_required', NULL::bigint; RETURN;
    END IF;
    IF v.state = 'paused' THEN
        RETURN QUERY SELECT 'refused', 'already_paused', v.paused_remaining_seconds; RETURN;
    END IF;
    IF v.state IN ('completed') THEN
        RETURN QUERY SELECT 'refused', 'closed', NULL::bigint; RETURN;
    END IF;
    UPDATE system.sla_tasks
       SET state = 'paused', paused_at = now(),
           paused_remaining_seconds = GREATEST(0, EXTRACT(EPOCH FROM (due_at - now()))::bigint),
           pause_reason = btrim(p_reason), updated_at = now()
     WHERE id = p_task_id
     RETURNING * INTO v;
    RETURN QUERY SELECT 'paused', '', v.paused_remaining_seconds;
END $$;

-- Resume a paused clock from the leftover time (never resets past pauses).
CREATE OR REPLACE FUNCTION system.fn_sla_resume_task(p_task_id UUID)
RETURNS TABLE (status TEXT, reason TEXT, due_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, public, pg_temp
AS $$
DECLARE
    v system.sla_tasks%ROWTYPE;
BEGIN
    SELECT * INTO v FROM system.sla_tasks WHERE id = p_task_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found', NULL::timestamptz; RETURN;
    END IF;
    IF current_setting('app.current_user_role', true) = 'college'
       AND v.college_id::text IS DISTINCT FROM NULLIF(current_setting('app.current_college_id', true), '') THEN
        RETURN QUERY SELECT 'refused', 'wrong_college', NULL::timestamptz; RETURN;
    END IF;
    IF v.state <> 'paused' THEN
        RETURN QUERY SELECT 'refused', 'not_paused', v.due_at; RETURN;
    END IF;
    UPDATE system.sla_tasks
       SET state = 'open', paused_at = NULL,
           due_at = now() + make_interval(secs => COALESCE(paused_remaining_seconds, 0)),
           paused_remaining_seconds = NULL, pause_reason = '', updated_at = now()
     WHERE id = p_task_id
     RETURNING * INTO v;
    RETURN QUERY SELECT 'resumed', '', v.due_at;
END $$;

-- Guide acknowledgement: only the assigned guide, genuine non-empty message.
-- The counselling timer and due_at are never reset by acknowledgements.
CREATE OR REPLACE FUNCTION system.fn_sla_guide_ack(p_task_id UUID, p_message TEXT)
RETURNS TABLE (status TEXT, reason TEXT, due_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, public, pg_temp
AS $$
DECLARE
    v system.sla_tasks%ROWTYPE;
    v_msg TEXT := btrim(regexp_replace(COALESCE(p_message, ''), '(.)\1{3,}', '\1', 'g'));
    v_letters INTEGER;
BEGIN
    SELECT * INTO v FROM system.sla_tasks WHERE id = p_task_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found', NULL::timestamptz; RETURN;
    END IF;
    IF current_setting('app.current_user_role', true) IS DISTINCT FROM 'guide'
       OR v.guide_id IS NULL
       OR v.guide_id::text IS DISTINCT FROM NULLIF(current_setting('app.current_user_id', true), '') THEN
        RETURN QUERY SELECT 'refused', 'not_assignee', NULL::timestamptz; RETURN;
    END IF;
    IF v.task_type NOT IN ('guide_ack', 'guide_counselling') THEN
        RETURN QUERY SELECT 'refused', 'wrong_task_type', NULL::timestamptz; RETURN;
    END IF;
    IF v.state IN ('completed', 'breached') THEN
        RETURN QUERY SELECT 'refused', 'closed', v.due_at; RETURN;
    END IF;
    IF v.due_at < now() THEN
        RETURN QUERY SELECT 'refused', 'deadline_passed', v.due_at; RETURN;
    END IF;
    v_letters := char_length(regexp_replace(v_msg, '[^A-Za-z0-9]', '', 'g'));
    IF v_letters < 12 THEN
        RETURN QUERY SELECT 'refused', 'empty_acknowledgement', v.due_at; RETURN;
    END IF;
    UPDATE system.sla_tasks
       SET state = 'completed', acknowledged_at = now(), acknowledgement = v_msg,
           completed_at = now(), updated_at = now()
     WHERE id = p_task_id
     RETURNING * INTO v;
    RETURN QUERY SELECT 'acknowledged', '', v.due_at;
END $$;

-- Scan overdue open tasks and open a breach claim for each (idempotent).
CREATE OR REPLACE FUNCTION system.fn_sla_scan_overdue()
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, public, pg_temp
AS $$
DECLARE
    n INTEGER := 0;
    t system.sla_tasks%ROWTYPE;
BEGIN
    FOR t IN
        SELECT * FROM system.sla_tasks
         WHERE state IN ('open', 'acknowledged', 'paused') AND due_at < now()
    LOOP
        UPDATE system.sla_tasks SET state = 'breached', updated_at = now() WHERE id = t.id;
        IF NOT EXISTS (SELECT 1 FROM system.sla_breaches b WHERE b.task_id = t.id) THEN
            INSERT INTO system.sla_breaches (task_id, status, claim_note)
            VALUES (t.id, 'open', 'Deadline passed without completion.');
            n := n + 1;
        END IF;
    END LOOP;
    RETURN n;
END $$;

-- Support verifies/rejects a claim. No compensation is accepted or posted here.
CREATE OR REPLACE FUNCTION system.fn_sla_support_decide(
    p_breach_id UUID, p_action TEXT, p_note TEXT
) RETURNS TABLE (status TEXT, reason TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, public, pg_temp
AS $$
DECLARE
    v system.sla_breaches%ROWTYPE;
    v_actor TEXT;
BEGIN
    IF current_setting('app.current_user_role', true) NOT IN ('support', 'admin') THEN
        RETURN QUERY SELECT 'refused', 'not_allowed'; RETURN;
    END IF;
    SELECT * INTO v FROM system.sla_breaches WHERE id = p_breach_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found'; RETURN;
    END IF;
    IF v.status <> 'open' THEN
        RETURN QUERY SELECT 'refused', 'not_open'; RETURN;
    END IF;
    IF char_length(btrim(COALESCE(p_note, ''))) < 3 THEN
        RETURN QUERY SELECT 'refused', 'reason_required'; RETURN;
    END IF;
    SELECT email::text INTO v_actor FROM platform.users
     WHERE id = NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    IF p_action = 'verify' THEN
        UPDATE system.sla_breaches
           SET status = 'verified', verified_by = COALESCE(v_actor, ''),
               verified_at = now(), support_note = btrim(p_note), updated_at = now()
         WHERE id = p_breach_id;
        RETURN QUERY SELECT 'verified', '';
    ELSIF p_action = 'reject' THEN
        UPDATE system.sla_breaches
           SET status = 'rejected', verified_by = COALESCE(v_actor, ''),
               verified_at = now(), reject_reason = btrim(p_note),
               support_note = btrim(p_note), updated_at = now()
         WHERE id = p_breach_id;
        RETURN QUERY SELECT 'rejected', '';
    END IF;
    RETURN QUERY SELECT 'refused', 'invalid_action';
END $$;

-- Support submits a reasoned finding on a verified breach; it reaches admin.
CREATE OR REPLACE FUNCTION system.fn_sla_submit_finding(
    p_breach_id UUID, p_finding TEXT, p_evidence TEXT
) RETURNS TABLE (status TEXT, reason TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, public, pg_temp
AS $$
DECLARE
    v system.sla_breaches%ROWTYPE;
    v_actor TEXT;
BEGIN
    IF current_setting('app.current_user_role', true) NOT IN ('support', 'admin') THEN
        RETURN QUERY SELECT 'refused', 'not_allowed'; RETURN;
    END IF;
    SELECT * INTO v FROM system.sla_breaches WHERE id = p_breach_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found'; RETURN;
    END IF;
    IF v.status <> 'verified' THEN
        RETURN QUERY SELECT 'refused', 'not_verified'; RETURN;
    END IF;
    IF char_length(btrim(COALESCE(p_finding, ''))) < 10 THEN
        RETURN QUERY SELECT 'refused', 'finding_required'; RETURN;
    END IF;
    SELECT email::text INTO v_actor FROM platform.users
     WHERE id = NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    UPDATE system.sla_breaches
       SET status = 'finding_submitted', finding = btrim(p_finding),
           finding_evidence = btrim(COALESCE(p_evidence, '')),
           finding_by = COALESCE(v_actor, ''), finding_at = now(), updated_at = now()
     WHERE id = p_breach_id;
    RETURN QUERY SELECT 'finding_submitted', '';
END $$;

-- Admin remedy decision. Refuses (and changes no money) unless the breach has a
-- reasoned finding, an active remedy policy exists and carries a financial
-- authorisation reference, and the remedy value is positive.
CREATE OR REPLACE FUNCTION system.fn_sla_decide_remedy(
    p_breach_id UUID, p_action TEXT, p_note TEXT
) RETURNS TABLE (status TEXT, reason TEXT, remedy_type TEXT, amount_credits INTEGER, amount_inr NUMERIC)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, public, pg_temp
AS $$
DECLARE
    v system.sla_breaches%ROWTYPE;
    v_pol system.sla_remedy_policies%ROWTYPE;
    v_actor TEXT;
    v_task system.sla_tasks%ROWTYPE;
    v_student_email TEXT;
    v_college_email TEXT;
BEGIN
    IF current_setting('app.current_user_role', true) IS DISTINCT FROM 'admin' THEN
        RETURN QUERY SELECT 'refused', 'not_admin', '', 0, 0::numeric; RETURN;
    END IF;
    SELECT * INTO v FROM system.sla_breaches WHERE id = p_breach_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found', '', 0, 0::numeric; RETURN;
    END IF;
    IF v.status <> 'finding_submitted' THEN
        RETURN QUERY SELECT 'refused', 'no_finding', '', 0, 0::numeric; RETURN;
    END IF;
    IF char_length(btrim(COALESCE(p_note, ''))) < 3 THEN
        RETURN QUERY SELECT 'refused', 'reason_required', '', 0, 0::numeric; RETURN;
    END IF;
    SELECT email::text INTO v_actor FROM platform.users
     WHERE id = NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    IF p_action = 'decline' THEN
        UPDATE system.sla_breaches SET status = 'remedy_declined', updated_at = now() WHERE id = p_breach_id;
        INSERT INTO system.sla_remedy_decisions (breach_id, action, note, decided_by)
        VALUES (p_breach_id, 'declined', btrim(p_note), COALESCE(v_actor, ''));
        RETURN QUERY SELECT 'remedy_declined', '', '', 0, 0::numeric; RETURN;
    END IF;
    IF p_action <> 'approve' THEN
        RETURN QUERY SELECT 'refused', 'invalid_action', '', 0, 0::numeric; RETURN;
    END IF;
    SELECT r.* INTO v_pol FROM system.sla_remedy_policies r
     WHERE r.status = 'active' ORDER BY (r.breach_code <> 'default'), r.breach_code LIMIT 1;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'no_remedy_policy', '', 0, 0::numeric; RETURN;
    END IF;
    IF char_length(btrim(v_pol.financial_authorisation_ref)) < 3 THEN
        RETURN QUERY SELECT 'refused', 'no_financial_authorisation', '', 0, 0::numeric; RETURN;
    END IF;
    IF v_pol.amount_credits <= 0 AND v_pol.amount_inr <= 0 AND v_pol.remedy_type <> 'apology' THEN
        RETURN QUERY SELECT 'refused', 'no_remedy_value', '', 0, 0::numeric; RETURN;
    END IF;
    UPDATE system.sla_breaches SET status = 'remedy_approved', updated_at = now() WHERE id = p_breach_id;
    INSERT INTO system.sla_remedy_decisions
        (breach_id, remedy_policy_id, action, remedy_type, amount_credits, amount_inr, authorisation_ref, note, decided_by)
    VALUES (p_breach_id, v_pol.id, 'approved', v_pol.remedy_type, v_pol.amount_credits, v_pol.amount_inr,
            btrim(v_pol.financial_authorisation_ref), btrim(p_note), COALESCE(v_actor, ''));
    -- Safe notice to the affected parties (no private evidence or scores).
    SELECT * INTO v_task FROM system.sla_tasks WHERE id = v.task_id;
    IF v_task.subject_kind = 'application' THEN
        SELECT u.email::text INTO v_student_email
          FROM admissions.applications a JOIN platform.users u ON u.id = a.student_id
         WHERE a.id = v_task.subject_id;
        SELECT u.email::text INTO v_college_email
          FROM platform.users u WHERE u.college_id = v_task.college_id AND u.role::text = 'college' LIMIT 1;
    ELSIF v_task.subject_kind = 'lead' THEN
        SELECT u.email::text INTO v_student_email FROM platform.users u WHERE u.id = v_task.guide_id;
    END IF;
    IF v_student_email IS NOT NULL THEN
        INSERT INTO engagement.notifications (user_email, text)
        VALUES (v_student_email,
                CASE WHEN p_action = 'approve' THEN 'A service-level remedy decision has been recorded for your case.'
                     ELSE 'A service-level decision has been recorded for your case.' END);
    END IF;
    IF v_college_email IS NOT NULL THEN
        INSERT INTO engagement.notifications (user_email, text)
        VALUES (v_college_email, 'A service-level remedy decision has been recorded for an application.');
    END IF;
    RETURN QUERY SELECT 'remedy_approved', '', v_pol.remedy_type, v_pol.amount_credits, v_pol.amount_inr;
END $$;

ALTER FUNCTION system.fn_activate_sla_policy(BIGINT) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_ensure_task(TEXT, TEXT, UUID, UUID, UUID, UUID) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_pause_task(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_resume_task(UUID) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_guide_ack(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_scan_overdue() OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_support_decide(UUID, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_submit_finding(UUID, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_sla_decide_remedy(UUID, TEXT, TEXT) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION system.fn_activate_sla_policy(BIGINT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_ensure_task(TEXT, TEXT, UUID, UUID, UUID, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_pause_task(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_resume_task(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_guide_ack(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_scan_overdue() TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_support_decide(UUID, TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_submit_finding(UUID, TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_sla_decide_remedy(UUID, TEXT, TEXT) TO aarvethu_app;

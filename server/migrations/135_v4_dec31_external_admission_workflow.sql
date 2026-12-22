-- 135_v4_dec31_external_admission_workflow.sql
-- Dec 31 clarifications + Guide Terms (ADR-0003). Forward-only; 129–134 are
-- not edited. Idempotent.
--
--   A. External admissions: payer role (guide | college), proof object,
--      declaration v1, pre-link consent, dispute state, needs_proof backfill,
--      two-step review (support verify -> admin decide), 30-day refund floor,
--      sweep for Day 3/6 reminders and Day 7 auto-reject + refund.
--   B. Immutable legal acceptance register (G01–G13).
--   C. Academic grievances (separate from engagement.support_tickets).
--   D. NILA AI zero-ML knowledge base + unanswered query queue.

-- ═══════════════════════════════════════════════════════════════════════
-- A. External admission workflow
-- ═══════════════════════════════════════════════════════════════════════
ALTER TABLE crm.guide_external_admissions
    ADD COLUMN IF NOT EXISTS payer_role TEXT NOT NULL DEFAULT 'guide',
    ADD COLUMN IF NOT EXISTS payer_user_id UUID REFERENCES platform.users(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS college_id UUID REFERENCES catalog.colleges(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS proof_object_key TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS proof_mime TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS proof_size_bytes INTEGER,
    ADD COLUMN IF NOT EXISTS proof_uploaded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS proof_verified_by CITEXT,
    ADD COLUMN IF NOT EXISTS proof_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS declaration_version TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS declaration_accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS authorized_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS consent_version TEXT,
    ADD COLUMN IF NOT EXISTS link_confirmed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS status_before_dispute TEXT,
    ADD COLUMN IF NOT EXISTS dispute_status TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS dispute_reason TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS dispute_resolved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS dispute_resolution TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS support_verified_by CITEXT,
    ADD COLUMN IF NOT EXISTS support_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS needs_proof_deadline TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reminder_3_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reminder_6_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS refund_expiry_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS decision_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS proof_purge_after TIMESTAMPTZ;

UPDATE crm.guide_external_admissions
   SET payer_user_id = guide_id
 WHERE payer_user_id IS NULL;

ALTER TABLE crm.guide_external_admissions
    DROP CONSTRAINT IF EXISTS guide_external_admissions_status_check;
ALTER TABLE crm.guide_external_admissions
    ADD CONSTRAINT guide_external_admissions_status_check
    CHECK (status IN ('pending', 'needs_proof', 'support_verified', 'verified', 'rejected', 'disputed'));

ALTER TABLE crm.guide_external_admissions
    DROP CONSTRAINT IF EXISTS guide_external_payer_role_check;
ALTER TABLE crm.guide_external_admissions
    ADD CONSTRAINT guide_external_payer_role_check
    CHECK (payer_role IN ('guide', 'college'));

ALTER TABLE crm.guide_external_admissions
    DROP CONSTRAINT IF EXISTS guide_external_dispute_status_check;
ALTER TABLE crm.guide_external_admissions
    ADD CONSTRAINT guide_external_dispute_status_check
    CHECK (dispute_status IN ('none', 'open', 'upheld', 'dismissed'));

ALTER TABLE crm.guide_external_admissions
    DROP CONSTRAINT IF EXISTS guide_external_declaration_version_check;
ALTER TABLE crm.guide_external_admissions
    ADD CONSTRAINT guide_external_declaration_version_check
    CHECK (declaration_version IN ('', 'v1'));

ALTER TABLE crm.external_admission_memberships
    DROP CONSTRAINT IF EXISTS external_admission_memberships_status_check;
ALTER TABLE crm.external_admission_memberships
    ADD CONSTRAINT external_admission_memberships_status_check
    CHECK (status IN ('active', 'revoked'));
ALTER TABLE crm.external_admission_memberships
    ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS verified_admission_record UUID REFERENCES admissions.applications(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION crm.fn_activate_direct_membership(p_application_id UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, catalog, pg_temp AS $$
DECLARE
    v_student_id UUID;
    v_college_id UUID;
    v_college_name TEXT;
    v_academic_year TEXT;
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

    v_academic_year := CASE
        WHEN EXTRACT(MONTH FROM now()) >= 6 THEN
            EXTRACT(YEAR FROM now())::int::text || '-' ||
            lpad(((EXTRACT(YEAR FROM now())::int + 1) % 100)::text, 2, '0')
        ELSE
            (EXTRACT(YEAR FROM now())::int - 1)::text || '-' ||
            lpad((EXTRACT(YEAR FROM now())::int % 100)::text, 2, '0')
    END;

    PERFORM set_config('app.current_user_role', 'student', true);
    PERFORM set_config('app.current_user_id', v_student_id::text, true);
    INSERT INTO crm.external_admission_memberships
        (student_user_id, college_id, college_name, source, status, activated_at,
         academic_year, verified_admission_record)
    VALUES (v_student_id, v_college_id, v_college_name, 'direct', 'active', now(),
            v_academic_year, p_application_id)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_membership_id;
    IF v_membership_id IS NULL THEN
        SELECT m.id INTO v_membership_id
          FROM crm.external_admission_memberships m
         WHERE m.student_user_id = v_student_id
           AND m.college_id = v_college_id
           AND m.academic_year = v_academic_year
           AND m.verified_admission_record IS NOT DISTINCT FROM p_application_id
         LIMIT 1;
    END IF;
    PERFORM set_config('app.current_user_role', v_role, true);
    PERFORM set_config('app.current_user_id', v_actor, true);
    RETURN v_membership_id;
END $$;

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
               AND (NEW.academic_year = '' OR m.academic_year = NEW.academic_year)
               AND (NEW.verified_admission_record IS NULL
                    OR m.verified_admission_record = NEW.verified_admission_record)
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

DROP INDEX IF EXISTS crm.uq_guide_external_active;
CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_external_active
    ON crm.guide_external_admissions
       (payer_user_id, student_mobile, lower(college_name), lower(course_label))
    WHERE status IN ('pending', 'needs_proof', 'support_verified', 'verified', 'disputed');

CREATE INDEX IF NOT EXISTS idx_guide_external_payer
    ON crm.guide_external_admissions (payer_user_id);
CREATE INDEX IF NOT EXISTS idx_guide_external_needs_proof_deadline
    ON crm.guide_external_admissions (needs_proof_deadline)
    WHERE status = 'needs_proof';

-- Existing no-proof pending claims move to needs_proof with a 7-day deadline.
UPDATE crm.guide_external_admissions
   SET status = 'needs_proof',
       needs_proof_deadline = COALESCE(needs_proof_deadline, now() + interval '7 days')
 WHERE status = 'pending'
   AND COALESCE(proof_object_key, '') = '';

CREATE TABLE IF NOT EXISTS crm.external_admission_events (
    id           BIGSERIAL   PRIMARY KEY,
    submission_id UUID       NOT NULL REFERENCES crm.guide_external_admissions(id) ON DELETE RESTRICT,
    event        TEXT        NOT NULL,
    actor_id     UUID,
    actor_email  CITEXT,
    detail       TEXT        NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ext_events_submission
    ON crm.external_admission_events (submission_id, created_at);

CREATE OR REPLACE FUNCTION crm.fn_guard_external_admission() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('app.external_admission_fn', true) IS DISTINCT FROM 'on'
       AND COALESCE(current_setting('app.current_user_role', true), '') <> '' THEN
        RAISE EXCEPTION 'external admissions are written through the workflow functions (SQLSTATE P0001)';
    END IF;
    RETURN NEW;
END $$;

ALTER TABLE crm.external_admission_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.external_admission_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_events_select ON crm.external_admission_events;
CREATE POLICY external_events_select ON crm.external_admission_events
    FOR SELECT USING (
        current_setting('app.current_user_role', true) IN ('admin', 'support')
        OR EXISTS (
            SELECT 1 FROM crm.guide_external_admissions a
             WHERE a.id = submission_id
               AND (
                   a.payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                   OR a.student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
               )
        )
    );
GRANT SELECT ON crm.external_admission_events TO aarvethu_app;

CREATE OR REPLACE FUNCTION crm.fn_external_event(
    p_submission UUID, p_event TEXT, p_actor UUID, p_email TEXT, p_detail TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
BEGIN
    INSERT INTO crm.external_admission_events(submission_id, event, actor_id, actor_email, detail)
    VALUES (p_submission, p_event, p_actor,
            NULLIF(btrim(COALESCE(p_email, '')), '')::public.CITEXT,
            LEFT(COALESCE(p_detail, ''), 500));
END $$;

-- Replace policies to reflect payer (guide | college) ownership.
DROP POLICY IF EXISTS guide_external_select ON crm.guide_external_admissions;
CREATE POLICY guide_external_select ON crm.guide_external_admissions
    FOR SELECT USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

DROP POLICY IF EXISTS guide_external_insert ON crm.guide_external_admissions;
CREATE POLICY guide_external_insert ON crm.guide_external_admissions
    FOR INSERT WITH CHECK (
        (
            payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            AND current_setting('app.current_user_role', true) IN ('guide', 'college')
            AND status IN ('pending', 'needs_proof')
        )
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

DROP POLICY IF EXISTS guide_external_update_guide ON crm.guide_external_admissions;
CREATE POLICY guide_external_update_guide ON crm.guide_external_admissions
    FOR UPDATE
    USING (
        payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('pending', 'needs_proof')
    )
    WITH CHECK (
        payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('pending', 'needs_proof')
    );

DROP POLICY IF EXISTS guide_external_update_student ON crm.guide_external_admissions;
CREATE POLICY guide_external_update_student ON crm.guide_external_admissions
    FOR UPDATE
    USING (
        current_setting('app.external_admission_fn', true) = 'on'
        AND current_setting('app.current_user_role', true) = 'student'
        AND student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.external_admission_fn', true) = 'on'
        AND current_setting('app.current_user_role', true) = 'student'
        AND student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );

DROP POLICY IF EXISTS external_events_insert ON crm.external_admission_events;
CREATE POLICY external_events_insert ON crm.external_admission_events
    FOR INSERT WITH CHECK (current_setting('app.external_admission_fn', true) = 'on');

DROP POLICY IF EXISTS guide_external_student_read ON crm.guide_external_admissions;
CREATE POLICY guide_external_student_read ON crm.guide_external_admissions
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND student_user_id IS NOT NULL
        AND student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('pending', 'needs_proof', 'support_verified', 'verified', 'rejected', 'disputed')
    );

-- Release helper: restores each reserved/captured slice to its original lot
-- with the Dec 31 30-day expiry floor and records the revised expiry.
CREATE OR REPLACE FUNCTION crm.fn_external_release_locked(
    p_row crm.guide_external_admissions,
    p_note TEXT
) RETURNS TIMESTAMPTZ
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_payer UUID := COALESCE(p_row.payer_user_id, p_row.guide_id);
    v_res crm.external_admission_reservations%ROWTYPE;
    v_slice JSONB;
    v_lot_id UUID;
    v_amt INTEGER;
    v_new_exp TIMESTAMPTZ;
    v_max_exp TIMESTAMPTZ;
    v_balance INTEGER;
    v_role TEXT := current_setting('app.current_user_role', true);
    v_actor TEXT := current_setting('app.current_user_id', true);
BEGIN
    SELECT * INTO v_res
      FROM crm.external_admission_reservations
     WHERE submission_id = p_row.id AND state IN ('held', 'captured')
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'credit reservation missing' USING ERRCODE = 'P0001';
    END IF;
    UPDATE crm.external_admission_reservations
       SET state = 'released', settled_at = now()
     WHERE id = v_res.id;

    PERFORM set_config('app.current_user_role', 'guide', true);
    PERFORM set_config('app.current_user_id', v_payer::text, true);

    FOR v_slice IN SELECT value FROM jsonb_array_elements(v_res.slices)
    LOOP
        v_lot_id := (v_slice->>'lot_id')::uuid;
        v_amt := (v_slice->>'amount')::integer;
        UPDATE crm.credit_lots
           SET remaining = remaining + v_amt,
               expires_at = CASE
                   WHEN expires_at IS NULL THEN NULL
                   ELSE GREATEST(expires_at, now() + interval '30 days')
               END,
               updated_at = now()
         WHERE id = v_lot_id
        RETURNING expires_at INTO v_new_exp;
        IF v_new_exp IS NOT NULL AND (v_max_exp IS NULL OR v_new_exp > v_max_exp) THEN
            v_max_exp := v_new_exp;
        END IF;
    END LOOP;

    INSERT INTO crm.wallets(user_id, balance) VALUES (v_payer, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = v_payer FOR UPDATE;
    UPDATE crm.wallets
       SET balance = v_balance + v_res.amount, updated_at = now()
     WHERE user_id = v_payer;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (v_payer, 'admission_release', v_res.amount, v_balance + v_res.amount,
            'external_admission', p_row.id,
            p_note || CASE WHEN v_max_exp IS NULL THEN ''
                           ELSE '; revised expiry ' || to_char(v_max_exp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') END);

    PERFORM set_config('app.current_user_role', COALESCE(v_role, ''), true);
    PERFORM set_config('app.current_user_id', COALESCE(v_actor, ''), true);
    RETURN v_max_exp;
END $$;

-- Submit v2: guide or college partner, 500 credits from the payer's wallet,
-- mandatory declaration v1 (G09 accepted), proof optional at submit (creates
-- needs_proof with a 7-day deadline).
CREATE OR REPLACE FUNCTION crm.fn_submit_external_admission_v2(
    p_actor UUID,
    p_payer_role TEXT,
    p_student_mobile TEXT,
    p_college TEXT,
    p_course TEXT,
    p_proof_object_key TEXT,
    p_proof_mime TEXT,
    p_proof_size INTEGER,
    p_declaration_version TEXT,
    p_idempotency_key TEXT,
    p_college_id UUID DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    c_amount CONSTANT INTEGER := 500;
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role TEXT := current_setting('app.current_user_role', true);
    v_payer_role TEXT := btrim(COALESCE(p_payer_role, ''));
    v_mobile TEXT := btrim(COALESCE(p_student_mobile, ''));
    v_college TEXT := btrim(COALESCE(p_college, ''));
    v_course TEXT := btrim(COALESCE(p_course, ''));
    v_key TEXT := btrim(COALESCE(p_proof_object_key, ''));
    v_mime TEXT := btrim(COALESCE(p_proof_mime, ''));
    v_decl TEXT := btrim(COALESCE(p_declaration_version, ''));
    v_idem TEXT := btrim(COALESCE(p_idempotency_key, ''));
    v_user_college UUID;
    v_student UUID;
    v_balance INTEGER;
    v_lots INTEGER;
    v_left INTEGER;
    v_take INTEGER;
    v_slices JSONB := '[]'::jsonb;
    v_id UUID;
    v_status TEXT;
    v_existing UUID;
    r RECORD;
BEGIN
    IF v_payer_role NOT IN ('guide', 'college')
       OR v_role IS DISTINCT FROM v_payer_role
       OR v_actor IS NULL OR v_actor IS DISTINCT FROM p_actor THEN
        RAISE EXCEPTION 'payer role/identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF v_mobile !~ '^[6-9][0-9]{9}$' THEN
        RAISE EXCEPTION 'student_mobile must be a 10-digit Indian mobile' USING ERRCODE = '22023';
    END IF;
    IF v_college = '' OR char_length(v_college) > 200
       OR v_course = '' OR char_length(v_course) > 200 THEN
        RAISE EXCEPTION 'college and course are required' USING ERRCODE = '22023';
    END IF;
    IF v_decl <> 'v1' THEN
        RAISE EXCEPTION 'declaration_version must be v1' USING ERRCODE = '22023';
    END IF;
    IF NOT system.fn_has_legal_acceptance(p_actor, 'G09', 'v1') THEN
        RAISE EXCEPTION 'terms_not_accepted: G09 v1' USING ERRCODE = 'P0001';
    END IF;
    IF v_idem !~ '^[A-Za-z0-9._:-]{8,128}$' THEN
        RAISE EXCEPTION 'idempotency_key is required' USING ERRCODE = '22023';
    END IF;
    IF v_payer_role = 'guide'
       AND EXISTS (SELECT 1 FROM platform.users WHERE id = p_actor
                    AND (suspended OR deleted_at IS NOT NULL)) THEN
        RAISE EXCEPTION 'a suspended guide cannot submit external admissions' USING ERRCODE = '42501';
    END IF;

    IF v_payer_role = 'college' THEN
        SELECT college_id INTO v_user_college
          FROM platform.users
         WHERE id = p_actor AND role = 'college' AND deleted_at IS NULL AND NOT suspended;
        IF v_user_college IS NULL OR p_college_id IS NULL
           OR (p_college_id IS NOT NULL AND v_user_college IS NOT NULL AND p_college_id <> v_user_college) THEN
            RAISE EXCEPTION 'college partner account and college_id required' USING ERRCODE = '42501';
        END IF;
    ELSIF p_college_id IS NOT NULL THEN
        RAISE EXCEPTION 'college_id is only allowed for college partners' USING ERRCODE = '22023';
    END IF;

    IF v_key <> '' THEN
        IF char_length(v_key) > 300 OR v_key NOT LIKE 'external-admissions/%' THEN
            RAISE EXCEPTION 'proof_object_key must be under external-admissions/' USING ERRCODE = '22023';
        END IF;
        IF v_mime NOT IN ('application/pdf', 'image/jpeg', 'image/png') THEN
            RAISE EXCEPTION 'proof must be PDF, JPG or PNG' USING ERRCODE = '22023';
        END IF;
        IF p_proof_size IS NULL OR p_proof_size <= 0 OR p_proof_size > 5242880 THEN
            RAISE EXCEPTION 'proof must be at most 5 MB' USING ERRCODE = '22023';
        END IF;
    ELSE
        v_mime := '';
    END IF;

    SELECT id INTO v_existing
      FROM crm.guide_external_admissions
     WHERE payer_user_id = p_actor AND idempotency_key = v_idem;
    IF FOUND THEN
        RETURN v_existing;
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('external_submit'), hashtext(p_actor::text));

    SELECT id INTO v_student
      FROM platform.users
     WHERE role = 'student' AND mobile = v_mobile
       AND deleted_at IS NULL AND NOT suspended
     ORDER BY created_at, id
     LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'student account required for the linked mobile' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES (p_actor, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_actor FOR UPDATE;
    SELECT COALESCE(SUM(remaining), 0) INTO v_lots
      FROM crm.credit_lots
     WHERE user_id = p_actor
       AND remaining > 0
       AND (expires_at IS NULL OR expires_at > now());
    IF v_lots < c_amount OR v_balance IS NULL OR v_balance < c_amount THEN
        RAISE EXCEPTION 'insufficient purchased AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;

    PERFORM set_config('app.external_admission_fn', 'on', true);
    v_status := CASE WHEN v_key = '' THEN 'needs_proof' ELSE 'pending' END;

    INSERT INTO crm.guide_external_admissions
        (guide_id, payer_role, payer_user_id, college_id, student_mobile, college_name,
         course_label, evidence_url, idempotency_key, student_user_id, status,
         credit_state, credit_amount, credit_reserved_at,
         proof_object_key, proof_mime, proof_size_bytes, proof_uploaded_at,
         needs_proof_deadline, declaration_version, declaration_accepted_at)
    VALUES
        (p_actor, v_payer_role, p_actor, p_college_id, v_mobile, v_college,
         v_course, '', v_idem, v_student, v_status,
         'held', c_amount, now(),
         v_key, v_mime, p_proof_size,
         CASE WHEN v_key = '' THEN NULL ELSE now() END,
         CASE WHEN v_key = '' THEN now() + interval '7 days' ELSE NULL END,
         'v1', now())
    RETURNING id INTO v_id;

    v_left := c_amount;
    FOR r IN
        SELECT id, remaining, expires_at
          FROM crm.credit_lots
         WHERE user_id = p_actor
           AND remaining > 0
           AND (expires_at IS NULL OR expires_at > now())
         ORDER BY expires_at NULLS LAST, created_at, id
         FOR UPDATE
    LOOP
        EXIT WHEN v_left <= 0;
        v_take := LEAST(r.remaining, v_left);
        UPDATE crm.credit_lots SET remaining = remaining - v_take WHERE id = r.id;
        v_slices := v_slices || jsonb_build_array(jsonb_build_object(
            'lot_id', r.id, 'amount', v_take, 'expires_at', r.expires_at));
        v_left := v_left - v_take;
    END LOOP;
    IF v_left <> 0 THEN
        RAISE EXCEPTION 'insufficient purchased AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO crm.external_admission_reservations
        (submission_id, guide_id, amount, state, slices)
    VALUES (v_id, p_actor, c_amount, 'held', v_slices);

    UPDATE crm.wallets
       SET balance = v_balance - c_amount, updated_at = now()
     WHERE user_id = p_actor;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (p_actor, 'admission_reserve', -c_amount, v_balance - c_amount,
            'external_admission', v_id, 'External admission verification hold (500 credits)');

    PERFORM crm.fn_external_event(v_id, 'submitted', p_actor, NULL, v_payer_role || ':' || v_status);

    INSERT INTO engagement.notifications(user_email, text, event_code)
    SELECT u.email,
           'An external admission claim for ' || v_college || ' needs your confirmation.',
           'external_claim.submitted'
      FROM platform.users u WHERE u.id = v_student;
    INSERT INTO engagement.notifications(user_email, text, event_code)
    SELECT u.email,
           'New external admission claim (' || v_status || ') awaiting review.',
           'external_claim.submitted'
      FROM platform.users u
     WHERE u.role = 'support' AND u.deleted_at IS NULL AND NOT u.suspended;

    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN v_id;
END $$;

-- Attach proof after a needs_proof submission (or replace proof on pending).
CREATE OR REPLACE FUNCTION crm.fn_attach_external_admission_proof(
    p_id UUID,
    p_actor UUID,
    p_key TEXT,
    p_mime TEXT,
    p_size INTEGER
) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role TEXT := current_setting('app.current_user_role', true);
    v_row crm.guide_external_admissions%ROWTYPE;
    v_key TEXT := btrim(COALESCE(p_key, ''));
    v_mime TEXT := btrim(COALESCE(p_mime, ''));
BEGIN
    IF v_role NOT IN ('guide', 'college')
       OR v_actor IS NULL OR v_actor IS DISTINCT FROM p_actor THEN
        RAISE EXCEPTION 'payer role/identity mismatch' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_row FROM crm.guide_external_admissions WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'admission not found' USING ERRCODE = 'P0002';
    END IF;
    IF COALESCE(v_row.payer_user_id, v_row.guide_id) <> p_actor THEN
        RAISE EXCEPTION 'not your admission claim' USING ERRCODE = '42501';
    END IF;
    IF v_row.status NOT IN ('pending', 'needs_proof') THEN
        RAISE EXCEPTION 'proof cannot be changed in this state' USING ERRCODE = '23505';
    END IF;
    IF v_key = '' OR char_length(v_key) > 300 OR v_key NOT LIKE ('external-admissions/' || p_id::text || '/%') THEN
        RAISE EXCEPTION 'proof_object_key must be under external-admissions/{claim_id}/' USING ERRCODE = '22023';
    END IF;
    IF v_mime NOT IN ('application/pdf', 'image/jpeg', 'image/png') THEN
        RAISE EXCEPTION 'proof must be PDF, JPG or PNG' USING ERRCODE = '22023';
    END IF;
    IF p_size IS NULL OR p_size <= 0 OR p_size > 5242880 THEN
        RAISE EXCEPTION 'proof must be at most 5 MB' USING ERRCODE = '22023';
    END IF;

    PERFORM set_config('app.external_admission_fn', 'on', true);
    UPDATE crm.guide_external_admissions
       SET proof_object_key = v_key,
           proof_mime = v_mime,
           proof_size_bytes = p_size,
           proof_uploaded_at = now(),
           proof_verified_by = NULL,
           proof_verified_at = NULL,
           needs_proof_deadline = NULL,
           status = 'pending'
     WHERE id = p_id;
    PERFORM crm.fn_external_event(p_id, 'proof_uploaded', p_actor, NULL, v_mime);
    INSERT INTO engagement.notifications(user_email, text, event_code)
    SELECT u.email, 'External admission proof uploaded and awaiting verification.', 'external_claim.proof_uploaded'
      FROM platform.users u
     WHERE u.role = 'support' AND u.deleted_at IS NULL AND NOT u.suspended;
    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN 'pending';
END $$;

-- Support verifies proof first -> support_verified (admin then decides).
CREATE OR REPLACE FUNCTION crm.fn_support_verify_external_admission(
    p_id UUID,
    p_verifier_email TEXT
) RETURNS TABLE(
    guide_id UUID,
    student_user_id UUID,
    guide_email TEXT,
    student_email TEXT,
    college_name TEXT,
    course_label TEXT,
    status TEXT,
    student_mobile TEXT
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_role TEXT := current_setting('app.current_user_role', true);
    v_email public.CITEXT := NULLIF(btrim(COALESCE(p_verifier_email, '')), '')::public.CITEXT;
    v_row crm.guide_external_admissions%ROWTYPE;
BEGIN
    IF v_role IS NULL OR v_role NOT IN ('support', 'admin') THEN
        RAISE EXCEPTION 'support role required to verify proof' USING ERRCODE = '42501';
    END IF;
    IF v_email IS NULL THEN
        RAISE EXCEPTION 'verifier email required' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_row FROM crm.guide_external_admissions WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'admission not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.status NOT IN ('pending', 'needs_proof') THEN
        RAISE EXCEPTION 'external admission is not awaiting proof verification' USING ERRCODE = '23505';
    END IF;
    IF COALESCE(v_row.proof_object_key, '') = '' OR COALESCE(v_row.declaration_version, '') <> 'v1' THEN
        RAISE EXCEPTION 'proof and declaration v1 are required before verification' USING ERRCODE = 'P0001';
    END IF;

    PERFORM set_config('app.external_admission_fn', 'on', true);
    UPDATE crm.guide_external_admissions
       SET status = 'support_verified',
           proof_verified_by = v_email,
           proof_verified_at = now(),
           support_verified_by = v_email,
           support_verified_at = now(),
           needs_proof_deadline = NULL
     WHERE id = p_id;
    PERFORM crm.fn_external_event(p_id, 'support_verified', NULL, v_email, 'proof verified');
    INSERT INTO engagement.notifications(user_email, text, event_code)
    SELECT u.email, 'External admission ' || v_row.student_mobile || ' proof verified — awaiting Super Admin decision.',
           'external_claim.support_verified'
      FROM platform.users u
     WHERE u.role = 'admin' AND u.deleted_at IS NULL AND NOT u.suspended;
    PERFORM set_config('app.external_admission_fn', '', true);

    RETURN QUERY
        SELECT a.guide_id, a.student_user_id,
               gu.email::text, COALESCE(st.email::text, ''),
               a.college_name, a.course_label, a.status, a.student_mobile
          FROM crm.guide_external_admissions a
          JOIN platform.users gu ON gu.id = a.guide_id
          LEFT JOIN platform.users st ON st.id = a.student_user_id
         WHERE a.id = p_id;
END $$;

-- Two-step review: admin approves only from support_verified with verified
-- proof + declaration + student link consent; support/admin may reject at any
-- pre-decision state. Rejection restores 500 credits with the 30-day floor.
CREATE OR REPLACE FUNCTION crm.fn_review_external_admission(
    p_id UUID,
    p_approve BOOLEAN,
    p_reason TEXT,
    p_reviewer_email TEXT
) RETURNS TABLE(
    guide_id UUID,
    student_user_id UUID,
    guide_email TEXT,
    student_email TEXT,
    college_name TEXT,
    course_label TEXT,
    status TEXT,
    student_mobile TEXT
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_role TEXT := current_setting('app.current_user_role', true);
    v_actor TEXT := current_setting('app.current_user_id', true);
    v_email public.CITEXT := NULLIF(btrim(COALESCE(p_reviewer_email, '')), '')::public.CITEXT;
    v_reason TEXT := LEFT(btrim(COALESCE(p_reason, '')), 500);
    v_row crm.guide_external_admissions%ROWTYPE;
    v_payer UUID;
    v_new_status TEXT;
    v_exp TIMESTAMPTZ;
    v_role_saved TEXT := v_role;
    v_actor_saved TEXT := v_actor;
BEGIN
    IF v_role IS NULL OR v_role NOT IN ('admin', 'support') THEN
        RAISE EXCEPTION 'reviewer role required' USING ERRCODE = '42501';
    END IF;
    IF v_email IS NULL THEN
        RAISE EXCEPTION 'reviewer email required' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row FROM crm.guide_external_admissions WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'admission not found' USING ERRCODE = 'P0002';
    END IF;
    v_payer := COALESCE(v_row.payer_user_id, v_row.guide_id);

    PERFORM set_config('app.external_admission_fn', 'on', true);

    IF p_approve THEN
        IF v_role <> 'admin' THEN
            RAISE EXCEPTION 'super admin decision required to approve' USING ERRCODE = '42501';
        END IF;
        IF v_row.status <> 'support_verified' THEN
            RAISE EXCEPTION 'external admission must be support_verified before approval' USING ERRCODE = '23505';
        END IF;
        IF v_row.proof_verified_at IS NULL OR COALESCE(v_row.proof_object_key, '') = ''
           OR COALESCE(v_row.declaration_version, '') <> 'v1' THEN
            RAISE EXCEPTION 'verified proof and declaration v1 are required for approval' USING ERRCODE = 'P0001';
        END IF;
        IF v_row.link_confirmed_at IS NULL OR v_row.student_user_id IS NULL THEN
            RAISE EXCEPTION 'student link confirmation is required before approval' USING ERRCODE = 'P0001';
        END IF;

        UPDATE crm.guide_external_admissions
           SET status = 'verified',
               reviewed_by = v_email,
               reviewed_at = now(),
               decision_at = now(),
               proof_purge_after = now() + interval '3 years',
               review_reason = '',
               credit_state = 'captured',
               credit_settled_at = now()
         WHERE id = p_id;
        UPDATE crm.external_admission_reservations
           SET state = 'captured', settled_at = now()
         WHERE submission_id = p_id AND state = 'held';
        IF NOT FOUND THEN
            RAISE EXCEPTION 'credit reservation missing' USING ERRCODE = 'P0001';
        END IF;

        PERFORM set_config('app.current_user_role', 'guide', true);
        PERFORM set_config('app.current_user_id', v_payer::text, true);
        INSERT INTO crm.external_admission_memberships (submission_id, student_user_id, guide_id)
        VALUES (p_id, v_row.student_user_id, v_payer)
        ON CONFLICT (submission_id) DO NOTHING;
        PERFORM set_config('app.current_user_role', v_role_saved, true);
        PERFORM set_config('app.current_user_id', v_actor_saved, true);

        v_new_status := 'verified';
        PERFORM crm.fn_external_event(p_id, 'approved', NULL, v_email, '');
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Your external admission for ' || v_row.college_name || ' was approved.',
               'external_claim.approved'
          FROM platform.users u WHERE u.id = v_row.student_user_id;
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'External admission for ' || v_row.student_mobile || ' was approved.',
               'external_claim.approved'
          FROM platform.users u WHERE u.id = v_payer;
    ELSE
        IF v_row.status NOT IN ('pending', 'needs_proof', 'support_verified') THEN
            RAISE EXCEPTION 'external admission already reviewed' USING ERRCODE = '23505';
        END IF;
        UPDATE crm.guide_external_admissions
           SET status = 'rejected',
               reviewed_by = v_email,
               reviewed_at = now(),
               decision_at = now(),
               proof_purge_after = now() + interval '3 years',
               review_reason = v_reason,
               credit_state = 'released',
               credit_settled_at = now()
         WHERE id = p_id;
        v_exp := crm.fn_external_release_locked(v_row, 'External admission rejected — 500 credits refunded');
        UPDATE crm.guide_external_admissions SET refund_expiry_at = v_exp WHERE id = p_id;
        v_new_status := 'rejected';
        PERFORM crm.fn_external_event(p_id, 'rejected', NULL, v_email, v_reason);
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Your external admission for ' || v_row.college_name || ' was rejected.',
               'external_claim.rejected'
          FROM platform.users u WHERE u.id = v_row.student_user_id;
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'External admission for ' || v_row.student_mobile || ' was rejected — 500 credits refunded.',
               'external_claim.rejected'
          FROM platform.users u WHERE u.id = v_payer;
    END IF;

    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN QUERY
        SELECT a.guide_id, a.student_user_id,
               gu.email::text, COALESCE(st.email::text, ''),
               a.college_name, a.course_label, a.status, a.student_mobile
          FROM crm.guide_external_admissions a
          JOIN platform.users gu ON gu.id = a.guide_id
          LEFT JOIN platform.users st ON st.id = a.student_user_id
         WHERE a.id = p_id;
END $$;

-- Student confirms the pre-link authorization.
CREATE OR REPLACE FUNCTION crm.fn_student_confirm_link(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role TEXT := current_setting('app.current_user_role', true);
    v_row crm.guide_external_admissions%ROWTYPE;
BEGIN
    IF v_role IS DISTINCT FROM 'student' OR v_actor IS NULL THEN
        RAISE EXCEPTION 'student role required' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_row FROM crm.guide_external_admissions WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'admission not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.student_user_id IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'not your admission claim' USING ERRCODE = '42501';
    END IF;
    IF v_row.status NOT IN ('pending', 'needs_proof', 'support_verified') THEN
        RAISE EXCEPTION 'external admission cannot be accepted in this state' USING ERRCODE = '23505';
    END IF;
    IF v_row.link_confirmed_at IS NOT NULL THEN
        RAISE EXCEPTION 'link already confirmed' USING ERRCODE = '23505';
    END IF;

    PERFORM set_config('app.external_admission_fn', 'on', true);
    UPDATE crm.guide_external_admissions
       SET authorized_at = now(), link_confirmed_at = now(), consent_version = 'v1'
     WHERE id = p_id;
    PERFORM crm.fn_external_event(p_id, 'link_confirmed', v_actor, NULL, 'consent v1');
    INSERT INTO engagement.notifications(user_email, text, event_code)
    SELECT u.email, 'Student confirmed the admission link for ' || v_row.college_name || '.',
           'external_claim.link_confirmed'
      FROM platform.users u
     WHERE u.id = v_row.guide_id AND COALESCE(v_row.payer_user_id, v_row.guide_id) = u.id;
    PERFORM set_config('app.external_admission_fn', '', true);
END $$;

-- Student disputes a wrong link (pre- or post-approval).
CREATE OR REPLACE FUNCTION crm.fn_student_dispute_link(p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role TEXT := current_setting('app.current_user_role', true);
    v_row crm.guide_external_admissions%ROWTYPE;
    v_reason TEXT := LEFT(btrim(COALESCE(p_reason, '')), 500);
BEGIN
    IF v_role IS DISTINCT FROM 'student' OR v_actor IS NULL THEN
        RAISE EXCEPTION 'student role required' USING ERRCODE = '42501';
    END IF;
    IF char_length(v_reason) < 5 THEN
        RAISE EXCEPTION 'dispute reason is required' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_row FROM crm.guide_external_admissions WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'admission not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.student_user_id IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'not your admission claim' USING ERRCODE = '42501';
    END IF;
    IF v_row.dispute_status <> 'none' THEN
        RAISE EXCEPTION 'dispute already recorded' USING ERRCODE = '23505';
    END IF;
    IF v_row.status NOT IN ('pending', 'needs_proof', 'support_verified', 'verified') THEN
        RAISE EXCEPTION 'external admission cannot be disputed in this state' USING ERRCODE = '23505';
    END IF;

    PERFORM set_config('app.external_admission_fn', 'on', true);
    UPDATE crm.guide_external_admissions
       SET status_before_dispute = v_row.status,
           status = 'disputed',
           dispute_status = 'open',
           dispute_reason = v_reason,
           disputed_at = now()
     WHERE id = p_id;
    PERFORM crm.fn_external_event(p_id, 'dispute_opened', v_actor, NULL, v_reason);
    INSERT INTO engagement.notifications(user_email, text, event_code)
    SELECT u.email, 'Wrong link dispute opened for ' || v_row.student_mobile || '.',
           'external_claim.disputed'
      FROM platform.users u
     WHERE (u.role IN ('support', 'admin') OR u.id = COALESCE(v_row.payer_user_id, v_row.guide_id))
       AND u.deleted_at IS NULL AND NOT u.suspended;
    PERFORM set_config('app.external_admission_fn', '', true);
END $$;

-- Admin resolves an upheld/dismissed dispute. Upholding revokes only this
-- submission's membership and refunds 500 credits to the original payer.
CREATE OR REPLACE FUNCTION crm.fn_resolve_external_dispute(
    p_id UUID,
    p_upheld BOOLEAN,
    p_note TEXT,
    p_actor_email TEXT
) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_role TEXT := current_setting('app.current_user_role', true);
    v_email public.CITEXT := NULLIF(btrim(COALESCE(p_actor_email, '')), '')::public.CITEXT;
    v_row crm.guide_external_admissions%ROWTYPE;
    v_payer UUID;
    v_new_status TEXT;
    v_exp TIMESTAMPTZ;
    v_restore TEXT;
BEGIN
    IF v_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'admin role required to resolve a dispute' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_row FROM crm.guide_external_admissions WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'admission not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.dispute_status <> 'open' THEN
        RAISE EXCEPTION 'no open dispute for this admission' USING ERRCODE = '23505';
    END IF;
    v_payer := COALESCE(v_row.payer_user_id, v_row.guide_id);

    PERFORM set_config('app.external_admission_fn', 'on', true);
    IF p_upheld THEN
        UPDATE crm.external_admission_memberships
           SET status = 'revoked', revoked_at = now()
         WHERE submission_id = p_id AND status = 'active';
        IF v_row.credit_state IN ('held', 'captured') THEN
            v_exp := crm.fn_external_release_locked(v_row, 'Wrong link dispute upheld — 500 credits restored');
        END IF;
        UPDATE crm.guide_external_admissions
           SET status = 'rejected',
               status_before_dispute = NULL,
               dispute_status = 'upheld',
               dispute_resolved_at = now(),
               dispute_resolution = LEFT(COALESCE(p_note, ''), 500),
               decision_at = COALESCE(decision_at, now()),
               proof_purge_after = COALESCE(proof_purge_after, now() + interval '3 years'),
               credit_state = 'released',
               credit_settled_at = now(),
               refund_expiry_at = COALESCE(v_exp, refund_expiry_at)
         WHERE id = p_id;
        v_new_status := 'rejected';
        PERFORM crm.fn_external_event(p_id, 'dispute_upheld', NULL, v_email, COALESCE(p_note, ''));
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Wrong link dispute upheld — membership revoked and 500 credits restored.',
               'external_claim.dispute_upheld'
          FROM platform.users u
         WHERE (u.id = v_payer OR u.id = v_row.student_user_id)
           AND u.deleted_at IS NULL AND NOT u.suspended;
    ELSE
        v_restore := CASE
            WHEN EXISTS (SELECT 1 FROM crm.external_admission_memberships m
                          WHERE m.submission_id = p_id AND m.status = 'active') THEN 'verified'
            WHEN v_row.status_before_dispute IN ('pending', 'needs_proof', 'support_verified') THEN v_row.status_before_dispute
            ELSE 'verified'
        END;
        UPDATE crm.guide_external_admissions
           SET status = v_restore,
               status_before_dispute = NULL,
               dispute_status = 'dismissed',
               dispute_resolved_at = now(),
               dispute_resolution = LEFT(COALESCE(p_note, ''), 500)
         WHERE id = p_id;
        v_new_status := v_restore;
        PERFORM crm.fn_external_event(p_id, 'dispute_dismissed', NULL, v_email, COALESCE(p_note, ''));
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Wrong link dispute was dismissed.',
               'external_claim.dispute_dismissed'
          FROM platform.users u
         WHERE (u.id = v_payer OR u.id = v_row.student_user_id)
           AND u.deleted_at IS NULL AND NOT u.suspended;
    END IF;
    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN v_new_status;
END $$;

-- Scheduled sweep: Day 3 / Day 6 reminders and Day 7 auto-reject + refund for
-- both pre-link consent and needs_proof deadlines. Deterministic and safe to
-- run repeatedly.
CREATE OR REPLACE FUNCTION crm.fn_sweep_external_admissions()
RETURNS TABLE(consent_reminders INTEGER, proof_reminders INTEGER, auto_rejected INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_row crm.guide_external_admissions%ROWTYPE;
    v_payer UUID;
    v_rc INTEGER := 0;
    v_rp INTEGER := 0;
    v_rj INTEGER := 0;
    v_start TIMESTAMPTZ;
    v_role_saved TEXT := current_setting('app.current_user_role', true);
    v_actor_saved TEXT := current_setting('app.current_user_id', true);
BEGIN
    PERFORM set_config('app.external_admission_fn', 'on', true);
    PERFORM set_config('app.current_user_role', 'admin', true);
    PERFORM set_config('app.current_user_id', '', true);

    -- Consent reminders (Day 3, Day 6 from submission).
    FOR v_row IN
        SELECT * FROM crm.guide_external_admissions
         WHERE status IN ('pending', 'support_verified')
           AND link_confirmed_at IS NULL
           AND created_at <= now() - interval '3 days'
           AND reminder_3_sent_at IS NULL
         FOR UPDATE
    LOOP
        UPDATE crm.guide_external_admissions SET reminder_3_sent_at = now() WHERE id = v_row.id;
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Reminder: confirm or dispute your admission link for ' || v_row.college_name || '.',
               'external_claim.consent_reminder'
          FROM platform.users u WHERE u.id = v_row.student_user_id;
        v_rc := v_rc + 1;
    END LOOP;
    FOR v_row IN
        SELECT * FROM crm.guide_external_admissions
         WHERE status IN ('pending', 'support_verified')
           AND link_confirmed_at IS NULL
           AND created_at <= now() - interval '6 days'
           AND reminder_6_sent_at IS NULL
         FOR UPDATE
    LOOP
        UPDATE crm.guide_external_admissions SET reminder_6_sent_at = now() WHERE id = v_row.id;
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Final reminder: confirm or dispute your admission link for ' || v_row.college_name || ' — expires in 24 hours.',
               'external_claim.consent_reminder'
          FROM platform.users u WHERE u.id = v_row.student_user_id;
        v_rc := v_rc + 1;
    END LOOP;

    -- needs_proof reminders (Day 3, Day 6 from the 7-day deadline start).
    FOR v_row IN
        SELECT * FROM crm.guide_external_admissions
         WHERE status = 'needs_proof'
           AND needs_proof_deadline IS NOT NULL
           AND needs_proof_deadline - interval '7 days' <= now() - interval '3 days'
           AND reminder_3_sent_at IS NULL
         FOR UPDATE
    LOOP
        UPDATE crm.guide_external_admissions SET reminder_3_sent_at = now() WHERE id = v_row.id;
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Reminder: upload admission proof for ' || v_row.student_mobile || ' within 4 days.',
               'external_claim.needs_proof_reminder'
          FROM platform.users u WHERE u.id = COALESCE(v_row.payer_user_id, v_row.guide_id);
        v_rp := v_rp + 1;
    END LOOP;
    FOR v_row IN
        SELECT * FROM crm.guide_external_admissions
         WHERE status = 'needs_proof'
           AND needs_proof_deadline IS NOT NULL
           AND needs_proof_deadline - interval '7 days' <= now() - interval '6 days'
           AND reminder_6_sent_at IS NULL
         FOR UPDATE
    LOOP
        UPDATE crm.guide_external_admissions SET reminder_6_sent_at = now() WHERE id = v_row.id;
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'Final reminder: upload admission proof for ' || v_row.student_mobile || ' within 24 hours.',
               'external_claim.needs_proof_reminder'
          FROM platform.users u WHERE u.id = COALESCE(v_row.payer_user_id, v_row.guide_id);
        v_rp := v_rp + 1;
    END LOOP;

    -- Auto-reject: consent timeout (7 days from submission).
    FOR v_row IN
        SELECT * FROM crm.guide_external_admissions
         WHERE status IN ('pending', 'support_verified')
           AND link_confirmed_at IS NULL
           AND created_at <= now() - interval '7 days'
         FOR UPDATE
    LOOP
        v_payer := COALESCE(v_row.payer_user_id, v_row.guide_id);
        UPDATE crm.guide_external_admissions
           SET status = 'rejected',
               decision_at = now(),
               review_reason = 'Student link confirmation expired (7 days)',
               proof_purge_after = COALESCE(proof_purge_after, now() + interval '3 years'),
               credit_state = 'released',
               credit_settled_at = now()
         WHERE id = v_row.id;
        v_start := crm.fn_external_release_locked(v_row, 'External admission auto-rejected (consent timeout) — 500 credits refunded');
        UPDATE crm.guide_external_admissions SET refund_expiry_at = v_start WHERE id = v_row.id;
        PERFORM crm.fn_external_event(v_row.id, 'auto_rejected', NULL, NULL, 'consent_timeout');
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'External admission for ' || v_row.college_name || ' auto-rejected: student did not confirm the link. 500 credits refunded.',
               'external_claim.auto_rejected'
          FROM platform.users u WHERE u.id = v_payer
        UNION ALL
        SELECT u.email, 'Your admission link request for ' || v_row.college_name || ' expired.',
               'external_claim.auto_rejected'
          FROM platform.users u WHERE u.id = v_row.student_user_id;
        v_rj := v_rj + 1;
    END LOOP;

    -- Auto-reject: needs_proof deadline passed.
    FOR v_row IN
        SELECT * FROM crm.guide_external_admissions
         WHERE status = 'needs_proof'
           AND needs_proof_deadline IS NOT NULL
           AND needs_proof_deadline <= now()
         FOR UPDATE
    LOOP
        v_payer := COALESCE(v_row.payer_user_id, v_row.guide_id);
        UPDATE crm.guide_external_admissions
           SET status = 'rejected',
               decision_at = now(),
               review_reason = 'Admission proof not uploaded within 7 days',
               proof_purge_after = COALESCE(proof_purge_after, now() + interval '3 years'),
               credit_state = 'released',
               credit_settled_at = now()
         WHERE id = v_row.id;
        v_start := crm.fn_external_release_locked(v_row, 'External admission auto-rejected (missing proof) — 500 credits refunded');
        UPDATE crm.guide_external_admissions SET refund_expiry_at = v_start WHERE id = v_row.id;
        PERFORM crm.fn_external_event(v_row.id, 'auto_rejected', NULL, NULL, 'needs_proof_timeout');
        INSERT INTO engagement.notifications(user_email, text, event_code)
        SELECT u.email, 'External admission for ' || v_row.student_mobile || ' auto-rejected: proof not uploaded. 500 credits refunded.',
               'external_claim.auto_rejected'
          FROM platform.users u WHERE u.id = v_payer;
        v_rj := v_rj + 1;
    END LOOP;

    PERFORM set_config('app.external_admission_fn', '', true);
    PERFORM set_config('app.current_user_role', COALESCE(v_role_saved, ''), true);
    PERFORM set_config('app.current_user_id', COALESCE(v_actor_saved, ''), true);
    RETURN QUERY SELECT v_rc, v_rp, v_rj;
END $$;

-- ═══════════════════════════════════════════════════════════════════════
-- B. Legal acceptance register (G01–G13), immutable
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS system.legal_acceptances (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id      UUID        NOT NULL REFERENCES platform.users(id) ON DELETE RESTRICT,
    agreement_id  TEXT        NOT NULL CHECK (agreement_id ~ '^G(0[1-9]|1[0-3])$'),
    version       TEXT        NOT NULL CHECK (version ~ '^[a-z0-9][a-z0-9._-]{0,31}$'),
    text_hash     TEXT        NOT NULL CHECK (text_hash ~ '^[0-9a-f]{64}$'),
    accepted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    action        TEXT        NOT NULL CHECK (char_length(action) BETWEEN 1 AND 100),
    ref_id        TEXT        NOT NULL DEFAULT '',
    outcome       TEXT        NOT NULL DEFAULT 'recorded',
    UNIQUE (actor_id, agreement_id, version, text_hash)
);
CREATE INDEX IF NOT EXISTS idx_legal_acceptances_actor
    ON system.legal_acceptances (actor_id, accepted_at DESC);

CREATE OR REPLACE FUNCTION system.fn_guard_legal_acceptance() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'legal acceptances are immutable' USING ERRCODE = '42501';
END $$;
DROP TRIGGER IF EXISTS trg_legal_acceptance_immutable ON system.legal_acceptances;
CREATE TRIGGER trg_legal_acceptance_immutable
    BEFORE UPDATE OR DELETE ON system.legal_acceptances
    FOR EACH ROW EXECUTE FUNCTION system.fn_guard_legal_acceptance();

ALTER TABLE system.legal_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.legal_acceptances FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS legal_acceptances_select ON system.legal_acceptances;
CREATE POLICY legal_acceptances_select ON system.legal_acceptances
    FOR SELECT USING (
        actor_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );
DROP POLICY IF EXISTS legal_acceptances_insert ON system.legal_acceptances;
CREATE POLICY legal_acceptances_insert ON system.legal_acceptances
    FOR INSERT WITH CHECK (
        actor_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
GRANT USAGE ON SCHEMA system TO aarvethu_app;
GRANT SELECT, INSERT ON system.legal_acceptances TO aarvethu_app;

CREATE OR REPLACE FUNCTION system.fn_has_legal_acceptance(
    p_actor UUID, p_agreement TEXT, p_version TEXT
) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, pg_temp
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM system.legal_acceptances
         WHERE actor_id = p_actor
           AND agreement_id = p_agreement
           AND version = p_version
    );
END $$;

CREATE OR REPLACE FUNCTION system.fn_record_legal_acceptance(
    p_actor UUID,
    p_agreement TEXT,
    p_version TEXT,
    p_text_hash TEXT,
    p_action TEXT,
    p_ref_id TEXT
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = system, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_id UUID;
BEGIN
    IF v_actor IS NULL OR v_actor IS DISTINCT FROM p_actor THEN
        RAISE EXCEPTION 'actor identity mismatch' USING ERRCODE = '42501';
    END IF;
    INSERT INTO system.legal_acceptances(actor_id, agreement_id, version, text_hash, action, ref_id)
    VALUES (p_actor, p_agreement, p_version, p_text_hash,
            LEFT(COALESCE(p_action, 'accept'), 100), LEFT(COALESCE(p_ref_id, ''), 200))
    ON CONFLICT (actor_id, agreement_id, version, text_hash) DO NOTHING;
    SELECT id INTO v_id FROM system.legal_acceptances
     WHERE actor_id = p_actor AND agreement_id = p_agreement
       AND version = p_version AND text_hash = p_text_hash;
    RETURN v_id;
END $$;

-- ═══════════════════════════════════════════════════════════════════════
-- C. Academic grievances — separate from engagement.support_tickets
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS engagement.academic_grievances (
    id                     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    student_user_id        UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_id             UUID        REFERENCES catalog.colleges(id) ON DELETE SET NULL,
    subject                TEXT        NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 200),
    body                   TEXT        NOT NULL CHECK (char_length(body) BETWEEN 10 AND 4000),
    status                 TEXT        NOT NULL DEFAULT 'open'
                           CHECK (status IN ('open', 'under_review', 'escalated', 'resolved', 'closed')),
    attachment_object_key  TEXT        NOT NULL DEFAULT '',
    attachment_mime        TEXT        NOT NULL DEFAULT '',
    attachment_size_bytes  INTEGER,
    resolution_note        TEXT        NOT NULL DEFAULT '',
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at            TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_academic_grievances_student
    ON engagement.academic_grievances (student_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_academic_grievances_status
    ON engagement.academic_grievances (status, created_at DESC);

ALTER TABLE engagement.academic_grievances ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.academic_grievances FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS academic_grievances_student ON engagement.academic_grievances;
CREATE POLICY academic_grievances_student ON engagement.academic_grievances
    FOR SELECT USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
DROP POLICY IF EXISTS academic_grievances_student_insert ON engagement.academic_grievances;
CREATE POLICY academic_grievances_student_insert ON engagement.academic_grievances
    FOR INSERT WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'student'
    );
DROP POLICY IF EXISTS academic_grievances_staff ON engagement.academic_grievances;
CREATE POLICY academic_grievances_staff ON engagement.academic_grievances
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('support', 'admin'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('support', 'admin'));
GRANT SELECT, INSERT, UPDATE ON engagement.academic_grievances TO aarvethu_app;

-- ═══════════════════════════════════════════════════════════════════════
-- D. NILA AI — zero-ML Postgres KB + unanswered queue
-- ═══════════════════════════════════════════════════════════════════════
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS engagement.nila_kb (
    id           BIGSERIAL   PRIMARY KEY,
    question     TEXT        NOT NULL,
    answer       TEXT        NOT NULL,
    category     TEXT        NOT NULL DEFAULT '',
    language     TEXT        NOT NULL DEFAULT 'en',
    aliases      TEXT        NOT NULL DEFAULT '',
    source_row   INTEGER,
    search_text  TEXT        GENERATED ALWAYS AS (question || ' ' || aliases) STORED,
    search       TSVECTOR    GENERATED ALWAYS AS (
                     to_tsvector('simple', question || ' ' || answer || ' ' || aliases)
                 ) STORED,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_nila_kb_question ON engagement.nila_kb (lower(question));
CREATE INDEX IF NOT EXISTS idx_nila_kb_search ON engagement.nila_kb USING GIN (search);
CREATE INDEX IF NOT EXISTS idx_nila_kb_search_trgm ON engagement.nila_kb USING GIN (search_text gin_trgm_ops);

CREATE TABLE IF NOT EXISTS engagement.nila_unanswered_queries (
    id                 BIGSERIAL   PRIMARY KEY,
    student_user_id    UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    question           TEXT        NOT NULL,
    scrubbed_question  TEXT        NOT NULL,
    status             TEXT        NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'approved', 'rejected')),
    approved_kb_id     BIGINT      REFERENCES engagement.nila_kb(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_by        CITEXT,
    reviewed_at        TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_nila_unanswered_pending
    ON engagement.nila_unanswered_queries (lower(scrubbed_question))
    WHERE status = 'pending';

ALTER TABLE engagement.nila_kb ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nila_kb_read ON engagement.nila_kb;
CREATE POLICY nila_kb_read ON engagement.nila_kb FOR SELECT USING (true);
DROP POLICY IF EXISTS nila_kb_staff ON engagement.nila_kb;
CREATE POLICY nila_kb_staff ON engagement.nila_kb
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('support', 'admin'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('support', 'admin'));

ALTER TABLE engagement.nila_unanswered_queries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nila_unanswered_insert ON engagement.nila_unanswered_queries;
CREATE POLICY nila_unanswered_insert ON engagement.nila_unanswered_queries
    FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS nila_unanswered_own ON engagement.nila_unanswered_queries;
CREATE POLICY nila_unanswered_own ON engagement.nila_unanswered_queries
    FOR SELECT USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('support', 'admin')
    );
DROP POLICY IF EXISTS nila_unanswered_staff ON engagement.nila_unanswered_queries;
CREATE POLICY nila_unanswered_staff ON engagement.nila_unanswered_queries
    FOR UPDATE USING (current_setting('app.current_user_role', true) IN ('support', 'admin'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('support', 'admin'));
GRANT SELECT, INSERT, UPDATE ON engagement.nila_kb TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE engagement.nila_kb_id_seq TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON engagement.nila_unanswered_queries TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE engagement.nila_unanswered_queries_id_seq TO aarvethu_app;

-- ═══════════════════════════════════════════════════════════════════════
-- Ownership + execute grants (mirrors 129)
-- ═══════════════════════════════════════════════════════════════════════
ALTER TABLE crm.external_admission_events OWNER TO neondb_owner;
ALTER TABLE crm.external_admission_events ENABLE ROW LEVEL SECURITY;

ALTER FUNCTION crm.fn_guard_external_admission() OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_external_event(UUID, TEXT, UUID, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_external_release_locked(crm.guide_external_admissions, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_submit_external_admission_v2(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_attach_external_admission_proof(UUID, UUID, TEXT, TEXT, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_support_verify_external_admission(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_review_external_admission(UUID, BOOLEAN, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_student_confirm_link(UUID) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_student_dispute_link(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_resolve_external_dispute(UUID, BOOLEAN, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_sweep_external_admissions() OWNER TO neondb_owner;
ALTER FUNCTION system.fn_guard_legal_acceptance() OWNER TO neondb_owner;
ALTER FUNCTION system.fn_has_legal_acceptance(UUID, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION system.fn_record_legal_acceptance(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION crm.fn_submit_external_admission_v2(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_attach_external_admission_proof(UUID, UUID, TEXT, TEXT, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_support_verify_external_admission(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_review_external_admission(UUID, BOOLEAN, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_student_confirm_link(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_student_dispute_link(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_resolve_external_dispute(UUID, BOOLEAN, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_sweep_external_admissions() FROM PUBLIC;
REVOKE ALL ON FUNCTION system.fn_record_legal_acceptance(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_submit_external_admission_v2(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_attach_external_admission_proof(UUID, UUID, TEXT, TEXT, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_support_verify_external_admission(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_review_external_admission(UUID, BOOLEAN, TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_student_confirm_link(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_student_dispute_link(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_resolve_external_dispute(UUID, BOOLEAN, TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_sweep_external_admissions() TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_record_legal_acceptance(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_has_legal_acceptance(UUID, TEXT, TEXT) TO aarvethu_app;

-- Post-retention proof purge: clears the object key after proof_purge_after
-- (3 years from the final decision); the caller deletes the R2 object first.
CREATE OR REPLACE FUNCTION crm.fn_purge_external_proof(p_id UUID)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_key TEXT;
BEGIN
    SELECT proof_object_key INTO v_key
      FROM crm.guide_external_admissions
     WHERE id = p_id AND proof_purge_after IS NOT NULL AND proof_purge_after <= now()
       FOR UPDATE;
    IF NOT FOUND OR COALESCE(v_key, '') = '' THEN
        RETURN '';
    END IF;
    PERFORM set_config('app.external_admission_fn', 'on', true);
    UPDATE crm.guide_external_admissions
       SET proof_object_key = '', proof_mime = '', proof_size_bytes = NULL, proof_uploaded_at = NULL
     WHERE id = p_id;
    PERFORM crm.fn_external_event(p_id, 'proof_purged', NULL, NULL, 'retention elapsed');
    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN v_key;
END $$;
ALTER FUNCTION crm.fn_purge_external_proof(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_purge_external_proof(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_purge_external_proof(UUID) TO aarvethu_app;

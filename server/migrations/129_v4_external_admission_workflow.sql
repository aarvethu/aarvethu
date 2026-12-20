-- 129_v4_external_admission_workflow.sql
-- Approved external-admission workflow (decisions A-2, 2026-12-20):
--
--   submit (guide)  -> holds exactly 500 purchased credits (debit-on-reserve),
--                      status 'pending', credit_state 'held'
--   approve (admin/support) -> status 'verified' (= approved), reservation
--                      'captured' (no money row), membership flag 'active'
--   reject  (admin/support) -> status 'rejected' + optional reason, reservation
--                      'released' (+500 ledger row, original lot slices restored)
--
-- Every write goes through the two SECURITY DEFINER functions below; the
-- guard trigger refuses direct app-role writes (the transaction-local GUC
-- app.external_admission_fn is set only inside those functions).
--
-- Append-only: 107/124/125/126/127/128 are not edited. Idempotent.

-- ═══ 1. Submission workflow columns + indexes ═══
ALTER TABLE crm.guide_external_admissions
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS student_user_id UUID REFERENCES platform.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS credit_state TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS credit_amount INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS credit_reserved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS credit_settled_at TIMESTAMPTZ;

ALTER TABLE crm.guide_external_admissions DROP CONSTRAINT IF EXISTS guide_external_credit_state_check;
ALTER TABLE crm.guide_external_admissions ADD CONSTRAINT guide_external_credit_state_check
    CHECK (credit_state IN ('none', 'held', 'captured', 'released'));

-- D-6: idempotency key per guide, and one active (pending/verified) submission
-- per guide + student mobile + college + course. A rejected submission can be
-- resubmitted as a new row.
CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_external_idempotency
    ON crm.guide_external_admissions (guide_id, idempotency_key)
    WHERE idempotency_key <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_external_active
    ON crm.guide_external_admissions
       (guide_id, student_mobile, lower(college_name), lower(course_label))
    WHERE status IN ('pending', 'verified');

CREATE INDEX IF NOT EXISTS idx_guide_external_student
    ON crm.guide_external_admissions (student_user_id)
    WHERE student_user_id IS NOT NULL;

-- ═══ 2. Student read policy (own decided rows only) ═══
DROP POLICY IF EXISTS guide_external_student_read ON crm.guide_external_admissions;
CREATE POLICY guide_external_student_read ON crm.guide_external_admissions
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND student_user_id IS NOT NULL
        AND student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('verified', 'rejected')
    );

-- ═══ 3. Credit reservation + membership flag tables ═══
CREATE TABLE IF NOT EXISTS crm.external_admission_reservations (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id  UUID        NOT NULL UNIQUE REFERENCES crm.guide_external_admissions(id) ON DELETE CASCADE,
    guide_id       UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    amount         INTEGER     NOT NULL CHECK (amount > 0),
    state          TEXT        NOT NULL DEFAULT 'held' CHECK (state IN ('held', 'captured', 'released')),
    slices         JSONB       NOT NULL DEFAULT '[]'::jsonb,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    settled_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_external_reservations_guide
    ON crm.external_admission_reservations (guide_id, state);

CREATE TABLE IF NOT EXISTS crm.external_admission_memberships (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id    UUID        NOT NULL UNIQUE REFERENCES crm.guide_external_admissions(id) ON DELETE CASCADE,
    student_user_id  UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    guide_id         UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    status           TEXT        NOT NULL DEFAULT 'active' CHECK (status = 'active'),
    activated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_external_memberships_student
    ON crm.external_admission_memberships (student_user_id)
    WHERE student_user_id IS NOT NULL;

ALTER TABLE crm.external_admission_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.external_admission_reservations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_reservations_access ON crm.external_admission_reservations;
CREATE POLICY external_reservations_access ON crm.external_admission_reservations
    FOR ALL USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    ) WITH CHECK (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

ALTER TABLE crm.external_admission_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.external_admission_memberships FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_memberships_access ON crm.external_admission_memberships;
CREATE POLICY external_memberships_access ON crm.external_admission_memberships
    FOR ALL USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    ) WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

-- The app role reads these tables directly (guide wallet `reserved`, student
-- view); every write is through the SECURITY DEFINER functions below.
REVOKE ALL ON crm.external_admission_reservations FROM PUBLIC;
REVOKE ALL ON crm.external_admission_memberships FROM PUBLIC;
REVOKE ALL ON crm.external_admission_reservations FROM aarvethu_app;
REVOKE ALL ON crm.external_admission_memberships FROM aarvethu_app;
GRANT SELECT ON crm.external_admission_reservations TO aarvethu_app;
GRANT SELECT ON crm.external_admission_memberships TO aarvethu_app;
ALTER TABLE crm.external_admission_reservations OWNER TO neondb_owner;
ALTER TABLE crm.external_admission_memberships OWNER TO neondb_owner;

-- ═══ 4. Guard trigger: single write path ═══
-- The previous per-field checks (126/127) are superseded: no app-role role may
-- INSERT or UPDATE crm.guide_external_admissions directly; the two workflow
-- functions open the gate for their own transaction with the GUC below. A
-- maintenance/owner session without a role GUC is unaffected.
CREATE OR REPLACE FUNCTION crm.fn_guard_external_admission() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('app.external_admission_fn', true) IS DISTINCT FROM 'on'
       AND current_setting('app.current_user_role', true) IN ('guide', 'student', 'admin', 'support') THEN
        RAISE EXCEPTION 'external admissions are written through the workflow functions (SQLSTATE P0001)';
    END IF;
    RETURN NEW;
END $$;

-- ═══ 5. Submit (reserve 500 purchased credits) ═══
CREATE OR REPLACE FUNCTION crm.fn_submit_external_admission(
    p_guide UUID,
    p_student_mobile TEXT,
    p_college TEXT,
    p_course TEXT,
    p_evidence_url TEXT,
    p_idempotency_key TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    c_amount CONSTANT INTEGER := 500;
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_mobile TEXT := btrim(COALESCE(p_student_mobile, ''));
    v_college TEXT := btrim(COALESCE(p_college, ''));
    v_course TEXT := btrim(COALESCE(p_course, ''));
    v_evidence TEXT := btrim(COALESCE(p_evidence_url, ''));
    v_key TEXT := btrim(COALESCE(p_idempotency_key, ''));
    v_student UUID;
    v_balance INTEGER;
    v_lots INTEGER;
    v_left INTEGER;
    v_take INTEGER;
    v_slices JSONB := '[]'::jsonb;
    v_id UUID;
    r RECORD;
BEGIN
    IF current_setting('app.current_user_role', true) IS DISTINCT FROM 'guide'
       OR v_actor IS NULL OR v_actor IS DISTINCT FROM p_guide THEN
        RAISE EXCEPTION 'guide submission identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF v_mobile !~ '^[6-9][0-9]{9}$' THEN
        RAISE EXCEPTION 'student_mobile must be a 10-digit Indian mobile' USING ERRCODE = '22023';
    END IF;
    IF v_college = '' OR char_length(v_college) > 200
       OR v_course = '' OR char_length(v_course) > 200 THEN
        RAISE EXCEPTION 'college and course are required' USING ERRCODE = '22023';
    END IF;
    IF v_evidence <> ''
       AND (char_length(v_evidence) > 500 OR v_evidence !~ '^https?://[^[:space:]]+$') THEN
        RAISE EXCEPTION 'evidence_url must be an http(s) URL' USING ERRCODE = '22023';
    END IF;
    IF v_key !~ '^[A-Za-z0-9._:-]{8,128}$' THEN
        RAISE EXCEPTION 'idempotency_key is required' USING ERRCODE = '22023';
    END IF;

    -- Serialize submissions per guide so concurrent double-submits cannot both
    -- pass the balance check; the unique indexes are the final wall.
    PERFORM pg_advisory_xact_lock(
        hashtext('guide_external_submit'), hashtext(p_guide::text));

    SELECT id INTO v_student
      FROM platform.users
     WHERE role = 'student'
       AND mobile = v_mobile
       AND deleted_at IS NULL
       AND NOT suspended
     ORDER BY created_at, id
     LIMIT 1;

    INSERT INTO crm.wallets(user_id, balance) VALUES (p_guide, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_guide FOR UPDATE;

    -- D-4: exactly 500 credits, purchased (non-expired lot) credits only.
    SELECT COALESCE(SUM(remaining), 0) INTO v_lots
      FROM crm.credit_lots
     WHERE user_id = p_guide
       AND remaining > 0
       AND (expires_at IS NULL OR expires_at > now());
    IF v_lots < c_amount THEN
        RAISE EXCEPTION 'insufficient purchased AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;
    IF v_balance IS NULL OR v_balance < c_amount THEN
        RAISE EXCEPTION 'insufficient AARVETHU Credits' USING ERRCODE = 'P0001';
    END IF;

    PERFORM set_config('app.external_admission_fn', 'on', true);

    INSERT INTO crm.guide_external_admissions
        (guide_id, student_mobile, college_name, course_label, evidence_url,
         idempotency_key, student_user_id, credit_state, credit_amount, credit_reserved_at)
    VALUES
        (p_guide, v_mobile, v_college, v_course, v_evidence,
         v_key, v_student, 'held', c_amount, now())
    RETURNING id INTO v_id;

    v_left := c_amount;
    FOR r IN
        SELECT id, remaining, expires_at
          FROM crm.credit_lots
         WHERE user_id = p_guide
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
    VALUES (v_id, p_guide, c_amount, 'held', v_slices);

    UPDATE crm.wallets
       SET balance = v_balance - c_amount, updated_at = now()
     WHERE user_id = p_guide;
    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (p_guide, 'admission_reserve', -c_amount, v_balance - c_amount,
            'external_admission', v_id, 'External admission verification hold');

    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN v_id;
END $$;

-- ═══ 6. Review (capture on approve, release on reject) ═══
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
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE
    v_role TEXT := current_setting('app.current_user_role', true);
    v_actor TEXT := current_setting('app.current_user_id', true);
    v_email public.CITEXT := NULLIF(btrim(COALESCE(p_reviewer_email, '')), '')::public.CITEXT;
    v_reason TEXT := LEFT(btrim(COALESCE(p_reason, '')), 500);
    v_row crm.guide_external_admissions%ROWTYPE;
    v_res crm.external_admission_reservations%ROWTYPE;
    v_balance INTEGER;
    v_slice JSONB;
    v_lot UUID;
    v_amt INTEGER;
BEGIN
    IF v_role IS NULL OR v_role NOT IN ('admin', 'support') THEN
        RAISE EXCEPTION 'reviewer role required' USING ERRCODE = '42501';
    END IF;
    IF v_email IS NULL THEN
        RAISE EXCEPTION 'reviewer email required' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row
      FROM crm.guide_external_admissions
     WHERE id = p_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'admission not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.status <> 'pending' THEN
        RAISE EXCEPTION 'external admission already reviewed' USING ERRCODE = '23505';
    END IF;

    PERFORM set_config('app.external_admission_fn', 'on', true);

    IF p_approve THEN
        UPDATE crm.guide_external_admissions
           SET status = 'verified',
               reviewed_by = v_email,
               reviewed_at = now(),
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

        -- Credit/wallet/lot policies are owner-scoped; run the membership write
        -- under the guide's identity, then restore the reviewer identity.
        PERFORM set_config('app.current_user_role', 'guide', true);
        PERFORM set_config('app.current_user_id', v_row.guide_id::text, true);
        INSERT INTO crm.external_admission_memberships (submission_id, student_user_id, guide_id)
        VALUES (p_id, v_row.student_user_id, v_row.guide_id)
        ON CONFLICT (submission_id) DO NOTHING;
        PERFORM set_config('app.current_user_role', v_role, true);
        PERFORM set_config('app.current_user_id', v_actor, true);
    ELSE
        UPDATE crm.guide_external_admissions
           SET status = 'rejected',
               reviewed_by = v_email,
               reviewed_at = now(),
               review_reason = v_reason,
               credit_state = 'released',
               credit_settled_at = now()
         WHERE id = p_id;
        SELECT * INTO v_res
          FROM crm.external_admission_reservations
         WHERE submission_id = p_id AND state = 'held'
           FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'credit reservation missing' USING ERRCODE = 'P0001';
        END IF;
        UPDATE crm.external_admission_reservations
           SET state = 'released', settled_at = now()
         WHERE id = v_res.id;

        PERFORM set_config('app.current_user_role', 'guide', true);
        PERFORM set_config('app.current_user_id', v_row.guide_id::text, true);
        -- D-5: restore each original lot slice to its original lot (and its
        -- original expiry — no new lot).
        FOR v_slice IN SELECT value FROM jsonb_array_elements(v_res.slices) LOOP
            v_lot := (v_slice->>'lot_id')::uuid;
            v_amt := (v_slice->>'amount')::int;
            UPDATE crm.credit_lots
               SET remaining = LEAST(credits, remaining + v_amt)
             WHERE id = v_lot;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'credit lot missing during release' USING ERRCODE = 'P0001';
            END IF;
        END LOOP;
        INSERT INTO crm.wallets(user_id, balance) VALUES (v_row.guide_id, 0)
        ON CONFLICT (user_id) DO NOTHING;
        SELECT balance INTO v_balance
          FROM crm.wallets WHERE user_id = v_row.guide_id FOR UPDATE;
        UPDATE crm.wallets
           SET balance = v_balance + v_res.amount, updated_at = now()
         WHERE user_id = v_row.guide_id;
        INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
        VALUES (v_row.guide_id, 'admission_release', v_res.amount,
                v_balance + v_res.amount, 'external_admission', p_id,
                'External admission rejected — credits released');
        PERFORM set_config('app.current_user_role', v_role, true);
        PERFORM set_config('app.current_user_id', v_actor, true);
    END IF;

    PERFORM set_config('app.external_admission_fn', '', true);

    RETURN QUERY
        SELECT a.guide_id, a.student_user_id,
               gu.email::text, COALESCE(st.email::text, ''),
               a.college_name, a.course_label, a.status,
               a.student_mobile
          FROM crm.guide_external_admissions a
          JOIN platform.users gu ON gu.id = a.guide_id
          LEFT JOIN platform.users st ON st.id = a.student_user_id
         WHERE a.id = p_id;
END $$;

-- ═══ 7. Ownership + execute grants ═══
ALTER FUNCTION crm.fn_submit_external_admission(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION crm.fn_review_external_admission(UUID, BOOLEAN, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_submit_external_admission(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION crm.fn_review_external_admission(UUID, BOOLEAN, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_submit_external_admission(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_review_external_admission(UUID, BOOLEAN, TEXT, TEXT) TO aarvethu_app;

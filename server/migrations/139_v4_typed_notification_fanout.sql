-- 139_v4_typed_notification_fanout.sql
-- Forward-only remediation: one typed notification fan-out for every external
-- admission transition, covering all five roles (guide/college payer, student,
-- linked college partner, support, Super Admin). Supersedes the partial,
-- duplicated writes inside migration 135 and the Go duplicate writes.
--
-- Every row inserted here carries a non-null engagement.notifications.event_code.
-- 135 is untouched (append-only migrations).

-- Shared fan-out helper. Recipients are resolved from the admission row and
-- deduplicated by lower(email): payer (when present), guide (when distinct),
-- student, linked college partner, active support users, active admin users.
CREATE OR REPLACE FUNCTION crm.fn_notify_external_claim(
    p_id UUID,
    p_event_code TEXT,
    p_payer_text TEXT,
    p_student_text TEXT,
    p_staff_text TEXT,
    p_college_text TEXT DEFAULT NULL
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = crm, pg_temp
AS $$
DECLARE
    v_row crm.guide_external_admissions%ROWTYPE;
    v_payer UUID;
    v_email TEXT;
    v_body TEXT;
    v_count INTEGER := 0;
BEGIN
    SELECT * INTO v_row FROM crm.guide_external_admissions WHERE id = p_id;
    IF NOT FOUND THEN
        RETURN 0;
    END IF;
    v_payer := COALESCE(v_row.payer_user_id, v_row.guide_id);

    FOR v_email, v_body IN
        SELECT DISTINCT ON (lower(r.email))
               r.email, r.body
          FROM (
              SELECT u.email::text AS email, w.body, w.prio
                FROM (
                    SELECT v_payer AS uid, p_payer_text AS body, 1 AS prio
                    UNION ALL
                    SELECT v_row.guide_id, p_payer_text, 2
                     WHERE v_row.guide_id IS NOT NULL
                       AND v_row.guide_id IS DISTINCT FROM v_payer
                    UNION ALL
                    SELECT v_row.student_user_id, p_student_text, 3
                     WHERE v_row.student_user_id IS NOT NULL
                    UNION ALL
                    SELECT u.id,
                           COALESCE(p_college_text, p_staff_text),
                           4
                      FROM catalog.colleges c
                      JOIN platform.users u
                        ON u.college_id = c.id AND u.role = 'college'
                     WHERE ((v_row.college_id IS NOT NULL AND c.id = v_row.college_id)
                            OR (v_row.college_id IS NULL
                                AND lower(c.name) = lower(v_row.college_name)))
                       AND u.deleted_at IS NULL AND NOT u.suspended
                    UNION ALL
                    SELECT u.id, p_staff_text, 5
                      FROM platform.users u
                     WHERE u.role IN ('support', 'admin')
                       AND u.deleted_at IS NULL AND NOT u.suspended
                ) w
                JOIN platform.users u ON u.id = w.uid
               WHERE w.uid IS NOT NULL
                 AND w.body IS NOT NULL
                 AND u.email IS NOT NULL
                 AND u.deleted_at IS NULL AND NOT u.suspended
          ) r
         ORDER BY lower(r.email), r.prio
    LOOP
        INSERT INTO engagement.notifications (user_email, text, event_code)
        VALUES (v_email, v_body, p_event_code);
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END $$;
ALTER FUNCTION crm.fn_notify_external_claim(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_notify_external_claim(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_notify_external_claim(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO aarvethu_app;

-- 1) Submit (v2): pending -> external_claim.submitted, needs_proof ->
--    external_claim.needs_proof. Fans out to payer, student, college,
--    support and Super Admin.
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

    PERFORM crm.fn_notify_external_claim(
        v_id,
        CASE WHEN v_status = 'needs_proof'
             THEN 'external_claim.needs_proof'
             ELSE 'external_claim.submitted' END,
        CASE WHEN v_status = 'needs_proof'
             THEN 'Your external admission claim for ' || v_college || ' needs proof uploaded within 7 days.'
             ELSE 'External admission claim for ' || v_college || ' (' || v_course || ') submitted for ' || v_mobile || '.' END,
        'An external admission claim for ' || v_college || ' needs your confirmation.',
        'New external admission claim (' || v_status || ') for ' || v_college || ' (' || v_mobile || ') awaiting review.',
        'External admission claim for ' || v_college || ' (' || v_course || ') was submitted.');

    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN v_id;
END $$;
ALTER FUNCTION crm.fn_submit_external_admission_v2(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, UUID) OWNER TO neondb_owner;

-- 2) Proof upload: fans out to payer, student, college, support and admin.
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

    PERFORM crm.fn_notify_external_claim(
        p_id, 'external_claim.proof_uploaded',
        'External admission proof uploaded for ' || v_row.student_mobile || ' and awaiting verification.',
        'Admission proof for ' || v_row.college_name || ' was uploaded and is awaiting verification.',
        'External admission proof uploaded for ' || v_row.student_mobile || ' and awaiting verification.',
        'Admission proof for ' || v_row.college_name || ' was uploaded.');

    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN 'pending';
END $$;
ALTER FUNCTION crm.fn_attach_external_admission_proof(UUID, UUID, TEXT, TEXT, INTEGER) OWNER TO neondb_owner;

-- 3) Support verifies proof: fans out to payer, student, college, support and admin.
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

    PERFORM crm.fn_notify_external_claim(
        p_id, 'external_claim.support_verified',
        'External admission ' || v_row.student_mobile || ' proof verified — awaiting Super Admin decision.',
        'Your admission proof for ' || v_row.college_name || ' was verified — awaiting final decision.',
        'External admission ' || v_row.student_mobile || ' proof verified — awaiting Super Admin decision.',
        'External admission ' || v_row.student_mobile || ' proof verified — awaiting Super Admin decision.');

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
ALTER FUNCTION crm.fn_support_verify_external_admission(UUID, TEXT) OWNER TO neondb_owner;

-- 4) Review (approve/reject): fans out to payer/guide, student, college,
--    support and admin. Preserves the exact guide/payer rejection reason text
--    asserted by the external-admission E2E suite.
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

        PERFORM crm.fn_notify_external_claim(
            p_id, 'external_claim.approved',
            'Your external admission submission for ' || v_row.college_name || ' (' || v_row.course_label || ') was approved. 500 AARVETHU Credits have been captured.',
            'Your admission to ' || v_row.college_name || ' (' || v_row.course_label || ') was verified. Your AARVETHU student membership is now active.',
            'External admission for ' || v_row.student_mobile || ' was approved.',
            'External admission claim for ' || v_row.college_name || ' (' || v_row.course_label || ') was verified.');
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

        PERFORM crm.fn_notify_external_claim(
            p_id, 'external_claim.rejected',
            'Your external admission submission for ' || v_row.college_name || ' (' || v_row.course_label || ') was rejected.'
                || CASE WHEN v_reason <> '' THEN ' Reason: ' || v_reason ELSE '' END,
            'The admission verification for ' || v_row.college_name || ' (' || v_row.course_label || ') was not approved.',
            'External admission for ' || v_row.student_mobile || ' was rejected — 500 credits refunded.',
            'External admission claim for ' || v_row.college_name || ' (' || v_row.course_label || ') was rejected.');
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
ALTER FUNCTION crm.fn_review_external_admission(UUID, BOOLEAN, TEXT, TEXT) OWNER TO neondb_owner;

-- 5) Student disputes the wrong link: now includes the student and the linked
--    college partner alongside support, admin and payer.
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

    PERFORM crm.fn_notify_external_claim(
        p_id, 'external_claim.disputed',
        'Wrong link dispute opened for ' || v_row.student_mobile || '.',
        'Your dispute for the admission link to ' || v_row.college_name || ' has been recorded.',
        'Wrong link dispute opened for ' || v_row.student_mobile || '.',
        'Wrong link dispute opened for ' || v_row.student_mobile || '.');

    PERFORM set_config('app.external_admission_fn', '', true);
END $$;
ALTER FUNCTION crm.fn_student_dispute_link(UUID, TEXT) OWNER TO neondb_owner;

-- 6) Admin resolves a dispute: fans out upheld/dismissed to payer, student,
--    college, support and admin.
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

        PERFORM crm.fn_notify_external_claim(
            p_id, 'external_claim.dispute_upheld',
            'Wrong link dispute upheld — membership revoked and 500 credits restored.',
            'Your dispute for the admission link to ' || v_row.college_name || ' was upheld — membership revoked and 500 credits restored.',
            'Wrong link dispute for ' || v_row.student_mobile || ' was upheld — membership revoked and 500 credits restored.',
            'Wrong link dispute for ' || v_row.student_mobile || ' was upheld — membership revoked and 500 credits restored.');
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

        PERFORM crm.fn_notify_external_claim(
            p_id, 'external_claim.dispute_dismissed',
            'Wrong link dispute was dismissed.',
            'Your dispute for the admission link to ' || v_row.college_name || ' was dismissed.',
            'Wrong link dispute for ' || v_row.student_mobile || ' was dismissed.',
            'Wrong link dispute for ' || v_row.student_mobile || ' was dismissed.');
    END IF;
    PERFORM set_config('app.external_admission_fn', '', true);
    RETURN v_new_status;
END $$;
ALTER FUNCTION crm.fn_resolve_external_dispute(UUID, BOOLEAN, TEXT, TEXT) OWNER TO neondb_owner;

-- 7) Sweep (Day 3 / Day 6 reminders, Day 7 auto-reject): every transition
--    fans out to payer, student, college, support and admin.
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
        PERFORM crm.fn_notify_external_claim(
            v_row.id, 'external_claim.consent_reminder',
            'Reminder: student confirmation for ' || v_row.college_name || ' is still pending.',
            'Reminder: confirm or dispute your admission link for ' || v_row.college_name || '.',
            'Reminder: student confirmation pending for ' || v_row.college_name || ' (' || v_row.student_mobile || ').',
            'Reminder: student confirmation pending for ' || v_row.college_name || ' (' || v_row.student_mobile || ').');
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
        PERFORM crm.fn_notify_external_claim(
            v_row.id, 'external_claim.consent_reminder',
            'Final reminder: student confirmation for ' || v_row.college_name || ' is pending — expires in 24 hours.',
            'Final reminder: confirm or dispute your admission link for ' || v_row.college_name || ' — expires in 24 hours.',
            'Final reminder: student confirmation pending for ' || v_row.college_name || ' (' || v_row.student_mobile || ').',
            'Final reminder: student confirmation pending for ' || v_row.college_name || ' (' || v_row.student_mobile || ').');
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
        PERFORM crm.fn_notify_external_claim(
            v_row.id, 'external_claim.needs_proof_reminder',
            'Reminder: upload admission proof for ' || v_row.student_mobile || ' within 4 days.',
            'Reminder: admission link request for ' || v_row.college_name || ' is awaiting proof upload.',
            'Reminder: admission proof pending for ' || v_row.student_mobile || ' (' || v_row.college_name || ').',
            'Reminder: admission proof pending for ' || v_row.student_mobile || ' (' || v_row.college_name || ').');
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
        PERFORM crm.fn_notify_external_claim(
            v_row.id, 'external_claim.needs_proof_reminder',
            'Final reminder: upload admission proof for ' || v_row.student_mobile || ' within 24 hours.',
            'Final reminder: admission link request for ' || v_row.college_name || ' is awaiting proof upload.',
            'Final reminder: admission proof pending for ' || v_row.student_mobile || '.',
            'Final reminder: admission proof pending for ' || v_row.student_mobile || '.');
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
        PERFORM crm.fn_notify_external_claim(
            v_row.id, 'external_claim.auto_rejected',
            'External admission for ' || v_row.college_name || ' auto-rejected: student did not confirm the link. 500 credits refunded.',
            'Your admission link request for ' || v_row.college_name || ' expired.',
            'External admission for ' || v_row.college_name || ' auto-rejected: student did not confirm the link.',
            'External admission for ' || v_row.college_name || ' auto-rejected: student did not confirm the link.');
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
        PERFORM crm.fn_notify_external_claim(
            v_row.id, 'external_claim.auto_rejected',
            'External admission for ' || v_row.student_mobile || ' auto-rejected: proof not uploaded. 500 credits refunded.',
            'Your admission link request for ' || v_row.college_name || ' expired: proof was not uploaded.',
            'External admission for ' || v_row.student_mobile || ' auto-rejected: proof not uploaded.',
            'External admission for ' || v_row.student_mobile || ' auto-rejected: proof not uploaded.');
        v_rj := v_rj + 1;
    END LOOP;

    PERFORM set_config('app.external_admission_fn', '', true);
    PERFORM set_config('app.current_user_role', COALESCE(v_role_saved, ''), true);
    PERFORM set_config('app.current_user_id', COALESCE(v_actor_saved, ''), true);
    RETURN QUERY SELECT v_rc, v_rp, v_rj;
END $$;
ALTER FUNCTION crm.fn_sweep_external_admissions() OWNER TO neondb_owner;

-- 8) Fix forward: fn_external_release_locked (135) referenced a nonexistent
--    crm.credit_lots.updated_at column, breaking reject / dispute-upheld /
--    auto-reject refunds. Same body without the bogus column assignment.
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
               END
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
ALTER FUNCTION crm.fn_external_release_locked(crm.guide_external_admissions, TEXT) OWNER TO neondb_owner;

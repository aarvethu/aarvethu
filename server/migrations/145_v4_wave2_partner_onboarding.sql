-- 145_v4_wave2_partner_onboarding.sql
-- Wave 2 partner onboarding: full track applications with conditional schemas,
-- correction resubmission revisions, and one-time invitation redemption.
--
-- Flows:
--   PUB-REQ-ACTIVATE   redeem a current invitation for the approved role once
--   PUB-REQ-CORRECT    resubmit a corrected application as a new revision
--   PUB-APPLY-LEARNING full Learning Partner application + declaration
--   PUB-APPLY-CAREER   full Career Partner application + declaration
--   PUB-APPLY-COLLEGE  full College Partner application + declaration
--   PUB-APPLY-GUIDE    full Student Guide application + declaration
--
-- Additive only: no existing column, policy or function is edited in place.
-- The public routes are unauthenticated and write through narrowly-scoped
-- SECURITY DEFINER functions, matching the 080/144 pattern.

-- ═══ 1. Partner applications ═══
CREATE TABLE IF NOT EXISTS system.partner_applications (
    id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id              UUID        REFERENCES system.partner_requests(id) ON DELETE SET NULL,
    kind                    TEXT        NOT NULL CHECK (kind IN ('guide', 'college', 'learning', 'career')),
    applicant_email         CITEXT      NOT NULL,
    contact_name            TEXT        NOT NULL CHECK (char_length(btrim(contact_name)) BETWEEN 1 AND 120),
    status                  TEXT        NOT NULL DEFAULT 'pending_review'
                                        CHECK (status IN ('pending_review', 'correction_requested', 'approved', 'rejected')),
    revision                INT         NOT NULL DEFAULT 1 CHECK (revision >= 1),
    payload                 JSONB       NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 32768),
    declaration_version     TEXT        NOT NULL CHECK (char_length(declaration_version) BETWEEN 1 AND 60),
    declaration_text        TEXT        NOT NULL CHECK (char_length(declaration_text) BETWEEN 1 AND 1000),
    declaration_accepted    BOOLEAN     NOT NULL CHECK (declaration_accepted),
    declaration_accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    correction_note         TEXT        CHECK (correction_note IS NULL OR char_length(correction_note) <= 1000),
    correction_token        UUID,
    correction_requested_at TIMESTAMPTZ,
    correction_expires_at   TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_applications_request
    ON system.partner_applications (request_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_partner_applications_email
    ON system.partner_applications (applicant_email, kind, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_applications_status
    ON system.partner_applications (status, created_at DESC);

-- ═══ 2. Immutable submission history (one row per revision) ═══
CREATE TABLE IF NOT EXISTS system.partner_application_revisions (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id      UUID        NOT NULL REFERENCES system.partner_applications(id) ON DELETE CASCADE,
    revision            INT         NOT NULL CHECK (revision >= 1),
    payload             JSONB       NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 32768),
    declaration_version TEXT        NOT NULL,
    declaration_text    TEXT        NOT NULL,
    declaration_accepted BOOLEAN    NOT NULL CHECK (declaration_accepted),
    submitted_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (application_id, revision)
);

-- ═══ 3. One-time invitation redemption ledger ═══
CREATE TABLE IF NOT EXISTS system.partner_invite_redemptions (
    invite_id      UUID        PRIMARY KEY REFERENCES system.partner_invites(id) ON DELETE CASCADE,
    request_id     UUID        NOT NULL UNIQUE REFERENCES system.partner_requests(id) ON DELETE CASCADE,
    role           TEXT        NOT NULL CHECK (role IN ('guide', 'college', 'learning', 'career')),
    organisation   TEXT        CHECK (organisation IS NULL OR char_length(organisation) <= 160),
    applicant_email CITEXT     NOT NULL,
    user_id        UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    redeemed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══ 4. RLS: admin-only direct access (public writes go through the definer functions) ═══
ALTER TABLE system.partner_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_applications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_applications_admin ON system.partner_applications;
CREATE POLICY partner_applications_admin ON system.partner_applications FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

ALTER TABLE system.partner_application_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_application_revisions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_application_revisions_admin ON system.partner_application_revisions;
CREATE POLICY partner_application_revisions_admin ON system.partner_application_revisions FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

ALTER TABLE system.partner_invite_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_invite_redemptions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_invite_redemptions_admin ON system.partner_invite_redemptions;
CREATE POLICY partner_invite_redemptions_admin ON system.partner_invite_redemptions FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

GRANT SELECT, INSERT, UPDATE ON system.partner_applications TO aarvethu_app;
GRANT SELECT, INSERT ON system.partner_application_revisions TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON system.partner_invite_redemptions TO aarvethu_app;

-- ═══ 5. Public submission (SECURITY DEFINER — unauthenticated route) ═══
CREATE OR REPLACE FUNCTION system.fn_submit_partner_application(
    p_kind                TEXT,
    p_name                TEXT,
    p_email               TEXT,
    p_phone               TEXT,
    p_org                 TEXT,
    p_website             TEXT,
    p_payload             JSONB,
    p_declaration_version TEXT,
    p_declaration_text    TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_temp
AS $$
DECLARE
    v_req UUID;
    v_app UUID;
BEGIN
    IF p_kind IS NULL OR p_kind NOT IN ('guide', 'college', 'learning', 'career') THEN
        RAISE EXCEPTION 'invalid kind' USING ERRCODE = '22023';
    END IF;
    IF p_name IS NULL OR char_length(btrim(p_name)) = 0 OR char_length(btrim(p_name)) > 120 THEN
        RAISE EXCEPTION 'invalid name' USING ERRCODE = '22023';
    END IF;
    IF p_email IS NULL OR p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
        RAISE EXCEPTION 'invalid email' USING ERRCODE = '22023';
    END IF;
    IF p_phone IS NOT NULL AND p_phone <> '' AND p_phone !~ '^[6-9][0-9]{9}$' THEN
        RAISE EXCEPTION 'invalid phone' USING ERRCODE = '22023';
    END IF;
    IF p_org IS NOT NULL AND char_length(p_org) > 160 THEN
        RAISE EXCEPTION 'org too long' USING ERRCODE = '22023';
    END IF;
    IF p_website IS NOT NULL AND char_length(p_website) > 300 THEN
        RAISE EXCEPTION 'website too long' USING ERRCODE = '22023';
    END IF;
    IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' OR octet_length(p_payload::text) > 32768 THEN
        RAISE EXCEPTION 'invalid payload' USING ERRCODE = '22023';
    END IF;
    IF p_declaration_version IS NULL OR char_length(p_declaration_version) NOT BETWEEN 1 AND 60 THEN
        RAISE EXCEPTION 'invalid declaration version' USING ERRCODE = '22023';
    END IF;
    IF p_declaration_text IS NULL OR char_length(p_declaration_text) NOT BETWEEN 1 AND 1000 THEN
        RAISE EXCEPTION 'invalid declaration' USING ERRCODE = '22023';
    END IF;

    INSERT INTO system.partner_requests (kind, name, email, phone, org, website)
    VALUES (
        p_kind, btrim(p_name), lower(btrim(p_email)),
        NULLIF(btrim(p_phone), ''), NULLIF(btrim(p_org), ''), NULLIF(btrim(p_website), '')
    )
    RETURNING id INTO v_req;

    INSERT INTO system.partner_applications
        (request_id, kind, applicant_email, contact_name, payload,
         declaration_version, declaration_text, declaration_accepted)
    VALUES
        (v_req, p_kind, lower(btrim(p_email)), btrim(p_name), p_payload,
         p_declaration_version, p_declaration_text, true)
    RETURNING id INTO v_app;

    INSERT INTO system.partner_application_revisions
        (application_id, revision, payload, declaration_version, declaration_text, declaration_accepted)
    VALUES
        (v_app, 1, p_payload, p_declaration_version, p_declaration_text, true);

    RETURN jsonb_build_object(
        'application_id', v_app::text,
        'request_id', v_req::text,
        'revision', 1
    );
END $$;

ALTER FUNCTION system.fn_submit_partner_application(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT)
    OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION system.fn_submit_partner_application(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION system.fn_submit_partner_application(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT) TO aarvethu_app;

-- ═══ 6. Correction resubmission (current, unused correction token required) ═══
CREATE OR REPLACE FUNCTION system.fn_resubmit_partner_application(
    p_application_id      UUID,
    p_token               UUID,
    p_email               TEXT,
    p_payload             JSONB,
    p_declaration_version TEXT,
    p_declaration_text    TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_temp
AS $$
DECLARE
    v_row   system.partner_applications%ROWTYPE;
    v_rev   INT;
BEGIN
    IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' OR octet_length(p_payload::text) > 32768 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_payload');
    END IF;
    IF p_declaration_version IS NULL OR char_length(p_declaration_version) NOT BETWEEN 1 AND 60
       OR p_declaration_text IS NULL OR char_length(p_declaration_text) NOT BETWEEN 1 AND 1000 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_declaration');
    END IF;

    SELECT * INTO v_row FROM system.partner_applications
     WHERE id = p_application_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    IF v_row.correction_token IS NULL OR p_token IS NULL OR v_row.correction_token <> p_token THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'used');
    END IF;
    IF v_row.correction_expires_at IS NULL OR v_row.correction_expires_at <= now() THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'expired');
    END IF;
    IF v_row.status <> 'correction_requested' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'used');
    END IF;
    IF v_row.applicant_email <> lower(btrim(COALESCE(p_email, ''))) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'mismatch');
    END IF;

    v_rev := v_row.revision + 1;
    UPDATE system.partner_applications
       SET payload                 = p_payload,
           revision                = v_rev,
           status                  = 'pending_review',
           declaration_version     = p_declaration_version,
           declaration_text        = p_declaration_text,
           declaration_accepted    = true,
           declaration_accepted_at = now(),
           correction_token        = NULL,
           correction_expires_at   = NULL,
           updated_at              = now()
     WHERE id = p_application_id;

    INSERT INTO system.partner_application_revisions
        (application_id, revision, payload, declaration_version, declaration_text, declaration_accepted)
    VALUES
        (p_application_id, v_rev, p_payload, p_declaration_version, p_declaration_text, true);

    IF v_row.request_id IS NOT NULL THEN
        UPDATE system.partner_requests
           SET status = 'pending', updated_at = now()
         WHERE id = v_row.request_id AND status NOT IN ('approved');
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'application_id', p_application_id::text,
        'request_id', COALESCE(v_row.request_id::text, ''),
        'revision', v_rev
    );
END $$;

ALTER FUNCTION system.fn_resubmit_partner_application(UUID, UUID, TEXT, JSONB, TEXT, TEXT)
    OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION system.fn_resubmit_partner_application(UUID, UUID, TEXT, JSONB, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION system.fn_resubmit_partner_application(UUID, UUID, TEXT, JSONB, TEXT, TEXT) TO aarvethu_app;

-- ═══ 7. Invitation redemption (current invite + matching approved role/email, once) ═══
CREATE OR REPLACE FUNCTION system.fn_redeem_partner_invite(
    p_token UUID,
    p_email TEXT,
    p_role  TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_temp
AS $$
DECLARE
    v_inv  system.partner_invites%ROWTYPE;
    v_req  system.partner_requests%ROWTYPE;
BEGIN
    IF p_token IS NULL OR p_role IS NULL OR p_role NOT IN ('guide', 'college', 'learning', 'career') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    SELECT * INTO v_inv FROM system.partner_invites
     WHERE token = p_token FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    IF v_inv.status = 'superseded' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'replaced');
    END IF;
    IF v_inv.status = 'redeemed' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'used');
    END IF;
    IF v_inv.status = 'expired' OR v_inv.expires_at <= now() THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'expired');
    END IF;
    IF v_inv.email <> lower(btrim(COALESCE(p_email, ''))) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'mismatch');
    END IF;

    SELECT * INTO v_req FROM system.partner_requests
     WHERE id = v_inv.request_id FOR UPDATE;
    IF NOT FOUND OR v_req.status <> 'approved' OR v_req.kind <> p_role
       OR v_req.email <> lower(btrim(COALESCE(p_email, ''))) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'mismatch');
    END IF;

    IF EXISTS (SELECT 1 FROM system.partner_invite_redemptions WHERE request_id = v_req.id) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'used');
    END IF;

    UPDATE system.partner_invites
       SET status = 'redeemed'
     WHERE id = v_inv.id;

    INSERT INTO system.partner_invite_redemptions
        (invite_id, request_id, role, organisation, applicant_email)
    VALUES
        (v_inv.id, v_req.id, v_req.kind, v_req.org, v_inv.email);

    RETURN jsonb_build_object(
        'ok', true,
        'invite_id', v_inv.id::text,
        'request_id', v_req.id::text,
        'role', v_req.kind,
        'organisation', COALESCE(v_req.org, ''),
        'email', v_inv.email,
        'name', v_req.name
    );
END $$;

ALTER FUNCTION system.fn_redeem_partner_invite(UUID, TEXT, TEXT)
    OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION system.fn_redeem_partner_invite(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION system.fn_redeem_partner_invite(UUID, TEXT, TEXT) TO aarvethu_app;

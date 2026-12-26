-- 146_v4_wave3_partner_kyc_and_ops.sql
-- Wave 3 partner verification, publication moderation, college compliance
-- uploads + lead acquisition, guide evidence replacement/quarantine, guide
-- lead reply and verified conversion.
--
-- Flows:
--   ADM-PARTNER-KYC-DECIDE, ADM-PARTNER-PUBLISH, SUP-PARTNER-KYC-REVIEW,
--   COLL-KYC-SUBMIT, COLL-LEAD-ACQUIRE, GUIDE-KYC-REPLACE, GUIDE-LEAD-REPLY,
--   GUIDE-CRM-CONVERT
--
-- Append-only: never edit an applied migration.

-- ═══ 1. Partner KYC cases + evidence (ADM-PARTNER-KYC-DECIDE, SUP-PARTNER-KYC-REVIEW) ═══
CREATE TABLE IF NOT EXISTS system.partner_kyc_cases (
    id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_kind          TEXT        NOT NULL CHECK (partner_kind IN ('college', 'guide', 'learning', 'career')),
    partner_email         CITEXT      NOT NULL,
    application_id        UUID        REFERENCES system.partner_applications(id) ON DELETE SET NULL,
    status                TEXT        NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'in_review', 'correction_requested', 'recommended', 'approved', 'rejected', 'suspended')),
    correction_note       TEXT        NOT NULL DEFAULT '' CHECK (char_length(correction_note) <= 2000),
    support_user_id       UUID,
    support_recommendation TEXT       CHECK (support_recommendation IS NULL OR support_recommendation IN ('approve', 'reject', 'correction')),
    support_note          TEXT        NOT NULL DEFAULT '' CHECK (char_length(support_note) <= 2000),
    support_at            TIMESTAMPTZ,
    decided_by            UUID,
    decision_note         TEXT        NOT NULL DEFAULT '' CHECK (char_length(decision_note) <= 2000),
    decided_at            TIMESTAMPTZ,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_kyc_case_application
    ON system.partner_kyc_cases (application_id) WHERE application_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_kyc_case_active_email
    ON system.partner_kyc_cases (partner_kind, partner_email) WHERE status NOT IN ('rejected');
CREATE INDEX IF NOT EXISTS idx_partner_kyc_cases_status
    ON system.partner_kyc_cases (status, partner_kind);

CREATE TABLE IF NOT EXISTS system.partner_kyc_evidence (
    id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id           UUID        NOT NULL REFERENCES system.partner_kyc_cases(id) ON DELETE CASCADE,
    document_type     TEXT        NOT NULL CHECK (document_type IN ('identity', 'registration', 'authorisation', 'agreement', 'selfie', 'location', 'other')),
    object_key        TEXT        NOT NULL CHECK (char_length(object_key) BETWEEN 1 AND 512),
    file_name         TEXT        NOT NULL DEFAULT '',
    content_type      TEXT        NOT NULL DEFAULT '',
    file_size         BIGINT      NOT NULL DEFAULT 0 CHECK (file_size >= 0 AND file_size <= 10485760),
    is_current        BOOLEAN     NOT NULL DEFAULT true,
    is_verified       BOOLEAN     NOT NULL DEFAULT false,
    quarantine        BOOLEAN     NOT NULL DEFAULT false,
    quarantine_reason TEXT        NOT NULL DEFAULT '',
    uploaded_by       UUID,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_kyc_evidence_current
    ON system.partner_kyc_evidence (case_id, document_type)
    WHERE is_current AND NOT quarantine;

ALTER TABLE system.partner_kyc_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_kyc_cases FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_kyc_cases_staff ON system.partner_kyc_cases;
CREATE POLICY partner_kyc_cases_staff ON system.partner_kyc_cases FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));
GRANT SELECT, INSERT, UPDATE ON system.partner_kyc_cases TO aarvethu_app;

ALTER TABLE system.partner_kyc_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_kyc_evidence FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_kyc_evidence_staff ON system.partner_kyc_evidence;
CREATE POLICY partner_kyc_evidence_staff ON system.partner_kyc_evidence FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));
GRANT SELECT, INSERT, UPDATE ON system.partner_kyc_evidence TO aarvethu_app;

-- ═══ 2. Partner publications (ADM-PARTNER-PUBLISH) ═══
CREATE TABLE IF NOT EXISTS system.partner_publications (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_kind    TEXT        NOT NULL CHECK (partner_kind IN ('college', 'guide', 'learning', 'career')),
    partner_email   CITEXT      NOT NULL,
    content_version TEXT        NOT NULL CHECK (char_length(content_version) BETWEEN 1 AND 64),
    content         JSONB       NOT NULL DEFAULT '{}'::jsonb,
    status          TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    is_public       BOOLEAN     NOT NULL DEFAULT false,
    reviewed_by     UUID,
    review_note     TEXT        NOT NULL DEFAULT '' CHECK (char_length(review_note) <= 2000),
    reviewed_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_publications_public
    ON system.partner_publications (partner_kind, partner_email) WHERE is_public;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_publications_pending_version
    ON system.partner_publications (partner_kind, partner_email, content_version) WHERE status = 'pending';

ALTER TABLE system.partner_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_publications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_publications_admin ON system.partner_publications;
CREATE POLICY partner_publications_admin ON system.partner_publications FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
GRANT SELECT, INSERT, UPDATE ON system.partner_publications TO aarvethu_app;

-- ═══ 3. College compliance submissions (COLL-KYC-SUBMIT) ═══
ALTER TABLE catalog.college_compliance_status
    ADD COLUMN IF NOT EXISTS evidence_object_key TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS evidence_file_name  TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS evidence_content_type TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS evidence_file_size  BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS agreement_accepted  BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS agreement_version   TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS submitted_at        TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS catalog.college_compliance_submissions (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id         UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    item_code          TEXT        NOT NULL REFERENCES catalog.college_compliance_items(code),
    object_key         TEXT        NOT NULL CHECK (char_length(object_key) BETWEEN 1 AND 512),
    file_name          TEXT        NOT NULL DEFAULT '',
    content_type       TEXT        NOT NULL DEFAULT '',
    file_size          BIGINT      NOT NULL DEFAULT 0 CHECK (file_size >= 0 AND file_size <= 10485760),
    agreement_accepted BOOLEAN     NOT NULL DEFAULT false,
    agreement_version  TEXT        NOT NULL DEFAULT '',
    status             TEXT        NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'quarantined')),
    quarantine_reason  TEXT        NOT NULL DEFAULT '',
    submitted_by       UUID,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_college_compliance_submissions_college
    ON catalog.college_compliance_submissions (college_id, item_code, created_at DESC);

ALTER TABLE catalog.college_compliance_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_compliance_submissions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS college_compliance_submissions_admin ON catalog.college_compliance_submissions;
CREATE POLICY college_compliance_submissions_admin ON catalog.college_compliance_submissions FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'college'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'college'));
GRANT SELECT, INSERT, UPDATE ON catalog.college_compliance_submissions TO aarvethu_app;

-- ═══ 4. College lead requests + acquisition (COLL-LEAD-ACQUIRE) ═══
CREATE TABLE IF NOT EXISTS catalog.college_lead_requests (
    id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id           UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    student_id           UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    student_code         TEXT        NOT NULL DEFAULT '',
    message              TEXT        NOT NULL DEFAULT '' CHECK (char_length(message) <= 2000),
    consent_recorded_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    status               TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acquired', 'withdrawn')),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_college_lead_requests_college
    ON catalog.college_lead_requests (college_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS catalog.college_lead_acquisitions (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id     UUID        NOT NULL UNIQUE REFERENCES catalog.college_lead_requests(id) ON DELETE CASCADE,
    college_id     UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    acquired_by    UUID,
    charge_credits INTEGER     NOT NULL DEFAULT 0 CHECK (charge_credits >= 0),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_college_lead_acquisitions_college
    ON catalog.college_lead_acquisitions (college_id, created_at DESC);

ALTER TABLE catalog.college_lead_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_lead_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS college_lead_requests_admin ON catalog.college_lead_requests;
CREATE POLICY college_lead_requests_admin ON catalog.college_lead_requests FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'college'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'college'));
GRANT SELECT, INSERT, UPDATE ON catalog.college_lead_requests TO aarvethu_app;

ALTER TABLE catalog.college_lead_acquisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_lead_acquisitions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS college_lead_acquisitions_admin ON catalog.college_lead_acquisitions;
CREATE POLICY college_lead_acquisitions_admin ON catalog.college_lead_acquisitions FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'college'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'college'));
GRANT SELECT, INSERT ON catalog.college_lead_acquisitions TO aarvethu_app;

-- Students may open a consent-backed enquiry for a college and read their own.
DROP POLICY IF EXISTS college_lead_requests_student ON catalog.college_lead_requests;
CREATE POLICY college_lead_requests_student ON catalog.college_lead_requests FOR ALL
    USING (current_setting('app.current_user_role', true) = 'student'
           AND student_id = nullif(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (current_setting('app.current_user_role', true) = 'student'
                AND student_id = nullif(current_setting('app.current_user_id', true), '')::uuid);

-- A college may read the contact of a student whose enquiry it has acquired.
DROP POLICY IF EXISTS users_college_acquired_lead ON platform.users;
CREATE POLICY users_college_acquired_lead ON platform.users FOR SELECT
    USING (current_setting('app.current_user_role', true) = 'college'
           AND EXISTS (SELECT 1 FROM catalog.college_lead_requests q
                         JOIN catalog.college_lead_acquisitions a ON a.request_id = q.id
                        WHERE q.student_id = platform.users.id
                          AND q.college_id = nullif(current_setting('app.current_college_id', true), '')::uuid));

-- Lead stage + SLA events updated by guide replies (GUIDE-LEAD-REPLY).
ALTER TABLE crm.leads
    ADD COLUMN IF NOT EXISTS stage TEXT NOT NULL DEFAULT 'new';
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_stage_check') THEN
        ALTER TABLE crm.leads
            ADD CONSTRAINT leads_stage_check
            CHECK (stage IN ('new', 'contacted', 'engaged', 'won', 'lost'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS crm.lead_sla_events (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id    UUID        NOT NULL REFERENCES crm.leads(id) ON DELETE CASCADE,
    guide_id   UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    event_code TEXT        NOT NULL CHECK (char_length(event_code) BETWEEN 1 AND 64),
    detail     TEXT        NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lead_sla_events_lead
    ON crm.lead_sla_events (lead_id, created_at DESC);
ALTER TABLE crm.lead_sla_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.lead_sla_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lead_sla_events_staff ON crm.lead_sla_events;
CREATE POLICY lead_sla_events_staff ON crm.lead_sla_events FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support', 'guide'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support', 'guide'));
GRANT SELECT, INSERT ON crm.lead_sla_events TO aarvethu_app;

-- Fix guide read access to acquired leads: the legacy policy self-shadowed its
-- alias (a.lead_id = a.id), so guides could not see leads they had acquired.
-- Consent must be active (not revoked, not expired).
DROP POLICY IF EXISTS leads_guide_read_acquired ON crm.leads;
CREATE POLICY leads_guide_read_acquired ON crm.leads FOR SELECT
    USING (current_setting('app.current_user_role', true) = 'guide'
           AND EXISTS (
               SELECT 1 FROM crm.lead_acquisitions la
                 JOIN crm.access_grants g
                   ON g.guide_id = la.guide_id AND g.student_id = crm.leads.student_id
                WHERE la.lead_id = crm.leads.id
                  AND la.guide_id = nullif(current_setting('app.current_user_id', true), '')::uuid
                  AND g.granted = true AND g.revoked_at IS NULL
                  AND (g.expires_at IS NULL OR g.expires_at > now())));

-- ═══ 5. Guide evidence replacement + quarantine (GUIDE-KYC-REPLACE) ═══
ALTER TABLE crm.guide_kyc_documents
    ADD COLUMN IF NOT EXISTS quarantine        BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS quarantine_reason TEXT    NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS superseded_at     TIMESTAMPTZ;

-- ═══ 6. Guide lead replies + verified conversions (GUIDE-LEAD-REPLY, GUIDE-CRM-CONVERT) ═══
CREATE TABLE IF NOT EXISTS crm.guide_lead_replies (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id        UUID        NOT NULL REFERENCES crm.leads(id) ON DELETE CASCADE,
    acquisition_id UUID        NOT NULL REFERENCES crm.lead_acquisitions(id) ON DELETE CASCADE,
    guide_id       UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    message        TEXT        NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
    contact_made   BOOLEAN     NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_guide_lead_replies_lead
    ON crm.guide_lead_replies (lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS crm.guide_lead_conversions (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id        UUID        NOT NULL UNIQUE REFERENCES crm.leads(id) ON DELETE CASCADE,
    acquisition_id UUID        NOT NULL REFERENCES crm.lead_acquisitions(id) ON DELETE CASCADE,
    guide_id       UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    outcome        TEXT        NOT NULL CHECK (outcome IN ('admission_confirmed', 'not_converted')),
    reference      TEXT        NOT NULL DEFAULT '' CHECK (char_length(reference) <= 200),
    notes          TEXT        NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
    converted_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_guide_lead_conversions_guide
    ON crm.guide_lead_conversions (guide_id, converted_at DESC);

ALTER TABLE crm.guide_lead_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_lead_replies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guide_lead_replies_staff ON crm.guide_lead_replies;
CREATE POLICY guide_lead_replies_staff ON crm.guide_lead_replies FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support', 'guide'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support', 'guide'));
GRANT SELECT, INSERT ON crm.guide_lead_replies TO aarvethu_app;

ALTER TABLE crm.guide_lead_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_lead_conversions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guide_lead_conversions_staff ON crm.guide_lead_conversions;
CREATE POLICY guide_lead_conversions_staff ON crm.guide_lead_conversions FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support', 'guide'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support', 'guide'));
GRANT SELECT, INSERT ON crm.guide_lead_conversions TO aarvethu_app;

-- ═══ 7. Server-owned transition functions ═══

-- Open (or reuse) a KYC case for an approved partner application.
CREATE OR REPLACE FUNCTION system.fn_partner_kyc_open(
    p_kind TEXT, p_email public.citext, p_application UUID, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, platform, pg_temp
AS $$
DECLARE
    v_role TEXT;
    v_id   UUID;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    IF v_role NOT IN ('admin', 'support') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    IF p_kind NOT IN ('college', 'guide', 'learning', 'career') OR p_email IS NULL OR p_email = '' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    SELECT id INTO v_id FROM system.partner_kyc_cases
     WHERE partner_kind = p_kind AND partner_email = p_email AND status NOT IN ('rejected');
    IF v_id IS NOT NULL THEN
        RETURN jsonb_build_object('ok', true, 'case_id', v_id, 'created', false);
    END IF;
    INSERT INTO system.partner_kyc_cases (partner_kind, partner_email, application_id)
    VALUES (p_kind, p_email, p_application)
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('ok', true, 'case_id', v_id, 'created', true);
EXCEPTION WHEN unique_violation THEN
    SELECT id INTO v_id FROM system.partner_kyc_cases
     WHERE partner_kind = p_kind AND partner_email = p_email AND status NOT IN ('rejected');
    RETURN jsonb_build_object('ok', true, 'case_id', v_id, 'created', false);
END $$;

-- Support recommendation (SUP-PARTNER-KYC-REVIEW): recommend only; never final.
CREATE OR REPLACE FUNCTION system.fn_partner_kyc_support_recommend(
    p_case UUID, p_recommendation TEXT, p_note TEXT, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, platform, pg_temp
AS $$
DECLARE
    v_role   TEXT;
    v_status TEXT;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    IF v_role NOT IN ('support', 'admin') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    IF p_recommendation NOT IN ('approve', 'reject', 'correction') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    SELECT status INTO v_status FROM system.partner_kyc_cases WHERE id = p_case FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    IF v_status NOT IN ('pending', 'in_review', 'recommended', 'correction_requested') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'closed');
    END IF;
    UPDATE system.partner_kyc_cases
       SET support_user_id = p_actor,
           support_recommendation = p_recommendation,
           support_note = coalesce(left(p_note, 2000), ''),
           support_at = now(),
           correction_note = CASE WHEN p_recommendation = 'correction' THEN coalesce(left(p_note, 2000), '') ELSE correction_note END,
           status = CASE WHEN p_recommendation = 'correction' THEN 'correction_requested' ELSE 'recommended' END,
           updated_at = now()
     WHERE id = p_case;
    RETURN jsonb_build_object('ok', true, 'status', CASE WHEN p_recommendation = 'correction' THEN 'correction_requested' ELSE 'recommended' END);
END $$;

-- Admin final decision (ADM-PARTNER-KYC-DECIDE): requires a support recommendation.
CREATE OR REPLACE FUNCTION system.fn_partner_kyc_decide(
    p_case UUID, p_decision TEXT, p_note TEXT, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, platform, pg_temp
AS $$
DECLARE
    v_role   TEXT;
    v_status TEXT;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    IF v_role <> 'admin' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    IF p_decision NOT IN ('approved', 'rejected') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    SELECT status INTO v_status FROM system.partner_kyc_cases WHERE id = p_case FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    IF v_status NOT IN ('approved', 'rejected') THEN
        IF v_status <> 'recommended' THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'not_ready');
        END IF;
    ELSE
        RETURN jsonb_build_object('ok', false, 'reason', 'closed');
    END IF;
    UPDATE system.partner_kyc_cases
       SET status = p_decision, decided_by = p_actor, decision_note = coalesce(left(p_note, 2000), ''),
           decided_at = now(), updated_at = now()
     WHERE id = p_case;
    RETURN jsonb_build_object('ok', true, 'status', p_decision);
END $$;

-- Partner publication review (ADM-PARTNER-PUBLISH): approve publishes exactly one version.
CREATE OR REPLACE FUNCTION system.fn_partner_publication_decide(
    p_publication UUID, p_decision TEXT, p_note TEXT, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, platform, pg_temp
AS $$
DECLARE
    v_role   TEXT;
    v_status TEXT;
    v_kind   TEXT;
    v_email  public.citext;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    IF v_role <> 'admin' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    IF p_decision NOT IN ('approved', 'rejected') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    SELECT status, partner_kind, partner_email INTO v_status, v_kind, v_email
      FROM system.partner_publications WHERE id = p_publication FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    IF v_status <> 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'closed');
    END IF;
    IF p_decision = 'approved' THEN
        IF EXISTS (SELECT 1 FROM system.partner_kyc_cases
                    WHERE partner_kind = v_kind AND partner_email = v_email AND status = 'suspended') THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'suspended');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM system.partner_kyc_cases
                        WHERE partner_kind = v_kind AND partner_email = v_email AND status = 'approved') THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'not_verified');
        END IF;
        UPDATE system.partner_publications
           SET is_public = false, updated_at = now()
         WHERE partner_kind = v_kind AND partner_email = v_email AND is_public AND id <> p_publication;
        UPDATE system.partner_publications
           SET status = 'approved', is_public = true, reviewed_by = p_actor,
               review_note = coalesce(left(p_note, 2000), ''), reviewed_at = now(), updated_at = now()
         WHERE id = p_publication;
    ELSE
        UPDATE system.partner_publications
           SET status = 'rejected', is_public = false, reviewed_by = p_actor,
               review_note = coalesce(left(p_note, 2000), ''), reviewed_at = now(), updated_at = now()
         WHERE id = p_publication;
    END IF;
    RETURN jsonb_build_object('ok', true, 'status', p_decision);
END $$;

-- College lead acquisition (COLL-LEAD-ACQUIRE): institution scope + one charge.
CREATE OR REPLACE FUNCTION catalog.fn_college_acquire_lead(
    p_request UUID, p_college UUID, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, crm, system, platform, pg_temp
AS $$
DECLARE
    v_role    TEXT;
    v_college UUID;
    v_status  TEXT;
    v_exists  UUID;
    v_charge  INTEGER;
    v_balance INTEGER;
    v_acq     UUID;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    IF v_role <> 'college' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    SELECT college_id, status INTO v_college, v_status
      FROM catalog.college_lead_requests WHERE id = p_request FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    IF v_college IS DISTINCT FROM p_college THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    SELECT id INTO v_exists FROM catalog.college_lead_acquisitions WHERE request_id = p_request;
    IF v_exists IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'already_acquired');
    END IF;
    IF v_status <> 'open' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_open');
    END IF;
    v_charge := nullif(system.fn_get_app_config('pricing_master')->>'college_lead_charge', '')::int;
    IF v_charge IS NULL OR v_charge < 0 THEN
        v_charge := crm.fn_platform_charge_for(p_college, 'application');
    END IF;
    INSERT INTO catalog.college_lead_acquisitions (request_id, college_id, acquired_by, charge_credits)
    VALUES (p_request, p_college, p_actor, v_charge)
    RETURNING id INTO v_acq;
    IF v_charge > 0 THEN
        INSERT INTO crm.wallets (user_id, balance) VALUES (p_actor, 0) ON CONFLICT (user_id) DO NOTHING;
        SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = p_actor FOR UPDATE;
        IF v_balance >= v_charge THEN
            UPDATE crm.wallets SET balance = v_balance - v_charge, updated_at = now() WHERE user_id = p_actor;
            INSERT INTO crm.wallet_txns (user_id, kind, amount, balance_after, ref_type, ref_id, note)
            VALUES (p_actor, 'lead_purchase', -v_charge, v_balance - v_charge, 'college_lead', v_acq, 'College enquiry acquired');
        END IF;
    END IF;
    UPDATE catalog.college_lead_requests SET status = 'acquired' WHERE id = p_request;
    RETURN jsonb_build_object('ok', true, 'acquisition_id', v_acq, 'charge_credits', v_charge);
END $$;

-- Partner evidence submission (public, verified against the partner's own
-- application email + kind): opens/reuses the KYC case and records the file.
CREATE OR REPLACE FUNCTION system.fn_partner_submit_evidence(
    p_kind TEXT, p_email public.citext, p_document_type TEXT,
    p_object_key TEXT, p_file_name TEXT, p_content_type TEXT, p_file_size BIGINT,
    p_quarantine BOOLEAN, p_reason TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, public, pg_temp
AS $$
DECLARE
    v_app   UUID;
    v_case  UUID;
    v_id    UUID;
BEGIN
    IF p_kind NOT IN ('college', 'guide', 'learning', 'career') OR p_email IS NULL OR p_email = '' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    IF p_document_type NOT IN ('identity', 'registration', 'authorisation', 'agreement', 'selfie', 'location', 'other') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    SELECT id INTO v_app FROM system.partner_applications
     WHERE kind = p_kind AND applicant_email = p_email AND status <> 'rejected'
     ORDER BY created_at DESC LIMIT 1;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    SELECT id INTO v_case FROM system.partner_kyc_cases
     WHERE partner_kind = p_kind AND partner_email = p_email AND status <> 'rejected'
     ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO system.partner_kyc_cases (partner_kind, partner_email, application_id)
        VALUES (p_kind, p_email, v_app) RETURNING id INTO v_case;
    ELSIF EXISTS (SELECT 1 FROM system.partner_kyc_cases WHERE id = v_case AND status = 'correction_requested') THEN
        UPDATE system.partner_kyc_cases SET status = 'pending', updated_at = now() WHERE id = v_case;
    END IF;
    IF NOT p_quarantine THEN
        UPDATE system.partner_kyc_evidence
           SET is_current = false, updated_at = now()
         WHERE case_id = v_case AND document_type = p_document_type AND is_current AND NOT quarantine;
    END IF;
    INSERT INTO system.partner_kyc_evidence
        (case_id, document_type, object_key, file_name, content_type, file_size,
         is_current, is_verified, quarantine, quarantine_reason)
    VALUES (v_case, p_document_type, p_object_key, left(coalesce(p_file_name, ''), 255),
            coalesce(p_content_type, ''), greatest(coalesce(p_file_size, 0), 0),
            (NOT p_quarantine), false, p_quarantine, left(coalesce(p_reason, ''), 500))
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('ok', true, 'case_id', v_case, 'evidence_id', v_id, 'quarantined', p_quarantine);
END $$;
GRANT EXECUTE ON FUNCTION system.fn_partner_submit_evidence(TEXT, public.citext, TEXT, TEXT, TEXT, TEXT, BIGINT, BOOLEAN, TEXT) TO aarvethu_app;

-- Partner publication content version submission (pending admin moderation).
CREATE OR REPLACE FUNCTION system.fn_partner_publication_submit(
    p_kind TEXT, p_email public.citext, p_version TEXT, p_content JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, public, pg_temp
AS $$
DECLARE
    v_id UUID;
BEGIN
    IF p_kind NOT IN ('college', 'guide', 'learning', 'career') OR p_email IS NULL OR p_email = '' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    IF p_version IS NULL OR char_length(trim(p_version)) NOT BETWEEN 1 AND 64 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM system.partner_applications
                    WHERE kind = p_kind AND applicant_email = p_email AND status <> 'rejected') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    BEGIN
        INSERT INTO system.partner_publications (partner_kind, partner_email, content_version, content)
        VALUES (p_kind, p_email, trim(p_version), coalesce(p_content, '{}'::jsonb))
        RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'duplicate');
    END;
    RETURN jsonb_build_object('ok', true, 'publication_id', v_id);
END $$;
GRANT EXECUTE ON FUNCTION system.fn_partner_publication_submit(TEXT, public.citext, TEXT, JSONB) TO aarvethu_app;

-- Student consent-backed enquiry for a college (feeds COLL-LEAD-ACQUIRE).
CREATE OR REPLACE FUNCTION catalog.fn_student_create_lead_request(
    p_college UUID, p_message TEXT, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, pg_temp
AS $$
DECLARE
    v_role   TEXT;
    v_code   TEXT;
    v_id     UUID;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    v_code := '';
    IF v_role <> 'student' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM catalog.colleges WHERE id = p_college) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    IF p_message IS NULL OR char_length(trim(p_message)) = 0 OR char_length(p_message) > 2000 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    INSERT INTO catalog.college_lead_requests (college_id, student_id, student_code, message)
    VALUES (p_college, p_actor, coalesce(v_code, ''), trim(p_message))
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('ok', true, 'request_id', v_id);
END $$;
GRANT EXECUTE ON FUNCTION catalog.fn_student_create_lead_request(UUID, TEXT, UUID) TO aarvethu_app;

-- Guide lead reply (GUIDE-LEAD-REPLY): refused when consent is revoked.
CREATE OR REPLACE FUNCTION crm.fn_guide_reply_lead(
    p_lead UUID, p_guide UUID, p_message TEXT, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, platform, pg_temp
AS $$
DECLARE
    v_role      TEXT;
    v_acq       UUID;
    v_student   UUID;
    v_revoked   BOOLEAN;
    v_reply     UUID;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    IF v_role <> 'guide' OR p_actor IS DISTINCT FROM p_guide THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    IF p_message IS NULL OR char_length(trim(p_message)) = 0 OR char_length(p_message) > 2000 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    SELECT a.id, l.student_id INTO v_acq, v_student
      FROM crm.lead_acquisitions a
      JOIN crm.leads l ON l.id = a.lead_id
     WHERE a.lead_id = p_lead AND a.guide_id = p_guide;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    SELECT EXISTS (
        SELECT 1 FROM crm.access_grants
         WHERE student_id = v_student AND guide_id = p_guide
           AND (granted = false OR revoked_at IS NOT NULL OR (expires_at IS NOT NULL AND expires_at < now()))
    ) INTO v_revoked;
    IF v_revoked THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'consent_revoked');
    END IF;
    INSERT INTO crm.guide_lead_replies (lead_id, acquisition_id, guide_id, message)
    VALUES (p_lead, v_acq, p_guide, trim(p_message)) RETURNING id INTO v_reply;
    UPDATE crm.leads SET stage = 'contacted' WHERE id = p_lead AND stage = 'new';
    INSERT INTO crm.lead_sla_events (lead_id, guide_id, event_code, detail)
    VALUES (p_lead, p_guide, 'guide_reply_recorded', left(trim(p_message), 200));
    INSERT INTO engagement.notifications (user_email, text, event_code)
    SELECT l.student_email,
           'Your guide replied to your enquiry and recorded contact.',
           'guide_lead_reply'
      FROM crm.leads l
     WHERE l.id = p_lead AND l.student_email IS NOT NULL AND l.student_email::text <> '';
    RETURN jsonb_build_object('ok', true, 'reply_id', v_reply);
END $$;

-- Guide conversion (GUIDE-CRM-CONVERT): only verified confirmation, won once.
CREATE OR REPLACE FUNCTION crm.fn_guide_convert_lead(
    p_lead UUID, p_guide UUID, p_outcome TEXT, p_reference TEXT, p_notes TEXT, p_actor UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, platform, admissions, pg_temp
AS $$
DECLARE
    v_role      TEXT;
    v_acq       UUID;
    v_exists    UUID;
    v_student   UUID;
    v_conv      UUID;
BEGIN
    SELECT role::text INTO v_role FROM platform.users WHERE id = p_actor;
    IF v_role <> 'guide' OR p_actor IS DISTINCT FROM p_guide THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'forbidden');
    END IF;
    IF p_outcome NOT IN ('admission_confirmed', 'not_converted') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
    END IF;
    IF p_outcome = 'admission_confirmed' AND (p_reference IS NULL OR char_length(trim(p_reference)) < 4) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'verification_required');
    END IF;
    IF p_outcome = 'admission_confirmed' THEN
        SELECT l.student_id INTO v_student FROM crm.leads l WHERE l.id = p_lead;
        IF v_student IS NULL OR NOT (
            EXISTS (SELECT 1 FROM admissions.applications a
                     WHERE a.student_id = v_student
                       AND (a.id::text = trim(p_reference) OR a.app_number = trim(p_reference))
                       AND a.status::text IN ('confirmed', 'accepted', 'paid')) OR
            EXISTS (SELECT 1 FROM crm.guide_external_admissions e
                     WHERE e.student_user_id = v_student
                       AND e.id::text = trim(p_reference)
                       AND e.status IN ('verified', 'approved', 'confirmed'))
        ) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'verification_required');
        END IF;
    END IF;
    SELECT id INTO v_acq FROM crm.lead_acquisitions WHERE lead_id = p_lead AND guide_id = p_guide;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;
    SELECT id INTO v_exists FROM crm.guide_lead_conversions WHERE lead_id = p_lead;
    IF v_exists IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'already_converted');
    END IF;
    INSERT INTO crm.guide_lead_conversions (lead_id, acquisition_id, guide_id, outcome, reference, notes)
    VALUES (p_lead, v_acq, p_guide, p_outcome, coalesce(trim(p_reference), ''), coalesce(left(p_notes, 2000), ''))
    RETURNING id INTO v_conv;
    IF p_outcome = 'admission_confirmed' THEN
        UPDATE crm.leads SET status = 'acquired', stage = 'won' WHERE id = p_lead;
    ELSE
        UPDATE crm.leads SET stage = 'lost' WHERE id = p_lead AND stage <> 'won';
    END IF;
    INSERT INTO crm.lead_sla_events (lead_id, guide_id, event_code, detail)
    VALUES (p_lead, p_guide, 'conversion_recorded', p_outcome);
    RETURN jsonb_build_object('ok', true, 'conversion_id', v_conv, 'outcome', p_outcome);
END $$;

GRANT EXECUTE ON FUNCTION system.fn_partner_kyc_open(TEXT, public.citext, UUID, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_partner_kyc_support_recommend(UUID, TEXT, TEXT, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_partner_kyc_decide(UUID, TEXT, TEXT, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION system.fn_partner_publication_decide(UUID, TEXT, TEXT, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_college_acquire_lead(UUID, UUID, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_reply_lead(UUID, UUID, TEXT, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION crm.fn_guide_convert_lead(UUID, UUID, TEXT, TEXT, TEXT, UUID) TO aarvethu_app;

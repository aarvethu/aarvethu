-- 150_v4_wave7_learning_hub_and_benefits.sql
-- Wave 7 Learning Hub + Student Benefits + public certificate verification:
-- provider evidence (KYC), versioned moderated courses and offers, enrolments
-- with verified free/paid access, claim tokens, certificates, enquiries,
-- provider refunds with success-fee adjustment. RLS-enforced; learning partner
-- rows are scoped to the partner email and student rows to the student id.

CREATE SCHEMA IF NOT EXISTS learning;

CREATE TABLE IF NOT EXISTS learning.partners (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_email          TEXT NOT NULL UNIQUE CHECK (char_length(btrim(partner_email)) BETWEEN 3 AND 320),
    org_name               TEXT NOT NULL CHECK (char_length(btrim(org_name)) BETWEEN 2 AND 160),
    registration_evidence  TEXT NOT NULL CHECK (char_length(btrim(registration_evidence)) BETWEEN 3 AND 512),
    authority_evidence     TEXT NOT NULL CHECK (char_length(btrim(authority_evidence)) BETWEEN 3 AND 512),
    issuer_evidence        TEXT NOT NULL DEFAULT '' CHECK (char_length(issuer_evidence) <= 512),
    claims_issuer          BOOLEAN NOT NULL DEFAULT false,
    status                 TEXT NOT NULL DEFAULT 'pending_review'
                             CHECK (status IN ('pending_review', 'approved', 'rejected')),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS learning.courses (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_email         TEXT NOT NULL,
    partner_org           TEXT NOT NULL,
    programme             TEXT NOT NULL CHECK (char_length(btrim(programme)) BETWEEN 2 AND 160),
    syllabus              TEXT NOT NULL CHECK (char_length(btrim(syllabus)) BETWEEN 5 AND 4000),
    batch                 TEXT NOT NULL CHECK (char_length(btrim(batch)) BETWEEN 2 AND 120),
    eligibility           TEXT NOT NULL CHECK (char_length(btrim(eligibility)) BETWEEN 2 AND 1000),
    mode                  TEXT NOT NULL CHECK (mode IN ('classroom', 'online', 'hybrid')),
    fee_minor             INT NOT NULL CHECK (fee_minor >= 0 AND fee_minor <= 100000000),
    discount_minor        INT NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
    final_fee_minor       INT NOT NULL CHECK (final_fee_minor >= 0),
    certificate_available BOOLEAN NOT NULL DEFAULT false,
    certificate_issuer    TEXT NOT NULL DEFAULT '' CHECK (char_length(certificate_issuer) <= 200),
    refund_terms          TEXT NOT NULL CHECK (char_length(btrim(refund_terms)) BETWEEN 2 AND 2000),
    version               INT NOT NULL CHECK (version >= 1),
    status                TEXT NOT NULL DEFAULT 'pending_moderation'
                            CHECK (status IN ('draft', 'pending_moderation', 'published', 'rejected')),
    moderation_note       TEXT NOT NULL DEFAULT '' CHECK (char_length(moderation_note) <= 1000),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (final_fee_minor = fee_minor - discount_minor),
    CHECK (certificate_available = false OR char_length(btrim(certificate_issuer)) BETWEEN 2 AND 200),
    UNIQUE (partner_email, programme, version)
);
CREATE INDEX IF NOT EXISTS idx_learning_courses_status ON learning.courses (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_courses_partner ON learning.courses (partner_email);

CREATE TABLE IF NOT EXISTS learning.offers (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_email      TEXT NOT NULL,
    course_id          UUID NOT NULL REFERENCES learning.courses(id) ON DELETE CASCADE,
    eligibility        TEXT NOT NULL CHECK (char_length(btrim(eligibility)) BETWEEN 2 AND 1000),
    price_minor        INT NOT NULL CHECK (price_minor >= 0 AND price_minor <= 100000000),
    discount_minor     INT NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
    final_price_minor  INT NOT NULL CHECK (final_price_minor >= 0),
    claim_limit        INT NOT NULL CHECK (claim_limit BETWEEN 1 AND 100000),
    claimed_count      INT NOT NULL DEFAULT 0 CHECK (claimed_count >= 0),
    expires_at         TIMESTAMPTZ NOT NULL,
    status             TEXT NOT NULL DEFAULT 'pending_moderation'
                         CHECK (status IN ('pending_moderation', 'published', 'rejected', 'expired')),
    moderation_note    TEXT NOT NULL DEFAULT '' CHECK (char_length(moderation_note) <= 1000),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (final_price_minor = price_minor - discount_minor),
    CHECK (claimed_count <= claim_limit)
);
CREATE INDEX IF NOT EXISTS idx_learning_offers_status ON learning.offers (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_learning_offers_course ON learning.offers (course_id);

CREATE TABLE IF NOT EXISTS learning.enrolments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id         UUID NOT NULL REFERENCES learning.courses(id) ON DELETE CASCADE,
    offer_id          UUID REFERENCES learning.offers(id) ON DELETE SET NULL,
    partner_email     TEXT NOT NULL,
    student_id        UUID NOT NULL,
    student_email     TEXT NOT NULL,
    kind              TEXT NOT NULL DEFAULT 'free' CHECK (kind IN ('free', 'paid')),
    payment_ref       TEXT NOT NULL DEFAULT '' CHECK (char_length(payment_ref) <= 200),
    payment_verified  BOOLEAN NOT NULL DEFAULT false,
    status            TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'active', 'refunded')),
    access_info       TEXT NOT NULL DEFAULT '' CHECK (char_length(access_info) <= 1000),
    invoice_event_at  TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (course_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_learning_enrolments_partner ON learning.enrolments (partner_email);
CREATE INDEX IF NOT EXISTS idx_learning_enrolments_student ON learning.enrolments (student_id);

CREATE TABLE IF NOT EXISTS learning.offer_claims (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offer_id       UUID NOT NULL REFERENCES learning.offers(id) ON DELETE CASCADE,
    course_id      UUID NOT NULL REFERENCES learning.courses(id) ON DELETE CASCADE,
    student_id     UUID NOT NULL,
    student_email  TEXT NOT NULL,
    claim_token    TEXT NOT NULL UNIQUE,
    terms          JSONB NOT NULL CHECK (jsonb_typeof(terms) = 'object'),
    expires_at     TIMESTAMPTZ NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (offer_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_learning_claims_student ON learning.offer_claims (student_id);

CREATE TABLE IF NOT EXISTS learning.certificates (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrolment_id      UUID NOT NULL UNIQUE REFERENCES learning.enrolments(id) ON DELETE CASCADE,
    partner_email     TEXT NOT NULL,
    course_id         UUID NOT NULL REFERENCES learning.courses(id) ON DELETE CASCADE,
    student_id        UUID NOT NULL,
    student_email     TEXT NOT NULL,
    issuer            TEXT NOT NULL CHECK (char_length(btrim(issuer)) BETWEEN 2 AND 200),
    verification_ref  TEXT NOT NULL UNIQUE CHECK (char_length(verification_ref) BETWEEN 8 AND 64),
    status            TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'revoked')),
    completion_note   TEXT NOT NULL DEFAULT '' CHECK (char_length(completion_note) <= 1000),
    issued_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_certificates_partner ON learning.certificates (partner_email);

CREATE TABLE IF NOT EXISTS learning.enquiries (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id      UUID NOT NULL REFERENCES learning.courses(id) ON DELETE CASCADE,
    partner_email  TEXT NOT NULL,
    student_id     UUID NOT NULL,
    student_email  TEXT NOT NULL,
    message        TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 5 AND 2000),
    consent        BOOLEAN NOT NULL CHECK (consent),
    reference      TEXT NOT NULL UNIQUE CHECK (char_length(reference) BETWEEN 8 AND 64),
    status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'responded', 'closed')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_enquiries_student ON learning.enquiries (student_id);
CREATE INDEX IF NOT EXISTS idx_learning_enquiries_partner ON learning.enquiries (partner_email);

CREATE TABLE IF NOT EXISTS learning.refunds (
    id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrolment_id                  UUID NOT NULL UNIQUE REFERENCES learning.enrolments(id) ON DELETE CASCADE,
    partner_email                 TEXT NOT NULL,
    amount_minor                  INT NOT NULL CHECK (amount_minor > 0),
    provider_refund_ref           TEXT NOT NULL CHECK (char_length(btrim(provider_refund_ref)) BETWEEN 3 AND 200),
    reason                        TEXT NOT NULL DEFAULT '' CHECK (char_length(reason) <= 1000),
    success_fee_adjustment_minor  INT NOT NULL CHECK (success_fee_adjustment_minor >= 0),
    recorded_by                   TEXT NOT NULL,
    created_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE learning.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.partners FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_partners_owner ON learning.partners;
CREATE POLICY learning_partners_owner ON learning.partners
    FOR ALL USING (current_setting('app.current_user_email', true) = partner_email)
    WITH CHECK (current_setting('app.current_user_email', true) = partner_email);
DROP POLICY IF EXISTS learning_partners_admin ON learning.partners;
CREATE POLICY learning_partners_admin ON learning.partners
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));
DROP POLICY IF EXISTS learning_partners_published_read ON learning.partners;
CREATE POLICY learning_partners_published_read ON learning.partners
    FOR SELECT USING (status = 'approved');

ALTER TABLE learning.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.courses FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_courses_owner ON learning.courses;
CREATE POLICY learning_courses_owner ON learning.courses
    FOR ALL USING (current_setting('app.current_user_email', true) = partner_email)
    WITH CHECK (current_setting('app.current_user_email', true) = partner_email);
DROP POLICY IF EXISTS learning_courses_published_read ON learning.courses;
CREATE POLICY learning_courses_published_read ON learning.courses
    FOR SELECT USING (status = 'published');
DROP POLICY IF EXISTS learning_courses_admin ON learning.courses;
CREATE POLICY learning_courses_admin ON learning.courses
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE learning.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.offers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_offers_owner ON learning.offers;
CREATE POLICY learning_offers_owner ON learning.offers
    FOR ALL USING (current_setting('app.current_user_email', true) = partner_email)
    WITH CHECK (current_setting('app.current_user_email', true) = partner_email);
DROP POLICY IF EXISTS learning_offers_published_read ON learning.offers;
CREATE POLICY learning_offers_published_read ON learning.offers
    FOR SELECT USING (status = 'published');
DROP POLICY IF EXISTS learning_offers_admin ON learning.offers;
CREATE POLICY learning_offers_admin ON learning.offers
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE learning.enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.enrolments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_enrolments_student ON learning.enrolments;
CREATE POLICY learning_enrolments_student ON learning.enrolments
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    );
DROP POLICY IF EXISTS learning_enrolments_partner ON learning.enrolments;
CREATE POLICY learning_enrolments_partner ON learning.enrolments
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'learning'
        AND partner_email = current_setting('app.current_user_email', true)
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'learning'
        AND partner_email = current_setting('app.current_user_email', true)
    );
DROP POLICY IF EXISTS learning_enrolments_admin ON learning.enrolments;
CREATE POLICY learning_enrolments_admin ON learning.enrolments
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE learning.offer_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.offer_claims FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_claims_student ON learning.offer_claims;
CREATE POLICY learning_claims_student ON learning.offer_claims
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    );
DROP POLICY IF EXISTS learning_claims_partner_read ON learning.offer_claims;
CREATE POLICY learning_claims_partner_read ON learning.offer_claims
    FOR SELECT USING (
        current_setting('app.current_user_role', true) IN ('learning', 'admin', 'support')
    );
DROP POLICY IF EXISTS learning_claims_admin ON learning.offer_claims;
CREATE POLICY learning_claims_admin ON learning.offer_claims
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE learning.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.certificates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_certificates_partner ON learning.certificates;
CREATE POLICY learning_certificates_partner ON learning.certificates
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'learning'
        AND partner_email = current_setting('app.current_user_email', true)
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'learning'
        AND partner_email = current_setting('app.current_user_email', true)
    );
DROP POLICY IF EXISTS learning_certificates_student_read ON learning.certificates;
CREATE POLICY learning_certificates_student_read ON learning.certificates
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    );
DROP POLICY IF EXISTS learning_certificates_public_verify ON learning.certificates;
CREATE POLICY learning_certificates_public_verify ON learning.certificates
    FOR SELECT USING (status = 'issued' AND NULLIF(current_setting('app.current_user_id', true), '') IS NULL);
DROP POLICY IF EXISTS learning_certificates_admin ON learning.certificates;
CREATE POLICY learning_certificates_admin ON learning.certificates
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE learning.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.enquiries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_enquiries_student ON learning.enquiries;
CREATE POLICY learning_enquiries_student ON learning.enquiries
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        AND consent = true
    );
DROP POLICY IF EXISTS learning_enquiries_partner_read ON learning.enquiries;
CREATE POLICY learning_enquiries_partner_read ON learning.enquiries
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'learning'
        AND partner_email = current_setting('app.current_user_email', true)
        AND consent = true
    );
DROP POLICY IF EXISTS learning_enquiries_admin ON learning.enquiries;
CREATE POLICY learning_enquiries_admin ON learning.enquiries
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE learning.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning.refunds FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learning_refunds_partner ON learning.refunds;
CREATE POLICY learning_refunds_partner ON learning.refunds
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'learning'
        AND partner_email = current_setting('app.current_user_email', true)
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'learning'
        AND partner_email = current_setting('app.current_user_email', true)
    );
DROP POLICY IF EXISTS learning_refunds_student_read ON learning.refunds;
CREATE POLICY learning_refunds_student_read ON learning.refunds
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND EXISTS (
            SELECT 1 FROM learning.enrolments e
             WHERE e.id = enrolment_id
               AND e.student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        )
    );
DROP POLICY IF EXISTS learning_refunds_admin ON learning.refunds;
CREATE POLICY learning_refunds_admin ON learning.refunds
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

CREATE OR REPLACE FUNCTION learning.fn_redeem_offer(
    p_offer UUID, p_student UUID, p_email TEXT
) RETURNS TABLE (
    claim_id UUID, claim_token TEXT, course_id UUID, programme TEXT, partner_org TEXT,
    final_price_minor INT, claim_limit INT, expires_at TIMESTAMPTZ, refuse TEXT
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = learning, public, pg_temp
AS $$
DECLARE
    v RECORD;
    v_id UUID;
    v_token TEXT;
BEGIN
    SELECT o.status, o.course_id, c.programme, c.partner_org, o.final_price_minor,
           o.claim_limit, o.claimed_count, o.expires_at
      INTO v
      FROM learning.offers o JOIN learning.courses c ON c.id = o.course_id
     WHERE o.id = p_offer FOR UPDATE OF o;
    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::uuid, NULL::text, NULL::text, NULL::int, NULL::int, NULL::timestamptz, 'not_found'::text;
        RETURN;
    END IF;
    IF v.status <> 'published' THEN
        RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::uuid, NULL::text, NULL::text, NULL::int, NULL::int, NULL::timestamptz, 'not_published'::text;
        RETURN;
    END IF;
    IF v.expires_at <= now() THEN
        RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::uuid, NULL::text, NULL::text, NULL::int, NULL::int, NULL::timestamptz, 'offer_expired'::text;
        RETURN;
    END IF;
    IF v.claimed_count >= v.claim_limit THEN
        RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::uuid, NULL::text, NULL::text, NULL::int, NULL::int, NULL::timestamptz, 'offer_exhausted'::text;
        RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM learning.offer_claims k WHERE k.offer_id = p_offer AND k.student_id = p_student) THEN
        RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::uuid, NULL::text, NULL::text, NULL::int, NULL::int, NULL::timestamptz, 'offer_already_claimed'::text;
        RETURN;
    END IF;
    UPDATE learning.offers SET claimed_count = claimed_count + 1, updated_at = now() WHERE id = p_offer;
    v_token := 'ARV-CLAIM-' || upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 16));
    INSERT INTO learning.offer_claims (offer_id, course_id, student_id, student_email, claim_token, terms, expires_at)
    VALUES (p_offer, v.course_id, p_student, p_email, v_token,
            jsonb_build_object('programme', v.programme, 'partner_org', v.partner_org,
                               'final_price_minor', v.final_price_minor, 'claim_limit', v.claim_limit),
            v.expires_at)
    RETURNING id INTO v_id;
    RETURN QUERY SELECT v_id, v_token, v.course_id, v.programme, v.partner_org,
                        v.final_price_minor, v.claim_limit, v.expires_at, ''::text;
END;
$$;

GRANT USAGE ON SCHEMA learning TO aarvethu_app;
GRANT EXECUTE ON FUNCTION learning.fn_redeem_offer(UUID, UUID, TEXT) TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    learning.partners,
    learning.courses,
    learning.offers,
    learning.enrolments,
    learning.offer_claims,
    learning.certificates,
    learning.enquiries,
    learning.refunds
    TO aarvethu_app;

INSERT INTO system.module_releases (module_key, enabled, reason) VALUES
    ('learning_hub', false, 'Deferred: learning partners not live'),
    ('student_benefits', false, 'Deferred: verified schemes not onboarded')
ON CONFLICT (module_key) DO NOTHING;

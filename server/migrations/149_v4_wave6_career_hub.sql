-- 149_v4_wave6_career_hub.sql
-- Wave 6 Career Hub: employer evidence (KYC), moderated opportunities,
-- consented student applications, interviews, offers, student offer response
-- and verified joining. Every table is RLS-enforced; career partner rows are
-- scoped to the signed-in partner email and student rows to the student id.

CREATE SCHEMA IF NOT EXISTS career;

CREATE TABLE IF NOT EXISTS career.employer_profiles (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_email        TEXT NOT NULL CHECK (char_length(btrim(partner_email)) BETWEEN 3 AND 320),
    company_name         TEXT NOT NULL CHECK (char_length(btrim(company_name)) BETWEEN 2 AND 160),
    enterprise_evidence  TEXT NOT NULL CHECK (char_length(btrim(enterprise_evidence)) BETWEEN 3 AND 512),
    authority_evidence   TEXT NOT NULL CHECK (char_length(btrim(authority_evidence)) BETWEEN 3 AND 512),
    mandate_evidence     TEXT NOT NULL DEFAULT '' CHECK (char_length(mandate_evidence) <= 512),
    status               TEXT NOT NULL DEFAULT 'pending_review'
                            CHECK (status IN ('pending_review', 'approved', 'rejected')),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (partner_email)
);

CREATE TABLE IF NOT EXISTS career.opportunities (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employer_email                  TEXT NOT NULL,
    employer_id                     UUID REFERENCES career.employer_profiles(id) ON DELETE SET NULL,
    title                           TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
    kind                            TEXT NOT NULL CHECK (kind IN ('internship', 'job', 'part_time', 'volunteer')),
    eligibility                     TEXT NOT NULL CHECK (char_length(btrim(eligibility)) BETWEEN 2 AND 1000),
    compensation_status             TEXT NOT NULL CHECK (compensation_status IN ('paid', 'stipend', 'unpaid')),
    compensation_detail             TEXT NOT NULL DEFAULT '' CHECK (char_length(compensation_detail) <= 200),
    vacancies                       INT NOT NULL CHECK (vacancies BETWEEN 1 AND 1000),
    application_deadline            DATE NOT NULL,
    selection_terms                 TEXT NOT NULL CHECK (char_length(btrim(selection_terms)) BETWEEN 2 AND 1000),
    requires_recruitment_fee        BOOLEAN NOT NULL DEFAULT false CHECK (NOT requires_recruitment_fee),
    mode                            TEXT NOT NULL CHECK (mode IN ('onsite', 'remote', 'hybrid')),
    location                        TEXT NOT NULL CHECK (char_length(btrim(location)) BETWEEN 2 AND 160),
    skills                          TEXT[] NOT NULL DEFAULT '{}',
    status                          TEXT NOT NULL DEFAULT 'pending_moderation'
                                      CHECK (status IN ('pending_moderation', 'published', 'rejected', 'closed')),
    moderation_note                 TEXT NOT NULL DEFAULT '' CHECK (char_length(moderation_note) <= 1000),
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at                    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_career_opportunities_status ON career.opportunities (status, application_deadline);
CREATE INDEX IF NOT EXISTS idx_career_opportunities_employer ON career.opportunities (employer_email);

CREATE TABLE IF NOT EXISTS career.applications (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    opportunity_id   UUID NOT NULL REFERENCES career.opportunities(id) ON DELETE CASCADE,
    student_id       UUID NOT NULL,
    student_email    TEXT NOT NULL,
    resume_summary   TEXT NOT NULL CHECK (char_length(btrim(resume_summary)) BETWEEN 10 AND 4000),
    consent          BOOLEAN NOT NULL CHECK (consent),
    stage            TEXT NOT NULL DEFAULT 'submitted'
                       CHECK (stage IN ('submitted', 'shortlisted', 'interview', 'offer', 'hired', 'rejected')),
    stage_history    JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(stage_history) = 'array'),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (opportunity_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_career_applications_student ON career.applications (student_id);

CREATE TABLE IF NOT EXISTS career.interviews (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES career.applications(id) ON DELETE CASCADE,
    scheduled_at   TIMESTAMPTZ NOT NULL,
    mode           TEXT NOT NULL CHECK (mode IN ('video', 'phone', 'onsite')),
    venue_or_link  TEXT NOT NULL CHECK (char_length(btrim(venue_or_link)) BETWEEN 3 AND 512),
    status         TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled', 'completed')),
    created_by     TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_career_interviews_application ON career.interviews (application_id);

CREATE TABLE IF NOT EXISTS career.offers (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL UNIQUE REFERENCES career.applications(id) ON DELETE CASCADE,
    role_title     TEXT NOT NULL CHECK (char_length(btrim(role_title)) BETWEEN 2 AND 160),
    compensation   TEXT NOT NULL CHECK (char_length(btrim(compensation)) BETWEEN 1 AND 160),
    start_date     DATE NOT NULL,
    expires_at     TIMESTAMPTZ NOT NULL,
    status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
    responded_at   TIMESTAMPTZ,
    created_by     TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS career.joining_verifications (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offer_id      UUID NOT NULL UNIQUE REFERENCES career.offers(id) ON DELETE CASCADE,
    evidence      TEXT NOT NULL CHECK (char_length(btrim(evidence)) BETWEEN 5 AND 2000),
    verified_by   TEXT NOT NULL,
    verified_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE career.employer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE career.employer_profiles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS career_employer_profiles_owner ON career.employer_profiles;
CREATE POLICY career_employer_profiles_owner ON career.employer_profiles
    FOR ALL USING (current_setting('app.current_user_email', true) = partner_email)
    WITH CHECK (current_setting('app.current_user_email', true) = partner_email);
DROP POLICY IF EXISTS career_employer_profiles_admin ON career.employer_profiles;
CREATE POLICY career_employer_profiles_admin ON career.employer_profiles
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE career.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE career.opportunities FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS career_opportunities_owner ON career.opportunities;
CREATE POLICY career_opportunities_owner ON career.opportunities
    FOR ALL USING (current_setting('app.current_user_email', true) = employer_email)
    WITH CHECK (current_setting('app.current_user_email', true) = employer_email);
DROP POLICY IF EXISTS career_opportunities_published_read ON career.opportunities;
CREATE POLICY career_opportunities_published_read ON career.opportunities
    FOR SELECT USING (status = 'published');
DROP POLICY IF EXISTS career_opportunities_admin ON career.opportunities;
CREATE POLICY career_opportunities_admin ON career.opportunities
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE career.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE career.applications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS career_applications_student ON career.applications;
CREATE POLICY career_applications_student ON career.applications
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    ) WITH CHECK (
        current_setting('app.current_user_role', true) = 'student'
        AND student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        AND consent = true
    );
DROP POLICY IF EXISTS career_applications_employer_read ON career.applications;
CREATE POLICY career_applications_employer_read ON career.applications
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'career'
        AND consent = true
        AND EXISTS (
            SELECT 1 FROM career.opportunities o
             WHERE o.id = opportunity_id
               AND o.employer_email = current_setting('app.current_user_email', true)
        )
    );
DROP POLICY IF EXISTS career_applications_employer_update ON career.applications;
CREATE POLICY career_applications_employer_update ON career.applications
    FOR UPDATE USING (
        current_setting('app.current_user_role', true) = 'career'
        AND consent = true
        AND EXISTS (
            SELECT 1 FROM career.opportunities o
             WHERE o.id = opportunity_id
               AND o.employer_email = current_setting('app.current_user_email', true)
        )
    ) WITH CHECK (consent = true);
DROP POLICY IF EXISTS career_applications_admin ON career.applications;
CREATE POLICY career_applications_admin ON career.applications
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE career.interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE career.interviews FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS career_interviews_employer ON career.interviews;
CREATE POLICY career_interviews_employer ON career.interviews
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'career'
        AND EXISTS (
            SELECT 1 FROM career.applications a
              JOIN career.opportunities o ON o.id = a.opportunity_id
             WHERE a.id = application_id AND a.consent = true
               AND o.employer_email = current_setting('app.current_user_email', true)
        )
    ) WITH CHECK (current_setting('app.current_user_role', true) = 'career');
DROP POLICY IF EXISTS career_interviews_student_read ON career.interviews;
CREATE POLICY career_interviews_student_read ON career.interviews
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND EXISTS (
            SELECT 1 FROM career.applications a
             WHERE a.id = application_id
               AND a.student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        )
    );
DROP POLICY IF EXISTS career_interviews_admin ON career.interviews;
CREATE POLICY career_interviews_admin ON career.interviews
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE career.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE career.offers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS career_offers_employer ON career.offers;
CREATE POLICY career_offers_employer ON career.offers
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'career'
        AND EXISTS (
            SELECT 1 FROM career.applications a
              JOIN career.opportunities o ON o.id = a.opportunity_id
             WHERE a.id = application_id AND a.consent = true
               AND o.employer_email = current_setting('app.current_user_email', true)
        )
    ) WITH CHECK (current_setting('app.current_user_role', true) = 'career');
DROP POLICY IF EXISTS career_offers_student_read ON career.offers;
CREATE POLICY career_offers_student_read ON career.offers
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND EXISTS (
            SELECT 1 FROM career.applications a
             WHERE a.id = application_id
               AND a.student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        )
    );
DROP POLICY IF EXISTS career_offers_student_respond ON career.offers;
CREATE POLICY career_offers_student_respond ON career.offers
    FOR UPDATE USING (
        current_setting('app.current_user_role', true) = 'student'
        AND status = 'pending'
        AND EXISTS (
            SELECT 1 FROM career.applications a
             WHERE a.id = application_id
               AND a.student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        )
    ) WITH CHECK (
        status IN ('accepted', 'declined', 'expired')
        AND EXISTS (
            SELECT 1 FROM career.applications a
             WHERE a.id = application_id
               AND a.student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        )
    );
DROP POLICY IF EXISTS career_offers_admin ON career.offers;
CREATE POLICY career_offers_admin ON career.offers
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE career.joining_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE career.joining_verifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS career_joining_employer ON career.joining_verifications;
CREATE POLICY career_joining_employer ON career.joining_verifications
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'career'
        AND EXISTS (
            SELECT 1 FROM career.offers f
              JOIN career.applications a ON a.id = f.application_id
              JOIN career.opportunities o ON o.id = a.opportunity_id
             WHERE f.id = offer_id AND a.consent = true
               AND o.employer_email = current_setting('app.current_user_email', true)
        )
    ) WITH CHECK (current_setting('app.current_user_role', true) = 'career');
DROP POLICY IF EXISTS career_joining_student_read ON career.joining_verifications;
CREATE POLICY career_joining_student_read ON career.joining_verifications
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'student'
        AND EXISTS (
            SELECT 1 FROM career.offers f
              JOIN career.applications a ON a.id = f.application_id
             WHERE f.id = offer_id
               AND a.student_id::text = NULLIF(current_setting('app.current_user_id', true), '')
        )
    );
DROP POLICY IF EXISTS career_joining_admin ON career.joining_verifications;
CREATE POLICY career_joining_admin ON career.joining_verifications
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

GRANT USAGE ON SCHEMA career TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    career.employer_profiles,
    career.opportunities,
    career.applications,
    career.interviews,
    career.offers,
    career.joining_verifications
    TO aarvethu_app;

INSERT INTO system.module_releases (module_key, enabled, reason) VALUES
    ('career_hub', false, 'Deferred: verified partners not live')
ON CONFLICT (module_key) DO NOTHING;

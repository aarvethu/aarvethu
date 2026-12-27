-- 152_v4_guide_mapping_multistage.sql
-- V4 parity: multi-stage guide-college mappings, unlisted-college requests,
-- canonical cities reference, fee_schedule v2. Forward-only after 151.

-- ═══ 1. crm.guide_college_mappings — multi-stage workflow fields ═══
ALTER TABLE crm.guide_college_mappings
    ADD COLUMN IF NOT EXISTS connection_type        TEXT,
    ADD COLUMN IF NOT EXISTS languages              TEXT[],
    ADD COLUMN IF NOT EXISTS proof_ref              TEXT,
    ADD COLUMN IF NOT EXISTS proof_mime             TEXT,
    ADD COLUMN IF NOT EXISTS proof_size             INTEGER,
    ADD COLUMN IF NOT EXISTS capacity_bucket        TEXT,
    ADD COLUMN IF NOT EXISTS reply_time_bucket      TEXT,
    ADD COLUMN IF NOT EXISTS context_note           TEXT,
    ADD COLUMN IF NOT EXISTS fair_guidance_pledge_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS support_note           TEXT,
    ADD COLUMN IF NOT EXISTS support_recommendation TEXT,
    ADD COLUMN IF NOT EXISTS admin_reason           TEXT,
    ADD COLUMN IF NOT EXISTS cooldown_until         TIMESTAMPTZ;

ALTER TABLE crm.guide_college_mappings
    DROP CONSTRAINT IF EXISTS guide_college_mappings_connection_type_check,
    DROP CONSTRAINT IF EXISTS guide_college_mappings_capacity_bucket_check,
    DROP CONSTRAINT IF EXISTS guide_college_mappings_reply_time_bucket_check,
    DROP CONSTRAINT IF EXISTS guide_college_mappings_context_note_check,
    DROP CONSTRAINT IF EXISTS guide_college_mappings_support_recommendation_check;

ALTER TABLE crm.guide_college_mappings
    ADD CONSTRAINT guide_college_mappings_connection_type_check
        CHECK (connection_type IS NULL OR connection_type IN
               ('alumni_student', 'local_counselor', 'guided_past_admits', 'stream_specialist')),
    ADD CONSTRAINT guide_college_mappings_capacity_bucket_check
        CHECK (capacity_bucket IS NULL OR capacity_bucket IN ('one_to_five', 'six_to_fifteen', 'fifteen_plus')),
    ADD CONSTRAINT guide_college_mappings_reply_time_bucket_check
        CHECK (reply_time_bucket IS NULL OR reply_time_bucket IN ('within_24h', 'one_to_three_days', 'within_a_week')),
    ADD CONSTRAINT guide_college_mappings_context_note_check
        CHECK (context_note IS NULL OR char_length(context_note) BETWEEN 20 AND 200),
    ADD CONSTRAINT guide_college_mappings_support_recommendation_check
        CHECK (support_recommendation IS NULL OR support_recommendation IN
               ('recommend_approve', 'needs_info', 'recommend_reject'));

-- Expand the status machine. Legacy 'pending' stays valid so existing rows and
-- the college verdict route keep working unchanged.
ALTER TABLE crm.guide_college_mappings
    DROP CONSTRAINT IF EXISTS guide_college_mappings_status_check;
ALTER TABLE crm.guide_college_mappings
    ADD CONSTRAINT guide_college_mappings_status_check
        CHECK (status IN (
            'pending', 'pending_support', 'needs_info',
            'recommended_approve', 'recommended_reject',
            'approved', 'rejected'));

-- One active multi-stage request per (guide, college). Legacy rows are
-- 'pending'/'approved'/'rejected' and do not participate.
CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_mapping_active_request
    ON crm.guide_college_mappings (guide_id, college_id)
    WHERE status IN ('pending_support', 'needs_info', 'recommended_approve', 'recommended_reject');

CREATE INDEX IF NOT EXISTS idx_guide_mappings_support_queue
    ON crm.guide_college_mappings (status, created_at DESC)
    WHERE status IN ('pending_support', 'recommended_approve', 'recommended_reject');

-- ═══ 2. crm.guide_mapping_courses — canonical course FKs ═══
CREATE TABLE IF NOT EXISTS crm.guide_mapping_courses (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    mapping_id  UUID        NOT NULL REFERENCES crm.guide_college_mappings(id) ON DELETE CASCADE,
    course_id   UUID        NOT NULL REFERENCES catalog.courses(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_guide_mapping_course UNIQUE (mapping_id, course_id)
);
CREATE INDEX IF NOT EXISTS idx_guide_mapping_courses_mapping
    ON crm.guide_mapping_courses (mapping_id);
CREATE INDEX IF NOT EXISTS idx_guide_mapping_courses_course
    ON crm.guide_mapping_courses (course_id);

ALTER TABLE crm.guide_mapping_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_mapping_courses FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS guide_mapping_courses_guide ON crm.guide_mapping_courses;
CREATE POLICY guide_mapping_courses_guide ON crm.guide_mapping_courses
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'guide'
        AND EXISTS (
            SELECT 1 FROM crm.guide_college_mappings m
            WHERE m.id = guide_mapping_courses.mapping_id
              AND m.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );
DROP POLICY IF EXISTS guide_mapping_courses_college ON crm.guide_mapping_courses;
CREATE POLICY guide_mapping_courses_college ON crm.guide_mapping_courses
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'college'
        AND EXISTS (
            SELECT 1 FROM crm.guide_college_mappings m
            WHERE m.id = guide_mapping_courses.mapping_id
              AND m.college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
        )
    );
DROP POLICY IF EXISTS guide_mapping_courses_admin ON crm.guide_mapping_courses;
CREATE POLICY guide_mapping_courses_admin ON crm.guide_mapping_courses
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- ═══ 3. crm.unlisted_college_requests ═══
CREATE TABLE IF NOT EXISTS crm.unlisted_college_requests (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id            UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_name        TEXT        NOT NULL CHECK (char_length(college_name) BETWEEN 2 AND 160),
    city_district       TEXT        NOT NULL CHECK (char_length(city_district) BETWEEN 2 AND 120),
    course_stream       TEXT        NOT NULL DEFAULT '',
    website_url         TEXT        NOT NULL DEFAULT '',
    status              TEXT        NOT NULL DEFAULT 'pending_support'
                        CHECK (status IN ('pending_support', 'needs_info',
                                          'recommended_approve', 'recommended_reject',
                                          'approved', 'rejected')),
    support_note        TEXT        NOT NULL DEFAULT '',
    support_recommendation TEXT,
    admin_reason        TEXT        NOT NULL DEFAULT '',
    decided_by          CITEXT,
    decided_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unlisted_college_requests_support_recommendation_check
        CHECK (support_recommendation IS NULL OR support_recommendation IN
               ('recommend_approve', 'needs_info', 'recommend_reject'))
);
CREATE INDEX IF NOT EXISTS idx_unlisted_requests_guide
    ON crm.unlisted_college_requests (guide_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_unlisted_requests_queue
    ON crm.unlisted_college_requests (status, created_at DESC);

ALTER TABLE crm.unlisted_college_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.unlisted_college_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS unlisted_requests_guide ON crm.unlisted_college_requests;
CREATE POLICY unlisted_requests_guide ON crm.unlisted_college_requests
    FOR ALL USING (
        current_setting('app.current_user_role', true) = 'guide'
        AND guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
DROP POLICY IF EXISTS unlisted_requests_admin ON crm.unlisted_college_requests;
CREATE POLICY unlisted_requests_admin ON crm.unlisted_college_requests
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- ═══ 4. College verdict policy cannot hijack a multi-stage request ═══
DROP POLICY IF EXISTS guide_mappings_college_update ON crm.guide_college_mappings;
CREATE POLICY guide_mappings_college_update ON crm.guide_college_mappings
    FOR UPDATE USING (
        current_setting('app.current_user_role', true) = 'college'
        AND college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
        AND kind = 'college_authorised'
        AND status = 'pending'
    );

-- ═══ 5. Canonical cities reference (districts already live in 009) ═══
CREATE TABLE IF NOT EXISTS system.reference_cities (
    id              INTEGER  GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    state_name      TEXT     NOT NULL,
    district_name   TEXT     NOT NULL,
    name            TEXT     NOT NULL,
    is_active       BOOLEAN  NOT NULL DEFAULT true,
    CONSTRAINT uq_reference_city UNIQUE (state_name, district_name, name)
);
CREATE INDEX IF NOT EXISTS idx_reference_cities_district
    ON system.reference_cities (district_name);

ALTER TABLE system.reference_cities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS reference_cities_read ON system.reference_cities;
CREATE POLICY reference_cities_read ON system.reference_cities
    FOR SELECT USING (true);
DROP POLICY IF EXISTS reference_cities_admin ON system.reference_cities;
CREATE POLICY reference_cities_admin ON system.reference_cities
    FOR ALL USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

-- ═══ 6. Immutable fee_schedule v2 (₹15 = 1500 paise, flat 60% refund) ═══
UPDATE system.terms_documents SET is_current = false
 WHERE doc_type = 'fee_schedule' AND version = '1.0' AND is_current;
INSERT INTO system.terms_documents (doc_type, version, effective_date, content, published_by, is_current)
VALUES ('fee_schedule', '2.0', '2026-12-27', $doc$AARVETHU Fee & Charges Schedule
Version 2.0 · Effective 27/12/2026

## Platform fee
Students pay a flat AARVETHU platform fee of Rs 15 (1500 paise) per application. It is shown
separately on the receipt and is never bundled into a college's fee.

## Application-fee refund
Where an application-fee refund applies, AARVETHU refunds a flat 60% of the application fee.
No partial percentage is configurable per college.

## Admission-fee refund
Admission-fee refunds carry no fixed percentage: the refundable percentage is recorded per
college and may be null when the college offers no admission refund.

## Refund expiry
Refund requests expire no earlier than 30 days from the application's refund start date.

## Payment gateway
Payments are processed by the configured payment gateway. Every receipt shows the gateway
order reference and the amount in Indian rupees with paise shown as 00 for whole-rupee orders.
$doc$, 'system:migration-152', true)
ON CONFLICT (doc_type, version) DO NOTHING;

-- 098_v4_guide_kyc_and_review.sql
-- V4.0 §02/§07 (user-directed 2026-12-05): guide onboarding is a verified
-- lifecycle, not a flag, and guide quality is a three-way review loop.
--
--   * verification_status drives the guide portal: pending_kyc → in_review →
--     approved | rejected | suspended. `crm.guide_profiles.verified` is kept as
--     a derived mirror (`verified = status = 'approved'`) so every existing
--     reader (search ranking, lead eligibility, badges) keeps working unchanged.
--   * A guide submits KYC documents (same presigned-R2 pattern as the student
--     KYC in 091) and accepts the current guide agreement. Agreement acceptance
--     is versioned, so a material change is a NEW version and re-acceptance,
--     never an in-place edit of an accepted row.
--   * Three-way review: AARVETHU (admin console), a partner college, and a
--     student who was guided each append a verdict. Verdicts are append-only
--     history; the consolidated view is the latest verdict per reviewer role.
--
-- Forward migration only (AGENTS.md §3.10): 041/088 stay untouched. Every
-- statement is idempotent and safe to re-run.

BEGIN;

-- ═══ 1. Guide verification lifecycle ═══
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'crm' AND table_name = 'guide_profiles'
          AND column_name = 'verification_status'
    ) THEN
        CREATE TYPE crm_guide_verification_status AS ENUM (
            'pending_kyc', 'in_review', 'approved', 'rejected', 'suspended'
        );

        ALTER TABLE crm.guide_profiles
            ADD COLUMN verification_status crm_guide_verification_status
                NOT NULL DEFAULT 'pending_kyc',
            ADD COLUMN verification_status_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            ADD COLUMN verification_reason TEXT NOT NULL DEFAULT '',
            ADD COLUMN agreement_version TEXT NOT NULL DEFAULT '',
            ADD COLUMN agreement_accepted_at TIMESTAMPTZ;

        -- Every guide that was already verified keeps that standing; nothing
        -- is retro-actively unverified by this migration.
        UPDATE crm.guide_profiles
           SET verification_status = 'approved',
               verification_status_at = COALESCE(updated_at, now())
         WHERE verified;
    END IF;
END $$;

-- ═══ 2. KYC documents (mirror of student.student_kyc_documents, 091) ═══
CREATE TABLE IF NOT EXISTS crm.guide_kyc_documents (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id      UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    document_type TEXT        NOT NULL
                              CHECK (document_type IN (
                                  'aadhaar', 'pan', 'passport', 'voter_id',
                                  'driving_license', 'degree_certificate',
                                  'experience_proof', 'other')),
    object_key    TEXT        NOT NULL CHECK (char_length(object_key) BETWEEN 1 AND 1024),
    file_name     TEXT        NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 255),
    content_type  TEXT        NOT NULL CHECK (content_type IN (
                                  'application/pdf', 'image/jpeg',
                                  'image/png', 'image/webp')),
    file_size     BIGINT      NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
    is_current    BOOLEAN     NOT NULL DEFAULT FALSE,
    is_verified   BOOLEAN     NOT NULL DEFAULT FALSE,
    verified_at   TIMESTAMPTZ,
    verified_by   UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    review_notes  TEXT        NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_kyc_current
    ON crm.guide_kyc_documents (guide_id)
    WHERE is_current;

CREATE INDEX IF NOT EXISTS idx_guide_kyc_guide_created
    ON crm.guide_kyc_documents (guide_id, created_at DESC);

-- ═══ 3. Versioned agreement acceptance ═══
CREATE TABLE IF NOT EXISTS crm.guide_agreements (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id           UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    agreement_version  TEXT        NOT NULL CHECK (char_length(agreement_version) BETWEEN 1 AND 40),
    accepted_ip        TEXT        NOT NULL DEFAULT '',
    accepted_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (guide_id, agreement_version)
);

-- ═══ 4. Three-way review verdicts (append-only) ═══
CREATE TABLE IF NOT EXISTS crm.guide_review_verdicts (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id         UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    reviewer_role    TEXT        NOT NULL CHECK (reviewer_role IN ('aarvethu', 'college', 'student')),
    reviewer_user_id UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_id       UUID        REFERENCES catalog.colleges(id) ON DELETE SET NULL,
    verdict          TEXT        NOT NULL CHECK (verdict IN ('approve', 'reject', 'flag')),
    notes            TEXT        NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guide_verdicts_guide
    ON crm.guide_review_verdicts (guide_id, created_at DESC);

-- ═══ 5. RLS ═══
ALTER TABLE crm.guide_kyc_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_kyc_documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS guide_kyc_self ON crm.guide_kyc_documents;
CREATE POLICY guide_kyc_self ON crm.guide_kyc_documents
    FOR ALL
    USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

DROP POLICY IF EXISTS guide_kyc_admin ON crm.guide_kyc_documents;
CREATE POLICY guide_kyc_admin ON crm.guide_kyc_documents
    FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE crm.guide_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_agreements FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS guide_agreement_self ON crm.guide_agreements;
CREATE POLICY guide_agreement_self ON crm.guide_agreements
    FOR ALL
    USING (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

DROP POLICY IF EXISTS guide_agreement_admin ON crm.guide_agreements;
CREATE POLICY guide_agreement_admin ON crm.guide_agreements
    FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE crm.guide_review_verdicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_review_verdicts FORCE ROW LEVEL SECURITY;

-- A reviewer sees every verdict on a guide they reviewed; the reviewed guide
-- and staff see the history. Writes are bound to the authenticated reviewer.
DROP POLICY IF EXISTS guide_verdict_read ON crm.guide_review_verdicts;
CREATE POLICY guide_verdict_read ON crm.guide_review_verdicts
    FOR SELECT
    USING (
        reviewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

DROP POLICY IF EXISTS guide_verdict_write ON crm.guide_review_verdicts;
CREATE POLICY guide_verdict_write ON crm.guide_review_verdicts
    FOR INSERT
    WITH CHECK (
        reviewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) IN ('admin', 'support', 'college', 'student')
    );

GRANT SELECT, INSERT, UPDATE, DELETE ON crm.guide_kyc_documents TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON crm.guide_agreements TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON crm.guide_review_verdicts TO aarvethu_app;

COMMIT;

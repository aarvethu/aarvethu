-- 091_student_kyc_documents.sql
-- Student KYC document uploads (user-directed 2026-10-29).
--
-- KYC is OPTIONAL at first: the student may upload a document any time from
-- their profile. It becomes MANDATORY only at offer acceptance, where the
-- client prompts the student when they have no current document. The server
-- deliberately does NOT hard-block offer acceptance (soft gate): the
-- accept-offer response carries `kyc_required` so the client can prompt, but a
-- student is never locked out by a missing document.
--
-- Re-upload semantics (the core requirement): a new upload is a NEW row with
-- `is_current = TRUE`; every previous row for that student is soft-set to
-- `is_current = FALSE` in the same transaction. Old rows (and their R2 objects)
-- are PRESERVED for audit — nothing is deleted. The partial unique index
-- `uq_student_kyc_current` is the authoritative "at most one current document
-- per student" invariant (the service's UPDATE-then-INSERT runs in the request
-- transaction under this constraint).
--
-- Storage: object keys live under `kyc/{user_id}/{unix_millis}-{document_type}.{ext}`
-- in the shared `aarvethu-documents` R2 bucket. The Go server performs the
-- signed Put server-side (the established college-media pattern) after
-- validating size/MIME; the client only ever receives a short-lived presigned
-- GET URL (15 min) for display. Raw object keys are never returned to the
-- browser.
--
-- RLS: ENABLED + FORCED; a student sees/writes only their own rows
-- (`user_id = app.current_user_id`), admin/support may read for verification.
-- This is a plain additive migration: it runs as the app role (which then owns
-- the table), so no owner reassignment/GRANT-to-self churn is required beyond
-- the explicit aarvethu_app grant kept for parity with 038/049/072/074/086.
--
-- Traceability: student documents → this table.
-- server-architecture.md §5.11, docs/client-web-architecture.md §6.1(kyc).

-- ═══ 1. Table ═══
CREATE TABLE student.student_kyc_documents (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    document_type TEXT        NOT NULL
                              CHECK (document_type IN (
                                  'aadhaar', 'pan', 'passport',
                                  'voter_id', 'driving_license', 'other')),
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
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- At most one current document per student (the re-upload invariant).
CREATE UNIQUE INDEX uq_student_kyc_current
    ON student.student_kyc_documents (user_id)
    WHERE is_current;

CREATE INDEX idx_student_kyc_user_created
    ON student.student_kyc_documents (user_id, created_at DESC);

-- ═══ 2. RLS ═══
ALTER TABLE student.student_kyc_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE student.student_kyc_documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kyc_self ON student.student_kyc_documents;
CREATE POLICY kyc_self ON student.student_kyc_documents
    FOR ALL
    USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

-- Admin/support read-only for the admission verification flow. A separate
-- college policy is deliberately NOT added here: colleges verify through the
-- college portal against a student_code, never by reading platform.users id;
-- that flow is out of scope for this migration.
DROP POLICY IF EXISTS kyc_admin ON student.student_kyc_documents;
CREATE POLICY kyc_admin ON student.student_kyc_documents
    FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

GRANT SELECT, INSERT, UPDATE, DELETE ON student.student_kyc_documents TO aarvethu_app;

-- 009_system.sql — system domain: audit_log, terms_documents, reference_states, reference_districts, app_config
-- Reconstructed from recovered migration content (grep dumps), recovered seed.sql, and system/model.go.

-- ═══ system.audit_log ═══
CREATE TABLE system.audit_log (
    id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    user_email  CITEXT,
    role        user_role,
    action      TEXT            NOT NULL,
    resource    TEXT            NOT NULL,
    result      audit_result    NOT NULL DEFAULT 'success',
    metadata    JSONB,
    created_at  TIMESTAMPTZ     NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_user ON system.audit_log(user_email);
CREATE INDEX idx_audit_created ON system.audit_log(created_at DESC);

-- ═══ system.terms_documents ═══
CREATE TABLE system.terms_documents (
    id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    doc_type        legal_doc_type  NOT NULL,
    version         TEXT            NOT NULL,
    effective_date  DATE            NOT NULL,
    last_updated    DATE,
    content         TEXT            NOT NULL,
    published_by    CITEXT,
    is_current      BOOLEAN         NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
    CONSTRAINT uk_terms_doc_version UNIQUE (doc_type, version)
);
CREATE INDEX idx_terms_doc_type ON system.terms_documents(doc_type);
CREATE UNIQUE INDEX idx_terms_current ON system.terms_documents(doc_type) WHERE is_current;

-- ═══ system.reference_states ═══
CREATE TABLE system.reference_states (
    id      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name    TEXT         NOT NULL,
    code    TEXT         NOT NULL UNIQUE
);

-- ═══ system.reference_districts ═══
CREATE TABLE system.reference_districts (
    id          UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    state_name  TEXT    NOT NULL,
    name        TEXT    NOT NULL
);

-- ═══ system.app_config ═══
CREATE TABLE system.app_config (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    key         TEXT         NOT NULL UNIQUE,
    value       TEXT         NOT NULL,
    description TEXT
);

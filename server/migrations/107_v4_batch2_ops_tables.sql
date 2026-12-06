-- 107_v4_batch2_ops_tables.sql
-- V4.0 Batch 2 (user-directed 2026-12-06): the remaining audit gaps that had
-- no storage at all — compliance checklists, original-certificate returns,
-- guide referrals/payable invoices/external-admission evidence, college
-- waiting lists. Append-only: 103–106 are never edited.
--
-- Every table is tenant-scoped through the same RLS settings the rest of the
-- schema uses (app.current_college_id / app.current_user_id /
-- app.current_user_role). Admin and support read everything.

-- ═══ College compliance centre (13 fixed items) ═══
CREATE TABLE IF NOT EXISTS catalog.college_compliance_items (
    code        TEXT        PRIMARY KEY,
    label       TEXT        NOT NULL,
    description TEXT        NOT NULL DEFAULT '',
    sort_order  INT         NOT NULL DEFAULT 0
);

INSERT INTO catalog.college_compliance_items (code, label, description, sort_order) VALUES
    ('aicte_approval',        'AICTE approval',                'Current AICTE approval letter on file.', 1),
    ('ugc_recognition',       'UGC recognition',               'UGC 2(f)/12(B) status evidence.', 2),
    ('naac_grade',            'NAAC grade',                    'Latest NAAC certificate.', 3),
    ('nba_accreditation',     'NBA accreditation',             'Programme-level NBA accreditation.', 4),
    ('affiliation_letter',    'University affiliation',        'Affiliation letter for the running academic year.', 5),
    ('fire_safety',           'Fire safety certificate',       'Valid fire safety certificate.', 6),
    ('building_plan',         'Approved building plan',        'Approved plan from the local authority.', 7),
    ('land_title',            'Land title / lease',            'Ownership or registered lease deed.', 8),
    ('fee_regulatory',        'Fee regulatory approval',       'State fee committee order, where applicable.', 9),
    ('grievance_committee',   'Grievance redressal committee', 'Constituted committee with notification.', 10),
    ('anti_ragging',          'Anti-ragging committee',        'UGC anti-ragging compliance affidavit.', 11),
    ('icc_posh',              'Internal complaints committee','POSH committee constituted and published.', 12),
    ('mandatory_disclosure',  'Mandatory disclosure',          'Current-year mandatory disclosure uploaded.', 13)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS catalog.college_compliance_status (
    college_id  UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    item_code   TEXT        NOT NULL REFERENCES catalog.college_compliance_items(code),
    status      TEXT        NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'submitted', 'verified', 'rejected')),
    evidence_note TEXT      NOT NULL DEFAULT '',
    updated_by  CITEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (college_id, item_code)
);

-- ═══ Original certificate return tracking ═══
CREATE TABLE IF NOT EXISTS admissions.certificate_returns (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID        NOT NULL REFERENCES admissions.applications(id) ON DELETE CASCADE,
    college_id     UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    status         TEXT        NOT NULL DEFAULT 'held'
                   CHECK (status IN ('held', 'dispatched', 'received')),
    courier_ref    TEXT        NOT NULL DEFAULT '',
    note           TEXT        NOT NULL DEFAULT '',
    dispatched_at  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (application_id)
);

-- ═══ College waiting list ═══
CREATE TABLE IF NOT EXISTS catalog.college_waiting_list (
    college_id    UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    course_id     UUID        NOT NULL REFERENCES catalog.courses(id) ON DELETE CASCADE,
    waiting_count INT         NOT NULL DEFAULT 0 CHECK (waiting_count >= 0),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (course_id)
);

-- ═══ Guide referrals (Student Connect) ═══
CREATE TABLE IF NOT EXISTS crm.guide_referrals (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id           UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    code               TEXT        NOT NULL UNIQUE,
    student_user_id    UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    credits_reserved   INT         NOT NULL DEFAULT 500,
    status             TEXT        NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open', 'joined', 'cancelled')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_guide_referrals_guide ON crm.guide_referrals(guide_id);

-- ═══ Dedicated-guide payable invoices (guide → AARVETHU) ═══
CREATE TABLE IF NOT EXISTS crm.guide_payable_invoices (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id    UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    invoice_no  TEXT        NOT NULL UNIQUE,
    period      TEXT        NOT NULL,
    amount      NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    status      TEXT        NOT NULL DEFAULT 'due'
                CHECK (status IN ('due', 'paid', 'void')),
    due_date    DATE        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_guide_invoices_guide ON crm.guide_payable_invoices(guide_id);

-- ═══ External admissions evidence (guide-uploaded) ═══
CREATE TABLE IF NOT EXISTS crm.guide_external_admissions (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id       UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    student_mobile TEXT        NOT NULL,
    college_name   TEXT        NOT NULL,
    course_label   TEXT        NOT NULL,
    evidence_url   TEXT        NOT NULL DEFAULT '',
    status         TEXT        NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'verified', 'rejected')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_guide_external_guide ON crm.guide_external_admissions(guide_id);

-- ═══ RLS ═══
ALTER TABLE catalog.college_compliance_items  ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_compliance_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog.college_waiting_list      ENABLE ROW LEVEL SECURITY;
ALTER TABLE admissions.certificate_returns    ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_referrals               ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_payable_invoices        ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_external_admissions     ENABLE ROW LEVEL SECURITY;

-- Definitions are public read, admin write.
CREATE POLICY compliance_items_read ON catalog.college_compliance_items
    FOR SELECT USING (true);
CREATE POLICY compliance_items_write ON catalog.college_compliance_items
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

CREATE POLICY compliance_status_tenant ON catalog.college_compliance_status
    FOR ALL USING (
        college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

CREATE POLICY waiting_list_tenant ON catalog.college_waiting_list
    FOR ALL USING (
        college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

CREATE POLICY cert_returns_tenant ON admissions.certificate_returns
    FOR ALL USING (
        college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
        OR EXISTS (
            SELECT 1 FROM admissions.applications a
             WHERE a.id = certificate_returns.application_id
               AND a.student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );

CREATE POLICY guide_referrals_owner ON crm.guide_referrals
    FOR ALL USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

CREATE POLICY guide_invoices_owner ON crm.guide_payable_invoices
    FOR ALL USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

CREATE POLICY guide_external_owner ON crm.guide_external_admissions
    FOR ALL USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

-- ═══ Grants ═══
GRANT SELECT ON catalog.college_compliance_items TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON catalog.college_compliance_status TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON catalog.college_waiting_list TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON admissions.certificate_returns TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON crm.guide_referrals TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON crm.guide_payable_invoices TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON crm.guide_external_admissions TO aarvethu_app;

ALTER TABLE catalog.college_compliance_items  OWNER TO neondb_owner;
ALTER TABLE catalog.college_compliance_status OWNER TO neondb_owner;
ALTER TABLE catalog.college_waiting_list      OWNER TO neondb_owner;
ALTER TABLE admissions.certificate_returns    OWNER TO neondb_owner;
ALTER TABLE crm.guide_referrals               OWNER TO neondb_owner;
ALTER TABLE crm.guide_payable_invoices        OWNER TO neondb_owner;
ALTER TABLE crm.guide_external_admissions     OWNER TO neondb_owner;

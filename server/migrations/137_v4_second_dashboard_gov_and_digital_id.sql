-- 137_v4_second_dashboard_gov_and_digital_id.sql
-- Dec 31 Second Dashboard follow-up (ADR-0003). Forward-only; 135/136 stay as
-- applied.
--   A. engagement.government_connect_links — the 11 verified .gov.in links
--      from NILA_500.xlsx Sources sheet (UGC, MCC, NSP, TN, State, Ragging,
--      Cyber, DigiLocker, SWAYAM, NCS, Emergency 112).
--   B. engagement.student_id_tokens — opaque verification token per student
--      for the Digital Student ID projection (QR payload).
-- Idempotent.

-- ═══════════════════════════════════════════════════════════════════════
-- A. Government Connect links
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS engagement.government_connect_links (
    id          SERIAL      PRIMARY KEY,
    reference   TEXT        NOT NULL UNIQUE,
    label       TEXT        NOT NULL,
    url         TEXT        NOT NULL CHECK (url ~ '^https://'),
    purpose     TEXT        NOT NULL,
    sort_order  INTEGER     NOT NULL DEFAULT 0,
    verified    BOOLEAN     NOT NULL DEFAULT true
);
ALTER TABLE engagement.government_connect_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS government_connect_read ON engagement.government_connect_links;
CREATE POLICY government_connect_read ON engagement.government_connect_links
    FOR SELECT USING (verified)
    ;
GRANT USAGE ON SCHEMA engagement TO aarvethu_app;
GRANT SELECT ON engagement.government_connect_links TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE engagement.government_connect_links_id_seq TO aarvethu_app;

INSERT INTO engagement.government_connect_links (reference, label, url, purpose, sort_order, verified) VALUES
    ('UGC',       'UGC',              'https://www.ugc.gov.in/', 'Recognition and higher education resources', 1, true),
    ('MCC',       'MCC',              'https://mcc.nic.in/', 'Medical counselling notices', 2, true),
    ('NSP',       'NSP',              'https://scholarships.gov.in/', 'National Scholarship Portal', 3, true),
    ('TN',        'Tamil Nadu Schemes', 'https://www.tils.tn.gov.in/schemes', 'Pudhumai Penn and Tamil Pudhalvan overview', 4, true),
    ('State',     'State Schemes',    'https://www.myscheme.gov.in/search/state/Tamil%20Nadu', 'Tamil Nadu scheme discovery only', 5, true),
    ('Ragging',   'Anti-Ragging',     'https://www.antiragging.in/', 'National anti-ragging help and reporting', 6, true),
    ('Cyber',     'Cybercrime',       'https://cybercrime.gov.in/', 'Cybercrime complaints', 7, true),
    ('Digi',      'DigiLocker',       'https://www.digilocker.gov.in/', 'Digital documents', 8, true),
    ('SWAYAM',    'SWAYAM',           'https://swayam.gov.in/', 'Courses and exam notices', 9, true),
    ('NCS',       'NCS',              'https://www.ncs.gov.in/', 'Career services', 10, true),
    ('Emergency', 'Emergency 112',    'https://www.mha.gov.in/sites/default/files/2023-02/SheRakshaSpecialE_07022023.pdf#page=23', 'India emergency number 112', 11, true)
ON CONFLICT (reference) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════
-- B. Digital Student ID token
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS engagement.student_id_tokens (
    student_user_id UUID        PRIMARY KEY REFERENCES platform.users(id) ON DELETE CASCADE,
    token           UUID        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    issued_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE engagement.student_id_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS student_id_tokens_own ON engagement.student_id_tokens;
CREATE POLICY student_id_tokens_own ON engagement.student_id_tokens
    FOR SELECT USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('support', 'admin')
    );
DROP POLICY IF EXISTS student_id_tokens_issue ON engagement.student_id_tokens;
CREATE POLICY student_id_tokens_issue ON engagement.student_id_tokens
    FOR INSERT WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
DROP POLICY IF EXISTS student_id_tokens_update ON engagement.student_id_tokens;
CREATE POLICY student_id_tokens_update ON engagement.student_id_tokens
    FOR UPDATE USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    ) WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
GRANT SELECT, INSERT, UPDATE ON engagement.student_id_tokens TO aarvethu_app;

-- 064_admin_config_tables.sql
-- Super-Admin-authored Growth engine + Profile Form Builder (user-directed plan
-- 2026-09-28). Four definition tables replace the hardcoded growth tiers,
-- growth metrics and profile field rules so the Super Admin can rearrange the
-- furniture without a code deploy — while the CHECK-constrained shape keeps the
-- walls up ("bounded magic"). All values are seeded to reproduce today's
-- behavior byte-for-byte (parity safety net, plan §9.1); the only intentional
-- behavior change is admission fee = the college's listed fee (Phases 3/5).
--
--   1. system.growth_levels   — 2–6 admissions-gated tiers (was growth_tiers JSON)
--   2. system.growth_metrics  — free-form metric rows, each wired to a code
--                               SourceRegistry key, with per-level bands
--   3. system.profile_sections— the profile cards + their completion rule
--   4. system.profile_fields  — every card field: type, required, min/max,
--                               source column or custom JSONB key
--
-- The `completion` boolean on profile_fields is the one extension to the plan's
-- draft schema: the *save* gate (required=true) and the *completion* check are
-- different sets for several cards (e.g. Basic has 14 mandatory fields but the
-- completion check only scores name/institution_type/ownership/established_year).
-- Splitting them is what preserves seed parity while keeping completion
-- schema-driven — changing a field's completion flag changes % complete and
-- therefore public visibility; changing `required` changes the save gate.
--
-- Also in this file:
--   * catalog.<profile tables>.custom_fields JSONB for admin-created fields
--   * fn_record_growth_unlock reads system.growth_levels (was growth_tiers JSON)
--   * fn_profile_completion_row is now schema-driven (reads the definition
--     tables) instead of 13 hardcoded checks; the trigger plumbing from 063 is
--     untouched.
--   * dead app_config keys (admission_fee_pct, growth_levels, growth_tiers) are
--     removed to avoid two truths (plan §9.7; audit_log history is untouched).
--
-- Owner DDL role required (SECURITY DEFINER fn reassignment + FORCE-RLS seeds);
-- the runner routes 064 through the maintenance pool (cmd/migrate/main.go).

-- ═══ 1. system.growth_levels ═══
CREATE TABLE IF NOT EXISTS system.growth_levels (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    level         INT         NOT NULL CHECK (level >= 1),
    key           TEXT        NOT NULL,
    name          TEXT        NOT NULL,
    min_threshold INT         NOT NULL DEFAULT 0 CHECK (min_threshold >= 0),
    credits       INT         NOT NULL DEFAULT 0 CHECK (credits >= 0),
    price_inr     INT         NOT NULL DEFAULT 0 CHECK (price_inr >= 0),
    unlock_text   TEXT        NOT NULL DEFAULT '',
    active        BOOLEAN     NOT NULL DEFAULT true,
    sort_order    INT         NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_growth_levels_level UNIQUE (level),
    CONSTRAINT uk_growth_levels_key   UNIQUE (key)
);

-- ═══ 2. system.growth_metrics ═══
CREATE TABLE IF NOT EXISTS system.growth_metrics (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    key        TEXT        NOT NULL,
    label      TEXT        NOT NULL,
    hint       TEXT        NOT NULL DEFAULT '',
    source_key TEXT        NOT NULL,
    gate       BOOLEAN     NOT NULL DEFAULT false,
    unit       TEXT        NOT NULL DEFAULT 'count' CHECK (unit IN ('count','percent','points','inr')),
    out_of     INT         CHECK (out_of IS NULL OR out_of > 0),
    bands      JSONB       NOT NULL DEFAULT '[]'::jsonb,
    active     BOOLEAN     NOT NULL DEFAULT true,
    sort_order INT         NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_growth_metrics_key UNIQUE (key)
);

-- ═══ 3. system.profile_sections ═══
CREATE TABLE IF NOT EXISTS system.profile_sections (
    id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    key                   TEXT        NOT NULL,
    title                 TEXT        NOT NULL,
    subtitle              TEXT        NOT NULL DEFAULT '',
    icon                  TEXT        NOT NULL DEFAULT 'File',
    kind                  TEXT        NOT NULL CHECK (kind IN ('fields','custom')),
    completion_kind       TEXT        NOT NULL CHECK (completion_kind IN
                              ('all_required','any_required','custom','none')),
    include_in_completion BOOLEAN     NOT NULL DEFAULT true,
    active                BOOLEAN     NOT NULL DEFAULT true,
    sort_order            INT         NOT NULL DEFAULT 0,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_profile_sections_key UNIQUE (key)
);

-- ═══ 4. system.profile_fields ═══
CREATE TABLE IF NOT EXISTS system.profile_fields (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    section_key  TEXT        NOT NULL REFERENCES system.profile_sections(key) ON DELETE CASCADE,
    key          TEXT        NOT NULL,
    label        TEXT        NOT NULL,
    input_type   TEXT        NOT NULL CHECK (input_type IN
                     ('text','textarea','number','email','url','tel','year','date','select','checkbox')),
    required     BOOLEAN     NOT NULL DEFAULT false,
    completion   BOOLEAN     NOT NULL DEFAULT false,
    has_min      BOOLEAN     NOT NULL DEFAULT false,
    min_value    NUMERIC,
    has_max      BOOLEAN     NOT NULL DEFAULT false,
    max_value    NUMERIC,
    max_length   INT,
    placeholder  TEXT        NOT NULL DEFAULT '',
    help_text    TEXT        NOT NULL DEFAULT '',
    options      JSONB,
    source       TEXT        NOT NULL CHECK (source IN ('column','custom')),
    source_table TEXT,
    source_column TEXT,
    active       BOOLEAN     NOT NULL DEFAULT true,
    sort_order   INT         NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_profile_fields_section_key UNIQUE (section_key, key),
    CONSTRAINT ck_profile_fields_bounds CHECK (
        (NOT has_min OR min_value IS NOT NULL) AND
        (NOT has_max OR max_value IS NOT NULL) AND
        (NOT (has_min AND has_max) OR min_value <= max_value))
);

CREATE INDEX IF NOT EXISTS idx_profile_fields_section
    ON system.profile_fields(section_key, sort_order);

-- ═══ 5. custom_fields JSONB on the section tables ═══
-- Admin-created fields (source='custom') persist as {field_key: value} on the
-- owning section table; no runtime DDL ever happens (plan §2.5).
ALTER TABLE catalog.colleges                 ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_legal            ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_representative   ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_bank_details     ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_admission        ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_placement        ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_infra            ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_hostel           ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE catalog.college_food             ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ═══ 6. RLS on the definition tables ═══
-- Definitions are not sensitive: the public college profile must read the
-- schema, so SELECT is open to every role. Writes are admin-only.
ALTER TABLE system.growth_levels    ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.growth_metrics   ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.profile_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.profile_fields   ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS growth_levels_read ON system.growth_levels;
CREATE POLICY growth_levels_read ON system.growth_levels FOR SELECT USING (true);
DROP POLICY IF EXISTS growth_levels_admin ON system.growth_levels;
CREATE POLICY growth_levels_admin ON system.growth_levels FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

DROP POLICY IF EXISTS growth_metrics_read ON system.growth_metrics;
CREATE POLICY growth_metrics_read ON system.growth_metrics FOR SELECT USING (true);
DROP POLICY IF EXISTS growth_metrics_admin ON system.growth_metrics;
CREATE POLICY growth_metrics_admin ON system.growth_metrics FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

DROP POLICY IF EXISTS profile_sections_read ON system.profile_sections;
CREATE POLICY profile_sections_read ON system.profile_sections FOR SELECT USING (true);
DROP POLICY IF EXISTS profile_sections_admin ON system.profile_sections;
CREATE POLICY profile_sections_admin ON system.profile_sections FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

DROP POLICY IF EXISTS profile_fields_read ON system.profile_fields;
CREATE POLICY profile_fields_read ON system.profile_fields FOR SELECT USING (true);
DROP POLICY IF EXISTS profile_fields_admin ON system.profile_fields;
CREATE POLICY profile_fields_admin ON system.profile_fields FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

ALTER TABLE system.growth_levels    FORCE ROW LEVEL SECURITY;
ALTER TABLE system.growth_metrics   FORCE ROW LEVEL SECURITY;
ALTER TABLE system.profile_sections FORCE ROW LEVEL SECURITY;
ALTER TABLE system.profile_fields   FORCE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON system.growth_levels, system.growth_metrics,
    system.profile_sections, system.profile_fields TO aarvethu_app;

-- ═══ 7. Seeds (owner bypasses FORCE for the duration; policies untouched) ═══
ALTER TABLE system.growth_levels    NO FORCE ROW LEVEL SECURITY;
ALTER TABLE system.growth_metrics   NO FORCE ROW LEVEL SECURITY;
ALTER TABLE system.profile_sections NO FORCE ROW LEVEL SECURITY;
ALTER TABLE system.profile_fields   NO FORCE ROW LEVEL SECURITY;

-- 7.1 growth levels — today's 4 growth_tiers verbatim.
INSERT INTO system.growth_levels
    (level, key, name, min_threshold, credits, price_inr, unlock_text, active, sort_order)
VALUES
    (1, 'basic',    'Basic',    0,     10,    0,     'Standard listing',                           true, 1),
    (2, 'standard', 'Standard', 100,   100,   999,   'Enhanced search visibility',                 true, 2),
    (3, 'advanced', 'Advanced', 1000,  1000,  4999,  'Priority search placement',                  true, 3),
    (4, 'premium',  'Premium',  10000, 10000, 24999, 'Top visibility + priority support',          true, 4)
ON CONFLICT (level) DO NOTHING;

-- 7.2 growth metrics — the 5 hardcoded metrics with today's bands.
INSERT INTO system.growth_metrics
    (key, label, hint, source_key, gate, unit, out_of, bands, active, sort_order)
VALUES
    ('admissions', 'Admissions made', 'Admissions gate — unlocks the next growth level',
     'confirmed_admissions', true, 'count', NULL,
     '[{"level":1,"min":0,"label":"0 to 99"},{"level":2,"min":100,"label":"100 to 999"},
       {"level":3,"min":1000,"label":"1,000 to 9,999"},{"level":4,"min":10000,"label":"10,000+"}]',
     true, 1),
    ('leads', 'Total leads', 'Views + applications + questions',
     'total_leads', false, 'count', NULL,
     '[{"level":1,"min":0,"label":"0 to 99"},{"level":2,"min":100,"label":"100 to 999"},
       {"level":3,"min":1000,"label":"1,000 to 9,999"},{"level":4,"min":10000,"label":"10,000+"}]',
     true, 2),
    ('score', 'AARVETHU Score', 'Trust score (0–100)',
     'aarvethu_score', false, 'points', 100,
     '[{"level":1,"min":0,"label":"0 to 49"},{"level":2,"min":50,"label":"50 to 69"},
       {"level":3,"min":70,"label":"70 to 84"},{"level":4,"min":85,"label":"85 to 100"}]',
     true, 3),
    ('completion', 'Profile completion', 'Share of profile cards completed',
     'profile_completion', false, 'percent', 100,
     '[{"level":1,"min":0,"label":"0 to 49"},{"level":2,"min":50,"label":"50 to 74"},
       {"level":3,"min":75,"label":"75 to 99"},{"level":4,"min":100,"label":"100"}]',
     true, 4),
    ('conversion', 'Admission conversion', 'Applications that become admissions',
     'admission_conversion', false, 'percent', 100,
     '[{"level":1,"min":0,"label":"0 to 9"},{"level":2,"min":10,"label":"10 to 24"},
       {"level":3,"min":25,"label":"25 to 49"},{"level":4,"min":50,"label":"50 to 100"}]',
     true, 5)
ON CONFLICT (key) DO NOTHING;

-- 7.3 profile sections — the 13 completion checks + bank + scholarships.
INSERT INTO system.profile_sections
    (key, title, subtitle, icon, kind, completion_kind, include_in_completion, active, sort_order)
VALUES
    ('hero',           'Hero & gallery',        'Logo, cover photo and campus gallery.',          'Image',   'custom', 'custom',       true,  true, 1),
    ('basic',          'Basic details',         'Your institution''s core public details.',       'Building','fields', 'custom',       true,  true, 2),
    ('legal',          'Legal & recognition',   'Approvals, accreditations and registration codes.','Shield','fields','any_required', true,  true, 3),
    ('representative', 'Official representative','The point of contact for admission enquiries.', 'User',    'fields', 'all_required', true,  true, 4),
    ('location',       'Location',              'Campus address and where your institution is located.','MapPin','fields','all_required', true, true, 5),
    ('bank',           'Bank details',          'Where admission payments and refunds are settled.','Landmark','fields','none',       false, true, 6),
    ('courses',        'Courses',               'Programmes offered with fees and seats.',         'BookOpen','custom', 'custom',       true,  true, 7),
    ('admission',      'Admission process',     'Eligibility, deadlines and fees.',                'ClipboardCheck','fields','all_required', true, true, 8),
    ('placement',      'Placement data',        'Placement rate, packages and recruiters.',        'TrendingUp','fields','custom',     true,  true, 9),
    ('startup',        'Startup & innovation',  'Incubation and entrepreneurship support.',        'Rocket',  'custom', 'custom',       true,  true, 10),
    ('career',         'Career support',        'Training and career-development services.',       'Briefcase','custom','custom',      true,  true, 11),
    ('infrastructure', 'Infrastructure',        'Campus facilities and physical infrastructure.',  'Building2','fields','custom',      true,  true, 12),
    ('hostel',         'Hostel',                'Accommodation availability and fees.',            'BedDouble','fields','custom',      true,  true, 13),
    ('food',           'Food & mess',           'Mess options and weekly menu.',                   'UtensilsCrossed','fields','custom', true, true, 14),
    ('scholarships',   'Scholarships',          'Scholarship programmes offered.',                 'Award',   'custom', 'none',         false, true, 15)
ON CONFLICT (key) DO NOTHING;

-- 7.4 profile fields — every current editable field, today's labels/limits.
-- source_table='colleges' means the column lives on the college row itself.
INSERT INTO system.profile_fields
    (section_key, key, label, input_type, required, completion, has_min, min_value, has_max, max_value,
     max_length, placeholder, help_text, options, source, source_table, source_column, active, sort_order)
VALUES
    -- basic (colleges)
    ('basic','name','Name','text',true,false,false,NULL,false,NULL,200,'','',NULL,'column','colleges','name',true,1),
    ('basic','short_name','Short name','text',true,false,false,NULL,false,NULL,60,'','',NULL,'column','colleges','short_name',true,2),
    ('basic','established_year','Year established','year',true,false,true,1800,false,NULL,NULL,'','',NULL,'column','colleges','established_year',true,3),
    ('basic','website','Website','url',true,false,false,NULL,false,NULL,300,'https://…','',NULL,'column','colleges','website',true,4),
    ('basic','official_email','Official email','email',true,false,false,NULL,false,NULL,254,'','',NULL,'column','colleges','official_email',true,5),
    ('basic','official_phone','Official phone','tel',true,false,false,NULL,false,NULL,20,'','',NULL,'column','colleges','official_phone',true,6),
    ('basic','alt_phone','Alt phone','tel',true,false,false,NULL,false,NULL,20,'','',NULL,'column','colleges','alt_phone',true,7),
    ('basic','students_count','Students','number',true,false,true,0,false,NULL,NULL,'','',NULL,'column','colleges','students_count',true,8),
    ('basic','linkedin_url','LinkedIn','url',true,false,false,NULL,false,NULL,300,'https://…','',NULL,'column','colleges','linkedin_url',true,9),
    ('basic','twitter_url','Twitter / X','url',true,false,false,NULL,false,NULL,300,'https://…','',NULL,'column','colleges','twitter_url',true,10),
    ('basic','instagram_url','Instagram','url',true,false,false,NULL,false,NULL,300,'https://…','',NULL,'column','colleges','instagram_url',true,11),
    ('basic','youtube_url','YouTube','url',true,false,false,NULL,false,NULL,300,'https://…','',NULL,'column','colleges','youtube_url',true,12),
    ('basic','facebook_url','Facebook','url',true,false,false,NULL,false,NULL,300,'https://…','',NULL,'column','colleges','facebook_url',true,13),
    ('basic','description','About your institution','textarea',true,false,false,NULL,false,NULL,500,'Write a brief description of your institution…','',NULL,'column','colleges','description',true,14),
    -- legal (completion = any of aishe/ugc/naac/aicte)
    ('legal','aishe','AISHE Code','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','aishe',true,1),
    ('legal','ugc','UGC recognition','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','ugc',true,2),
    ('legal','aicte','AICTE approval','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','aicte',true,3),
    ('legal','naac','NAAC','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','naac',true,4),
    ('legal','nba','NBA','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','nba',true,5),
    ('legal','nirf','NIRF','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','nirf',true,6),
    ('legal','affiliation_number','Affiliation number','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','affiliation_number',true,7),
    ('legal','validity','Accreditation validity','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_legal','validity',true,8),
    -- representative (completion = name only)
    ('representative','name','Name','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','college_representative','name',true,1),
    ('representative','designation','Designation','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_representative','designation',true,2),
    ('representative','email','Official email','email',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_representative','email',true,3),
    ('representative','mobile','Official mobile','tel',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_representative','mobile',true,4),
    ('representative','department','Department','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_representative','department',true,5),
    -- location (completion = state/city/address)
    ('location','state','State','select',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','colleges','state',true,1),
    ('location','district','District','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','colleges','district',true,2),
    ('location','city','City / Town','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','colleges','city',true,3),
    ('location','locality','Locality','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','colleges','locality',true,4),
    ('location','pin','PIN code','text',true,false,false,NULL,false,NULL,6,'','',NULL,'column','colleges','pin',true,5),
    ('location','address','Full address','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','colleges','address',true,6),
    -- bank (not in completion)
    ('bank','account_name','Account name','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_bank_details','account_name',true,1),
    ('bank','account_number','Account number','text',true,false,false,NULL,false,NULL,18,'','',NULL,'column','college_bank_details','account_number',true,2),
    ('bank','ifsc','IFSC','text',true,false,false,NULL,false,NULL,11,'','',NULL,'column','college_bank_details','ifsc',true,3),
    -- admission (completion = eligibility)
    ('admission','eligibility','Eligibility','text',true,true,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','eligibility',true,1),
    ('admission','entrance_exam','Entrance exam','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','entrance_exam',true,2),
    ('admission','merit_criteria','Merit criteria','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','merit_criteria',true,3),
    ('admission','cutoff','Cutoff','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','cutoff',true,4),
    ('admission','counselling','Counselling','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','counselling',true,5),
    ('admission','required_documents','Required documents','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','required_documents',true,6),
    ('admission','application_fee','Application fee','number',false,false,true,1,true,750,NULL,'','',NULL,'column','college_admission','application_fee',true,7),
    ('admission','admission_fee','Admission fee','number',true,false,true,1,true,10000,NULL,'','',NULL,'column','college_admission','admission_fee',true,8),
    ('admission','selection_process','Selection process','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','selection_process',true,9),
    ('admission','interview','Interview','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','interview',true,10),
    ('admission','deadline','Deadline','date',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','deadline',true,11),
    ('admission','refund_cancellation','Refund/cancellation policy','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_admission','refund_cancellation',true,12),
    ('admission','admission_cancellation_days','Admission cancellation window (days)','number',false,false,true,0,true,365,NULL,'','',NULL,'column','college_admission','admission_cancellation_days',true,13),
    -- placement
    ('placement','percentage','Placement %','number',true,false,true,0,true,100,NULL,'','',NULL,'column','college_placement','percentage',true,1),
    ('placement','avg_package','Average package (₹)','number',true,false,true,0,false,NULL,NULL,'','',NULL,'column','college_placement','avg_package',true,2),
    ('placement','median_package','Median package (₹)','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_placement','median_package',true,3),
    ('placement','highest_package','Highest package (₹)','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_placement','highest_package',true,4),
    ('placement','lowest_package','Lowest package (₹)','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_placement','lowest_package',true,5),
    ('placement','students_placed','Students placed','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_placement','students_placed',true,6),
    ('placement','year','Placement year','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_placement','year',true,7),
    ('placement','training_mock_interviews','Mock interviews','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_placement','training_mock_interviews',true,8),
    ('placement','training_resume_support','Resume support','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_placement','training_resume_support',true,9),
    ('placement','training_aptitude','Aptitude training','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_placement','training_aptitude',true,10),
    ('placement','training_soft_skills','Soft skills training','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_placement','training_soft_skills',true,11),
    ('placement','training_industry_interaction','Industry interaction','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_placement','training_industry_interaction',true,12),
    -- infrastructure
    ('infrastructure','campus_area','Campus area','text',true,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','campus_area',true,1),
    ('infrastructure','buildings','Buildings','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_infra','buildings',true,2),
    ('infrastructure','classrooms','Classrooms','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_infra','classrooms',true,3),
    ('infrastructure','labs','Labs','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_infra','labs',true,4),
    ('infrastructure','library','Library','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','library',true,5),
    ('infrastructure','wifi','Wi-Fi','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','wifi',true,6),
    ('infrastructure','hostel_boys','Boys hostel','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','hostel_boys',true,7),
    ('infrastructure','hostel_girls','Girls hostel','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','hostel_girls',true,8),
    ('infrastructure','cafeteria','Cafeteria','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','cafeteria',true,9),
    ('infrastructure','sports','Sports','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','sports',true,10),
    ('infrastructure','gym','Gym','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','gym',true,11),
    ('infrastructure','auditorium','Auditorium','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','auditorium',true,12),
    ('infrastructure','medical','Medical','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','medical',true,13),
    ('infrastructure','transport','Transport','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','transport',true,14),
    ('infrastructure','accessibility','Accessibility','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','accessibility',true,15),
    ('infrastructure','parking','Parking','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_infra','parking',true,16),
    -- hostel
    ('hostel','boys_available','Boys hostel available','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','boys_available',true,1),
    ('hostel','boys_capacity','Boys capacity','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_hostel','boys_capacity',true,2),
    ('hostel','girls_available','Girls hostel available','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','girls_available',true,3),
    ('hostel','girls_capacity','Girls capacity','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_hostel','girls_capacity',true,4),
    ('hostel','fee','Hostel fee','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_hostel','fee',true,5),
    ('hostel','deposit','Deposit','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_hostel','deposit',true,6),
    ('hostel','mess_fee','Mess fee','number',false,false,true,0,false,NULL,NULL,'','',NULL,'column','college_hostel','mess_fee',true,7),
    ('hostel','electricity','Electricity','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','electricity',true,8),
    ('hostel','laundry','Laundry','checkbox',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','laundry',true,9),
    ('hostel','visitor_rules','Visitor rules','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','visitor_rules',true,10),
    ('hostel','curfew','Curfew','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','curfew',true,11),
    ('hostel','distance_from_academic','Distance from academic block','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','distance_from_academic',true,12),
    ('hostel','last_updated','Last updated','date',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_hostel','last_updated',true,13),
    -- food
    ('food','options','Mess options','text',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_food','options',true,1),
    ('food','last_updated','Last updated','date',false,false,false,NULL,false,NULL,NULL,'','',NULL,'column','college_food','last_updated',true,2)
ON CONFLICT (section_key, key) DO NOTHING;

ALTER TABLE system.growth_levels    FORCE ROW LEVEL SECURITY;
ALTER TABLE system.growth_metrics   FORCE ROW LEVEL SECURITY;
ALTER TABLE system.profile_sections FORCE ROW LEVEL SECURITY;
ALTER TABLE system.profile_fields   FORCE ROW LEVEL SECURITY;

-- ═══ 8. fn_record_growth_unlock reads system.growth_levels ═══
CREATE OR REPLACE FUNCTION catalog.fn_record_growth_unlock(
    p_college UUID, p_level INT, p_source TEXT, p_txn TEXT)
RETURNS TABLE(r_granted BOOLEAN, r_credits INT, r_balance INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, platform, crm, system, pg_temp
AS $$
DECLARE
    v_role     TEXT := current_setting('app.current_user_role', true);
    v_owner    UUID;
    v_credits  INTEGER := 0;
    v_existing INTEGER;
    v_balance  INTEGER := 0;
    v_inserted BOOLEAN := false;
BEGIN
    IF v_role NOT IN ('college', 'admin', 'support') THEN
        RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
    END IF;
    IF v_role = 'college'
       AND p_college IS DISTINCT FROM NULLIF(current_setting('app.current_college_id', true), '')::uuid THEN
        RAISE EXCEPTION 'college growth identity mismatch' USING ERRCODE = '42501';
    END IF;
    IF p_source NOT IN ('earned', 'paid') THEN
        RAISE EXCEPTION 'invalid growth unlock source' USING ERRCODE = '22023';
    END IF;

    -- Configured credits for this level (Super Admin retunable; default 0).
    BEGIN
        SELECT COALESCE(credits, 0) INTO v_credits
        FROM system.growth_levels WHERE level = p_level;
    EXCEPTION WHEN OTHERS THEN
        v_credits := 0;
    END;
    v_credits := COALESCE(v_credits, 0);

    -- Resolve the college-owner user (the shared wallet is keyed by this user).
    SELECT u.id INTO v_owner FROM platform.users u
    WHERE u.college_id = p_college AND u.role = 'college' AND u.deleted_at IS NULL
    ORDER BY u.created_at LIMIT 1;

    -- Idempotency guard: the first insert wins; a repeat is a no-op grant.
    INSERT INTO catalog.college_growth_unlocks
        (college_id, level, source, credits_granted, txn_id)
    VALUES (p_college, p_level, p_source, v_credits, NULLIF(p_txn, ''))
    ON CONFLICT (college_id, level) DO NOTHING;

    IF FOUND THEN
        v_inserted := true;
        IF v_owner IS NOT NULL AND v_credits > 0 THEN
            INSERT INTO crm.wallets(user_id, balance) VALUES (v_owner, 0)
            ON CONFLICT (user_id) DO NOTHING;
            SELECT w.balance INTO v_balance FROM crm.wallets w WHERE w.user_id = v_owner FOR UPDATE;
            UPDATE crm.wallets SET balance = v_balance + v_credits WHERE user_id = v_owner;
            INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
            VALUES (v_owner, 'growth_bonus', v_credits, v_balance + v_credits, 'college', p_college,
                    'Growth tier milestone credits');
            v_balance := v_balance + v_credits;
        END IF;
    ELSE
        SELECT u.credits_granted INTO v_existing FROM catalog.college_growth_unlocks u
        WHERE u.college_id = p_college AND u.level = p_level;
        v_credits := COALESCE(v_existing, v_credits);
        SELECT COALESCE(w.balance, 0) INTO v_balance FROM crm.wallets w WHERE w.user_id = v_owner;
    END IF;

    RETURN QUERY SELECT v_inserted, v_credits, COALESCE(v_balance, 0);
END $$;

ALTER FUNCTION catalog.fn_record_growth_unlock(UUID, INT, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION catalog.fn_record_growth_unlock(UUID, INT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.fn_record_growth_unlock(UUID, INT, TEXT, TEXT) TO aarvethu_app;

-- ═══ 9. Schema-driven profile completion ═══
-- Replaces the 13 hardcoded CASE checks. The parameter list is unchanged so the
-- 063 triggers and backfill keep calling it. 'custom' sections keep a bespoke
-- SQL check keyed by section key (booleans / row existence / JSONB flags);
-- 'all_required' / 'any_required' are built from the fields flagged completion.
CREATE OR REPLACE FUNCTION catalog.fn_profile_completion_row(
    p_college            UUID,
    p_name               TEXT,
    p_institution_type   TEXT,
    p_ownership          TEXT,
    p_established_year   INT,
    p_state              TEXT,
    p_city               TEXT,
    p_address            TEXT,
    p_startup_flags      JSONB,
    p_career_flags       JSONB,
    p_logo_url           TEXT,
    p_image_url          TEXT
) RETURNS SMALLINT
LANGUAGE plpgsql
STABLE
SET search_path = catalog, pg_temp
AS $$
DECLARE
    v_self  JSONB := jsonb_build_object(
        'name', p_name, 'institution_type', p_institution_type, 'ownership', p_ownership,
        'established_year', p_established_year, 'state', p_state, 'city', p_city,
        'address', p_address, 'logo_url', p_logo_url, 'image_url', p_image_url);
    v_total INT := 0;
    v_done  INT := 0;
    v_sec   RECORD;
    v_fld   RECORD;
    v_val   TEXT;
    v_blank BOOLEAN;
    v_any   BOOLEAN;
    v_all   BOOLEAN;
    v_n     INT;
    v_ok    BOOLEAN;
BEGIN
    FOR v_sec IN
        SELECT key, completion_kind FROM system.profile_sections
        WHERE active AND include_in_completion
        ORDER BY sort_order, key
    LOOP
        v_total := v_total + 1;
        v_ok := false;
        IF v_sec.completion_kind = 'none' THEN
            v_ok := true;
        ELSIF v_sec.completion_kind = 'custom' THEN
            v_ok := CASE v_sec.key
                WHEN 'hero' THEN COALESCE(p_logo_url,'') <> '' AND COALESCE(p_image_url,'') <> ''
                WHEN 'basic' THEN COALESCE(p_name,'') <> '' AND COALESCE(p_institution_type,'') <> ''
                    AND COALESCE(p_ownership,'') <> '' AND p_established_year IS NOT NULL AND p_established_year > 0
                WHEN 'courses' THEN EXISTS (SELECT 1 FROM catalog.courses co
                    WHERE co.college_id = p_college AND NOT co.archived)
                WHEN 'placement' THEN EXISTS (SELECT 1 FROM catalog.college_placement p
                    WHERE p.college_id = p_college AND p.avg_package IS NOT NULL AND p.avg_package > 0)
                WHEN 'startup' THEN COALESCE(p_startup_flags->>'available','') <> ''
                    AND p_startup_flags->>'available' <> 'not_provided'
                WHEN 'career' THEN EXISTS (SELECT 1 FROM jsonb_each_text(COALESCE(p_career_flags,'{}'::jsonb)) kv
                    WHERE kv.value = 'true')
                WHEN 'infrastructure' THEN EXISTS (SELECT 1 FROM catalog.college_infra i
                    WHERE i.college_id = p_college AND (i.library OR i.wifi OR i.hostel_boys))
                WHEN 'hostel' THEN EXISTS (SELECT 1 FROM catalog.college_hostel h WHERE h.college_id = p_college)
                WHEN 'food' THEN EXISTS (SELECT 1 FROM catalog.college_food f WHERE f.college_id = p_college)
                ELSE false
            END;
        ELSE
            v_any := false; v_all := true; v_n := 0;
            FOR v_fld IN
                SELECT key, source_table, source_column, input_type
                FROM system.profile_fields
                WHERE section_key = v_sec.key AND active AND completion
                ORDER BY sort_order, key
            LOOP
                v_n := v_n + 1;
                IF v_fld.source_table = 'colleges' THEN
                    v_val := v_self->>v_fld.source_column;
                ELSE
                    EXECUTE format('SELECT (x.%I)::text FROM catalog.%I x WHERE x.college_id = $1',
                                   v_fld.source_column, v_fld.source_table)
                        INTO v_val USING p_college;
                END IF;
                v_blank := v_val IS NULL OR btrim(v_val) = ''
                    OR (v_fld.input_type IN ('number','year') AND btrim(v_val) = '0');
                v_any := v_any OR NOT v_blank;
                v_all := v_all AND NOT v_blank;
            END LOOP;
            IF v_n = 0 THEN
                v_ok := false;
            ELSIF v_sec.completion_kind = 'any_required' THEN
                v_ok := v_any;
            ELSE
                v_ok := v_all;
            END IF;
        END IF;
        IF v_ok THEN v_done := v_done + 1; END IF;
    END LOOP;

    IF v_total = 0 THEN RETURN 0; END IF;
    RETURN COALESCE(ROUND(100.0 * v_done / v_total), 0)::smallint;
END $$;

-- Backfill with the new schema-driven completion (owner bypasses FORCE briefly).
ALTER TABLE catalog.colleges NO FORCE ROW LEVEL SECURITY;
UPDATE catalog.colleges SET completion_percent = COALESCE(catalog.fn_profile_completion(id), 0);
ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;

-- ═══ 10. Remove dead/superseded app_config keys ═══
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;
DELETE FROM system.app_config
WHERE key IN ('admission_fee_pct', 'growth_levels', 'growth_tiers');
ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

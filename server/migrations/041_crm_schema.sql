-- 041_crm_schema.sql
-- Consultant Platform master plan §§B–E: guide profiles, credit wallet,
-- announced leads, paid guidance, CRM pipeline, consent grants, and analytics.

CREATE SCHEMA IF NOT EXISTS crm;

CREATE TYPE crm_lead_status AS ENUM ('open', 'acquired', 'expired');
CREATE TYPE crm_guidance_status AS ENUM ('requested', 'accepted', 'rejected', 'cancelled', 'completed');
CREATE TYPE crm_stage AS ENUM ('new', 'contacted', 'profile', 'forms', 'submitted', 'payment_pending', 'locked', 'won', 'lost');
CREATE TYPE crm_wallet_kind AS ENUM ('topup', 'lead_purchase', 'guidance_escrow', 'guidance_payout', 'refund', 'adjustment');

CREATE TABLE crm.guide_profiles (
    user_id UUID PRIMARY KEY REFERENCES platform.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL, headline TEXT NOT NULL DEFAULT '', specialties TEXT[] NOT NULL DEFAULT '{}', regions TEXT[] NOT NULL DEFAULT '{}',
    experience_years SMALLINT NOT NULL DEFAULT 0 CHECK (experience_years BETWEEN 0 AND 80),
    rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0 CHECK (rating_avg BETWEEN 0 AND 5),
    rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0), verified BOOLEAN NOT NULL DEFAULT false,
    guidance_fee_default INTEGER NOT NULL DEFAULT 0 CHECK (guidance_fee_default >= 0),
    lead_tier_pref TEXT NOT NULL DEFAULT 'standard' CHECK (lead_tier_pref IN ('standard', 'priority', 'all')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE crm.wallets (guide_id UUID PRIMARY KEY REFERENCES platform.users(id) ON DELETE CASCADE, balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE crm.wallet_txns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    kind crm_wallet_kind NOT NULL, amount INTEGER NOT NULL CHECK (amount <> 0), balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
    ref_type TEXT NOT NULL DEFAULT '', ref_id UUID, note TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_wallet_txns_guide_created ON crm.wallet_txns(guide_id, created_at DESC);

CREATE TABLE crm.leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), student_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    student_email CITEXT NOT NULL, student_name TEXT NOT NULL, student_city TEXT NOT NULL DEFAULT '', mobile_last4 TEXT NOT NULL DEFAULT '',
    college_id UUID NOT NULL REFERENCES catalog.colleges(id), course_id UUID REFERENCES catalog.courses(id),
    source TEXT NOT NULL CHECK (source IN ('college_card', 'profile_view', 'apply_start')),
    tier TEXT NOT NULL DEFAULT 'standard' CHECK (tier IN ('standard', 'priority')), status crm_lead_status NOT NULL DEFAULT 'open',
    price_credits INTEGER NOT NULL CHECK (price_credits > 0), announced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    announced_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'), CHECK (expires_at > announced_at),
    UNIQUE(student_id, college_id, source, announced_date)
);
CREATE INDEX idx_leads_open ON crm.leads(status, expires_at, announced_at DESC);
CREATE INDEX idx_leads_student_college ON crm.leads(student_id, college_id, announced_at DESC);
CREATE TABLE crm.lead_acquisitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), lead_id UUID NOT NULL UNIQUE REFERENCES crm.leads(id) ON DELETE CASCADE,
    guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE, price_credits INTEGER NOT NULL CHECK (price_credits > 0),
    contact_revealed BOOLEAN NOT NULL DEFAULT false, revealed_at TIMESTAMPTZ, acquired_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_acquisitions_guide ON crm.lead_acquisitions(guide_id, acquired_at DESC);
CREATE TABLE crm.contact_unlocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), lead_id UUID NOT NULL REFERENCES crm.leads(id) ON DELETE CASCADE,
    guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('call', 'share')), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE crm.guidance_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), student_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    student_name TEXT NOT NULL, student_email CITEXT NOT NULL, guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE, college_id UUID REFERENCES catalog.colleges(id),
    fee_credits INTEGER NOT NULL CHECK (fee_credits >= 0), status crm_guidance_status NOT NULL DEFAULT 'requested',
    student_note TEXT NOT NULL DEFAULT '', guide_note TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), decided_at TIMESTAMPTZ,
    UNIQUE NULLS NOT DISTINCT (student_id, guide_id, college_id)
);
CREATE INDEX idx_guidance_guide_status ON crm.guidance_requests(guide_id, status, created_at DESC);
CREATE INDEX idx_guidance_student ON crm.guidance_requests(student_id, created_at DESC);
CREATE TABLE crm.crm_students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE, student_name TEXT NOT NULL, student_email CITEXT NOT NULL,
    request_id UUID REFERENCES crm.guidance_requests(id),
    stage crm_stage NOT NULL DEFAULT 'new', last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(), notes_count INTEGER NOT NULL DEFAULT 0 CHECK (notes_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(guide_id, student_id)
);
CREATE INDEX idx_crm_students_guide_stage ON crm.crm_students(guide_id, stage, last_activity_at DESC);
CREATE TABLE crm.crm_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), crm_student_id UUID NOT NULL REFERENCES crm.crm_students(id) ON DELETE CASCADE,
    author_email CITEXT NOT NULL, text TEXT NOT NULL CHECK (length(btrim(text)) > 0), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_crm_notes_student ON crm.crm_notes(crm_student_id, created_at DESC);
CREATE TABLE crm.crm_stage_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), crm_student_id UUID NOT NULL REFERENCES crm.crm_students(id) ON DELETE CASCADE,
    from_stage crm_stage, to_stage crm_stage NOT NULL, changed_by CITEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE crm.access_grants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), student_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE, granted BOOLEAN NOT NULL DEFAULT true,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(), revoked_at TIMESTAMPTZ, UNIQUE(student_id, guide_id)
);
CREATE TABLE crm.lead_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), student_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_id UUID NOT NULL REFERENCES catalog.colleges(id), course_id UUID REFERENCES catalog.courses(id),
    source TEXT NOT NULL CHECK (source IN ('college_card', 'profile_view', 'apply_start')), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_lead_events_student_created ON crm.lead_events(student_id, created_at DESC);

CREATE TRIGGER tr_guide_profiles_updated_at BEFORE UPDATE ON crm.guide_profiles FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER tr_wallets_updated_at BEFORE UPDATE ON crm.wallets FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
GRANT USAGE ON SCHEMA crm TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA crm TO aarvethu_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA crm TO aarvethu_app;

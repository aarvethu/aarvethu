-- 099_v4_guide_concessions.sql
-- Guide fee-concession offers and the college verdict (V4.0 §08/§09,
-- user-directed 2026-12-05).
--
-- A guide may offer a college a fee concession for a specific course: the
-- college lists an official fee, the guide proposes a concession and a
-- validity window, and the college approves or rejects it. The student payable
-- fee is derived (official − concession), never typed. The guide's own
-- remuneration is stored on the offer but is private: no college, student or
-- public DTO carries it.
--
-- AARVETHU never funds the concession and never pays the guide a commission
-- (AGENTS.md §0.0): the college authorises the discount under its own
-- agreement, and the guide is remunerated by the college outside the platform.
-- This table is therefore the authorisation record, not a payout ledger.
--
-- Append-only history: `crm.guide_offer_decisions` records every verdict and is
-- never UPDATEd or DELETEd (no policy grants either). The offer row carries the
-- latest decision as a derived mirror so list queries stay single-table.

BEGIN;

DO $$ BEGIN
    CREATE TYPE crm.guide_offer_status AS ENUM (
        'pending', 'approved', 'rejected', 'withdrawn');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE crm.guide_offer_decision AS ENUM ('approve', 'reject');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS crm.guide_fee_offers (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id            UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_id          UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    course_label        TEXT        NOT NULL CHECK (char_length(course_label) BETWEEN 1 AND 200),
    department          TEXT        NOT NULL DEFAULT '' CHECK (char_length(department) <= 200),
    official_fee        NUMERIC(12,2) NOT NULL CHECK (official_fee > 0),
    concession_amount   NUMERIC(12,2) NOT NULL CHECK (concession_amount >= 0),
    student_payable_fee NUMERIC(12,2) GENERATED ALWAYS AS (official_fee - concession_amount) STORED,
    guide_remuneration  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (guide_remuneration >= 0),
    validity_from       DATE        NOT NULL,
    validity_to         DATE        NOT NULL,
    terms               TEXT        NOT NULL DEFAULT '' CHECK (char_length(terms) <= 4000),
    proof_object_key    TEXT        CHECK (proof_object_key IS NULL OR char_length(proof_object_key) BETWEEN 1 AND 1024),
    proof_file_name     TEXT        CHECK (proof_file_name IS NULL OR char_length(proof_file_name) BETWEEN 1 AND 255),
    status              crm.guide_offer_status NOT NULL DEFAULT 'pending',
    decided_by          UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    decided_at          TIMESTAMPTZ,
    decision_reason     TEXT        NOT NULL DEFAULT '' CHECK (char_length(decision_reason) <= 2000),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT guide_offer_validity CHECK (validity_to >= validity_from),
    CONSTRAINT guide_offer_concession_bounds CHECK (concession_amount <= official_fee),
    CONSTRAINT guide_offer_decision_complete CHECK (
        (status = 'pending' AND decided_at IS NULL)
        OR (status IN ('approved', 'rejected') AND decided_at IS NOT NULL)
        OR (status = 'withdrawn'))
);

CREATE INDEX IF NOT EXISTS idx_guide_offers_college_status
    ON crm.guide_fee_offers (college_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_guide_offers_guide
    ON crm.guide_fee_offers (guide_id, created_at DESC);

CREATE TABLE IF NOT EXISTS crm.guide_offer_decisions (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    offer_id    UUID        NOT NULL REFERENCES crm.guide_fee_offers(id) ON DELETE CASCADE,
    college_id  UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    decided_by  UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    decision    crm.guide_offer_decision NOT NULL,
    reason      TEXT        NOT NULL DEFAULT '' CHECK (char_length(reason) <= 2000),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guide_offer_decisions_offer
    ON crm.guide_offer_decisions (offer_id, created_at DESC);

-- ═══ RLS ═══
ALTER TABLE crm.guide_fee_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_fee_offers FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS guide_offer_read ON crm.guide_fee_offers;
CREATE POLICY guide_offer_read ON crm.guide_fee_offers
    FOR SELECT
    USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR college_id = (
            SELECT u.college_id FROM platform.users u
             WHERE u.id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

DROP POLICY IF EXISTS guide_offer_guide_write ON crm.guide_fee_offers;
CREATE POLICY guide_offer_guide_write ON crm.guide_fee_offers
    FOR INSERT
    WITH CHECK (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'guide'
    );

-- A guide may withdraw its own pending offer; a college decides offers
-- addressed to it. Both are UPDATEs, so one policy admits both parties and the
-- service enforces which transition is allowed.
DROP POLICY IF EXISTS guide_offer_update ON crm.guide_fee_offers;
CREATE POLICY guide_offer_update ON crm.guide_fee_offers
    FOR UPDATE
    USING (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR college_id = (
            SELECT u.college_id FROM platform.users u
             WHERE u.id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    )
    WITH CHECK (
        guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR college_id = (
            SELECT u.college_id FROM platform.users u
             WHERE u.id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    );

ALTER TABLE crm.guide_offer_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_offer_decisions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS guide_offer_decision_read ON crm.guide_offer_decisions;
CREATE POLICY guide_offer_decision_read ON crm.guide_offer_decisions
    FOR SELECT
    USING (
        college_id = (
            SELECT u.college_id FROM platform.users u
             WHERE u.id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
        OR EXISTS (SELECT 1 FROM crm.guide_fee_offers o
                    WHERE o.id = offer_id
                      AND o.guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

DROP POLICY IF EXISTS guide_offer_decision_insert ON crm.guide_offer_decisions;
CREATE POLICY guide_offer_decision_insert ON crm.guide_offer_decisions
    FOR INSERT
    WITH CHECK (
        decided_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'college'
    );

GRANT SELECT, INSERT, UPDATE ON crm.guide_fee_offers TO aarvethu_app;
GRANT SELECT, INSERT ON crm.guide_offer_decisions TO aarvethu_app;

COMMIT;

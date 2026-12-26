-- 144_v4_wave1_ops_actions.sql
-- Wave 1 operational actions for five canonical flows:
--   ADM-REQ-CORRECT  request partnter corrections on open partner requests
--   ADM-REQ-RESEND   resend an unredeemed invitation for an approved slot
--   ADM-LEAD-MATCH   match a consented lead to a recipient with capacity
--   ADM-GRV-ESCALATE review an assigned grievance escalation with owner/deadline
--   STU-EXPLORE-HELP record student consent on a free guidance request
--
-- Additive only: no existing column or policy is edited in place.

-- ═══ 1. Partner request corrections (ADM-REQ-CORRECT) ═══
ALTER TABLE system.partner_requests
    DROP CONSTRAINT IF EXISTS partner_requests_status_check;
ALTER TABLE system.partner_requests
    ADD CONSTRAINT partner_requests_status_check
    CHECK (status IN ('pending', 'contacted', 'approved', 'rejected', 'correction_requested'));

ALTER TABLE system.partner_requests
    ADD COLUMN IF NOT EXISTS correction_note        TEXT
        CHECK (correction_note IS NULL OR char_length(correction_note) <= 1000),
    ADD COLUMN IF NOT EXISTS correction_token       UUID,
    ADD COLUMN IF NOT EXISTS correction_requested_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS correction_expires_at  TIMESTAMPTZ;

-- ═══ 2. Partner invitations (ADM-REQ-RESEND) ═══
-- One invite row per delivery against the same approved slot. A resend marks
-- the previous issued row superseded (and expires it) before issuing a new one.
CREATE TABLE IF NOT EXISTS system.partner_invites (
    id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id           UUID        NOT NULL REFERENCES system.partner_requests(id) ON DELETE CASCADE,
    email                TEXT        NOT NULL,
    token                UUID        NOT NULL DEFAULT gen_random_uuid(),
    status               TEXT        NOT NULL DEFAULT 'issued'
                         CHECK (status IN ('issued', 'superseded', 'redeemed', 'expired')),
    issued_by            CITEXT,
    issued_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at           TIMESTAMPTZ NOT NULL DEFAULT now() + interval '14 days',
    superseded_at        TIMESTAMPTZ,
    delivery_attempts    INT         NOT NULL DEFAULT 1 CHECK (delivery_attempts >= 1),
    last_delivery_error  TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_partner_invites_request
    ON system.partner_invites (request_id, issued_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_invites_active
    ON system.partner_invites (request_id)
    WHERE status = 'issued';

ALTER TABLE system.partner_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_invites FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_invites_admin ON system.partner_invites;
CREATE POLICY partner_invites_admin ON system.partner_invites FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
GRANT SELECT, INSERT, UPDATE ON system.partner_invites TO aarvethu_app;

-- ═══ 3. Consented lead matches (ADM-LEAD-MATCH) ═══
ALTER TABLE crm.guide_profiles
    ADD COLUMN IF NOT EXISTS lead_capacity INT NOT NULL DEFAULT 20
        CHECK (lead_capacity > 0);
ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS lead_capacity INT NOT NULL DEFAULT 20
        CHECK (lead_capacity > 0);

CREATE TABLE IF NOT EXISTS crm.lead_matches (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guidance_request_id UUID        NOT NULL REFERENCES crm.guidance_requests(id) ON DELETE CASCADE,
    recipient_kind      TEXT        NOT NULL CHECK (recipient_kind IN ('guide', 'college')),
    recipient_id        UUID        NOT NULL,
    preview             JSONB       NOT NULL DEFAULT '{}'::jsonb,
    exclusive           BOOLEAN     NOT NULL DEFAULT false,
    status              TEXT        NOT NULL DEFAULT 'matched'
                        CHECK (status IN ('matched', 'revoked')),
    matched_by          CITEXT,
    matched_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lead_matches_recipient
    ON crm.lead_matches (recipient_kind, recipient_id)
    WHERE status = 'matched';
-- An exclusive request admits exactly one active match.
CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_matches_exclusive
    ON crm.lead_matches (guidance_request_id)
    WHERE status = 'matched' AND exclusive;
-- The same recipient never receives a duplicate active match for one request.
CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_matches_recipient_once
    ON crm.lead_matches (guidance_request_id, recipient_kind, recipient_id)
    WHERE status = 'matched';

ALTER TABLE crm.lead_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.lead_matches FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lead_matches_admin ON crm.lead_matches;
CREATE POLICY lead_matches_admin ON crm.lead_matches FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
GRANT SELECT, INSERT, UPDATE ON crm.lead_matches TO aarvethu_app;

-- ═══ 4. Grievance escalation review (ADM-GRV-ESCALATE) ═══
ALTER TABLE engagement.grievance_escalations
    DROP CONSTRAINT IF EXISTS grievance_escalations_status_check;
ALTER TABLE engagement.grievance_escalations
    ADD CONSTRAINT grievance_escalations_status_check
    CHECK (status IN ('requested', 'acknowledged', 'declined', 'escalated', 'resolved'));

ALTER TABLE engagement.grievance_escalations
    ADD COLUMN IF NOT EXISTS owner                    CITEXT,
    ADD COLUMN IF NOT EXISTS due_at                   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS decision                 TEXT
        CHECK (decision IS NULL OR decision IN ('upheld', 'declined', 'forwarded_external')),
    ADD COLUMN IF NOT EXISTS review_note              TEXT
        CHECK (review_note IS NULL OR char_length(review_note) <= 2000),
    ADD COLUMN IF NOT EXISTS reviewed_by              CITEXT,
    ADD COLUMN IF NOT EXISTS reviewed_at              TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS external_authority       TEXT,
    ADD COLUMN IF NOT EXISTS external_delivery_claimed BOOLEAN NOT NULL DEFAULT false;

-- ═══ 5. Student explore consent (STU-EXPLORE-HELP) ═══
ALTER TABLE crm.guidance_requests
    ADD COLUMN IF NOT EXISTS consent_recipient   BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS consent_recorded_at TIMESTAMPTZ;

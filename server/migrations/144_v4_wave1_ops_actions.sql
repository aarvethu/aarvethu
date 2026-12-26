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

-- ═══ 6. Grievance student transitions (ADM-GRV-ESCALATE gap fix) ═══
-- 136's student UPDATE policy blocked the student-driven escalate
-- (open -> escalated) and reopen (resolved -> under_review) status writes,
-- while 142's replacement broke attach-while-open and silently no-oped edits
-- on resolved rows. Restore the strict own/active-row policy for ordinary
-- edits and move the two status transitions into a server-owned SECURITY
-- DEFINER function that validates ownership and the source status itself.
DROP POLICY IF EXISTS academic_grievances_student_update ON engagement.academic_grievances;
CREATE POLICY academic_grievances_student_update ON engagement.academic_grievances
    FOR UPDATE
    USING (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND current_setting('app.current_user_role', true) = 'student'
        AND status IN ('open', 'under_review', 'escalated')
    )
    WITH CHECK (
        student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND status IN ('open', 'under_review', 'escalated')
    );

CREATE OR REPLACE FUNCTION engagement.fn_student_transition_grievance(
    p_grievance      UUID,
    p_student        UUID,
    p_from           TEXT[],
    p_to             TEXT,
    p_clear_resolved BOOLEAN DEFAULT false
) RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = engagement, pg_temp AS $$
DECLARE
    changed INT;
BEGIN
    UPDATE academic_grievances
       SET status = p_to,
           resolved_at = CASE WHEN p_clear_resolved THEN NULL ELSE resolved_at END,
           updated_at = now()
     WHERE id = p_grievance
       AND student_user_id = p_student
       AND status = ANY(p_from);
    GET DIAGNOSTICS changed = ROW_COUNT;
    RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION engagement.fn_student_transition_grievance(UUID, UUID, TEXT[], TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engagement.fn_student_transition_grievance(UUID, UUID, TEXT[], TEXT, BOOLEAN) TO aarvethu_app;

-- ═══ 5. Student explore consent (STU-EXPLORE-HELP) ═══
ALTER TABLE crm.guidance_requests
    ADD COLUMN IF NOT EXISTS consent_recipient   BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS consent_recorded_at TIMESTAMPTZ;

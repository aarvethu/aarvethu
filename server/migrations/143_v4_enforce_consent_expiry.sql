-- 143_v4_enforce_consent_expiry.sql
-- Enforces crm.access_grants.expires_at in crm.fn_guide_reveal_contact,
-- matching guide/repository.go (AccessGranted requires expires_at IS NULL OR
-- expires_at > now()). Builds on 141 (revoke blocks guidance reveal); both
-- consent branches now treat an expired grant as inactive.
--
-- Guidance requests do NOT create a crm.access_grants row (they create a
-- crm.guidance_requests row and an open lead with source='guidance_request'),
-- so requiring an active grant would break every legitimate guidance-request
-- lead. The exact consent rule for p_kind = 'call' is therefore:
--   consent = (student has an ACTIVE grant for this guide:
--                g.granted AND g.revoked_at IS NULL AND
--                (g.expires_at IS NULL OR g.expires_at > now()))
--          OR (lead has a guidance_request_id AND NO REVOKED OR EXPIRED grant
--                exists for this (student_id, guide_id) pair, where a grant
--                row is inactive when NOT g.granted OR g.revoked_at IS NOT
--                NULL OR (g.expires_at IS NOT NULL AND g.expires_at <= now());
--                an anonymous landing request with no student_id has no
--                grant row, so the NOT EXISTS holds and consent stands).
-- Re-granting clears the revoke and sets a fresh expires_at, so the
-- guidance-request path works again after an explicit re-grant.
-- Everything else in crm.fn_guide_reveal_contact (role/acquisition/lock checks,
-- return shape, unlock row and acquisition update) is unchanged from 095.
CREATE OR REPLACE FUNCTION crm.fn_guide_reveal_contact(p_lead_id UUID, p_kind TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, platform, pg_temp
AS $$
DECLARE
    v_guide UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_mobile TEXT;
    v_student UUID;
    v_guidance UUID;
    v_consent BOOLEAN;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'guide'
       OR p_kind NOT IN ('call', 'share')
       OR NOT EXISTS (SELECT 1 FROM lead_acquisitions WHERE lead_id = p_lead_id AND guide_id = v_guide) THEN
        RAISE EXCEPTION 'acquired lead required' USING ERRCODE = '42501';
    END IF;

    SELECT l.student_id, l.guidance_request_id,
           COALESCE(
               (SELECT u.mobile FROM platform.users u WHERE u.id = l.student_id),
               (SELECT r.student_mobile FROM crm.guidance_requests r WHERE r.id = l.guidance_request_id)
           )
    INTO v_student, v_guidance, v_mobile
    FROM crm.leads l WHERE l.id = p_lead_id;
    IF v_mobile IS NULL THEN
        RAISE EXCEPTION 'student contact unavailable' USING ERRCODE = 'P0002';
    END IF;

    IF p_kind = 'call' THEN
        v_consent := (v_student IS NOT NULL AND EXISTS (
                SELECT 1 FROM crm.access_grants g
                WHERE g.student_id = v_student AND g.guide_id = v_guide
                  AND g.granted AND g.revoked_at IS NULL
                  AND (g.expires_at IS NULL OR g.expires_at > now())))
            OR (v_guidance IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM crm.access_grants g
                WHERE g.student_id = v_student AND g.guide_id = v_guide
                  AND (NOT g.granted OR g.revoked_at IS NOT NULL
                       OR (g.expires_at IS NOT NULL AND g.expires_at <= now()))));
        IF NOT v_consent THEN
            RAISE EXCEPTION 'student consent required to reveal contact' USING ERRCODE = '42501';
        END IF;
    END IF;

    INSERT INTO crm.contact_unlocks(lead_id, guide_id, kind) VALUES(p_lead_id, v_guide, p_kind)
    ON CONFLICT DO NOTHING;
    UPDATE crm.lead_acquisitions SET contact_revealed = true, revealed_at = COALESCE(revealed_at, now())
    WHERE lead_id = p_lead_id AND guide_id = v_guide;
    RETURN v_mobile;
END $$;

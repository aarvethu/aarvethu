-- 080_partner_requests.sql
-- Inbound partner-request intake (user-directed 2026-10-13).
--
-- The /partner hub collects interest from four tracks — guide, college,
-- learning and career. The college track keeps the real registration flow
-- (POST /auth/register role=college); the three lightweight tracks
-- (guide/learning/career) POST to the new public route and land here so the
-- Super Admin can triage them from the console (Partner Requests tab).
--
-- system.partner_requests is inbound demand, NOT the admin-managed landing
-- rails (system.landing_partners). RLS is ENABLED + FORCED with an admin-only
-- policy; there is deliberately NO public policy. The unauthenticated public
-- route inserts through system.fn_create_partner_request (SECURITY DEFINER,
-- owned by the table owner) — the same narrowly-scoped privileged-write pattern
-- used for the anonymous "Ask a Guide" capture (073) and partner registration
-- (020). The function validates every field a second time (defence in depth);
-- the Go service validates first (§3.4). The function never returns PII.
--
-- Traceability: partner intake → this table
-- (docs/client-web-architecture.md §6.1ar / new §6.1az, docs/server-architecture.md §5.25).
--
-- Run through the owner pool (cmd/migrate needsSuperuser): the SECURITY DEFINER
-- function is reassigned to neondb_owner.

-- ═══ 1. Table ═══
CREATE TABLE system.partner_requests (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    kind       TEXT        NOT NULL CHECK (kind IN ('guide', 'college', 'learning', 'career')),
    name       TEXT        NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
    email      TEXT        NOT NULL CHECK (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
    -- Optional for the lightweight tracks; when present it must be a valid
    -- Indian mobile (same shape the guidance capture enforces).
    phone      TEXT        CHECK (phone IS NULL OR phone ~ '^[6-9][0-9]{9}$'),
    org        TEXT        CHECK (org IS NULL OR char_length(org) <= 160),
    website    TEXT        CHECK (website IS NULL OR char_length(website) <= 300),
    message    TEXT        CHECK (message IS NULL OR char_length(message) <= 1000),
    status     TEXT        NOT NULL DEFAULT 'pending'
                           CHECK (status IN ('pending', 'contacted', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_partner_requests_status_created
    ON system.partner_requests (status, created_at DESC);
CREATE INDEX idx_partner_requests_kind_created
    ON system.partner_requests (kind, created_at DESC);

-- ═══ 2. RLS: admin-only (public insert goes through the definer function) ═══
ALTER TABLE system.partner_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.partner_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS partner_requests_admin ON system.partner_requests;
CREATE POLICY partner_requests_admin ON system.partner_requests FOR ALL
    USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

-- ═══ 3. Anonymous capture (SECURITY DEFINER — route is unauthenticated) ═══
CREATE OR REPLACE FUNCTION system.fn_create_partner_request(
    p_kind    TEXT,
    p_name    TEXT,
    p_email   TEXT,
    p_phone   TEXT,
    p_org     TEXT,
    p_website TEXT,
    p_message TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_temp
AS $$
DECLARE
    v_id UUID;
BEGIN
    IF p_kind IS NULL OR p_kind NOT IN ('guide', 'college', 'learning', 'career') THEN
        RAISE EXCEPTION 'invalid kind' USING ERRCODE = '22023';
    END IF;
    IF p_name IS NULL OR char_length(btrim(p_name)) = 0 OR char_length(btrim(p_name)) > 120 THEN
        RAISE EXCEPTION 'invalid name' USING ERRCODE = '22023';
    END IF;
    IF p_email IS NULL OR p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
        RAISE EXCEPTION 'invalid email' USING ERRCODE = '22023';
    END IF;
    IF p_phone IS NOT NULL AND p_phone <> '' AND p_phone !~ '^[6-9][0-9]{9}$' THEN
        RAISE EXCEPTION 'invalid phone' USING ERRCODE = '22023';
    END IF;
    IF p_org IS NOT NULL AND char_length(p_org) > 160 THEN
        RAISE EXCEPTION 'org too long' USING ERRCODE = '22023';
    END IF;
    IF p_website IS NOT NULL AND char_length(p_website) > 300 THEN
        RAISE EXCEPTION 'website too long' USING ERRCODE = '22023';
    END IF;
    IF p_message IS NOT NULL AND char_length(p_message) > 1000 THEN
        RAISE EXCEPTION 'message too long' USING ERRCODE = '22023';
    END IF;

    INSERT INTO system.partner_requests (kind, name, email, phone, org, website, message)
    VALUES (
        p_kind,
        btrim(p_name),
        lower(btrim(p_email)),
        NULLIF(btrim(p_phone), ''),
        NULLIF(btrim(p_org), ''),
        NULLIF(btrim(p_website), ''),
        NULLIF(btrim(p_message), '')
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END $$;

ALTER FUNCTION system.fn_create_partner_request(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)
    OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION system.fn_create_partner_request(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION system.fn_create_partner_request(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO aarvethu_app;

GRANT SELECT, UPDATE ON system.partner_requests TO aarvethu_app;
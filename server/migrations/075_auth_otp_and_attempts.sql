-- 075_auth_otp_and_attempts.sql
-- Production email + OTP auth, verification flags, and login-attempt capture
-- (user-directed, 2026-10-11).
--
-- This migration adds the persistence for the auth rework:
--   1. platform.users.email_verified_at / mobile_verified_at — verification
--      flags. Mobile verification is enforced in code (a NOT NULL would make
--      every pre-existing row unloadable); email verification is recorded on
--      the first successful OTP exchange.
--   2. platform.email_otps — the hashed, single-use, expiring email OTP store.
--      A table (not Valkey) so an OTP survives a restart and is auditable;
--      Valkey stays cache-only. FORCE-RLS with no direct app access: the
--      pre-session writer reaches it only through the narrowly scoped
--      SECURITY DEFINER functions below (the 019 fn_create_student_profile
--      pattern), so an unauthenticated request can never INSERT/SELECT the
--      table directly.
--   3. platform.login_attempts — a deduplicated, mutable "someone tried to log
--      in as an unregistered college/guide on the public login page" feed.
--      Kept separate from system.audit_log, which is the append-only user-action
--      trail (trust rules §12.8 / §3.11): this row is UPDATEd (count + last
--      seen) and later linked to the converted user.
--
-- Run as the owner role (SECURITY DEFINER ownership + FORCE-RLS writes), matching
-- 041/073. Routed through the owner pool by cmd/migrate needsSuperuser.
--
-- Traceability: email+OTP auth → these columns/tables/functions
-- (docs/server-architecture.md §5.1, docs/db-schema.md §4.1/§11).

-- ═══ 1. Verification flags on platform.users ═══
-- platform.users is ENABLE-not-FORCE (013_rls_force.sql) — it is the auth trust
-- boundary and its security boundary is the identity service, not RLS.
ALTER TABLE platform.users
    ADD COLUMN IF NOT EXISTS email_verified_at  TIMESTAMPTZ;
ALTER TABLE platform.users
    ADD COLUMN IF NOT EXISTS mobile_verified_at TIMESTAMPTZ;

-- ═══ 2. platform.email_otps ═══
CREATE TABLE IF NOT EXISTS platform.email_otps (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    email       CITEXT      NOT NULL,
    role        TEXT        NOT NULL CHECK (role IN ('student', 'guide', 'college')),
    otp_hash    TEXT        NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    attempts    SMALLINT    NOT NULL DEFAULT 0,
    consumed_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_otps_lookup
    ON platform.email_otps (email, role, created_at DESC);

ALTER TABLE platform.email_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.email_otps FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_otps_admin ON platform.email_otps;
CREATE POLICY email_otps_admin ON platform.email_otps
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

GRANT SELECT, INSERT, UPDATE, DELETE ON platform.email_otps TO aarvethu_app;

-- ═══ 3. platform.login_attempts ═══
CREATE TABLE IF NOT EXISTS platform.login_attempts (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    email            CITEXT      NOT NULL,
    attempted_role   TEXT        NOT NULL CHECK (attempted_role IN ('college', 'guide')),
    source           TEXT        NOT NULL DEFAULT 'login_page',
    first_seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    attempt_count    INTEGER     NOT NULL DEFAULT 1,
    converted_user_id UUID       REFERENCES platform.users(id) ON DELETE SET NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- CITEXT dedupes case-insensitively, so (email, attempted_role) is the natural
-- upsert key (one row per email+role, count incremented).
CREATE UNIQUE INDEX IF NOT EXISTS uq_login_attempts_email_role
    ON platform.login_attempts (email, attempted_role);

ALTER TABLE platform.login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.login_attempts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS login_attempts_admin ON platform.login_attempts;
CREATE POLICY login_attempts_admin ON platform.login_attempts
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

GRANT SELECT, INSERT, UPDATE, DELETE ON platform.login_attempts TO aarvethu_app;

-- ═══ 4. SECURITY DEFINER functions (pre-session writers) ═══

-- fn_email_otp_store: invalidates any prior unconsumed OTP for the email+role
-- and inserts the new hashed code. Returns 'cooldown' when the last code was
-- minted within p_cooldown_seconds (the caller maps this to 429), else 'stored'.
CREATE OR REPLACE FUNCTION platform.fn_email_otp_store(
    p_email            TEXT,
    p_role             TEXT,
    p_otp_hash         TEXT,
    p_ttl_seconds      INTEGER,
    p_cooldown_seconds INTEGER
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
    v_last TIMESTAMPTZ;
BEGIN
    IF p_role NOT IN ('student', 'guide', 'college') THEN
        RAISE EXCEPTION 'invalid role' USING ERRCODE = '22023';
    END IF;
    IF p_otp_hash IS NULL OR length(p_otp_hash) = 0 THEN
        RAISE EXCEPTION 'invalid otp hash' USING ERRCODE = '22023';
    END IF;

    SELECT max(created_at) INTO v_last
    FROM platform.email_otps
    WHERE email = p_email::public.CITEXT AND role = p_role;

    IF v_last IS NOT NULL AND v_last > now() - make_interval(secs => p_cooldown_seconds) THEN
        RETURN 'cooldown';
    END IF;

    UPDATE platform.email_otps SET consumed_at = now()
    WHERE email = p_email::public.CITEXT AND role = p_role AND consumed_at IS NULL;

    INSERT INTO platform.email_otps (email, role, otp_hash, expires_at)
    VALUES (p_email::public.CITEXT, p_role, p_otp_hash,
            now() + make_interval(secs => p_ttl_seconds));

    RETURN 'stored';
END $$;

-- fn_email_otp_consume: atomically validates the newest unconsumed OTP.
-- Returns one of 'ok' | 'invalid' | 'expired' | 'too_many' | 'none'. A match is
-- consumed (single-use); a mismatch increments the attempt counter.
CREATE OR REPLACE FUNCTION platform.fn_email_otp_consume(
    p_email        TEXT,
    p_role         TEXT,
    p_otp_hash     TEXT,
    p_max_attempts INTEGER
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
    v RECORD;
BEGIN
    SELECT id, otp_hash, expires_at, attempts
    INTO v
    FROM platform.email_otps
    WHERE email = p_email::public.CITEXT AND role = p_role AND consumed_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN 'none';
    END IF;
    IF v.expires_at < now() THEN
        RETURN 'expired';
    END IF;
    IF v.attempts >= p_max_attempts THEN
        RETURN 'too_many';
    END IF;

    UPDATE platform.email_otps SET attempts = attempts + 1 WHERE id = v.id;

    IF v.otp_hash = p_otp_hash THEN
        UPDATE platform.email_otps SET consumed_at = now() WHERE id = v.id;
        RETURN 'ok';
    END IF;

    RETURN 'invalid';
END $$;

-- fn_record_login_attempt: upsert the deduplicated college/guide attempt feed.
-- Best-effort by contract — the caller swallows any error so a probe never
-- fails because attempt capture did.
CREATE OR REPLACE FUNCTION platform.fn_record_login_attempt(
    p_email TEXT,
    p_role  TEXT
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
    IF p_role NOT IN ('college', 'guide') THEN
        RETURN;
    END IF;

    INSERT INTO platform.login_attempts (email, attempted_role)
    VALUES (p_email::public.CITEXT, p_role)
    ON CONFLICT (email, attempted_role) DO UPDATE
        SET last_seen_at  = now(),
            attempt_count = platform.login_attempts.attempt_count + 1;
END $$;

-- fn_create_guide_profile: the public guide registration form is unauthenticated
-- and crm.guide_profiles is FORCE-RLS, so it reaches the table only through this
-- narrowly scoped SECURITY DEFINER function (the 019 fn_create_student_profile
-- pattern). Mirrors the same three-column stub.
CREATE OR REPLACE FUNCTION platform.fn_create_guide_profile(
    p_user_id      UUID,
    p_display_name TEXT
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
BEGIN
    INSERT INTO guide_profiles (user_id, display_name)
    VALUES (p_user_id, COALESCE(NULLIF(btrim(p_display_name), ''), 'Guide'))
    ON CONFLICT (user_id) DO NOTHING;
END $$;

-- ═══ 5. Support role may manage guide profiles ═══
-- 042 granted guide_profiles_admin to the admin role only. Support manages
-- guides from the support console, so extend the write surface to support too
-- (the Go service still enforces the guide-only target scope).
DROP POLICY IF EXISTS guide_profiles_support ON crm.guide_profiles;
CREATE POLICY guide_profiles_support ON crm.guide_profiles FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- ═══ 6. Ownership + grants ═══
ALTER FUNCTION platform.fn_email_otp_store(TEXT, TEXT, TEXT, INTEGER, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION platform.fn_email_otp_consume(TEXT, TEXT, TEXT, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION platform.fn_record_login_attempt(TEXT, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION platform.fn_create_guide_profile(UUID, TEXT) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION platform.fn_email_otp_store(TEXT, TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.fn_email_otp_consume(TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.fn_record_login_attempt(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.fn_create_guide_profile(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION platform.fn_email_otp_store(TEXT, TEXT, TEXT, INTEGER, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION platform.fn_email_otp_consume(TEXT, TEXT, TEXT, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION platform.fn_record_login_attempt(TEXT, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION platform.fn_create_guide_profile(UUID, TEXT) TO aarvethu_app;

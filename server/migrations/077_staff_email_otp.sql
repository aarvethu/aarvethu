-- 077_staff_email_otp.sql
-- Staff (admin/support) email+OTP login: no passwords (user-directed, 2026-10-12).
--
-- The isolated /superadmin and /supportadmin portals move onto the same Vercel
-- email-OTP lifecycle + Go HMAC mint bridge as student/guide/college. Staff
-- passwords are removed outright: every admin/support row is written the
-- unusable `!` marker (the same marker 075/076 use for OTP/Clerk students) and
-- the DB layer that stores/consumes OTPs now accepts the admin/support roles.
--
-- This migration creates no new relation, so the schema object guard cannot see
-- it. It is tracked in db/data_repairs.go so --verify and --apply-pending treat
-- an unapplied 077 as pending (the effect predicate is the widened CHECK).
--
-- Run as the owner role (SECURITY DEFINER ownership + FORCE-RLS table DDL),
-- matching 075. Routed through the owner pool by cmd/migrate needsSuperuser.
--
-- Traceability: OTP-only staff auth → 077 (docs/server-architecture.md §5.24,
-- docs/db-schema.md §4.1/§11, AGENTS.md §3.2 deviation record).

-- ═══ 1. Widen the OTP role allowlist to include admin/support ═══
-- 075 created the CHECK inline ("role TEXT NOT NULL CHECK (role IN (...))"),
-- which PostgreSQL auto-names. Drop whatever CHECK on the table references the
-- role column, then re-add the widened one under a stable name.
DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'platform.email_otps'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%role%'
    LOOP
        EXECUTE format('ALTER TABLE platform.email_otps DROP CONSTRAINT %I', c.conname);
    END LOOP;
END $$;

ALTER TABLE platform.email_otps
    ADD CONSTRAINT email_otps_role_check
    CHECK (role IN ('student', 'guide', 'college', 'admin', 'support'));

-- ═══ 2. Re-create the SECURITY DEFINER OTP writers with the widened guard ═══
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
    IF p_role NOT IN ('student', 'guide', 'college', 'admin', 'support') THEN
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

-- ═══ 3. Invalidate every existing staff password ═══
-- '!' is the platform's unusable-hash marker: split-length parsing in
-- verifyPassword fails, so the legacy /auth/login and the deleted
-- /auth/staff/login can never authenticate a staff row again.
UPDATE platform.users
SET password_hash = '!', updated_at = now()
WHERE role IN ('admin', 'support')
  AND password_hash <> '!';

-- ═══ 4. Ownership + grants (mirror 075 §6) ═══
ALTER FUNCTION platform.fn_email_otp_store(TEXT, TEXT, TEXT, INTEGER, INTEGER) OWNER TO neondb_owner;
ALTER FUNCTION platform.fn_email_otp_consume(TEXT, TEXT, TEXT, INTEGER) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION platform.fn_email_otp_store(TEXT, TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.fn_email_otp_consume(TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION platform.fn_email_otp_store(TEXT, TEXT, TEXT, INTEGER, INTEGER) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION platform.fn_email_otp_consume(TEXT, TEXT, TEXT, INTEGER) TO aarvethu_app;
-- 088_identity_user_writes.sql
-- Privileged pre-session writes to platform.users (P0 fix, 2026-10-18).
--
-- PROBLEM. Registration and the two session-mint bridges
-- (MintEmailSession / MintGoogleSession) insert and update platform.users
-- BEFORE any session context exists. Those writes are direct DML from the
-- identity repository:
--
--     INSERT INTO platform.users ...   (CreateUser)
--     UPDATE platform.users ...        (SetEmailVerified, SetGoogleSub,
--                                       SetMobileVerified)
--
-- platform.users is ENABLE-not-FORCE RLS and its policies are SELECT-only
-- (users_auth_lookup / users_self / users_refresh_lookup) plus users_admin
-- (FOR ALL, admin/support only) — there is deliberately no guest INSERT policy
-- (013_rls_force.sql). The original design assumed the runtime connection was
-- the table owner (owner bypasses ENABLE-not-FORCE RLS). Production runs as the
-- dedicated non-owner role aarvethu_app, so:
--
--   * INSERT is denied outright (SQLSTATE 42501) → every new student/guide/
--     college registration and every auto-provisioned student 500s.
--   * UPDATE is denied silently (0 rows, Exec reports success) → email/mobile
--     verification stamps never land and a Google relink is misreported as
--     ErrGoogleLinked (a phantom 403).
--
-- FIX. The same narrowly-scoped SECURITY DEFINER pattern this codebase already
-- uses for every other unauthenticated write — fn_create_student_profile (019),
-- fn_create_college (020), fn_create_guide_profile (075), fn_grant_signup_credits
-- (051). The caller stays the app role; each function performs exactly one
-- privileged operation on one user row. No policy is relaxed and no guest write
-- is opened; validation stays server-side (trust rules §3.4).
--
-- ALTER TABLE ... NO FORCE documents and re-asserts the 013 invariant that
-- platform.users stays ENABLE-not-FORCE (the auth trust boundary is the identity
-- service, not RLS). It is a no-op when the flag is already correct.
--
-- Run as the owner role (function ownership + ALTER TABLE on the owner-owned
-- platform.users table), matching 075/076/078. Routed through the owner pool by
-- cmd/migrate needsSuperuser.
--
-- Traceability: identity pre-session writes → these functions
-- (docs/server-architecture.md §5.24, docs/db-schema.md §4.1/§11, AGENTS §3.10).

-- ═══ 1. Create user (registration + auto-provision) ═══
-- Mirrors the former CreateUser INSERT. password_hash is always the unusable
-- marker '!': every role authenticates by email OTP or Google, never a password.
-- The DB CHECKs (ck_users_role_college, ck_users_role_student_id, ck_users_email)
-- remain the outer wall; this validates the same shape earlier with a clear code.
CREATE OR REPLACE FUNCTION platform.fn_create_user(
    p_email      TEXT,
    p_role       TEXT,
    p_name       TEXT,
    p_mobile     TEXT,
    p_student_id TEXT,
    p_college_id UUID
) RETURNS TABLE (id UUID, created_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
    IF p_role NOT IN ('student', 'guide', 'college') THEN
        RAISE EXCEPTION 'invalid role' USING ERRCODE = '22023';
    END IF;
    IF p_email IS NULL OR p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
        RAISE EXCEPTION 'invalid email' USING ERRCODE = '22023';
    END IF;
    IF p_role = 'college' AND p_college_id IS NULL THEN
        RAISE EXCEPTION 'college_id is required for a college user' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    INSERT INTO platform.users AS u (email, password_hash, role, name, mobile, student_id, college_id)
    VALUES (p_email::public.citext, '!', p_role::public.user_role,
            COALESCE(NULLIF(btrim(p_name), ''), 'User'),
            NULLIF(p_mobile, ''), NULLIF(p_student_id, ''), p_college_id)
    RETURNING u.id, u.created_at;
END $$;

-- ═══ 2. Verification stamps (email + mobile) ═══
-- email_verified_at is stamped once (first successful OTP/Google); mobile is
-- stored with its verified timestamp.
CREATE OR REPLACE FUNCTION platform.fn_stamp_email_verified(p_user UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
    UPDATE platform.users
       SET email_verified_at = now(), updated_at = now()
     WHERE id = p_user AND email_verified_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION platform.fn_stamp_mobile_verified(p_user UUID, p_mobile TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
    IF p_mobile IS NULL OR p_mobile !~ '^[6-9][0-9]{9}$' THEN
        RAISE EXCEPTION 'invalid mobile' USING ERRCODE = '22023';
    END IF;
    UPDATE platform.users
       SET mobile = p_mobile, mobile_verified_at = now(), updated_at = now()
     WHERE id = p_user;
END $$;

-- ═══ 3. Google account link ═══
-- Returns an explicit outcome so Go can never confuse a denied UPDATE (0 rows)
-- with an already-linked account:
--   0 = linked now   1 = already linked to this same sub   2 = already a
--   different sub (Go maps to the existing 403 ErrGoogleLinked). A unique
-- violation on uq_users_google_sub is still raised as 23505 and mapped by Go.
CREATE OR REPLACE FUNCTION platform.fn_link_google_sub(p_user UUID, p_sub TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
    v_current TEXT;
BEGIN
    IF p_sub IS NULL OR length(btrim(p_sub)) = 0 THEN
        RAISE EXCEPTION 'google sub is required' USING ERRCODE = '22023';
    END IF;

    SELECT google_sub INTO v_current
      FROM platform.users
     WHERE id = p_user
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'user not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_current = p_sub THEN
        RETURN 1;
    END IF;
    IF v_current IS NOT NULL THEN
        RETURN 2;
    END IF;

    UPDATE platform.users
       SET google_sub = p_sub, updated_at = now()
     WHERE id = p_user;

    RETURN 0;
END $$;

-- ═══ 4. Re-assert the 013 invariant ═══
-- platform.users must stay ENABLE-not-FORCE: SECURITY DEFINER functions (owned by
-- neondb_owner) are the privileged write path, and the auth trust boundary is the
-- identity service. No-op when already correct.
ALTER TABLE platform.users NO FORCE ROW LEVEL SECURITY;

-- ═══ 5. Ownership + grants ═══
ALTER FUNCTION platform.fn_create_user(TEXT, TEXT, TEXT, TEXT, TEXT, UUID) OWNER TO neondb_owner;
ALTER FUNCTION platform.fn_stamp_email_verified(UUID) OWNER TO neondb_owner;
ALTER FUNCTION platform.fn_stamp_mobile_verified(UUID, TEXT) OWNER TO neondb_owner;
ALTER FUNCTION platform.fn_link_google_sub(UUID, TEXT) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION platform.fn_create_user(TEXT, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.fn_stamp_email_verified(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.fn_stamp_mobile_verified(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.fn_link_google_sub(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION platform.fn_create_user(TEXT, TEXT, TEXT, TEXT, TEXT, UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION platform.fn_stamp_email_verified(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION platform.fn_stamp_mobile_verified(UUID, TEXT) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION platform.fn_link_google_sub(UUID, TEXT) TO aarvethu_app;

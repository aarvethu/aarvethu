-- 033_student_mobile_otp_login.sql
-- Student Mobile + OTP login (user-directed deviation, 2026-09-15).
--
-- Student identity for login is the mobile number (Aadhaar removed; OTP login
-- by mobile replaces email+password for the student role). This migration:
--   1. Makes mobile unambiguous for active (non-deleted) users via a partial
--      unique index, so a mobile lookup always resolves to one account.
--   2. Extends the `users_auth_lookup` RLS policy so the unauthenticated OTP
--      lookup can match by mobile too (defense-in-depth parity with email).
--
-- platform.users is ENABLE-not-FORCE (auth trust boundary, 013_rls_force.sql),
-- so the owner role bypasses RLS and the identity service is the security
-- boundary. db-schema.md §11 / AGENTS.md §3.4.

-- Unique active mobile (excludes soft-deleted rows).
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_active_mobile
  ON platform.users (mobile)
  WHERE mobile IS NOT NULL AND deleted_at IS NULL;

-- Extend users_auth_lookup to also match the unauthenticated OTP-by-mobile
-- lookup (app.auth_mobile set by identity service). Mirrors the email clause.
DROP POLICY IF EXISTS users_auth_lookup ON platform.users;
CREATE POLICY users_auth_lookup ON platform.users
  FOR SELECT USING (
    email = current_setting('app.auth_email', true)
    OR mobile = current_setting('app.auth_mobile', true)
  );

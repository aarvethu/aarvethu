-- 076_clerk_student_identity.sql
-- Clerk student identity link (user-directed, 2026-10-12).
--
-- The public /login Student tab moves to Clerk (email + Clerk's own OTP/OAuth).
-- Clerk owns the student credential; the AARVETHU session is still minted by the
-- Go identity service at POST /auth/clerk/mint, so the platform keeps a single
-- session authority (platform.sessions/JWT/cookies/audit, AGENTS §3.5).
--
-- This migration adds exactly one column:
--   platform.users.clerk_id — the Clerk user id (e.g. "user_2ab…") linked to a
--   platform user. It is nullable: guide/college/staff users never have one, and
--   existing students created through email OTP are linked lazily on their first
--   Clerk login (the verified Clerk email is the join key).
--
-- password_hash intentionally STAYS NOT NULL. Clerk students are auto-provisioned
-- with the same unusable marker ("!") the email-OTP path already writes
-- (otp_service.go autoCreateStudent), so no column narrowing and no data repair
-- is required.
--
-- platform.email_otps.role='student' rows/functions (075) are UNCHANGED and
-- retained for append-only historical compatibility; the guide/college OTP flow
-- still uses them. Student OTP issuance is simply no longer offered by the web
-- client.
--
-- No new relation/function/enum, so the schema guard sees this only through the
-- migration-added column registry (db/schema.go requiredColumns). The unique index
-- is partial so many NULL clerk_id rows are allowed.
--
-- Run as the owner role (ALTER/INDEX on the owner-owned platform.users table),
-- matching 075. Routed through the owner pool by cmd/migrate needsSuperuser.
--
-- Traceability: student Clerk identity → platform.users.clerk_id
-- (docs/server-architecture.md §5.1/§5.24, docs/db-schema.md §4.1).

ALTER TABLE platform.users
    ADD COLUMN IF NOT EXISTS clerk_id TEXT;

-- One Clerk user maps to at most one platform user. Partial so the many NULLs
-- (staff/guide/college/legacy students) do not collide.
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_clerk_id
    ON platform.users (clerk_id)
    WHERE clerk_id IS NOT NULL;
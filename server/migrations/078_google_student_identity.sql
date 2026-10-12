-- 078_google_student_identity.sql
-- Google (GIS) student identity link (user-directed, 2026-10-12).
--
-- The public /login Student tab moves from Clerk to Google Identity Services
-- (GIS, FedCM-ready). Google owns the student credential (its own account
-- chooser + OAuth); the AARVETHU session is still minted by the Go identity
-- service at POST /auth/google/mint, so the platform keeps a single session
-- authority (platform.sessions/JWT/cookies/audit, AGENTS §3.5).
--
-- Google verifies the credential on Vercel (JWKS ID-token verification) and
-- forwards only the stable Google account id (ID-token `sub`) plus the verified
-- email over the HMAC bridge. This migration:
--   1. adds the new join key        platform.users.google_sub
--   2. drops the retired Clerk key  platform.users.clerk_id + uq_users_clerk_id
--
-- google_sub is nullable: guide/college/staff users never have one, and existing
-- email-OTP students are linked lazily on their first Google sign-in (the
-- verified Google email is the join key). It is the ID-token `sub` claim, which
-- Google documents as globally unique and never reused — email is deliberately
-- NOT the persistent key (Google emails can change / be reassigned).
--
-- password_hash intentionally STAYS NOT NULL. Google students are
-- auto-provisioned with the same unusable marker ("!") the email-OTP path
-- already writes (otp_service.go autoCreateStudent), so no column narrowing and
-- no data repair is required.
--
-- 076_clerk_student_identity.sql is retained unchanged (never edit an applied
-- migration); this migration supersedes its column. Adding google_sub before
-- dropping clerk_id keeps the migration safe to re-run (both use IF EXISTS).
--
-- No new relation/function/enum, so the schema guard sees this only through the
-- migration-added column registry (db/schema.go requiredColumns). The unique
-- index is partial so the many NULL google_sub rows never collide.
--
-- Run as the owner role (ALTER/INDEX on the owner-owned platform.users table),
-- matching 075/076. Routed through the owner pool by cmd/migrate needsSuperuser.
--
-- Traceability: student Google identity → platform.users.google_sub
-- (docs/server-architecture.md §5.1/§5.24, docs/db-schema.md §4.1).

ALTER TABLE platform.users
    ADD COLUMN IF NOT EXISTS google_sub TEXT;

-- One Google account maps to at most one platform user. Partial so the many
-- NULLs (staff/guide/college/email-OTP-only students) do not collide.
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_google_sub
    ON platform.users (google_sub)
    WHERE google_sub IS NOT NULL;

-- Retire the Clerk join key (Clerk app removed 2026-10-12). IF EXISTS so a
-- database that never applied 076 also applies cleanly.
DROP INDEX IF EXISTS platform.uq_users_clerk_id;

ALTER TABLE platform.users
    DROP COLUMN IF EXISTS clerk_id;
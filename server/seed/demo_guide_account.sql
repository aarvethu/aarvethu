-- Additive + idempotent demo identities. No TRUNCATE: safe on any environment,
-- including Neon production (DEPLOYMENT.md §3). Missing rows are created;
-- existing rows are never touched. Run via `go run ./cmd/migrate --demo`.
--
-- This is the production-safe counterpart to seed.sql, which creates the same
-- guide row but TRUNCATEs every table first. demo_guide.sql only inserts
-- crm.guide_profiles/wallets/leads derived from this user row, so it silently
-- no-ops when the account is missing. Create the account first, then the CRM
-- demo data (ordering is enforced by cmd/migrate --demo).

INSERT INTO platform.users (id, email, password_hash, role, name, mobile, student_id, college_id, suspended) VALUES
    ('ffff6666-0000-0000-0000-000000000006', 'guide@aarvethu.com',
     '$argon2id$v=19$m=65536,t=3,p=4$1c8dade459e5aa0f45909c47b5eadea2$16a5fea149a26bd9f60bd535302722c1fde2f354641f984ebc09806845a02d8e',
     'guide', 'Arun Kumar', NULL, NULL, NULL, false)
ON CONFLICT (email) DO NOTHING;

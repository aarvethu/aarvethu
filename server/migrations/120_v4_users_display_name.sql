-- 120_v4_users_display_name.sql
-- Declares platform.users.display_name, the guide-name fallback that
-- crm.fn_public_guide_offers reads (migrations 105, 111 and 115 all write
-- `COALESCE(gp.display_name, u.display_name, '')`). No earlier migration
-- creates the column, so a database built from the migration chain alone
-- fails at 105 with "column u.display_name does not exist"; every database
-- where those migrations already applied therefore carries it. Declaring it
-- here makes the schema the functions assume explicit and keeps a fresh
-- database consistent once past 105.
--
-- Additive and idempotent: the column is nullable, the seed leaves it NULL
-- (the fallback still resolves to ''), and platform.users.name stays the
-- value the Go identity paths write.
--
-- Forward-only: 105/111/115 are never edited. Runs as the app role that owns
-- platform.users (created by 004), so no owner-pool routing is needed.

BEGIN;

ALTER TABLE platform.users ADD COLUMN IF NOT EXISTS display_name TEXT;

COMMIT;

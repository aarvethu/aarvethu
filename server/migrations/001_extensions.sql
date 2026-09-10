-- 001_extensions.sql
-- db-schema.md §12.1 step 1: CREATE EXTENSION citext, pgcrypto
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

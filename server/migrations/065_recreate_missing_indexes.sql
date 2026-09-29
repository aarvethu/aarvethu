-- 065_recreate_missing_indexes.sql
-- Repair migration for indexes that never landed in production.
--
-- Cause: 010_indexes.sql was edited in place over time, and cmd/migrate's
-- runFile treats any "already exists" error as a whole-file skip. On a database
-- migrated before an index was appended to 010, re-running 010 (or a full
-- replay) silently skipped the whole file, so the newly-added statements never
-- executed. 048's idx_colleges_created_at was missed the same way. Production
-- is doing sequential scans on public search/facets and auth lookups as a
-- result.
--
-- Fix: re-create every genuinely missing index from 010/048 with its exact
-- original definition (WHERE clauses included). Definitions are copied verbatim
-- so the resulting index is identical to a fresh migration from zero.
--
-- Deliberately excluded:
--   * idx_docs_app (010)               — its table admissions.application_documents
--                                        was dropped by 037.
--   * idx_wallet_txns_guide_created    — renamed to idx_wallet_txns_user_created
--                                        by 044 (already present).
--
-- New rule: never edit a migration that has been applied; append a new one.
-- Every statement is idempotent (IF NOT EXISTS) so this file is safe to
-- re-apply. Indexes are a performance contract, not a request-failing one, so
-- they are intentionally NOT tracked by the boot guard (db.requiredColumns is
-- for columns the server reads; a missing index never returns 42P01/42703).

-- ═══ platform.users (010) ═══
CREATE INDEX IF NOT EXISTS idx_users_role ON platform.users USING btree (role) WHERE deleted_at IS NULL;

-- ═══ catalog.colleges (010) ═══
CREATE INDEX IF NOT EXISTS idx_colleges_city ON catalog.colleges USING btree (city);
CREATE INDEX IF NOT EXISTS idx_colleges_state ON catalog.colleges USING btree (state);
CREATE INDEX IF NOT EXISTS idx_colleges_ownership ON catalog.colleges USING btree (ownership);
CREATE INDEX IF NOT EXISTS idx_colleges_score ON catalog.colleges USING btree (score DESC);
CREATE INDEX IF NOT EXISTS idx_colleges_status ON catalog.colleges USING btree (partner_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_colleges_sponsored ON catalog.colleges USING btree (sponsored) WHERE sponsored = true;
CREATE INDEX IF NOT EXISTS idx_colleges_min_tuition ON catalog.colleges USING btree (min_tuition) WHERE partner_status = 'verified'::public.college_status AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_colleges_pending ON catalog.colleges USING btree (partner_status) WHERE partner_status = ANY (ARRAY['submitted'::public.college_status, 'under_verification'::public.college_status]);
CREATE INDEX IF NOT EXISTS idx_colleges_search ON catalog.colleges USING btree (state, ownership, institution_type) WHERE partner_status = 'verified'::public.college_status AND deleted_at IS NULL;

-- ═══ catalog.courses (010) ═══
CREATE INDEX IF NOT EXISTS idx_courses_admission_open ON catalog.courses USING btree (admission_open) WHERE admission_open = true;

-- ═══ catalog.reviews (010) ═══
CREATE INDEX IF NOT EXISTS idx_reviews_status ON catalog.reviews USING btree (status);

-- ═══ system.reference_districts (010) ═══
CREATE INDEX IF NOT EXISTS idx_districts_state ON system.reference_districts USING btree (state_name);

-- ═══ catalog.colleges (048) ═══
CREATE INDEX IF NOT EXISTS idx_colleges_created_at
    ON catalog.colleges (created_at)
    WHERE deleted_at IS NULL;

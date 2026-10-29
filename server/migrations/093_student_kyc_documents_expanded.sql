-- 093_student_kyc_documents_expanded.sql
-- Student KYC document types expanded (user-directed 2026-11-03).
--
-- 092 narrowed the document_type CHECK to the Aadhaar card only. The platform
-- now also accepts a passport and the 10th/12th marksheets on the KYC surface,
-- so the CHECK is broadened to match the Go vocabulary in
-- internal/domain/student/kyc_model.go:
--   'aadhaar'           - Aadhaar card (government ID)
--   'passport'          - Passport (government ID)
--   'tenth_marksheet'   - 10th / SSC marksheet (academic)
--   'twelfth_marksheet' - 12th / HSC marksheet (academic)
-- The map is the single source of truth and the server rejects everything else
-- with 400 before any object write (trust rule §3.4); this constraint is the DB
-- outer wall.
--
-- NOT VALID is deliberate and must stay. `student.student_kyc_documents` is
-- append-only audit history (re-upload soft-sets the previous row to
-- is_current = FALSE and keeps it). Rows written before 092 may carry a type
-- outside BOTH the 092 and this widened set (pan/voter_id/driving_license/
-- other); validating the new rule over existing rows could abort the migration.
-- A NOT VALID CHECK still enforces the rule for every NEW insert/update while
-- leaving pre-existing rows untouched. Nothing is dropped or backfilled; object
-- keys (which embed the old type) remain valid.
--
-- The 092 constraint is named `student_kyc_documents_document_type_check`.
-- Rather than depend on that name, this drops every CHECK constraint on the
-- table that mentions `document_type` (there is exactly one), which makes the
-- file re-runnable (the 066/092 idempotency precedent).
--
-- Owner pool required: 091 created the table as the owner role (its foreign keys
-- reference the owner-owned platform.users table), so only the owner may ALTER
-- it. The runner routes this file through the maintenance pool
-- (cmd/migrate/main.go).
--
-- Traceability: student KYC documents → server-architecture.md §5.11,
-- docs/client-web-architecture.md §6.1(kyc).

DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'student'
          AND rel.relname = 'student_kyc_documents'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%document_type%'
    LOOP
        EXECUTE format(
            'ALTER TABLE student.student_kyc_documents DROP CONSTRAINT %I',
            c.conname);
    END LOOP;
END $$;

ALTER TABLE student.student_kyc_documents
    ADD CONSTRAINT student_kyc_documents_document_type_check
    CHECK (document_type IN (
        'aadhaar', 'passport', 'tenth_marksheet', 'twelfth_marksheet')) NOT VALID;

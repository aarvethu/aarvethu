-- 085_remove_contact_legal_document.sql
-- Retire the `contact` legal document (user-directed 2026-10-13).
--
-- 083 widened `legal_doc_type` with 'contact' and 084 published the first
-- version of the Contact & Grievances body, so /contact could render a
-- versioned, console-editable prose body below the structured contact cards.
-- That body — the escalation ladder, the "where to go if we still do not
-- resolve it" statutory-body list and the service commitments — has been
-- removed from the product, so the document is retired here rather than left
-- as a published row nothing renders.
--
-- What stays: the /contact page itself and the `company_profile` app_config key
-- (support mailbox, phone, hours, registered office, Grievance Officer), which
-- the retained contact cards still read through GET /api/legal/company-profile.
-- Only the document rows are deleted.
--
-- This deletes every version, current and historical: the body is retired, so
-- keeping a history row would only leave content the product no longer shows.
-- The `contact` enum label itself is not dropped — PostgreSQL cannot remove an
-- enum value, and 002_enums.sql/083 created it under the owner role — so it
-- remains in `legal_doc_type` as an unused label (schema.go still requires it to
-- exist, which is why this migration must not touch the type).
--
-- Idempotency: DELETE is naturally re-runnable; a second run matches no rows.
--
-- RLS: 013_rls_force.sql FORCEs system.terms_documents and on Neon there is no
-- superuser, so FORCE binds even the table owner — a DELETE would silently match
-- zero policies. FORCE is toggled off for exactly this delete and re-applied
-- before the file ends, the same window 052/074/082/084 use. No policy and no
-- other row is touched.
--
-- Owner DDL role required: it toggles FORCE on an owner-owned table, so it must
-- run through the owner pool (same reason as 082/084).
--
-- Traceability: /contact (user-directed removal of the DB-managed body)
--   (docs/client-web-architecture.md §6.1bf, docs/server-architecture.md §5.10,
--    docs/db-schema.md §3).

ALTER TABLE system.terms_documents NO FORCE ROW LEVEL SECURITY;

-- doc_type is cast to text so this file never depends on the enum literal being
-- usable; the label exists once 083 has committed, but the text comparison is
-- parse-safe on a database at any point in the 083/084/085 sequence.
DELETE FROM system.terms_documents WHERE doc_type::text = 'contact';

ALTER TABLE system.terms_documents FORCE ROW LEVEL SECURITY;
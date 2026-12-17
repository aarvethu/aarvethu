-- 122_v4_college_fee_readers.sql
-- The payment path runs as the student session: it must price an application
-- or admission fee from the college's listed fees (catalog.college_admission).
-- That table is FORCE-RLS and its only student-facing read policy
-- (adm_public_read, 016) requires the college to be public (is_published,
-- 097/103), so for a college that is verified but not yet published the read
-- returned no row and the fee silently collapsed to the schema minimum (₹1).
-- 027 used a narrow SECURITY DEFINER reader for the same reason
-- (cutoffs from the same table); these two readers expose only the two money
-- columns, one college at a time.
--
-- Forward-only: 016/027/103 are never edited. Owner pool (the functions are
-- reassigned to neondb_owner and granted to the runtime app role), so
-- cmd/migrate routes 122 through the maintenance pool.

BEGIN;

-- The college's listed application fee (₹0–₹750); 0 when no row or unset.
CREATE OR REPLACE FUNCTION catalog.fn_college_application_fee(p_college UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
    SELECT COALESCE(a.application_fee, 0)
      FROM catalog.college_admission a
     WHERE a.college_id = p_college
$$;

-- The college's listed admission fee (₹0–₹10,000); NULL when not published.
CREATE OR REPLACE FUNCTION catalog.fn_college_admission_fee(p_college UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
    SELECT a.admission_fee
      FROM catalog.college_admission a
     WHERE a.college_id = p_college
$$;

ALTER FUNCTION catalog.fn_college_application_fee(UUID) OWNER TO neondb_owner;
ALTER FUNCTION catalog.fn_college_admission_fee(UUID) OWNER TO neondb_owner;

REVOKE ALL ON FUNCTION catalog.fn_college_application_fee(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.fn_college_admission_fee(UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION catalog.fn_college_application_fee(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION catalog.fn_college_admission_fee(UUID) TO aarvethu_app;

COMMENT ON FUNCTION catalog.fn_college_application_fee(UUID) IS
    'The college''s listed application fee the student pays (0 when unset); SECURITY DEFINER because college_admission is college-scoped.';
COMMENT ON FUNCTION catalog.fn_college_admission_fee(UUID) IS
    'The college''s listed admission fee the student pays (NULL when not published); SECURITY DEFINER because college_admission is college-scoped.';

COMMIT;

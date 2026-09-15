 -- 020_security_definer_create_college.sql
 -- Partner registration helper: create a draft college + its 1:1 representative row.
 --
 -- Register (identity.service.go) is UNAUTHENTICATED — the RLS middleware sets
 -- no user context. The catalog.colleges write policy (colleges_own, db-schema.md
 -- §11.2) requires app.current_college_id = the row's id, which cannot exist for
 -- a brand-new college. There is no policy that permits an unauthenticated INSERT.
 -- Without this, partner registration would crash on the first catalog.colleges
 -- INSERT (SQLSTATE 42501) — the same FORCE-RLS gap resolved for students in 019.
 --
 -- A SECURITY DEFINER function owned by the table-owner role neondb_owner
 -- (BYPASSRLS, owns every table — the superuser-equivalent on Neon) is the
 -- established mechanism (017_fn_decrement_seat, 019_fn_create_student_profile):
 -- the caller stays the app role, but this single, narrowly-scoped privileged
 -- operation creates exactly one draft college + representative for the form.
 -- It cannot read or modify any other row, column, or table.
 -- db-schema.md §5.1 / §5.3 / §11.2 / AGENTS.md §3.4.
 --
-- Returns the new college id (as text) and generated college_code.

-- Drop any prior 17-arg signature (no locality/alt_phone) so fresh and existing
-- DBs converge on the 19-arg version below.
DROP FUNCTION IF EXISTS platform.fn_create_college(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION platform.fn_create_college(
    p_name               TEXT,
    p_short_name         TEXT,
    p_institution_type   TEXT,
    p_ownership          TEXT,
    p_state              TEXT,
    p_city               TEXT,
    p_district           TEXT,
    p_locality           TEXT,
    p_pin                TEXT,
    p_address            TEXT,
    p_website            TEXT,
    p_official_email     TEXT,
    p_official_phone     TEXT,
    p_alt_phone          TEXT,
    p_established_year   INT,
    p_rep_name           TEXT,
    p_rep_designation    TEXT,
    p_rep_email          TEXT,
    p_rep_mobile         TEXT
) RETURNS TABLE (college_id UUID, college_code TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
DECLARE
    new_id  UUID;
    new_code TEXT;
BEGIN
    -- Mirror reference genCode('CLG') -> 'ARV-CLG-XXXXXXXX' (aarvethu-app-v8.html:340).
    new_code := 'ARV-CLG-' || upper(substr(md5(random()::text), 1, 8));

    INSERT INTO catalog.colleges (
        name, short_name, college_code, institution_type, ownership,
        state, city, district, locality, pin, address, website,
        official_email, official_phone, alt_phone, established_year,
        partner_status, rating, reviews_count, score, sponsored
    )
    VALUES (
        p_name, NULLIF(p_short_name, ''), new_code, p_institution_type, p_ownership::public.ownership_type,
        p_state, p_city, NULLIF(p_district, ''), NULLIF(p_locality, ''), NULLIF(p_pin, ''), NULLIF(p_address, ''),
        NULLIF(p_website, ''), NULLIF(p_official_email, ''), NULLIF(p_official_phone, ''), NULLIF(p_alt_phone, ''),
        NULLIF(p_established_year, 0),
        'draft', 0, 0, 0, false
    )
    RETURNING id INTO new_id;

    INSERT INTO catalog.college_representative (college_id, name, designation, email, mobile)
    VALUES (new_id, p_rep_name, NULLIF(p_rep_designation, ''), NULLIF(p_rep_email, ''), NULLIF(p_rep_mobile, ''));

    RETURN QUERY SELECT new_id, new_code;
END $$;

ALTER FUNCTION platform.fn_create_college(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT
) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION platform.fn_create_college(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT
) TO aarvethu_app;

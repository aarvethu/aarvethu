-- 089_course_definition_case_insensitive_unique.sql
-- Case/punctuation-insensitive uniqueness for the course taxonomy
-- (user-directed fix, 2026-10-19).
--
-- The problem this solves
-- ----------------------
-- catalog.course_definitions (086) identifies a course by the triple
-- degree + branch + shortform, but its two UNIQUE constraints are plain
-- UNIQUE(text), which PostgreSQL compares byte-for-byte. "B.Tech", "B.TECH" and
-- "b.tech" are therefore three different degrees to the database while the
-- Super-Admin console renders them as one row: the list filter compares with
-- toLowerCase(), so "Computer Science" and "computer science" are visually
-- identical but insert cleanly, and no 409 is raised. The 086 §4b backfill can
-- even mint such a variant on its own, because initcap(btrim('B.TECH')) is
-- 'B.tech' — a case variant of the seeded 'B.Tech'.
--
-- The fix
-- -------
-- Two functional unique indexes over the same identity, on normalized
-- expressions, so "same to the eye" is "same to the DB":
--
--   * degree is reduced to a fingerprint: lowercase and every non-alphanumeric
--     character removed, which collapses B.Tech / BTech / B-Tech / B Tech to
--     one value. This is deliberately more aggressive than lower(btrim()) for
--     the DEGREE only: a degree is a controlled institutional label where the
--     punctuation carries no meaning, whereas the branch is free prose
--     ("Computer Science & Engineering") and stripping its punctuation could
--     merge two genuinely different branches.
--   * branch is lower(btrim()) — whitespace/case only.
--   * shortform is upper(btrim()); its 086 CHECK already forces uppercase, but
--     normalizing in the index keeps the expression equal to the server's
--     canonicalization.
--
-- The display values are NOT rewritten: a college still sees "B.Tech", never
-- "B.tech". Case-insensitive uniqueness is a storage constraint, not a
-- canonicalization of what is shown.
--
-- The old case-sensitive uk_* constraints are intentionally LEFT IN PLACE.
-- They are a strict subset of these indexes (byte-equal implies
-- fingerprint-equal), so they can never reject a row these allow; dropping them
-- is a separate, later release once production is proven free of case variants.
-- Never edit an applied migration (086) — append (the 065 lesson).
--
-- Operator DDL role required: catalog.course_definitions is owner-created
-- (086), and only the table owner may build an index on it, so the runner
-- routes 089 through the maintenance pool (cmd/migrate/main.go needsSuperuser).

-- ═══ 1. Fail loud on existing case/punctuation-equivalent rows ═══
-- A unique index over these expressions is exactly what makes the table
-- self-consistent, so if the table already holds a colliding group the index
-- CANNOT be built. Two behaviours are possible and we deliberately choose the
-- second:
--
--   (a) auto-merge: keep the earliest created_at, UPDATE catalog.courses to
--       point at the keeper, DELETE the losers, then index. One command — but a
--       destructive, hard-to-review operation inside a migration. The keeper
--       could be the initcap-minted 'B.tech' spelling, silently relabelling
--       every college that offers it; and the FK is ON DELETE RESTRICT, so a
--       missed reference either aborts or, worse, soft-archives live listings.
--   (b) fail loud: name every colliding group and stop. The operator merges
--       them in the Super Admin Course Catalog (retire, never delete, any a
--       college still offers), then re-runs. Nothing is silently changed and
--       the human keeps the spelling the platform should display.
--
-- 087 set this precedent for a course-taxonomy cutover ("surface it loudly and
-- stop"), and the same reasoning holds here.
DO $$
DECLARE
    colliding_groups INT;
    detail           TEXT;
BEGIN
    SELECT count(*), string_agg(detail_line, E'\n')
    INTO colliding_groups, detail
    FROM (
        SELECT format(
                   '  degree-fp=%L branch=%L shortform=%L — %s row(s): %s',
                   regexp_replace(lower(btrim(degree)), '[^a-z0-9]', '', 'g'),
                   lower(btrim(branch)),
                   upper(btrim(shortform)),
                   count(*),
                   string_agg(id::text, ', ')) AS detail_line
        FROM catalog.course_definitions
        GROUP BY regexp_replace(lower(btrim(degree)), '[^a-z0-9]', '', 'g'),
                 lower(btrim(branch)),
                 upper(btrim(shortform))
        HAVING count(*) > 1
    ) g;

    IF colliding_groups > 0 THEN
        RAISE EXCEPTION E'089_course_definition_case_insensitive_unique: % case/punctuation-equivalent course definition group(s) exist. Merge each into one definition in the Super Admin Course Catalog (retire, never delete, any that a college offers), then re-run this migration:\n%',
            colliding_groups, detail;
    END IF;
END $$;

-- ═══ 2. The case/punctuation-insensitive uniqueness ═══
-- Triple: the full identity, mirroring uk_course_definitions_triple.
CREATE UNIQUE INDEX IF NOT EXISTS uq_course_definitions_triple_ci
    ON catalog.course_definitions (
        regexp_replace(lower(btrim(degree)), '[^a-z0-9]', '', 'g'),
        lower(btrim(branch)),
        upper(btrim(shortform)));

-- Degree + shortform: the pair search leans on, mirroring
-- uk_course_definitions_shortform. A shortform is unique WITHIN a degree
-- ("B.Tech CSE" and "M.Tech CSE" are different courses), so the branch is not
-- part of this key.
CREATE UNIQUE INDEX IF NOT EXISTS uq_course_definitions_shortform_ci
    ON catalog.course_definitions (
        regexp_replace(lower(btrim(degree)), '[^a-z0-9]', '', 'g'),
        upper(btrim(shortform)));

COMMENT ON INDEX catalog.uq_course_definitions_triple_ci IS
    'Case/punctuation-insensitive degree+branch+shortform identity (migration 089). Degree fingerprint = lower + non-alphanumerics stripped.';
COMMENT ON INDEX catalog.uq_course_definitions_shortform_ci IS
    'Case/punctuation-insensitive degree+shortform identity (migration 089); a shortform is unique within a degree.';
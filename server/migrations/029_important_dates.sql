-- 029_important_dates.sql
-- Student dashboard "Important Dates" panel (dashboard redesign).
--
-- system.important_dates is admin-curated PLATFORM reference data, sitting next
-- to system.reference_states / system.terms_documents (migration 009). It is
-- read-only for everyone: RLS is ENABLED + FORCED, and the only policy is a
-- public SELECT (dates_public) — there is no INSERT/UPDATE/DELETE policy, so
-- only the superuser maintenance connection (seed / admin tooling) can write.
--
-- Traceability: dashboard "Important Dates" image region → this table
-- (docs/client-web-architecture.md §6.1e). Every row is a real calendar entry.

CREATE TABLE system.important_dates (
    id          UUID        DEFAULT gen_random_uuid() NOT NULL,
    title       TEXT        NOT NULL,
    category    TEXT,                   -- 'exam' | 'counselling' | 'deadline' | 'result'
    due_date    DATE        NOT NULL,
    link        TEXT,
    sort_order  INT         DEFAULT 0 NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at  TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX idx_important_dates_due ON system.important_dates(due_date ASC, sort_order ASC);

-- ═══ RLS: public read-only ═══
ALTER TABLE system.important_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE system.important_dates FORCE ROW LEVEL SECURITY;
CREATE POLICY dates_public ON system.important_dates
    FOR SELECT USING (true);

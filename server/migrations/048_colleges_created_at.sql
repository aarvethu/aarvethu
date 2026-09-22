-- ARCHITECTURE.md §14.5 SA-2: admin/support college lists filter active rows
-- and order by creation time.
-- Keep that path indexed as the catalog grows.
CREATE INDEX IF NOT EXISTS idx_colleges_created_at
    ON catalog.colleges (created_at)
    WHERE deleted_at IS NULL;

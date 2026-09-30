-- 068_incident_log.sql
-- Incident capture pipeline storage: system.incident_log (server + client).
--
-- An "incident" is an unexpected failure worth investigating (panic, 5xx,
-- deduplicated browser crash) — deliberately NOT system.audit_log, which is the
-- append-only user-action audit trail (trust rule §12.8). This table is mutable
-- (status unresolved → resolved), carries severity/request metadata, is pruned
-- by retention and is range-partitioned by month so retention is an instant
-- DROP. Conflating it with the audit log would break the audit guarantee.
--
-- Storage choice (user-directed 2026-09-30): blueprint-faithful month
-- partitions (13 pre-created + a DEFAULT), zstd on stack_trace guarded by a
-- fallback (Neon's TOAST-zstd support is not verifiable from this repo), R2
-- cold archive at 30d and DROP-based retention at 90d. Migrations are manual
-- (AGENTS §3.10), so a monthly human step is unavoidable; cmd/server logs a
-- log-only warning when the newest partition is < 30 days from its horizon.
--
-- RLS is ENABLED but deliberately NOT FORCED: the async writer and the
-- SECURITY DEFINER prune function run as the table owner on Neon (which has no
-- BYPASSRLS); without FORCE the owner bypasses RLS (so DELETE works inside the
-- definer function) while the runtime app role remains fully policy-bound.
-- This mirrors the platform.users/sessions exclusion in 013.
--
-- Traceability: incident pipeline → this table
-- (docs/server-architecture.md §5.18, docs/db-schema.md, docs/DEPLOYMENT.md §5).

CREATE TYPE incident_severity AS ENUM ('debug', 'info', 'warn', 'error', 'critical');
CREATE TYPE incident_source   AS ENUM ('server', 'client');
CREATE TYPE incident_status   AS ENUM ('unresolved', 'resolved', 'ignored');

CREATE TABLE system.incident_log (
    id               UUID              NOT NULL DEFAULT gen_random_uuid(),
    logged_at        TIMESTAMPTZ       NOT NULL DEFAULT now(),
    last_seen_at     TIMESTAMPTZ       NOT NULL DEFAULT now(),
    occurrence_count INTEGER           NOT NULL DEFAULT 1 CHECK (occurrence_count >= 1),
    incident_code    TEXT              NOT NULL,
    correlation_id   TEXT,
    fingerprint      TEXT              NOT NULL,
    severity         incident_severity NOT NULL,
    source           incident_source   NOT NULL,
    service          TEXT              NOT NULL,
    environment      TEXT              NOT NULL,
    release          TEXT,
    http_method      TEXT,
    http_path        TEXT,
    http_status      INTEGER,
    duration_ms      INTEGER,
    user_id          UUID,
    user_role        TEXT,
    college_id       UUID,
    client_ip        INET,
    user_agent       TEXT,
    error_type       TEXT,
    error_message    TEXT,
    stack_trace      TEXT,
    context          JSONB,
    status           incident_status   NOT NULL DEFAULT 'unresolved',
    resolved_at      TIMESTAMPTZ,
    resolved_by      CITEXT,
    PRIMARY KEY (id, logged_at)
) PARTITION BY RANGE (logged_at);

-- ═══ Range partitions: 13 months pre-created, plus a DEFAULT safety net ═══
-- The write path must never fail on a missing partition, so a DEFAULT exists.
-- The boot warning exists precisely so the default never accumulates real
-- volume (see system.fn_split_incident_default for the documented spill remedy).
CREATE TABLE IF NOT EXISTS system.incident_log_y2026m09 PARTITION OF system.incident_log FOR VALUES FROM ('2026-09-01 00:00:00+00') TO ('2026-10-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2026m10 PARTITION OF system.incident_log FOR VALUES FROM ('2026-10-01 00:00:00+00') TO ('2026-11-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2026m11 PARTITION OF system.incident_log FOR VALUES FROM ('2026-11-01 00:00:00+00') TO ('2026-12-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2026m12 PARTITION OF system.incident_log FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m01 PARTITION OF system.incident_log FOR VALUES FROM ('2027-01-01 00:00:00+00') TO ('2027-02-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m02 PARTITION OF system.incident_log FOR VALUES FROM ('2027-02-01 00:00:00+00') TO ('2027-03-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m03 PARTITION OF system.incident_log FOR VALUES FROM ('2027-03-01 00:00:00+00') TO ('2027-04-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m04 PARTITION OF system.incident_log FOR VALUES FROM ('2027-04-01 00:00:00+00') TO ('2027-05-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m05 PARTITION OF system.incident_log FOR VALUES FROM ('2027-05-01 00:00:00+00') TO ('2027-06-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m06 PARTITION OF system.incident_log FOR VALUES FROM ('2027-06-01 00:00:00+00') TO ('2027-07-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m07 PARTITION OF system.incident_log FOR VALUES FROM ('2027-07-01 00:00:00+00') TO ('2027-08-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m08 PARTITION OF system.incident_log FOR VALUES FROM ('2027-08-01 00:00:00+00') TO ('2027-09-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_y2027m09 PARTITION OF system.incident_log FOR VALUES FROM ('2027-09-01 00:00:00+00') TO ('2027-10-01 00:00:00+00');
CREATE TABLE IF NOT EXISTS system.incident_log_default PARTITION OF system.incident_log DEFAULT;

-- ═══ Indexes (searchable, not exhaustive) ═══
CREATE UNIQUE INDEX IF NOT EXISTS ux_incident_code ON system.incident_log (incident_code, logged_at);
CREATE INDEX IF NOT EXISTS ix_incident_corr ON system.incident_log (correlation_id, logged_at DESC) WHERE correlation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_incident_fp ON system.incident_log (fingerprint, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS ix_incident_crit ON system.incident_log (logged_at DESC) WHERE severity = 'critical';
CREATE INDEX IF NOT EXISTS ix_incident_open ON system.incident_log (logged_at DESC) WHERE status = 'unresolved';
CREATE INDEX IF NOT EXISTS ix_incident_brin ON system.incident_log USING brin (logged_at);

-- ═══ Compression: best-effort zstd where the bytes are ═══
-- Guarded so a host without zstd TOAST support cannot fail the migration.
DO $$
DECLARE p record;
BEGIN
    BEGIN
        ALTER TABLE system.incident_log ALTER COLUMN stack_trace SET COMPRESSION zstd;
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'zstd unavailable on parent (%), leaving default TOAST compression', SQLERRM;
    END;
    FOR p IN
        SELECT c.relname
        FROM pg_class c
        JOIN pg_inherits i ON i.inhrelid = c.oid
        JOIN pg_class pc ON pc.oid = i.inhparent
        JOIN pg_namespace n ON n.oid = pc.relnamespace
        WHERE n.nspname = 'system' AND pc.relname = 'incident_log'
    LOOP
        BEGIN
            EXECUTE format('ALTER TABLE system.%I ALTER COLUMN stack_trace SET COMPRESSION zstd', p.relname);
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END LOOP;
END $$;

-- ═══ RLS: service INSERT (writer), admin/support read, admin status write ═══
ALTER TABLE system.incident_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS incident_insert_all ON system.incident_log;
CREATE POLICY incident_insert_all ON system.incident_log
    FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS incident_admin_read ON system.incident_log;
CREATE POLICY incident_admin_read ON system.incident_log
    FOR SELECT USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

DROP POLICY IF EXISTS incident_admin_update ON system.incident_log;
CREATE POLICY incident_admin_update ON system.incident_log
    FOR UPDATE USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

GRANT SELECT, INSERT, UPDATE ON system.incident_log TO aarvethu_app;

-- ═══ Prune: whole expired partitions DROPped, current-partition tail deleted ═══
CREATE OR REPLACE FUNCTION system.fn_prune_incidents(before_ts TIMESTAMPTZ, dry BOOLEAN DEFAULT false)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_catalog
AS $$
DECLARE
    deleted   INTEGER := 0;
    part      RECORD;
    upper_txt TEXT;
    upper_ts  TIMESTAMPTZ;
BEGIN
    IF dry THEN
        SELECT count(*) INTO deleted FROM system.incident_log WHERE logged_at < before_ts;
        RETURN deleted;
    END IF;

    -- DROP every range partition whose entire window is older than the cutoff:
    -- instant and bloat-free (the real reason to partition).
    FOR part IN
        SELECT c.relname AS name, pg_get_expr(c.relpartbound, c.oid) AS bound
        FROM pg_class c
        JOIN pg_inherits i ON i.inhrelid = c.oid
        JOIN pg_class pc ON pc.oid = i.inhparent
        JOIN pg_namespace n ON n.oid = pc.relnamespace
        WHERE n.nspname = 'system'
          AND pc.relname = 'incident_log'
          AND c.relname <> 'incident_log_default'
    LOOP
        upper_txt := substring(part.bound from 'TO \(''([^'']+)''');
        IF upper_txt IS NOT NULL THEN
            upper_ts := upper_txt::TIMESTAMPTZ;
            IF upper_ts <= before_ts THEN
                EXECUTE format('DROP TABLE IF EXISTS system.%I', part.name);
            END IF;
        END IF;
    END LOOP;

    -- Delete the remaining tail (current partition + DEFAULT spill).
    DELETE FROM system.incident_log WHERE logged_at < before_ts;
    GET DIAGNOSTICS deleted = ROW_COUNT;
    RETURN deleted;
END;
$$;

ALTER FUNCTION system.fn_prune_incidents(TIMESTAMPTZ, BOOLEAN) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION system.fn_prune_incidents(TIMESTAMPTZ, BOOLEAN) TO aarvethu_app;

-- ═══ Default-partition split remedy (documented one-time operation) ═══
-- If the DEFAULT partition ever holds rows (a month ran out), this creates the
-- month partition if missing and moves matching rows out of DEFAULT. Run as the
-- owner via: SELECT system.fn_split_incident_default();
CREATE OR REPLACE FUNCTION system.fn_split_incident_default()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_catalog
AS $$
DECLARE
    moved    INTEGER := 0;
    m        RECORD;
    partname TEXT;
    lower_ts TIMESTAMPTZ;
    upper_ts TIMESTAMPTZ;
    n        INTEGER;
BEGIN
    FOR m IN
        SELECT DISTINCT date_trunc('month', logged_at) AS month
        FROM system.incident_log_default
        ORDER BY 1
    LOOP
        lower_ts := m.month;
        upper_ts := m.month + INTERVAL '1 month';
        partname := 'incident_log_y' || to_char(m.month, 'YYYY') || 'm' || to_char(m.month, 'MM');
        EXECUTE format(
            'CREATE TABLE IF NOT EXISTS system.%I PARTITION OF system.incident_log FOR VALUES FROM (%L) TO (%L)',
            partname, lower_ts, upper_ts);
        EXECUTE format(
            'WITH moved AS (DELETE FROM system.incident_log_default WHERE logged_at >= %L AND logged_at < %L RETURNING *) INSERT INTO system.incident_log SELECT * FROM moved',
            lower_ts, upper_ts);
        GET DIAGNOSTICS n = ROW_COUNT;
        moved := moved + n;
    END LOOP;
    RETURN moved;
END;
$$;

ALTER FUNCTION system.fn_split_incident_default() OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION system.fn_split_incident_default() TO aarvethu_app;

COMMENT ON TABLE system.incident_log IS
    'Mutable incident store (server/client failures) — NOT the append-only system.audit_log. Partitioned by month; see docs/server-architecture.md §5.18.';

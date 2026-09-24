-- 052_score_engine.sql
-- AARVETHU Trust Score Engine (user-directed plan 2026-09-24).
--
-- Keeps the existing reward base (rating / completion / engagement /
-- verification) and adds a bounded, rolling, append-only penalty + earn-back
-- ledger on top:
--
--   Final Score = clamp( ARVBase + SUM(active score events), 0, 100 )
--   active event = row.weight while now() < row.expires_at
--
-- Every rule is data-driven (system.app_config) so Super Admin can retune
-- weights without a code deploy. Events are append-only, matching the audit-log
-- philosophy. Writes go through catalog.fn_record_score_event (single mutation
-- path, §3.5); the caller's RLS context (college / student / admin roles) still
-- gates which rows can be appended.
--
-- Depends on 005 (catalog.colleges), 007 (admissions), 013 (FORCE RLS).
-- Runs as the owner role (SECURITY DEFINER ownership + config seeds).

-- ═══ 1. catalog.colleges: seat freshness timestamp ═══
ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS seats_updated_at TIMESTAMPTZ;

-- ═══ 2. catalog.college_score_events (append-only ledger) ═══
CREATE TABLE IF NOT EXISTS catalog.college_score_events (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id    UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    event_type    TEXT        NOT NULL,
    weight        INT         NOT NULL CHECK (weight <> 0), -- negative = penalty, positive = earn-back
    description   TEXT        NOT NULL DEFAULT '',
    related_type  TEXT        NOT NULL DEFAULT '',
    related_id    UUID,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_score_events_expiry CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_score_events_college_active
    ON catalog.college_score_events(college_id, expires_at DESC);
CREATE INDEX IF NOT EXISTS idx_score_events_type
    ON catalog.college_score_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_score_events_related
    ON catalog.college_score_events(related_type, related_id);

-- Append-only at the DB level (reuses fn_prevent_modify from 012).
DROP TRIGGER IF EXISTS tr_score_events_no_update ON catalog.college_score_events;
DROP TRIGGER IF EXISTS tr_score_events_no_delete ON catalog.college_score_events;
CREATE TRIGGER tr_score_events_no_update BEFORE UPDATE ON catalog.college_score_events
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
CREATE TRIGGER tr_score_events_no_delete BEFORE DELETE ON catalog.college_score_events
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();

-- RLS: college reads/records its own; student may only append on its own
-- application; admin/support read all.
ALTER TABLE catalog.college_score_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS score_events_college ON catalog.college_score_events;
CREATE POLICY score_events_college ON catalog.college_score_events FOR ALL
    USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
    WITH CHECK (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
DROP POLICY IF EXISTS score_events_student_insert ON catalog.college_score_events;
CREATE POLICY score_events_student_insert ON catalog.college_score_events FOR INSERT
    WITH CHECK (
        current_setting('app.current_user_role', true) = 'student'
        AND related_type = 'application'
        AND EXISTS (
            SELECT 1 FROM admissions.applications a
            WHERE a.id = related_id
              AND a.student_email = NULLIF(current_setting('app.current_user_email', true), '')::citext
        )
    );
DROP POLICY IF EXISTS score_events_admin ON catalog.college_score_events;
CREATE POLICY score_events_admin ON catalog.college_score_events FOR ALL
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE catalog.college_score_events FORCE ROW LEVEL SECURITY;

-- ═══ 3. Single mutation path: record one score event ═══
CREATE OR REPLACE FUNCTION catalog.fn_record_score_event(
    p_college       UUID,
    p_type          TEXT,
    p_weight        INT,
    p_description   TEXT,
    p_related_type  TEXT,
    p_related_id    UUID,
    p_expires_at    TIMESTAMPTZ
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = catalog, pg_temp
AS $$
DECLARE
    v_id   UUID;
    v_role TEXT := current_setting('app.current_user_role', true);
BEGIN
    IF v_role NOT IN ('college', 'student', 'admin', 'support') THEN
        RAISE EXCEPTION 'not authorized to record score events' USING ERRCODE = '42501';
    END IF;
    IF p_weight = 0 THEN
        RAISE EXCEPTION 'score event weight must be non-zero' USING ERRCODE = '22023';
    END IF;
    IF v_role = 'college'
       AND p_college IS DISTINCT FROM NULLIF(current_setting('app.current_college_id', true), '')::uuid THEN
        RAISE EXCEPTION 'college score event identity mismatch' USING ERRCODE = '42501';
    END IF;

    INSERT INTO catalog.college_score_events
        (college_id, event_type, weight, description, related_type, related_id, expires_at)
    VALUES
        (p_college, p_type, p_weight, COALESCE(p_description, ''),
         COALESCE(p_related_type, ''), p_related_id, p_expires_at)
    RETURNING id INTO v_id;
    RETURN v_id;
END $$;

ALTER FUNCTION catalog.fn_record_score_event(UUID, TEXT, INT, TEXT, TEXT, UUID, TIMESTAMPTZ) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION catalog.fn_record_score_event(UUID, TEXT, INT, TEXT, TEXT, UUID, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.fn_record_score_event(UUID, TEXT, INT, TEXT, TEXT, UUID, TIMESTAMPTZ) TO aarvethu_app;

-- SECURITY DEFINER config reader: scoring rules must be readable while a
-- college or student serves a request (the config_admin policy is admin-only).
-- The helper returns exactly the requested key; it cannot read other rows.
CREATE OR REPLACE FUNCTION system.fn_get_app_config(p_key TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = system, pg_temp
AS $$
DECLARE v_value JSONB;
BEGIN
    SELECT value INTO v_value FROM system.app_config WHERE key = p_key;
    RETURN v_value;
END $$;

ALTER FUNCTION system.fn_get_app_config(TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION system.fn_get_app_config(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION system.fn_get_app_config(TEXT) TO aarvethu_app;

-- ═══ 4. app_config: unique key + scoring rule seeds ═══
CREATE UNIQUE INDEX IF NOT EXISTS uq_app_config_key ON system.app_config(key);

-- Seeding config needs the owner to bypass FORCE for the duration (Neon has no
-- BYPASSRLS); policies are never touched (matching 038/049).
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.app_config (key, value, description) VALUES
    ('score_penalty_config', '{
        "seat_update_stale":        {"points": 2,  "warn_hours": 48, "deduct_hours": 72, "repeat_days": 7, "weekly_cap": 10, "expiry_days": 90},
        "sla_breach":               {"points": 1,  "sla_hours": 24, "weekly_cap": 10, "expiry_days": 90},
        "paid_application_rejected":{"points": 2,  "weekly_cap": 6,  "expiry_days": 90},
        "admission_cancelled":      {"points": 10, "warn_threshold": 8, "suspend_threshold": 10, "expiry_days": 90}
    }'::jsonb, 'AARVETHU score penalty factors (points, thresholds, caps, expiry)'),
    ('score_bonus_config', '{
        "rating_weight": 40,
        "completion_weight": 30,
        "engagement_weight": 10,
        "verified_weight": 20,
        "seat_update_streak":  {"points": 2, "cap": 6, "expiry_days": 90},
        "sla_fast_response":   {"points": 1, "cap": 5, "expiry_days": 90},
        "admission_secured":   {"points": 5, "expiry_days": 365}
    }'::jsonb, 'AARVETHU score bonus factors (base weights + earn-back events)'),
    ('score_cycle_reset', '{"month": 1, "day": 1}'::jsonb, 'Yearly cancellation-cycle reset date'),
    ('support_contact', '{"email": "support@aarvethu.com", "phone": "+91-XXXXXXXXXX"}'::jsonb, 'Support contact shown to suspended colleges'),
    ('payout_cycle', '{"days": 7}'::jsonb, 'College payout cycle length in days'),
    ('growth_levels', '[
        {"level": 1, "name": "Starter", "min": 10,    "unlock": "Standard listing"},
        {"level": 2, "name": "Rising",  "min": 100,   "unlock": "Enhanced search visibility"},
        {"level": 3, "name": "Premium", "min": 1000,  "unlock": "Priority search placement"},
        {"level": 4, "name": "Elite",   "min": 10000, "unlock": "Top visibility + priority support"}
    ]'::jsonb, 'College growth-level thresholds (leads)')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;

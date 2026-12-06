-- 108_v4_batch3_moderation_and_routing.sql
-- V4.0 Batch 3 (user-directed 2026-12-06): the last audit gaps with no storage —
-- creative-asset moderation, student credit disputes, and dedicated-guide lead
-- routing. Append-only; 107 and earlier are never edited.

-- ═══ Creative asset moderation ═══
CREATE TABLE IF NOT EXISTS system.creative_assets (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id    UUID        REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    guide_id      UUID        REFERENCES platform.users(id) ON DELETE CASCADE,
    slot          TEXT        NOT NULL,
    file_url      TEXT        NOT NULL,
    status        TEXT        NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected')),
    review_note   TEXT        NOT NULL DEFAULT '',
    reviewed_by   CITEXT,
    reviewed_at   TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (college_id IS NOT NULL OR guide_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_creative_assets_status ON system.creative_assets(status, created_at);

-- ═══ Student credit disputes ═══
CREATE TABLE IF NOT EXISTS admissions.credit_disputes (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id    UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    transaction_ref TEXT      NOT NULL,
    amount        NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    reason        TEXT        NOT NULL,
    status        TEXT        NOT NULL DEFAULT 'open'
                  CHECK (status IN ('open', 'recommended', 'resolved', 'rejected')),
    resolution_note TEXT      NOT NULL DEFAULT '',
    resolved_by   CITEXT,
    resolved_at   TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_credit_disputes_status ON admissions.credit_disputes(status, created_at);

-- ═══ Dedicated-guide routing rules ═══
-- A routing rule points an institution (or a whole jurisdiction) at a named
-- Dedicated Guide. Unrouted leads stay on the open broadcast marketplace.
CREATE TABLE IF NOT EXISTS crm.guide_routing_rules (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id      UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_id    UUID        REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    state         TEXT,
    active        BOOLEAN     NOT NULL DEFAULT true,
    created_by    CITEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (college_id IS NOT NULL OR state IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_guide_routing_active ON crm.guide_routing_rules(active);

-- ═══ RLS ═══
ALTER TABLE system.creative_assets          ENABLE ROW LEVEL SECURITY;
ALTER TABLE admissions.credit_disputes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_routing_rules         ENABLE ROW LEVEL SECURITY;

CREATE POLICY creative_assets_tenant ON system.creative_assets
    FOR ALL USING (
        (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
        OR (guide_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

CREATE POLICY credit_disputes_owner ON admissions.credit_disputes
    FOR ALL USING (
        student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('admin', 'support')
    );

CREATE POLICY guide_routing_admin ON crm.guide_routing_rules
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- ═══ Grants ═══
GRANT SELECT, INSERT, UPDATE ON system.creative_assets     TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON admissions.credit_disputes TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON crm.guide_routing_rules    TO aarvethu_app;

ALTER TABLE system.creative_assets     OWNER TO neondb_owner;
ALTER TABLE admissions.credit_disputes OWNER TO neondb_owner;
ALTER TABLE crm.guide_routing_rules    OWNER TO neondb_owner;

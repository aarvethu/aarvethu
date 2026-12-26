-- 147_v4_wave4_college_grievances_and_nila_kb_versions.sql
-- Wave 4:
--   A. College grievance routing consent + routed-college RLS + replies
--      (COLL-GRV-VIEW, COLL-GRV-REPLY) with private-evidence disclosure guard.
--   B. NILA KB versioning (ADM-NILA-KB-PUBLISH): draft -> approved -> published
--      with official-source freshness, safety review and partner-data checks.
-- Append-only forward migration; never edits 135/142 or any earlier file.

-- ═══════════════════════════════════════════════════════════════════════
-- A. College grievance routing
-- ═══════════════════════════════════════════════════════════════════════
ALTER TABLE engagement.academic_grievances
    ADD COLUMN IF NOT EXISTS routed_to_college        BOOLEAN     NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS routed_at                TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS sla_due_at               TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS sla_updated_at           TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS private_evidence_key     TEXT        NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS private_evidence_label   TEXT        NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_academic_grievances_college_routed
    ON engagement.academic_grievances (college_id, routed_at DESC)
    WHERE routed_to_college;

DROP POLICY IF EXISTS academic_grievances_college_read ON engagement.academic_grievances;
CREATE POLICY academic_grievances_college_read ON engagement.academic_grievances
    FOR SELECT USING (
        routed_to_college
        AND college_id IS NOT NULL
        AND current_setting('app.current_user_role', true) = 'college'
        AND college_id::text = NULLIF(current_setting('app.current_college_id', true), '')
    );

CREATE TABLE IF NOT EXISTS engagement.college_grievance_replies (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    grievance_id   UUID        NOT NULL REFERENCES engagement.academic_grievances(id) ON DELETE CASCADE,
    college_id     UUID        NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
    author_user_id UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    author_role    TEXT        NOT NULL DEFAULT 'college'
                   CHECK (author_role IN ('college', 'support', 'admin')),
    body           TEXT        NOT NULL CHECK (char_length(body) BETWEEN 2 AND 4000),
    visibility     TEXT        NOT NULL DEFAULT 'student_visible'
                   CHECK (visibility IN ('student_visible', 'staff_only')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_college_grievance_replies_grievance
    ON engagement.college_grievance_replies (grievance_id, created_at ASC);

ALTER TABLE engagement.college_grievance_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.college_grievance_replies FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS college_grievance_replies_college ON engagement.college_grievance_replies;
CREATE POLICY college_grievance_replies_college ON engagement.college_grievance_replies
    FOR SELECT USING (
        current_setting('app.current_user_role', true) = 'college'
        AND college_id::text = NULLIF(current_setting('app.current_college_id', true), '')
    );
DROP POLICY IF EXISTS college_grievance_replies_college_insert ON engagement.college_grievance_replies;
CREATE POLICY college_grievance_replies_college_insert ON engagement.college_grievance_replies
    FOR INSERT WITH CHECK (
        current_setting('app.current_user_role', true) = 'college'
        AND college_id::text = NULLIF(current_setting('app.current_college_id', true), '')
        AND author_role = 'college'
        AND author_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
DROP POLICY IF EXISTS college_grievance_replies_student ON engagement.college_grievance_replies;
CREATE POLICY college_grievance_replies_student ON engagement.college_grievance_replies
    FOR SELECT USING (
        visibility = 'student_visible'
        AND current_setting('app.current_user_role', true) = 'student'
        AND EXISTS (
            SELECT 1 FROM engagement.academic_grievances g
             WHERE g.id = grievance_id
               AND g.student_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
    );
DROP POLICY IF EXISTS college_grievance_replies_staff ON engagement.college_grievance_replies;
CREATE POLICY college_grievance_replies_staff ON engagement.college_grievance_replies
    FOR ALL USING (current_setting('app.current_user_role', true) IN ('support', 'admin'))
    WITH CHECK (current_setting('app.current_user_role', true) IN ('support', 'admin'));
GRANT SELECT, INSERT ON engagement.college_grievance_replies TO aarvethu_app;

-- Student consent: route own grievance to its linked college.
CREATE OR REPLACE FUNCTION engagement.fn_route_grievance_to_college(p_grievance_id UUID)
RETURNS TABLE (status TEXT, reason TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = engagement, platform, pg_temp
AS $$
DECLARE
    v_g engagement.academic_grievances%ROWTYPE;
BEGIN
    SELECT * INTO v_g FROM engagement.academic_grievances WHERE id = p_grievance_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found'; RETURN;
    END IF;
    IF v_g.student_user_id::text IS DISTINCT FROM NULLIF(current_setting('app.current_user_id', true), '') THEN
        RETURN QUERY SELECT 'refused', 'not_owner'; RETURN;
    END IF;
    IF v_g.college_id IS NULL THEN
        RETURN QUERY SELECT 'refused', 'no_college'; RETURN;
    END IF;
    IF v_g.status IN ('resolved', 'closed') THEN
        RETURN QUERY SELECT 'refused', 'closed'; RETURN;
    END IF;
    IF v_g.routed_to_college THEN
        RETURN QUERY SELECT 'refused', 'already_routed'; RETURN;
    END IF;
    UPDATE engagement.academic_grievances
       SET routed_to_college = true,
           routed_at = now(),
           sla_due_at = now() + interval '48 hours',
           sla_updated_at = now(),
           status = 'under_review',
           updated_at = now()
     WHERE id = p_grievance_id;
    INSERT INTO engagement.notifications (user_email, text)
    SELECT u.email, 'A grievance was routed to your college for a response.'
      FROM platform.users u
     WHERE u.college_id = v_g.college_id AND u.role::text = 'college'
       AND NOT EXISTS (
           SELECT 1 FROM engagement.notifications n
            WHERE n.user_email = u.email AND n.text = 'A grievance was routed to your college for a response.'
              AND n.created_at > now() - interval '1 minute'
       );
    RETURN QUERY SELECT 'routed', '';
END $$;

-- College reply with disclosure guard. Blocks referencing private evidence
-- (stored key or attachment key) and updates status/SLA/notice atomically.
CREATE OR REPLACE FUNCTION engagement.fn_post_college_grievance_reply(
    p_grievance_id UUID,
    p_body TEXT,
    p_visibility TEXT
) RETURNS TABLE (reply_id UUID, status TEXT, reason TEXT, sla_due_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = engagement, platform, pg_temp
AS $$
DECLARE
    v_g engagement.academic_grievances%ROWTYPE;
    v_college TEXT := NULLIF(current_setting('app.current_college_id', true), '');
    v_email TEXT;
    v_id UUID;
    v_body TEXT := btrim(COALESCE(p_body, ''));
    v_vis TEXT := COALESCE(NULLIF(btrim(p_visibility), ''), 'student_visible');
    v_due TIMESTAMPTZ;
BEGIN
    SELECT * INTO v_g FROM engagement.academic_grievances WHERE id = p_grievance_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::uuid, 'refused', 'not_found', NULL::timestamptz; RETURN;
    END IF;
    IF NOT v_g.routed_to_college OR v_g.college_id IS NULL THEN
        RETURN QUERY SELECT NULL::uuid, 'refused', 'not_consented', NULL::timestamptz; RETURN;
    END IF;
    IF v_college IS NULL OR v_g.college_id::text <> v_college THEN
        RETURN QUERY SELECT NULL::uuid, 'refused', 'wrong_college', NULL::timestamptz; RETURN;
    END IF;
    IF v_g.status IN ('resolved', 'closed') THEN
        RETURN QUERY SELECT NULL::uuid, 'refused', 'closed', NULL::timestamptz; RETURN;
    END IF;
    IF char_length(v_body) < 2 OR char_length(v_body) > 4000 THEN
        RETURN QUERY SELECT NULL::uuid, 'refused', 'invalid_body', NULL::timestamptz; RETURN;
    END IF;
    IF v_vis NOT IN ('student_visible', 'staff_only') THEN
        RETURN QUERY SELECT NULL::uuid, 'refused', 'invalid_visibility', NULL::timestamptz; RETURN;
    END IF;
    IF (v_g.private_evidence_key <> '' AND position(v_g.private_evidence_key in v_body) > 0)
       OR (v_g.attachment_object_key <> '' AND position(v_g.attachment_object_key in v_body) > 0)
       OR v_body ~* 'evidence://|attachment_object_key|private[ _-]?evidence[ _-]?key' THEN
        RETURN QUERY SELECT NULL::uuid, 'refused', 'private_evidence_disclosure', NULL::timestamptz; RETURN;
    END IF;
    SELECT email INTO v_email FROM platform.users
     WHERE id = NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    INSERT INTO engagement.college_grievance_replies
        (grievance_id, college_id, author_user_id, author_role, body, visibility)
    VALUES (p_grievance_id, v_g.college_id, NULLIF(current_setting('app.current_user_id', true), '')::uuid,
            'college', v_body, v_vis)
    RETURNING id INTO v_id;
    v_due := now() + interval '48 hours';
    UPDATE engagement.academic_grievances
       SET status = 'under_review',
           sla_due_at = v_due,
           sla_updated_at = now(),
           updated_at = now()
     WHERE id = p_grievance_id;
    IF v_vis = 'student_visible' THEN
        INSERT INTO engagement.notifications (user_email, text)
        SELECT u.email, 'Your college replied to your grievance.'
          FROM platform.users u WHERE u.id = v_g.student_user_id;
    END IF;
    RETURN QUERY SELECT v_id, 'replied', '', v_due;
END $$;

ALTER FUNCTION engagement.fn_route_grievance_to_college(UUID) OWNER TO neondb_owner;
ALTER FUNCTION engagement.fn_post_college_grievance_reply(UUID, TEXT, TEXT) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION engagement.fn_route_grievance_to_college(UUID) TO aarvethu_app;
GRANT EXECUTE ON FUNCTION engagement.fn_post_college_grievance_reply(UUID, TEXT, TEXT) TO aarvethu_app;

-- ═══════════════════════════════════════════════════════════════════════
-- B. NILA KB versioning
-- ═══════════════════════════════════════════════════════════════════════
ALTER TABLE engagement.nila_kb
    ADD COLUMN IF NOT EXISTS published_version_id BIGINT;

CREATE TABLE IF NOT EXISTS engagement.nila_kb_versions (
    id                      BIGSERIAL   PRIMARY KEY,
    kb_id                   BIGINT      REFERENCES engagement.nila_kb(id) ON DELETE SET NULL,
    question                TEXT        NOT NULL CHECK (char_length(question) BETWEEN 3 AND 500),
    answer                  TEXT        NOT NULL CHECK (char_length(answer) BETWEEN 5 AND 4000),
    category                TEXT        NOT NULL DEFAULT '',
    language                TEXT        NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ta', 'tanglish')),
    tab                     TEXT        NOT NULL DEFAULT 'general'
                            CHECK (tab IN ('general', 'admissions', 'fees', 'scholarships', 'colleges', 'courses', 'support')),
    official_source_required BOOLEAN    NOT NULL DEFAULT false,
    official_source_url     TEXT        NOT NULL DEFAULT '',
    source_checked_at       DATE,
    source_verified         BOOLEAN     NOT NULL DEFAULT false,
    safety_reviewed         BOOLEAN     NOT NULL DEFAULT false,
    safety_note             TEXT        NOT NULL DEFAULT '',
    status                  TEXT        NOT NULL DEFAULT 'draft'
                            CHECK (status IN ('draft', 'approved', 'published', 'superseded', 'blocked')),
    version_no              INTEGER     NOT NULL DEFAULT 1,
    block_reason            TEXT        NOT NULL DEFAULT '',
    created_by              TEXT,
    reviewed_by             TEXT,
    reviewed_at             TIMESTAMPTZ,
    published_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_nila_kb_versions_kb ON engagement.nila_kb_versions (kb_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nila_kb_versions_status ON engagement.nila_kb_versions (status, created_at DESC);

ALTER TABLE engagement.nila_kb_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE engagement.nila_kb_versions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nila_kb_versions_admin ON engagement.nila_kb_versions;
CREATE POLICY nila_kb_versions_admin ON engagement.nila_kb_versions
    FOR ALL USING (current_setting('app.current_user_role', true) = 'admin')
    WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
DROP POLICY IF EXISTS nila_kb_versions_staff_read ON engagement.nila_kb_versions;
CREATE POLICY nila_kb_versions_staff_read ON engagement.nila_kb_versions
    FOR SELECT USING (current_setting('app.current_user_role', true) = 'support');
GRANT SELECT, INSERT, UPDATE ON engagement.nila_kb_versions TO aarvethu_app;
GRANT USAGE, SELECT ON SEQUENCE engagement.nila_kb_versions_id_seq TO aarvethu_app;

-- Publish a reviewed version atomically. Refusals persist status='blocked'
-- with a reason; a successful publish supersedes prior versions of the same
-- question and points engagement.nila_kb at this version.
CREATE OR REPLACE FUNCTION engagement.fn_publish_nila_kb_version(p_version_id BIGINT, p_reviewer TEXT)
RETURNS TABLE (out_status TEXT, out_reason TEXT, out_kb_id BIGINT, out_version_no INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = engagement, platform, pg_temp
AS $$
DECLARE
    v engagement.nila_kb_versions%ROWTYPE;
    v_reason TEXT := '';
    v_kb BIGINT;
    v_no INTEGER;
    v_url TEXT;
BEGIN
    SELECT * INTO v FROM engagement.nila_kb_versions WHERE id = p_version_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'refused', 'not_found', NULL::bigint, NULL::integer; RETURN;
    END IF;
    IF v.status NOT IN ('draft', 'approved', 'blocked') THEN
        RETURN QUERY SELECT 'refused', 'closed', v.kb_id, v.version_no; RETURN;
    END IF;
    IF NOT v.safety_reviewed OR char_length(btrim(v.safety_note)) < 3 THEN
        v_reason := 'safety_review_required';
    ELSIF v.official_source_required AND char_length(btrim(v.official_source_url)) = 0 THEN
        v_reason := 'official_source_required';
    ELSIF char_length(btrim(v.official_source_url)) > 0 THEN
        v_url := lower(btrim(v.official_source_url));
        IF v_url !~ '^https://' THEN
            v_reason := 'source_not_https';
        ELSIF v_url !~ '^https://([a-z0-9-]+\.)+(gov\.in|nic\.in|ac\.in|edu\.in)(/|$)' THEN
            v_reason := 'source_not_official';
        ELSIF v.source_checked_at IS NULL OR v.source_checked_at < (current_date - 180) THEN
            v_reason := 'source_stale';
        END IF;
    ELSIF v.official_source_required THEN
        v_reason := 'official_source_required';
    END IF;
    IF v_reason = '' AND (
        (v.answer || ' ' || v.question) ~* '[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}'
        OR (v.answer || ' ' || v.question) ~ '(^|[^0-9])(\+?91[\s\-]?)?[6-9][0-9]{9}([^0-9]|$)'
    ) THEN
        v_reason := 'partner_data_exposed';
    END IF;
    IF v_reason <> '' THEN
        UPDATE engagement.nila_kb_versions
           SET status = 'blocked', block_reason = v_reason, updated_at = now()
         WHERE id = p_version_id;
        RETURN QUERY SELECT 'blocked', v_reason, v.kb_id, v.version_no; RETURN;
    END IF;

    IF v.kb_id IS NOT NULL THEN
        v_kb := v.kb_id;
    ELSE
        INSERT INTO engagement.nila_kb (question, answer, category, language)
        VALUES (btrim(v.question), btrim(v.answer), v.category, v.language)
        ON CONFLICT (lower(question)) DO UPDATE
           SET answer = EXCLUDED.answer, category = EXCLUDED.category,
               language = EXCLUDED.language, updated_at = now()
        RETURNING id INTO v_kb;
    END IF;
    SELECT COALESCE(MAX(t.version_no), 0) + 1 INTO v_no
      FROM engagement.nila_kb_versions t WHERE t.kb_id = v_kb OR t.id = p_version_id;

    UPDATE engagement.nila_kb_versions
       SET status = 'superseded', updated_at = now()
     WHERE kb_id = v_kb AND status = 'published' AND id <> p_version_id;

    UPDATE engagement.nila_kb_versions
       SET status = 'published', block_reason = '', kb_id = v_kb, version_no = v_no,
           reviewed_by = p_reviewer, reviewed_at = now(), published_at = now(), updated_at = now()
     WHERE id = p_version_id;

    UPDATE engagement.nila_kb
       SET question = btrim(v.question), answer = btrim(v.answer), category = v.category,
           language = v.language, published_version_id = p_version_id, updated_at = now()
     WHERE id = v_kb;

    RETURN QUERY SELECT 'published', '', v_kb, v_no;
END $$;

ALTER FUNCTION engagement.fn_publish_nila_kb_version(BIGINT, TEXT) OWNER TO neondb_owner;
GRANT EXECUTE ON FUNCTION engagement.fn_publish_nila_kb_version(BIGINT, TEXT) TO aarvethu_app;

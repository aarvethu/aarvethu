-- 045_crm_reviews.sql
-- ARCHITECTURE.md §14 completed guidance: one student review per engagement,
-- with the public guide aggregate derived from review rows.

CREATE TABLE crm.guide_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    guide_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    request_id UUID NOT NULL UNIQUE REFERENCES crm.guidance_requests(id) ON DELETE CASCADE,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '' CHECK (length(comment) <= 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_guide_reviews_guide_created ON crm.guide_reviews(guide_id, created_at DESC);

ALTER TABLE crm.guide_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY guide_reviews_public_read ON crm.guide_reviews FOR SELECT USING (true);
CREATE POLICY guide_reviews_student_insert ON crm.guide_reviews
    FOR INSERT
    WITH CHECK (
        guide_reviews.student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        AND EXISTS (
            SELECT 1 FROM crm.guidance_requests r
            WHERE r.id = guide_reviews.request_id
              AND r.student_id = guide_reviews.student_id
              AND r.guide_id = guide_reviews.guide_id
              AND r.status = 'completed'
        )
    );
CREATE POLICY guide_reviews_admin ON crm.guide_reviews
    FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
ALTER TABLE crm.guide_reviews FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION crm.fn_recalc_guide_rating(p_guide UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = crm, pg_temp
AS $$
DECLARE v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
BEGIN
    IF current_setting('app.current_user_role', true) <> 'admin' AND NOT EXISTS (
        SELECT 1 FROM crm.guide_reviews
        WHERE guide_id = p_guide AND student_id = v_actor
    ) THEN
        RAISE EXCEPTION 'review author required' USING ERRCODE = '42501';
    END IF;
    UPDATE crm.guide_profiles gp
    SET rating_avg = r.avg_rating, rating_count = r.review_count
    FROM (
        SELECT COALESCE(round(avg(rating)::numeric, 2), 0)::numeric(3,2) AS avg_rating,
               count(*)::integer AS review_count
        FROM crm.guide_reviews WHERE guide_id = p_guide
    ) r
    WHERE gp.user_id = p_guide;
END $$;

ALTER FUNCTION crm.fn_recalc_guide_rating(UUID) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION crm.fn_recalc_guide_rating(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crm.fn_recalc_guide_rating(UUID) TO aarvethu_app;
GRANT SELECT, INSERT ON crm.guide_reviews TO aarvethu_app;

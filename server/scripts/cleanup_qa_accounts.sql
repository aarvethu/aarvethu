-- cleanup_qa_accounts.sql — remove the five seeded QA test accounts and every
-- row they own (user-directed 2026-12-06, for post-walkthrough prod cleanup).
--
-- Run only through: go run ./cmd/seeddev --cleanup [--allow-remote-qa --confirm-host=…]
-- The runner wraps this file in ONE transaction with RLS FORCE temporarily
-- lifted, so do not add BEGIN/COMMIT here.
--
-- Rows are resolved by natural key (email / college_code / seo_slug), never by
-- the fixed seed UUIDs: an adopted account keeps whatever UUID it already had
-- when it was seeded, so hardcoded ids would leave it behind (2026-12-06).
--
-- The five accounts (mirrored in internal/platform/qaaccounts and
-- client/web/src/lib/otp/qa-accounts.ts):
--   student.test@aarvethu.local
--   guide.test@aarvethu.local
--   registrar@testcollege.edu.in
--   support.test@aarvethu.local
--   admin.test@aarvethu.local
-- The test college they own: college_code 'DEVCOL001' / slug
-- 'test-institute-of-technology'.

DROP TABLE IF EXISTS pg_temp._qa_ids;
CREATE TEMP TABLE _qa_ids (key text PRIMARY KEY, id uuid NOT NULL) ON COMMIT DROP;

INSERT INTO _qa_ids (key, id)
SELECT v.key, u.id
  FROM (VALUES
    ('student', 'student.test@aarvethu.local'),
    ('guide', 'guide.test@aarvethu.local'),
    ('college_user', 'registrar@testcollege.edu.in'),
    ('support', 'support.test@aarvethu.local'),
    ('admin', 'admin.test@aarvethu.local')
  ) AS v(key, email)
  JOIN platform.users u ON u.email = v.email;

INSERT INTO _qa_ids (key, id)
SELECT 'college', id FROM catalog.colleges
 WHERE college_code = 'DEVCOL001' OR seo_slug = 'test-institute-of-technology'
 LIMIT 1;

-- ═══ 0. Lift the append-only DELETE guards on tables this purge touches ════
-- fn_prevent_modify (012/042/052/053…) blocks DELETE on credit, earning,
-- score, invoice and event ledgers. The seeded QA rows are exactly what the
-- user asked to remove, and the runner wraps this file in ONE transaction, so
-- the triggers are re-enabled below and any failure rolls the whole purge back.
ALTER TABLE catalog.college_card_clicks    DISABLE TRIGGER USER;
ALTER TABLE catalog.college_earnings       DISABLE TRIGGER USER;
ALTER TABLE catalog.college_growth_unlocks DISABLE TRIGGER USER;
ALTER TABLE catalog.college_invoices       DISABLE TRIGGER USER;
ALTER TABLE catalog.college_score_events   DISABLE TRIGGER USER;
ALTER TABLE catalog.contact_reveals        DISABLE TRIGGER USER;
ALTER TABLE crm.contact_unlocks            DISABLE TRIGGER USER;
ALTER TABLE crm.crm_notes                  DISABLE TRIGGER USER;
ALTER TABLE crm.crm_stage_log              DISABLE TRIGGER USER;
ALTER TABLE crm.lead_events                DISABLE TRIGGER USER;
ALTER TABLE crm.wallet_txns                DISABLE TRIGGER USER;

-- ═══ 1. Rows that block the user/college deletes (no ON DELETE CASCADE) ═══
-- crm.guide_reviews has no application FK (045): it cascades from
-- guidance_requests, which is deleted below.
-- crm_students.active_application_id → applications is NO ACTION, so the CRM
-- row must go before its application (the other user/college FKs cascade).
DELETE FROM crm.crm_students
 WHERE guide_id IN (SELECT id FROM _qa_ids WHERE key = 'guide')
    OR student_id IN (SELECT id FROM _qa_ids WHERE key = 'student');

DELETE FROM admissions.applications
 WHERE student_id IN (SELECT id FROM _qa_ids WHERE key = 'student')
    OR college_id IN (SELECT id FROM _qa_ids WHERE key = 'college');

DELETE FROM admissions.application_drafts
 WHERE college_id IN (SELECT id FROM _qa_ids WHERE key = 'college')
    OR student_email IN ('student.test@aarvethu.local');

DELETE FROM engagement.chats
 WHERE college_id IN (SELECT id FROM _qa_ids WHERE key = 'college')
    OR lower(student_email::text) IN ('student.test@aarvethu.local');

DELETE FROM engagement.notifications
 WHERE lower(user_email::text) IN ('student.test@aarvethu.local',
                                   'guide.test@aarvethu.local',
                                   'registrar@testcollege.edu.in',
                                   'support.test@aarvethu.local',
                                   'admin.test@aarvethu.local');

DELETE FROM engagement.questions
 WHERE lower(from_email::text) IN ('student.test@aarvethu.local')
    OR lower(coalesce(to_user_email::text, '')) IN ('guide.test@aarvethu.local',
                                                    'support.test@aarvethu.local',
                                                    'admin.test@aarvethu.local')
    OR to_college_id IN (SELECT id FROM _qa_ids WHERE key = 'college');

DELETE FROM engagement.support_tickets
 WHERE lower(user_email::text) IN ('student.test@aarvethu.local',
                                   'guide.test@aarvethu.local',
                                   'registrar@testcollege.edu.in',
                                   'support.test@aarvethu.local',
                                   'admin.test@aarvethu.local');

DELETE FROM crm.leads
 WHERE student_id IN (SELECT id FROM _qa_ids WHERE key = 'student')
    OR college_id IN (SELECT id FROM _qa_ids WHERE key = 'college');

DELETE FROM crm.lead_events
 WHERE student_id IN (SELECT id FROM _qa_ids WHERE key = 'student')
    OR college_id IN (SELECT id FROM _qa_ids WHERE key = 'college');

DELETE FROM crm.guidance_requests
 WHERE student_id IN (SELECT id FROM _qa_ids WHERE key = 'student')
    OR guide_id IN (SELECT id FROM _qa_ids WHERE key = 'guide')
    OR college_id IN (SELECT id FROM _qa_ids WHERE key = 'college');

DELETE FROM student.student_preferences
 WHERE user_id IN (SELECT id FROM _qa_ids WHERE key = 'student');

DELETE FROM catalog.reviews
 WHERE college_id IN (SELECT id FROM _qa_ids WHERE key = 'college')
    OR lower(student_email::text) IN ('student.test@aarvethu.local');

-- ═══ 2. The five users first (fk_users_college_id is NO ACTION, so the
--        college user must go before the college). Cascades profiles, wallets,
--        sessions, KYC docs, agreements, saved/compare lists, guide reviews… ═══
DELETE FROM platform.users
 WHERE id IN (SELECT id FROM _qa_ids WHERE key IN
              ('student', 'guide', 'college_user', 'support', 'admin'));

-- ═══ 3. The college (cascades courses, panel rows, invoices, earnings,
--        communities, photo/gallery rows, card clicks, growth unlocks…) ═══
DELETE FROM catalog.colleges
 WHERE id IN (SELECT id FROM _qa_ids WHERE key = 'college');

-- ═══ 4. Restore the append-only DELETE guards lifted in §0 ═════════════════
ALTER TABLE catalog.college_card_clicks    ENABLE TRIGGER USER;
ALTER TABLE catalog.college_earnings       ENABLE TRIGGER USER;
ALTER TABLE catalog.college_growth_unlocks ENABLE TRIGGER USER;
ALTER TABLE catalog.college_invoices       ENABLE TRIGGER USER;
ALTER TABLE catalog.college_score_events   ENABLE TRIGGER USER;
ALTER TABLE catalog.contact_reveals        ENABLE TRIGGER USER;
ALTER TABLE crm.contact_unlocks            ENABLE TRIGGER USER;
ALTER TABLE crm.crm_notes                  ENABLE TRIGGER USER;
ALTER TABLE crm.crm_stage_log              ENABLE TRIGGER USER;
ALTER TABLE crm.lead_events                ENABLE TRIGGER USER;
ALTER TABLE crm.wallet_txns                ENABLE TRIGGER USER;

-- Audit rows (platform.audit_log, append-only, keyed by email not FK) and
-- platform.login_attempts (converted_user_id ON DELETE SET NULL) are left in
-- place: they name no live account and the audit trail is never rewritten.

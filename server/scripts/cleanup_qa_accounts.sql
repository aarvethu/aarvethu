-- cleanup_qa_accounts.sql — remove the five seeded QA test accounts and every
-- row they own (user-directed 2026-12-06, for post-walkthrough prod cleanup).
--
-- Run only through: go run ./cmd/seeddev --cleanup [--allow-remote-qa --confirm-host=…]
-- The runner wraps this file in ONE transaction with RLS FORCE temporarily
-- lifted, so do not add BEGIN/COMMIT here.
--
-- The five accounts (mirrored in internal/platform/qaaccounts and
-- client/web/src/lib/otp/qa-accounts.ts):
--   student.test@aarvethu.local     11111111-1111-4111-8111-111111111111
--   guide.test@aarvethu.local       22222222-2222-4222-8222-222222222222
--   registrar@testcollege.edu.in    33333333-3333-4333-8333-333333333333
--   support.test@aarvethu.local     44444444-4444-4444-8444-444444444444
--   admin.test@aarvethu.local       55555555-5555-4555-8555-555555555555
-- The test college they own:         66666666-6666-4666-8666-666666666666

-- ═══ 1. Rows that block the user/college deletes (no ON DELETE CASCADE) ═══
UPDATE crm.guide_reviews
   SET active_application_id = NULL
 WHERE active_application_id IN (
   SELECT id FROM admissions.applications
    WHERE student_id IN ('11111111-1111-4111-8111-111111111111')
       OR college_id = '66666666-6666-4666-8666-666666666666');

DELETE FROM admissions.applications
 WHERE student_id IN ('11111111-1111-4111-8111-111111111111')
    OR college_id = '66666666-6666-4666-8666-666666666666';

DELETE FROM admissions.application_drafts
 WHERE college_id = '66666666-6666-4666-8666-666666666666'
    OR student_email IN ('student.test@aarvethu.local');

DELETE FROM engagement.chats
 WHERE college_id = '66666666-6666-4666-8666-666666666666'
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
    OR to_college_id = '66666666-6666-4666-8666-666666666666';

DELETE FROM engagement.support_tickets
 WHERE lower(user_email::text) IN ('student.test@aarvethu.local',
                                   'guide.test@aarvethu.local',
                                   'registrar@testcollege.edu.in',
                                   'support.test@aarvethu.local',
                                   'admin.test@aarvethu.local');

DELETE FROM crm.leads
 WHERE student_id IN ('11111111-1111-4111-8111-111111111111')
    OR guide_id IN ('22222222-2222-4222-8222-222222222222')
    OR college_id = '66666666-6666-4666-8666-666666666666';

DELETE FROM crm.lead_events
 WHERE student_id IN ('11111111-1111-4111-8111-111111111111')
    OR college_id = '66666666-6666-4666-8666-666666666666';

DELETE FROM crm.guidance_requests
 WHERE student_id IN ('11111111-1111-4111-8111-111111111111')
    OR guide_id IN ('22222222-2222-4222-8222-222222222222')
    OR college_id = '66666666-6666-4666-8666-666666666666';

DELETE FROM student.student_preferences
 WHERE user_id IN ('11111111-1111-4111-8111-111111111111');

DELETE FROM catalog.reviews
 WHERE college_id = '66666666-6666-4666-8666-666666666666'
    OR lower(student_email::text) IN ('student.test@aarvethu.local');

-- ═══ 2. The college (cascades courses, panel rows, invoices, earnings,
--        communities, photo/gallery rows, card clicks, growth unlocks…) ═══
DELETE FROM catalog.colleges WHERE id = '66666666-6666-4666-8666-666666666666';

-- ═══ 3. The five users (cascades profiles, wallets, sessions, KYC docs,
--        agreements, saved/compare lists, reviews authored as guide…) ═══
DELETE FROM platform.users
 WHERE id IN ('11111111-1111-4111-8111-111111111111',
              '22222222-2222-4222-8222-222222222222',
              '33333333-3333-4333-8333-333333333333',
              '44444444-4444-4444-8444-444444444444',
              '55555555-5555-4555-8555-555555555555');

-- Audit rows (platform.audit_log, append-only, keyed by email not FK) and
-- platform.login_attempts (converted_user_id ON DELETE SET NULL) are left in
-- place: they name no live account and the audit trail is never rewritten.

-- seed_dev_roles.sql — idempotent local-development accounts, one per role.
--
-- Run: make seed-dev-roles   (server/cmd/seeddev, refuses a production ENV
-- unless --allow-remote-qa is passed for the visual-QA walkthrough)
--
-- Every account is keyed on its natural key (email, college_code, seo_slug), so
-- re-running updates in place and never duplicates. An account that already
-- exists under a different UUID (for example one created through /register) is
-- ADOPTED: the fixed UUIDs below are only used when the row is absent, and
-- every dependent row resolves its owner through the qa_ids map instead of a
-- hardcoded id. Without that, a single pre-existing email collided on
-- uk_users_email and the whole seed aborted — which is exactly why four of the
-- five deployed QA accounts were missing (2026-12-06).
--
-- Passwords are unusable ('!'); every account signs in with email + OTP
-- (OTP_DEV_CODE=123456 in development, QA_TEST_ACCOUNTS_ENABLED=true in prod).
--
-- Accounts (role → login):
--   student       student.test@aarvethu.local     9000000001
--   guide         guide.test@aarvethu.local       9000000002
--   college       registrar@testcollege.edu.in    9000000003
--   support       support.test@aarvethu.local     —
--   admin         admin.test@aarvethu.local       —
--
-- Wrapped by cmd/seeddev in one transaction with RLS FORCE temporarily off, so
-- the file must not open or close a transaction itself.

-- Natural-key → actual-id map, built as each owner is resolved below.
-- Dropped first so a re-run on a pooled (reused) connection stays idempotent.
DROP TABLE IF EXISTS pg_temp.qa_ids;
CREATE TEMP TABLE qa_ids (key text PRIMARY KEY, id uuid NOT NULL) ON COMMIT DROP;

-- ═══ 0. College first: platform.users.college_id → catalog.colleges ════════
-- (fk_users_college_id, migrations/005_catalog.sql), so the college row must
-- exist before the college user that points at it. Insert only when neither the
-- fixed id nor either natural key exists; then update by natural key.
INSERT INTO catalog.colleges
  (id, name, short_name, college_code, institution_type, ownership, state, city,
   district, locality, pin, address, website, official_email, official_phone,
   established_year, partner_status, rating, reviews_count, score, sponsored,
   description, students_count, seo_slug, completion_percent,
   -- V4.0 §13 (migration 097): a verified partner listing is the only type
   -- that is public by default; without these the seeded college would be an
   -- unpublished information listing and invisible to students in prod.
   listing_type, listing_published, published_at)
SELECT
  '66666666-6666-4666-8666-666666666666'::uuid, 'Test Institute of Technology', 'TIT',
  'DEVCOL001', 'Engineering College', 'Private', 'Tamil Nadu', 'Coimbatore',
  'Coimbatore', 'Saravanampatti', '641035',
  'Saravanampatti, Coimbatore, Tamil Nadu 641035', 'https://testcollege.edu.in',
  'registrar@testcollege.edu.in', '9000000003', 2001, 'verified', 4.20, 12, 72,
  false, 'A local development partner college used for RBAC testing.', 2400,
  'test-institute-of-technology', 100,
  'verified_partner', true, now()
WHERE NOT EXISTS (
  SELECT 1 FROM catalog.colleges
   WHERE id = '66666666-6666-4666-8666-666666666666'
      OR college_code = 'DEVCOL001'
      OR seo_slug = 'test-institute-of-technology');

UPDATE catalog.colleges SET
  name = 'Test Institute of Technology', short_name = 'TIT',
  college_code = 'DEVCOL001', institution_type = 'Engineering College',
  ownership = 'Private', state = 'Tamil Nadu', city = 'Coimbatore',
  district = 'Coimbatore', locality = 'Saravanampatti', pin = '641035',
  address = 'Saravanampatti, Coimbatore, Tamil Nadu 641035',
  website = 'https://testcollege.edu.in',
  official_email = 'registrar@testcollege.edu.in', official_phone = '9000000003',
  established_year = 2001, partner_status = 'verified', rating = 4.20,
  reviews_count = 12, score = 72,
  description = 'A local development partner college used for RBAC testing.',
  students_count = 2400, seo_slug = 'test-institute-of-technology',
  completion_percent = 100, listing_type = 'verified_partner',
  listing_published = true, published_at = now(), deleted_at = NULL
WHERE college_code = 'DEVCOL001' OR seo_slug = 'test-institute-of-technology';

INSERT INTO qa_ids (key, id)
SELECT 'college', id FROM catalog.colleges
 WHERE college_code = 'DEVCOL001' OR seo_slug = 'test-institute-of-technology'
 LIMIT 1;

-- ═══ 1. Users (one per role) ═══════════════════════════════════════════════
-- Insert only emails that are absent; then update every row by email, keeping
-- whichever UUID the row already has.
INSERT INTO platform.users
  (id, email, password_hash, role, name, mobile, student_id, college_id,
   email_verified_at, mobile_verified_at)
SELECT v.id, v.email, '!', v.role, v.name, v.mobile, v.student_id, v.college_id,
       now(), v.mobile_verified_at
  FROM (VALUES
    ('11111111-1111-4111-8111-111111111111'::uuid, 'student.test@aarvethu.local',
     'student'::public.user_role, 'Dev Student', '9000000001', 'ARV-STU-DEV0001', NULL::uuid, now()),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'guide.test@aarvethu.local',
     'guide'::public.user_role, 'Dev Guide', '9000000002', NULL::text, NULL::uuid, now()),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'registrar@testcollege.edu.in',
     'college'::public.user_role, 'Test College Registrar', '9000000003', NULL::text,
     (SELECT id FROM qa_ids WHERE key = 'college'), now()),
    ('44444444-4444-4444-8444-444444444444'::uuid, 'support.test@aarvethu.local',
     'support'::public.user_role, 'Dev Support Admin', NULL::text, NULL::text, NULL::uuid, NULL::timestamptz),
    ('55555555-5555-4555-8555-555555555555'::uuid, 'admin.test@aarvethu.local',
     'admin'::public.user_role, 'Dev Super Admin', NULL::text, NULL::text, NULL::uuid, NULL::timestamptz)
  ) AS v(id, email, role, name, mobile, student_id, college_id, mobile_verified_at)
 WHERE NOT EXISTS (SELECT 1 FROM platform.users u WHERE u.email = v.email);

UPDATE platform.users u SET
  password_hash = '!', role = v.role, name = v.name, mobile = v.mobile,
  student_id = v.student_id, college_id = v.college_id,
  suspended = false, suspend_reason = NULL, deleted_at = NULL,
  email_verified_at = now(), mobile_verified_at = v.mobile_verified_at
  FROM (VALUES
    ('student.test@aarvethu.local', 'student'::public.user_role, 'Dev Student', '9000000001',
     'ARV-STU-DEV0001', NULL::uuid, now()),
    ('guide.test@aarvethu.local', 'guide'::public.user_role, 'Dev Guide', '9000000002',
     NULL::text, NULL::uuid, now()),
    ('registrar@testcollege.edu.in', 'college'::public.user_role, 'Test College Registrar', '9000000003',
     NULL::text, (SELECT id FROM qa_ids WHERE key = 'college'), now()),
    ('support.test@aarvethu.local', 'support'::public.user_role, 'Dev Support Admin', NULL::text,
     NULL::text, NULL::uuid, NULL::timestamptz),
    ('admin.test@aarvethu.local', 'admin'::public.user_role, 'Dev Super Admin', NULL::text,
     NULL::text, NULL::uuid, NULL::timestamptz)
  ) AS v(email, role, name, mobile, student_id, college_id, mobile_verified_at)
 WHERE u.email = v.email;

INSERT INTO qa_ids (key, id)
SELECT v.key, u.id
  FROM (VALUES
    ('student', 'student.test@aarvethu.local'),
    ('guide', 'guide.test@aarvethu.local'),
    ('college_user', 'registrar@testcollege.edu.in'),
    ('support', 'support.test@aarvethu.local'),
    ('admin', 'admin.test@aarvethu.local')
  ) AS v(key, email)
  JOIN platform.users u ON u.email = v.email;

-- ═══ 2. Student profile + preferences ══════════════════════════════════════
INSERT INTO student.student_profiles (user_id, profile_completion_pct)
VALUES ((SELECT id FROM qa_ids WHERE key = 'student'), 85)
ON CONFLICT (user_id) DO UPDATE SET profile_completion_pct = EXCLUDED.profile_completion_pct;

INSERT INTO student.student_personal (user_id, dob, gender, address, state, district, city, pin)
VALUES ((SELECT id FROM qa_ids WHERE key = 'student'), '2006-06-14', 'Female',
        '12 Gandhi Road, RS Puram', 'Tamil Nadu', 'Coimbatore', 'Coimbatore', '641002')
ON CONFLICT (user_id) DO UPDATE SET
  dob = EXCLUDED.dob, gender = EXCLUDED.gender, address = EXCLUDED.address,
  state = EXCLUDED.state, district = EXCLUDED.district, city = EXCLUDED.city, pin = EXCLUDED.pin;

INSERT INTO student.student_academic
  (user_id, tenth_pct, tenth_year, twelfth_pct, twelfth_year, entrance_exam, marks)
VALUES ((SELECT id FROM qa_ids WHERE key = 'student'), 89.60, 2022, 86.40, 2024,
        'TNEA', 'Cutoff 182.5 / 200')
ON CONFLICT (user_id) DO UPDATE SET
  tenth_pct = EXCLUDED.tenth_pct, tenth_year = EXCLUDED.tenth_year,
  twelfth_pct = EXCLUDED.twelfth_pct, twelfth_year = EXCLUDED.twelfth_year,
  entrance_exam = EXCLUDED.entrance_exam, marks = EXCLUDED.marks;

INSERT INTO student.student_preferences
  (user_id, course, degree, interest_course, preferred_states, preferred_cities,
   budget, hostel, placement, study_mode, career_interests)
VALUES ((SELECT id FROM qa_ids WHERE key = 'student'), 'B.Tech', 'B.Tech', 'Computer Science',
        ARRAY['Tamil Nadu'], ARRAY['Coimbatore', 'Chennai'],
        'INR 1-2 lakh / year', 'Required', 'High', 'Full-time', 'Software engineering')
ON CONFLICT (user_id) DO UPDATE SET
  course = EXCLUDED.course, degree = EXCLUDED.degree,
  interest_course = EXCLUDED.interest_course,
  preferred_states = EXCLUDED.preferred_states,
  preferred_cities = EXCLUDED.preferred_cities,
  budget = EXCLUDED.budget, hostel = EXCLUDED.hostel,
  placement = EXCLUDED.placement, study_mode = EXCLUDED.study_mode,
  career_interests = EXCLUDED.career_interests;

-- ═══ 3. Guide profile + credits ════════════════════════════════════════════
INSERT INTO crm.guide_profiles
  (user_id, display_name, headline, specialties, regions, experience_years,
   rating_avg, rating_count, verified, guidance_fee_default, lead_tier_pref,
   -- V4.0 §07 (migration 098): a guide with pending_kyc cannot use the guide
   -- console; seed the approved + agreement state so QA sees the real portal.
   verification_status, verification_status_at, agreement_version,
   agreement_accepted_at)
VALUES ((SELECT id FROM qa_ids WHERE key = 'guide'), 'Dev Guide',
        'Admissions guide for engineering and commerce in Tamil Nadu',
        ARRAY['Engineering', 'Commerce'], ARRAY['Tamil Nadu'], 8,
        4.60, 23, true, 0, 'priority',
        'approved', now(), '1.0', now())
ON CONFLICT (user_id) DO UPDATE SET
  display_name = EXCLUDED.display_name, headline = EXCLUDED.headline,
  specialties = EXCLUDED.specialties, regions = EXCLUDED.regions,
  experience_years = EXCLUDED.experience_years, rating_avg = EXCLUDED.rating_avg,
  rating_count = EXCLUDED.rating_count, verified = EXCLUDED.verified,
  guidance_fee_default = EXCLUDED.guidance_fee_default,
  lead_tier_pref = EXCLUDED.lead_tier_pref,
  verification_status = EXCLUDED.verification_status,
  verification_status_at = EXCLUDED.verification_status_at,
  agreement_version = EXCLUDED.agreement_version,
  agreement_accepted_at = EXCLUDED.agreement_accepted_at;

-- The versioned acceptance row migration 098/102 expect (guide onboarding);
-- idempotent so re-running the seed never duplicates consent history.
INSERT INTO crm.guide_agreements (guide_id, agreement_version, accepted_ip)
VALUES ((SELECT id FROM qa_ids WHERE key = 'guide'), '1.0', '127.0.0.1')
ON CONFLICT (guide_id, agreement_version) DO NOTHING;

-- ═══ 4. College profile panels (college row is inserted in §0) ═════════════
INSERT INTO catalog.college_admission
  (college_id, eligibility, entrance_exam, merit_criteria, application_fee,
   selection_process, required_documents, admission_fee, refund_cancellation)
VALUES
  ((SELECT id FROM qa_ids WHERE key = 'college'), '10+2 with Physics, Chemistry, Maths',
   'TNEA', 'TNEA cutoff and 10+2 marks', 500, 'Merit + document verification',
   '10th, 12th marksheets; community certificate; transfer certificate',
   5000, 'Flat 60% refund on cancellation (V4 policy)')
ON CONFLICT (college_id) DO UPDATE SET
  eligibility = EXCLUDED.eligibility, entrance_exam = EXCLUDED.entrance_exam,
  merit_criteria = EXCLUDED.merit_criteria, application_fee = EXCLUDED.application_fee,
  selection_process = EXCLUDED.selection_process,
  required_documents = EXCLUDED.required_documents,
  admission_fee = EXCLUDED.admission_fee,
  refund_cancellation = EXCLUDED.refund_cancellation;

INSERT INTO catalog.college_legal (college_id, aishe, ugc, aicte, naac, nba, nirf, validity)
VALUES ((SELECT id FROM qa_ids WHERE key = 'college'), 'C-12345', 'UGC 8(2)/2005',
        'AICTE/1-1234/2001', 'A', 'Accredited', '151-200', '2024-2029')
ON CONFLICT (college_id) DO UPDATE SET
  aishe = EXCLUDED.aishe, ugc = EXCLUDED.ugc, aicte = EXCLUDED.aicte,
  naac = EXCLUDED.naac, nba = EXCLUDED.nba, nirf = EXCLUDED.nirf,
  validity = EXCLUDED.validity;

INSERT INTO catalog.college_representative (college_id, name, designation, email, mobile)
VALUES ((SELECT id FROM qa_ids WHERE key = 'college'), 'Test College Registrar',
        'Registrar', 'registrar@testcollege.edu.in', '9000000003')
ON CONFLICT (college_id) DO UPDATE SET
  name = EXCLUDED.name, designation = EXCLUDED.designation,
  email = EXCLUDED.email, mobile = EXCLUDED.mobile;

INSERT INTO catalog.college_bank_details (college_id, account_name, account_number, ifsc)
VALUES ((SELECT id FROM qa_ids WHERE key = 'college'), 'Test Institute of Technology',
        '1234567890', 'HDFC0001234')
ON CONFLICT (college_id) DO UPDATE SET
  account_name = EXCLUDED.account_name, account_number = EXCLUDED.account_number,
  ifsc = EXCLUDED.ifsc;

INSERT INTO catalog.college_placement
  (college_id, percentage, avg_package, median_package, highest_package,
   students_placed, recruiters, year, training_mock_interviews,
   training_resume_support, training_aptitude, training_soft_skills)
VALUES ((SELECT id FROM qa_ids WHERE key = 'college'), 86.50, 620000, 550000, 2400000,
        612, ARRAY['Infosys', 'TCS', 'Zoho', 'Cognizant'], '2024-25', true, true, true, true)
ON CONFLICT (college_id) DO UPDATE SET
  percentage = EXCLUDED.percentage, avg_package = EXCLUDED.avg_package,
  median_package = EXCLUDED.median_package, highest_package = EXCLUDED.highest_package,
  students_placed = EXCLUDED.students_placed, recruiters = EXCLUDED.recruiters,
  year = EXCLUDED.year, training_mock_interviews = EXCLUDED.training_mock_interviews,
  training_resume_support = EXCLUDED.training_resume_support,
  training_aptitude = EXCLUDED.training_aptitude,
  training_soft_skills = EXCLUDED.training_soft_skills;

-- ═══ 5. Two courses + fee schedules ════════════════════════════════════════
INSERT INTO catalog.courses
  (id, college_id, course_code, name, degree, duration, study_mode, eligibility,
   exam, admission_route, seats_total, seats_remaining, seat_status,
   admission_open, app_start, app_deadline, course_definition_id)
VALUES
  ('7aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', (SELECT id FROM qa_ids WHERE key = 'college'),
   'CRS-DEV-CSE', 'B.Tech Computer Science', 'B.Tech', '4 years', 'Full-time',
   '10+2 PCM, TNEA cutoff 180+', 'TNEA', 'Merit', 120, 96, 'live_verified',
   true, CURRENT_DATE - 20, CURRENT_DATE + 40,
   (SELECT id FROM catalog.course_definitions WHERE degree = 'B.Tech' AND shortform = 'CSE')),
  ('7bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', (SELECT id FROM qa_ids WHERE key = 'college'),
   'CRS-DEV-BCOM', 'B.Com Commerce', 'B.Com', '3 years', 'Full-time',
   '10+2 any stream', NULL, 'Merit', 60, 41, 'live_verified',
   true, CURRENT_DATE - 10, CURRENT_DATE + 50,
   (SELECT id FROM catalog.course_definitions WHERE degree = 'B.Com' AND shortform = 'BCOM'))
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name, degree = EXCLUDED.degree, duration = EXCLUDED.duration,
  study_mode = EXCLUDED.study_mode, eligibility = EXCLUDED.eligibility,
  exam = EXCLUDED.exam, admission_route = EXCLUDED.admission_route,
  seats_total = EXCLUDED.seats_total, seats_remaining = EXCLUDED.seats_remaining,
  seat_status = EXCLUDED.seat_status, admission_open = EXCLUDED.admission_open,
  app_start = EXCLUDED.app_start, app_deadline = EXCLUDED.app_deadline,
  course_definition_id = EXCLUDED.course_definition_id, archived = false;

INSERT INTO catalog.course_fees
  (course_id, tuition, admission, exam, hostel, mess, other, total, installments)
VALUES
  ('7aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 185000, 25000, 8000, 60000, 45000, 12000,
   335000, '2 installments per year'),
  ('7bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 95000, 15000, 5000, 50000, 40000, 8000,
   213000, '2 installments per year')
ON CONFLICT (course_id) DO UPDATE SET
  tuition = EXCLUDED.tuition, admission = EXCLUDED.admission, exam = EXCLUDED.exam,
  hostel = EXCLUDED.hostel, mess = EXCLUDED.mess, other = EXCLUDED.other,
  total = EXCLUDED.total, installments = EXCLUDED.installments;

-- ═══ 6. Student: 2 saved colleges, 1 under-review + 1 offer application ════
INSERT INTO student.saved_colleges (user_id, college_id)
VALUES
  ((SELECT id FROM qa_ids WHERE key = 'student'), (SELECT id FROM qa_ids WHERE key = 'college'))
ON CONFLICT (user_id, college_id) DO NOTHING;

-- Second save only when the dev catalog from seed/seed.sql is present (that
-- demo college is not created here, so a migrations-only database has none).
INSERT INTO student.saved_colleges (user_id, college_id)
SELECT (SELECT id FROM qa_ids WHERE key = 'student'), c.id
  FROM catalog.colleges c
 WHERE c.seo_slug = 'meridian-institute-of-technology'
ON CONFLICT (user_id, college_id) DO NOTHING;

INSERT INTO admissions.applications
  (id, app_number, student_id, student_email, college_id, course_id, status)
VALUES
  ('aaaa0001-0000-4000-8000-000000000001', 'ARV-APP-DEV-0001',
   (SELECT id FROM qa_ids WHERE key = 'student'), 'student.test@aarvethu.local',
   (SELECT id FROM qa_ids WHERE key = 'college'),
   '7aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'under_review'),
  ('aaaa0002-0000-4000-8000-000000000002', 'ARV-APP-DEV-0002',
   (SELECT id FROM qa_ids WHERE key = 'student'), 'student.test@aarvethu.local',
   (SELECT id FROM qa_ids WHERE key = 'college'),
   '7bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'offer')
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status, college_id = EXCLUDED.college_id,
  course_id = EXCLUDED.course_id, updated_at = now();

INSERT INTO admissions.application_timeline (id, application_id, status, note, actor_email, actor_role)
VALUES
  ('aaaa0003-0000-4000-8000-000000000003', 'aaaa0001-0000-4000-8000-000000000001',
   'submitted', 'Application submitted (dev seed)', 'student.test@aarvethu.local', 'student'),
  ('aaaa0004-0000-4000-8000-000000000004', 'aaaa0001-0000-4000-8000-000000000001',
   'under_review', 'Documents under review (dev seed)', 'registrar@testcollege.edu.in', 'college'),
  ('aaaa0005-0000-4000-8000-000000000005', 'aaaa0002-0000-4000-8000-000000000002',
   'submitted', 'Application submitted (dev seed)', 'student.test@aarvethu.local', 'student'),
  ('aaaa0006-0000-4000-8000-000000000006', 'aaaa0002-0000-4000-8000-000000000002',
   'under_review', 'Documents verified (dev seed)', 'registrar@testcollege.edu.in', 'college'),
  ('aaaa0007-0000-4000-8000-000000000007', 'aaaa0002-0000-4000-8000-000000000002',
   'offer', 'Offer issued (dev seed)', 'registrar@testcollege.edu.in', 'college')
ON CONFLICT (id) DO NOTHING;  -- append-only table (012): never UPDATE a timeline row

-- ═══ 7. Credits: guide 5000, college 10000, student 0 (V4) ═════════════════
INSERT INTO crm.wallets (user_id, balance)
SELECT q.id, v.balance
  FROM (VALUES ('student', 0), ('guide', 5000), ('college_user', 10000))
       AS v(key, balance)
  JOIN qa_ids q ON q.key = v.key
ON CONFLICT (user_id) DO UPDATE SET balance = EXCLUDED.balance, updated_at = now();

INSERT INTO crm.wallet_txns (id, user_id, kind, amount, balance_after, ref_type, note)
VALUES
  ('cccc0001-0000-4000-8000-000000000001', (SELECT id FROM qa_ids WHERE key = 'guide'),
   'topup', 5000, 5000, 'dev_seed', 'Guide dev top-up'),
  ('cccc0002-0000-4000-8000-000000000002', (SELECT id FROM qa_ids WHERE key = 'college_user'),
   'topup', 10000, 10000, 'dev_seed', 'College dev top-up')
ON CONFLICT (id) DO NOTHING;  -- append-only ledger (042)

INSERT INTO catalog.college_invoices
  (id, invoice_number, college_id, credits, inr_per_credit, subtotal, tax_amount,
   total_amount, status, gateway, txn_id)
VALUES
  ('dddd0001-0000-4000-8000-000000000001', 'ARV-INV-DEV-000001',
   (SELECT id FROM qa_ids WHERE key = 'college'), 10000, 10, 100000, 0, 100000,
   'paid', 'internal_mock', 'MOCKTXN-DEV-0001')
ON CONFLICT (id) DO NOTHING;  -- append-only invoice (059)

-- ═══ 8. Guide marketplace + CRM ════════════════════════════════════════════
-- One guidance request bound to the guide, one still open on the marketplace.
INSERT INTO crm.guidance_requests
  (id, student_id, student_name, student_email, guide_id, college_id, fee_credits,
   status, student_note, guide_note, student_mobile, claimed_at)
VALUES
  ('eeee0001-0000-4000-8000-000000000001', (SELECT id FROM qa_ids WHERE key = 'student'),
   'Dev Student', 'student.test@aarvethu.local',
   (SELECT id FROM qa_ids WHERE key = 'guide'), (SELECT id FROM qa_ids WHERE key = 'college'),
   0, 'acquired', 'Which course suits my TNEA cutoff?', 'Happy to help.', '9000000001', now()),
  ('eeee0002-0000-4000-8000-000000000002', NULL, 'Anonymous Student',
   'anonymous.dev@aarvethu.local', NULL, (SELECT id FROM qa_ids WHERE key = 'college'),
   0, 'requested', 'Need guidance on B.Com admissions.', '', '9000000009', NULL)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status, guide_id = EXCLUDED.guide_id,
  guide_note = EXCLUDED.guide_note, claimed_at = EXCLUDED.claimed_at;

-- Only the acquired lead is seeded. A free (price_credits = 0) marketplace lead
-- is legal in V4 but only after migration 095 relaxes leads_price_credits_check;
-- production was verified still carrying the old `> 0` check on 2026-12-06, and
-- seeding demo data must not require (or silently assume) a migration.
INSERT INTO crm.leads
  (id, student_id, student_email, student_name, student_city, mobile_last4,
   college_id, course_id, source, tier, status, price_credits, guidance_request_id)
VALUES
  ('ffff0001-0000-4000-8000-000000000001', (SELECT id FROM qa_ids WHERE key = 'student'),
   'student.test@aarvethu.local', 'Dev Student', 'Coimbatore', '0001',
   (SELECT id FROM qa_ids WHERE key = 'college'), '7aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'guidance_request', 'priority', 'acquired', 500, 'eeee0001-0000-4000-8000-000000000001')
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status, price_credits = EXCLUDED.price_credits,
  guidance_request_id = EXCLUDED.guidance_request_id;

INSERT INTO crm.crm_students
  (id, guide_id, student_id, student_name, student_email, request_id, stage,
   active_application_id)
VALUES
  ('99990001-0000-4000-8000-000000000001', (SELECT id FROM qa_ids WHERE key = 'guide'),
   (SELECT id FROM qa_ids WHERE key = 'student'), 'Dev Student',
   'student.test@aarvethu.local', 'eeee0001-0000-4000-8000-000000000001',
   'forms', 'aaaa0001-0000-4000-8000-000000000001')
ON CONFLICT (id) DO UPDATE SET
  stage = EXCLUDED.stage, request_id = EXCLUDED.request_id,
  active_application_id = EXCLUDED.active_application_id, last_activity_at = now();

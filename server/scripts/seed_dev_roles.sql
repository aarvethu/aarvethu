-- seed_dev_roles.sql — idempotent local-development accounts, one per role.
--
-- Run: make seed-dev-roles   (server/cmd/seeddev, refuses a production ENV)
--
-- Every row has a fixed UUID/email/phone so re-running updates in place and
-- never duplicates. Passwords are unusable ('!'); every account signs in with
-- email + OTP (OTP_DEV_CODE=123456 in development).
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

-- ═══ 0. College first: platform.users.college_id → catalog.colleges ════════
-- (fk_users_college_id, migrations/005_catalog.sql), so the college row must
-- exist before the college user that points at it.
INSERT INTO catalog.colleges
  (id, name, short_name, college_code, institution_type, ownership, state, city,
   district, locality, pin, address, website, official_email, official_phone,
   established_year, partner_status, rating, reviews_count, score, sponsored,
   description, students_count, seo_slug, completion_percent,
   -- V4.0 §13 (migration 097): a verified partner listing is the only type
   -- that is public by default; without these the seeded college would be an
   -- unpublished information listing and invisible to students in prod.
   listing_type, listing_published, published_at)
VALUES
  ('66666666-6666-4666-8666-666666666666', 'Test Institute of Technology', 'TIT',
   'DEVCOL001', 'Engineering College', 'Private', 'Tamil Nadu', 'Coimbatore',
   'Coimbatore', 'Saravanampatti', '641035',
   'Saravanampatti, Coimbatore, Tamil Nadu 641035', 'https://testcollege.edu.in',
   'registrar@testcollege.edu.in', '9000000003', 2001, 'verified', 4.20, 12, 72,
   false, 'A local development partner college used for RBAC testing.', 2400,
   'test-institute-of-technology', 100,
   'verified_partner', true, now())
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name, short_name = EXCLUDED.short_name,
  college_code = EXCLUDED.college_code, institution_type = EXCLUDED.institution_type,
  ownership = EXCLUDED.ownership, state = EXCLUDED.state, city = EXCLUDED.city,
  district = EXCLUDED.district, locality = EXCLUDED.locality, pin = EXCLUDED.pin,
  address = EXCLUDED.address, website = EXCLUDED.website,
  official_email = EXCLUDED.official_email, official_phone = EXCLUDED.official_phone,
  established_year = EXCLUDED.established_year,
  partner_status = EXCLUDED.partner_status, rating = EXCLUDED.rating,
  reviews_count = EXCLUDED.reviews_count, score = EXCLUDED.score,
  description = EXCLUDED.description, students_count = EXCLUDED.students_count,
  seo_slug = EXCLUDED.seo_slug, completion_percent = EXCLUDED.completion_percent,
  listing_type = EXCLUDED.listing_type,
  listing_published = EXCLUDED.listing_published,
  published_at = EXCLUDED.published_at,
  deleted_at = NULL;

-- ═══ 1. Users (one per role) ═══════════════════════════════════════════════
INSERT INTO platform.users
  (id, email, password_hash, role, name, mobile, student_id, college_id,
   email_verified_at, mobile_verified_at)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'student.test@aarvethu.local', '!',
   'student', 'Dev Student', '9000000001', 'ARV-STU-DEV0001', NULL, now(), now()),
  ('22222222-2222-4222-8222-222222222222', 'guide.test@aarvethu.local', '!',
   'guide', 'Dev Guide', '9000000002', NULL, NULL, now(), now()),
  ('33333333-3333-4333-8333-333333333333', 'registrar@testcollege.edu.in', '!',
   'college', 'Test College Registrar', '9000000003', NULL,
   '66666666-6666-4666-8666-666666666666', now(), now()),
  ('44444444-4444-4444-8444-444444444444', 'support.test@aarvethu.local', '!',
   'support', 'Dev Support Admin', NULL, NULL, NULL, now(), NULL),
  ('55555555-5555-4555-8555-555555555555', 'admin.test@aarvethu.local', '!',
   'admin', 'Dev Super Admin', NULL, NULL, NULL, now(), NULL)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  password_hash = EXCLUDED.password_hash,
  role = EXCLUDED.role,
  name = EXCLUDED.name,
  mobile = EXCLUDED.mobile,
  student_id = EXCLUDED.student_id,
  college_id = EXCLUDED.college_id,
  suspended = false,
  suspend_reason = NULL,
  deleted_at = NULL,
  email_verified_at = EXCLUDED.email_verified_at,
  mobile_verified_at = EXCLUDED.mobile_verified_at;

-- ═══ 2. Student profile + preferences ══════════════════════════════════════
INSERT INTO student.student_profiles (user_id, profile_completion_pct)
VALUES ('11111111-1111-4111-8111-111111111111', 85)
ON CONFLICT (user_id) DO UPDATE SET profile_completion_pct = EXCLUDED.profile_completion_pct;

INSERT INTO student.student_personal (user_id, dob, gender, address, state, district, city, pin)
VALUES ('11111111-1111-4111-8111-111111111111', '2006-06-14', 'Female',
        '12 Gandhi Road, RS Puram', 'Tamil Nadu', 'Coimbatore', 'Coimbatore', '641002')
ON CONFLICT (user_id) DO UPDATE SET
  dob = EXCLUDED.dob, gender = EXCLUDED.gender, address = EXCLUDED.address,
  state = EXCLUDED.state, district = EXCLUDED.district, city = EXCLUDED.city, pin = EXCLUDED.pin;

INSERT INTO student.student_academic
  (user_id, tenth_pct, tenth_year, twelfth_pct, twelfth_year, entrance_exam, marks)
VALUES ('11111111-1111-4111-8111-111111111111', 89.60, 2022, 86.40, 2024,
        'TNEA', 'Cutoff 182.5 / 200')
ON CONFLICT (user_id) DO UPDATE SET
  tenth_pct = EXCLUDED.tenth_pct, tenth_year = EXCLUDED.tenth_year,
  twelfth_pct = EXCLUDED.twelfth_pct, twelfth_year = EXCLUDED.twelfth_year,
  entrance_exam = EXCLUDED.entrance_exam, marks = EXCLUDED.marks;

INSERT INTO student.student_preferences
  (user_id, course, degree, interest_course, preferred_states, preferred_cities,
   budget, hostel, placement, study_mode, career_interests)
VALUES ('11111111-1111-4111-8111-111111111111', 'B.Tech', 'B.Tech', 'Computer Science',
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
VALUES ('22222222-2222-4222-8222-222222222222', 'Dev Guide',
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
VALUES ('22222222-2222-4222-8222-222222222222', '1.0', '127.0.0.1')
ON CONFLICT (guide_id, agreement_version) DO NOTHING;

-- ═══ 4. College profile panels (college row is inserted in §0) ═════════════
INSERT INTO catalog.college_admission
  (college_id, eligibility, entrance_exam, merit_criteria, application_fee,
   selection_process, required_documents, admission_fee, refund_cancellation)
VALUES
  ('66666666-6666-4666-8666-666666666666', '10+2 with Physics, Chemistry, Maths',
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
VALUES ('66666666-6666-4666-8666-666666666666', 'C-12345', 'UGC 8(2)/2005',
        'AICTE/1-1234/2001', 'A', 'Accredited', '151-200', '2024-2029')
ON CONFLICT (college_id) DO UPDATE SET
  aishe = EXCLUDED.aishe, ugc = EXCLUDED.ugc, aicte = EXCLUDED.aicte,
  naac = EXCLUDED.naac, nba = EXCLUDED.nba, nirf = EXCLUDED.nirf,
  validity = EXCLUDED.validity;

INSERT INTO catalog.college_representative (college_id, name, designation, email, mobile)
VALUES ('66666666-6666-4666-8666-666666666666', 'Test College Registrar',
        'Registrar', 'registrar@testcollege.edu.in', '9000000003')
ON CONFLICT (college_id) DO UPDATE SET
  name = EXCLUDED.name, designation = EXCLUDED.designation,
  email = EXCLUDED.email, mobile = EXCLUDED.mobile;

INSERT INTO catalog.college_bank_details (college_id, account_name, account_number, ifsc)
VALUES ('66666666-6666-4666-8666-666666666666', 'Test Institute of Technology',
        '1234567890', 'HDFC0001234')
ON CONFLICT (college_id) DO UPDATE SET
  account_name = EXCLUDED.account_name, account_number = EXCLUDED.account_number,
  ifsc = EXCLUDED.ifsc;

INSERT INTO catalog.college_placement
  (college_id, percentage, avg_package, median_package, highest_package,
   students_placed, recruiters, year, training_mock_interviews,
   training_resume_support, training_aptitude, training_soft_skills)
VALUES ('66666666-6666-4666-8666-666666666666', 86.50, 620000, 550000, 2400000,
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
  ('7aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '66666666-6666-4666-8666-666666666666',
   'CRS-DEV-CSE', 'B.Tech Computer Science', 'B.Tech', '4 years', 'Full-time',
   '10+2 PCM, TNEA cutoff 180+', 'TNEA', 'Merit', 120, 96, 'live_verified',
   true, CURRENT_DATE - 20, CURRENT_DATE + 40,
   (SELECT id FROM catalog.course_definitions WHERE degree = 'B.Tech' AND shortform = 'CSE')),
  ('7bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '66666666-6666-4666-8666-666666666666',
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
  ('11111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666')
ON CONFLICT (user_id, college_id) DO NOTHING;

-- Second save only when the dev catalog from seed/seed.sql is present (that
-- demo college is not created here, so a migrations-only database has none).
INSERT INTO student.saved_colleges (user_id, college_id)
SELECT '11111111-1111-4111-8111-111111111111', c.id
  FROM catalog.colleges c
 WHERE c.seo_slug = 'meridian-institute-of-technology'
ON CONFLICT (user_id, college_id) DO NOTHING;

INSERT INTO admissions.applications
  (id, app_number, student_id, student_email, college_id, course_id, status)
VALUES
  ('aaaa0001-0000-4000-8000-000000000001', 'ARV-APP-DEV-0001',
   '11111111-1111-4111-8111-111111111111', 'student.test@aarvethu.local',
   '66666666-6666-4666-8666-666666666666',
   '7aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'under_review'),
  ('aaaa0002-0000-4000-8000-000000000002', 'ARV-APP-DEV-0002',
   '11111111-1111-4111-8111-111111111111', 'student.test@aarvethu.local',
   '66666666-6666-4666-8666-666666666666',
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
INSERT INTO crm.wallets (user_id, balance) VALUES
  ('11111111-1111-4111-8111-111111111111', 0),
  ('22222222-2222-4222-8222-222222222222', 5000),
  ('33333333-3333-4333-8333-333333333333', 10000)
ON CONFLICT (user_id) DO UPDATE SET balance = EXCLUDED.balance, updated_at = now();

INSERT INTO crm.wallet_txns (id, user_id, kind, amount, balance_after, ref_type, note)
VALUES
  ('cccc0001-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
   'topup', 5000, 5000, 'dev_seed', 'Guide dev top-up'),
  ('cccc0002-0000-4000-8000-000000000002', '33333333-3333-4333-8333-333333333333',
   'topup', 10000, 10000, 'dev_seed', 'College dev top-up')
ON CONFLICT (id) DO NOTHING;  -- append-only ledger (042)

INSERT INTO catalog.college_invoices
  (id, invoice_number, college_id, credits, inr_per_credit, subtotal, tax_amount,
   total_amount, status, gateway, txn_id)
VALUES
  ('dddd0001-0000-4000-8000-000000000001', 'ARV-INV-DEV-000001',
   '66666666-6666-4666-8666-666666666666', 10000, 10, 100000, 0, 100000,
   'paid', 'internal_mock', 'MOCKTXN-DEV-0001')
ON CONFLICT (id) DO NOTHING;  -- append-only invoice (059)

-- ═══ 8. Guide marketplace + CRM ════════════════════════════════════════════
-- One guidance lead bound to the guide, one open lead still on the marketplace.
INSERT INTO crm.guidance_requests
  (id, student_id, student_name, student_email, guide_id, college_id, fee_credits,
   status, student_note, guide_note, student_mobile, claimed_at)
VALUES
  ('eeee0001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'Dev Student', 'student.test@aarvethu.local',
   '22222222-2222-4222-8222-222222222222', '66666666-6666-4666-8666-666666666666',
   0, 'acquired', 'Which course suits my TNEA cutoff?', 'Happy to help.', '9000000001', now()),
  ('eeee0002-0000-4000-8000-000000000002', NULL, 'Anonymous Student',
   'anonymous.dev@aarvethu.local', NULL, '66666666-6666-4666-8666-666666666666',
   0, 'requested', 'Need guidance on B.Com admissions.', '', '9000000009', NULL)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status, guide_id = EXCLUDED.guide_id,
  guide_note = EXCLUDED.guide_note, claimed_at = EXCLUDED.claimed_at;

INSERT INTO crm.leads
  (id, student_id, student_email, student_name, student_city, mobile_last4,
   college_id, course_id, source, tier, status, price_credits, guidance_request_id)
VALUES
  ('ffff0001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'student.test@aarvethu.local', 'Dev Student', 'Coimbatore', '0001',
   '66666666-6666-4666-8666-666666666666', '7aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'guidance_request', 'priority', 'acquired', 500, 'eeee0001-0000-4000-8000-000000000001'),
  ('ffff0002-0000-4000-8000-000000000002', NULL,
   'anonymous.dev@aarvethu.local', 'Anonymous Student', 'Chennai', '0009',
   '66666666-6666-4666-8666-666666666666', '7bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'landing_request', 'standard', 'open', 0, NULL)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status, price_credits = EXCLUDED.price_credits,
  guidance_request_id = EXCLUDED.guidance_request_id;

INSERT INTO crm.crm_students
  (id, guide_id, student_id, student_name, student_email, request_id, stage,
   active_application_id)
VALUES
  ('99990001-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
   '11111111-1111-4111-8111-111111111111', 'Dev Student',
   'student.test@aarvethu.local', 'eeee0001-0000-4000-8000-000000000001',
   'forms', 'aaaa0001-0000-4000-8000-000000000001')
ON CONFLICT (id) DO UPDATE SET
  stage = EXCLUDED.stage, request_id = EXCLUDED.request_id,
  active_application_id = EXCLUDED.active_application_id, last_activity_at = now();

-- Additive local demo data for the Student Guide portal. No TRUNCATE: safe to
-- run against an existing development database with `go run ./cmd/migrate --demo`.
-- Updated for the guidance-as-lead marketplace (migration 051): requests are
-- guide-agnostic and broadcast as open leads to every consultant.

INSERT INTO crm.guide_profiles(
    user_id, display_name, headline, specialties, regions, experience_years,
    verified, guidance_fee_default, lead_tier_pref
)
SELECT u.id, u.name, 'Engineering admissions and application mentor',
       ARRAY['Engineering','Applications'], ARRAY['Tamil Nadu'], 7, true, 75, 'all'
FROM platform.users u
WHERE u.email = 'guide@aarvethu.com' AND u.role = 'guide'
ON CONFLICT (user_id) DO NOTHING;

-- Opening grant: the profile insert trigger grants it on a fresh database; the
-- explicit idempotent call covers databases where the profile already existed.
SELECT crm.fn_grant_signup_credits(u.id, 500)
FROM platform.users u
WHERE u.email = 'guide@aarvethu.com' AND u.role = 'guide';

INSERT INTO crm.leads(
    student_id, student_email, student_name, student_city, mobile_last4,
    college_id, course_id, source, tier, status, price_credits
)
SELECT s.id, s.email, s.name, COALESCE(sp.city,''), right(COALESCE(s.mobile,''),4),
       c.id, co.id, 'college_card', 'standard', 'open', 25
FROM platform.users s
JOIN student.student_personal sp ON sp.user_id = s.id
CROSS JOIN LATERAL (SELECT id FROM catalog.colleges WHERE partner_status = 'verified' ORDER BY created_at LIMIT 1) c
LEFT JOIN LATERAL (SELECT id FROM catalog.courses WHERE college_id = c.id AND NOT archived ORDER BY created_at LIMIT 1) co ON true
WHERE s.email = 'student@demo.aarvethu.com' AND s.role = 'student'
ON CONFLICT (student_id, college_id, source, announced_date) WHERE guidance_request_id IS NULL DO NOTHING;

-- Guide-agnostic open request (guide_id NULL until a consultant acquires it).
INSERT INTO crm.guidance_requests(
    student_id, student_name, student_email, guide_id, college_id,
    fee_credits, status, student_note
)
SELECT s.id, s.name, s.email, NULL, c.id, 100, 'requested',
       'Help me prepare my application.'
FROM platform.users s
CROSS JOIN LATERAL (SELECT id FROM catalog.colleges WHERE partner_status = 'verified' ORDER BY created_at LIMIT 1) c
WHERE s.email = 'student@demo.aarvethu.com' AND s.role = 'student'
ON CONFLICT (student_id, guide_id, college_id) DO NOTHING;

-- Broadcast the request as an open guidance lead ($100 acquisition).
INSERT INTO crm.leads(
    student_id, student_email, student_name, student_city, mobile_last4,
    college_id, course_id, source, tier, status, price_credits, guidance_request_id
)
SELECT r.student_id, r.student_email, r.student_name, COALESCE(sp.city,''), right(COALESCE(u.mobile,''),4),
       r.college_id, co.id, 'guidance_request', 'standard', 'open', 100, r.id
FROM crm.guidance_requests r
JOIN platform.users u ON u.id = r.student_id
LEFT JOIN student.student_personal sp ON sp.user_id = r.student_id
LEFT JOIN LATERAL (SELECT id FROM catalog.courses WHERE college_id = r.college_id AND NOT archived ORDER BY created_at LIMIT 1) co ON true
WHERE r.status = 'requested' AND r.guide_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM crm.leads l WHERE l.guidance_request_id = r.id);

-- Seed the student's sandbox wallet (500 opening grant) and debit the pending
-- request into a real ownerless hold. Idempotent because request_id is unique.
DO $$
DECLARE
    v_student UUID;
    v_request UUID;
    v_amount INTEGER;
    v_balance INTEGER;
BEGIN
    SELECT id INTO v_student FROM platform.users
    WHERE email = 'student@demo.aarvethu.com' AND role = 'student';
    IF v_student IS NULL THEN RETURN; END IF;

    PERFORM crm.fn_grant_signup_credits(v_student, 500);

    SELECT r.id, r.fee_credits
    INTO v_request, v_amount
    FROM crm.guidance_requests r
    WHERE r.student_id = v_student AND r.status = 'requested' AND r.guide_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM crm.credit_holds h WHERE h.request_id = r.id)
    ORDER BY r.created_at DESC LIMIT 1;
    IF v_request IS NULL OR v_amount <= 0 THEN RETURN; END IF;

    UPDATE crm.wallets SET balance = balance - v_amount
    WHERE user_id = v_student AND balance >= v_amount
    RETURNING balance INTO v_balance;
    IF NOT FOUND THEN RAISE EXCEPTION 'demo student wallet has insufficient credits'; END IF;

    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES(v_student, 'guidance_escrow', -v_amount, v_balance,
           'guidance_request', v_request, 'Guidance credits placed in escrow');
    INSERT INTO crm.credit_holds(student_id, guide_id, request_id, amount)
    VALUES(v_student, NULL, v_request, v_amount);
END $$;

-- Additive local demo data for the Student Guide portal. No TRUNCATE: safe to
-- run against an existing development database with `go run ./cmd/migrate --demo`.

INSERT INTO crm.guide_profiles(
    user_id, display_name, headline, specialties, regions, experience_years,
    verified, guidance_fee_default, lead_tier_pref
)
SELECT u.id, u.name, 'Engineering admissions and application mentor',
       ARRAY['Engineering','Applications'], ARRAY['Tamil Nadu'], 7, true, 75, 'all'
FROM platform.users u
WHERE u.email = 'guide@aarvethu.com' AND u.role = 'guide'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO crm.wallets(user_id, balance)
SELECT id, 500 FROM platform.users WHERE email = 'guide@aarvethu.com' AND role = 'guide'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, note)
SELECT u.id, 'adjustment', 500, 500, 'demo_seed', 'Demo guide opening balance'
FROM platform.users u
WHERE u.email = 'guide@aarvethu.com' AND u.role = 'guide'
  AND NOT EXISTS (
      SELECT 1 FROM crm.wallet_txns t
      WHERE t.user_id = u.id AND t.ref_type = 'demo_seed'
  );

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
ON CONFLICT (student_id, college_id, source, announced_date) DO NOTHING;

INSERT INTO crm.guidance_requests(
    student_id, student_name, student_email, guide_id, college_id,
    fee_credits, status, student_note
)
SELECT s.id, s.name, s.email, g.id, c.id, 75, 'requested',
       'Help me prepare my application.'
FROM platform.users s
JOIN platform.users g ON g.email = 'guide@aarvethu.com' AND g.role = 'guide'
CROSS JOIN LATERAL (SELECT id FROM catalog.colleges WHERE partner_status = 'verified' ORDER BY created_at LIMIT 1) c
WHERE s.email = 'student@demo.aarvethu.com' AND s.role = 'student'
ON CONFLICT (student_id, guide_id, college_id) DO NOTHING;

-- Seed the student's sandbox wallet and debit the pending request into a real
-- hold. The DO block is idempotent because request_id is unique in holds.
DO $$
DECLARE
    v_student UUID;
    v_request UUID;
    v_guide UUID;
    v_amount INTEGER;
    v_balance INTEGER;
    v_wallet_created BOOLEAN := false;
BEGIN
    SELECT id INTO v_student FROM platform.users
    WHERE email = 'student@demo.aarvethu.com' AND role = 'student';
    IF v_student IS NULL THEN RETURN; END IF;

    INSERT INTO crm.wallets(user_id, balance) VALUES(v_student, 200)
    ON CONFLICT (user_id) DO NOTHING;
    GET DIAGNOSTICS v_balance = ROW_COUNT;
    v_wallet_created := v_balance = 1;
    IF v_wallet_created THEN
        INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, note)
        VALUES(v_student, 'adjustment', 200, 200, 'demo_seed', 'Demo student opening balance');
    END IF;

    SELECT r.id, r.guide_id, r.fee_credits
    INTO v_request, v_guide, v_amount
    FROM crm.guidance_requests r
    WHERE r.student_id = v_student AND r.status = 'requested'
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
    VALUES(v_student, v_guide, v_request, v_amount);
END $$;

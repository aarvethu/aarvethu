//go:build integration

package v4ops_test

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

func TestWave7LearningHubAndBenefitsFlows(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	suffix := harness.Unique(t)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := s.Pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("exec %q: %v", sql, err)
		}
	}
	queryID := func(sql string, args ...any) string {
		t.Helper()
		var id string
		if err := s.Pool.QueryRow(ctx, sql, args...).Scan(&id); err != nil {
			t.Fatalf("query %q: %v", sql, err)
		}
		return id
	}
	queryInt := func(sql string, args ...any) int {
		t.Helper()
		var n int
		if err := s.Pool.QueryRow(ctx, sql, args...).Scan(&n); err != nil {
			t.Fatalf("query %q: %v", sql, err)
		}
		return n
	}

	partnerEmail := fmt.Sprintf("w7-partner-%s@example.test", suffix)
	otherPartnerEmail := fmt.Sprintf("w7-partner2-%s@example.test", suffix)
	adminEmail := fmt.Sprintf("w7-admin-%s@example.test", suffix)
	studentEmail := fmt.Sprintf("w7-student-%s@example.test", suffix)
	otherStudentEmail := fmt.Sprintf("w7-student2-%s@example.test", suffix)
	adminID := queryID(`INSERT INTO platform.users (email, password_hash, role, name) VALUES ($1, 'x', 'admin', 'W7 Admin') RETURNING id::text`, adminEmail)
	studentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id) VALUES ($1, 'x', 'student', 'W7 Student', $2) RETURNING id::text`, studentEmail, "ARV-STU-W7"+suffix)
	otherStudentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id) VALUES ($1, 'x', 'student', 'W7 Student 2', $2) RETURNING id::text`, otherStudentEmail, "ARV-STU-W72"+suffix)

	exec(`UPDATE system.module_releases SET enabled = false WHERE module_key IN ('learning_hub', 'student_benefits')`)
	exp := time.Now().Add(time.Hour)
	adminTok := mintWave3Token(t, adminID, adminEmail, "admin", "", exp)
	studentTok := mintWave3Token(t, studentID, studentEmail, "student", "", exp)
	otherStudentTok := mintWave3Token(t, otherStudentID, otherStudentEmail, "student", "", exp)
	partnerTok := mintWave3Token(t, "00000000-0000-0000-0000-000000000011", partnerEmail, "learning", "", exp)
	otherPartnerTok := mintWave3Token(t, "00000000-0000-0000-0000-000000000012", otherPartnerEmail, "learning", "", exp)

	defer func() {
		cctx, cc := context.WithTimeout(context.Background(), 15*time.Second)
		defer cc()
		_, _ = s.Pool.Exec(cctx, `DELETE FROM learning.courses WHERE partner_email IN ($1, $2)`, partnerEmail, otherPartnerEmail)
		_, _ = s.Pool.Exec(cctx, `DELETE FROM learning.partners WHERE partner_email IN ($1, $2)`, partnerEmail, otherPartnerEmail)
		_, _ = s.Pool.Exec(cctx, `DELETE FROM platform.users WHERE id IN ($1::uuid, $2::uuid, $3::uuid)`, adminID, studentID, otherStudentID)
		_, _ = s.Pool.Exec(cctx, `UPDATE system.module_releases SET enabled = false WHERE module_key IN ('learning_hub', 'student_benefits')`)
	}()

	// Flags default OFF: student hub and benefits are refused cleanly.
	res := call(t, s, "GET", "/api/student/learning/courses", studentTok, nil)
	if res.Status != 403 || !contains(string(res.Body), "module not released") {
		t.Fatalf("learning_hub off must refuse browse: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/student/benefits", studentTok, nil)
	if res.Status != 403 || !contains(string(res.Body), "module not released") {
		t.Fatalf("student_benefits off must refuse: %d %s", res.Status, res.Body)
	}

	// ---- LEARN-KYC-SUBMIT ----
	res = call(t, s, "PUT", "/api/learning/profile", studentTok, []byte(`{"org_name":"Acme Learn","registration_evidence":"reg-1","authority_evidence":"auth-1"}`))
	if res.Status != 403 {
		t.Fatalf("student learning KYC want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "PUT", "/api/learning/profile", partnerTok, []byte(`{"org_name":"Acme Learn","registration_evidence":"reg-1","authority_evidence":"auth-1","issuer_evidence":"","claims_issuer":true}`))
	if res.Status != 400 || !contains(string(res.Body), "issuer") {
		t.Fatalf("claims_issuer without issuer evidence want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "PUT", "/api/learning/profile", partnerTok, []byte(`{"org_name":"Acme Learn","registration_evidence":"reg-1","authority_evidence":"auth-1","issuer_evidence":"issuer-approval-1","claims_issuer":true}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "pending_review" {
		t.Fatalf("KYC submit want 200 pending_review, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/learning/profile", otherPartnerTok, nil)
	if res.Status != 200 || !contains(string(res.Body), `"profile":null`) {
		t.Fatalf("other partner must not see profile: %d %s", res.Status, res.Body)
	}
	// Unapproved partner cannot submit courses.
	res = call(t, s, "POST", "/api/learning/courses", partnerTok, []byte(`{"programme":"Data Analytics","syllabus":"SQL, charts and reporting","batch":"Jan 2027","eligibility":"Final year students","mode":"online","fee_minor":500000,"discount_minor":100000,"certificate_available":true,"certificate_issuer":"Acme Learn","refund_terms":"Full refund before batch starts"}`))
	if res.Status != 409 || !contains(string(res.Body), "kyc") {
		t.Fatalf("unapproved partner course want 409 kyc required, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/learning/partners/"+partnerEmail+"/status", adminTok, []byte(`{"decision":"approve"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "approved" {
		t.Fatalf("admin approve partner want 200 approved, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/learning/partners/"+partnerEmail+"/status", adminTok, []byte(`{"decision":"approve"}`))
	if res.Status != 409 {
		t.Fatalf("repeat partner approval want 409, got %d %s", res.Status, res.Body)
	}

	// ---- LEARN-COURSE-SUBMIT ----
	res = call(t, s, "POST", "/api/learning/courses", partnerTok, []byte(`{"programme":"Data Analytics","syllabus":"SQL, charts and reporting","batch":"Jan 2027","eligibility":"Final year students","mode":"online","fee_minor":500000,"discount_minor":100000,"certificate_available":true,"certificate_issuer":"","refund_terms":"Full refund before batch starts"}`))
	if res.Status != 400 || !contains(string(res.Body), "issuer") {
		t.Fatalf("missing certificate issuer want 400, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.courses WHERE partner_email = $1`, partnerEmail); n != 0 {
		t.Fatalf("invalid course must not persist, found %d rows", n)
	}
	res = call(t, s, "POST", "/api/learning/courses", partnerTok, []byte(`{"programme":"Data Analytics","syllabus":"SQL, charts and reporting","batch":"Jan 2027","eligibility":"Final year students","mode":"online","fee_minor":500000,"discount_minor":100000,"certificate_available":true,"certificate_issuer":"Acme Learn","refund_terms":"Full refund before batch starts"}`))
	if res.Status != 201 || !contains(string(res.Body), "pending_moderation") {
		t.Fatalf("course submit want 201 pending_moderation, got %d %s", res.Status, res.Body)
	}
	courseID := wave3JSON(t, res.Body)["course_id"].(string)
	if n := queryInt(`SELECT count(*) FROM learning.courses WHERE id = $1::uuid AND final_fee_minor = 400000`, courseID); n != 1 {
		t.Fatalf("course fee arithmetic must persist final_fee_minor 400000")
	}
	// A second version is version 2 and also waits in moderation.
	res = call(t, s, "POST", "/api/learning/courses", partnerTok, []byte(`{"programme":"Data Analytics","syllabus":"SQL, charts, reporting and dashboards","batch":"Feb 2027","eligibility":"Final year students","mode":"hybrid","fee_minor":600000,"discount_minor":0,"certificate_available":true,"certificate_issuer":"Acme Learn","refund_terms":"Full refund before batch starts"}`))
	if res.Status != 201 || wave3JSON(t, res.Body)["version"].(float64) != 2 {
		t.Fatalf("new course version want 201 version 2, got %d %s", res.Status, res.Body)
	}
	// Unpublished course is hidden while learning_hub is ON.
	exec(`UPDATE system.module_releases SET enabled = true WHERE module_key = 'learning_hub'`)
	res = call(t, s, "GET", "/api/student/learning/courses", studentTok, nil)
	if res.Status != 200 || contains(string(res.Body), "Data Analytics") {
		t.Fatalf("unpublished course must stay hidden: %d %s", res.Status, res.Body)
	}
	// Moderation: approve version 1.
	res = call(t, s, "POST", "/api/admin/learning/courses/"+courseID+"/moderate", adminTok, []byte(`{"decision":"approve","note":"ok"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "published" {
		t.Fatalf("course approve want 200 published, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/learning/courses/"+courseID+"/moderate", adminTok, []byte(`{"decision":"approve","note":"again"}`))
	if res.Status != 409 {
		t.Fatalf("repeat course moderation want 409, got %d %s", res.Status, res.Body)
	}

	// ---- STU-LEARN-BROWSE ----
	res = call(t, s, "GET", "/api/student/learning/courses?q=analytics&mode=online", studentTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "Data Analytics") || !contains(string(res.Body), `"final_fee_minor":400000`) || !contains(string(res.Body), "Full refund before batch starts") {
		t.Fatalf("browse must show published course with actual terms: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/student/learning/courses?mode=classroom", studentTok, nil)
	if res.Status != 200 || contains(string(res.Body), "Data Analytics") {
		t.Fatalf("mode filter must exclude online course: %d %s", res.Status, res.Body)
	}

	// ---- LEARN-OFFER-SUBMIT ----
	res = call(t, s, "POST", "/api/learning/offers", partnerTok, []byte(fmt.Sprintf(`{"course_id":%q,"eligibility":"Verified members","price_minor":500000,"discount_minor":100000,"final_price_minor":450000,"claim_limit":2,"expires_at":%q}`, courseID, time.Now().Add(48*time.Hour).UTC().Format(time.RFC3339))))
	if res.Status != 400 || !contains(string(res.Body), "fee") {
		t.Fatalf("contradictory discount want 400, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.offers WHERE partner_email = $1`, partnerEmail); n != 0 {
		t.Fatalf("invalid offer must not persist, found %d rows", n)
	}
	res = call(t, s, "POST", "/api/learning/offers", partnerTok, []byte(fmt.Sprintf(`{"course_id":%q,"eligibility":"Verified members","price_minor":500000,"discount_minor":100000,"final_price_minor":400000,"claim_limit":2,"expires_at":%q}`, courseID, time.Now().Add(48*time.Hour).UTC().Format(time.RFC3339))))
	if res.Status != 201 || !contains(string(res.Body), "pending_moderation") {
		t.Fatalf("offer submit want 201 pending_moderation, got %d %s", res.Status, res.Body)
	}
	offerID := wave3JSON(t, res.Body)["offer_id"].(string)
	// Unpublished offer is not claimable nor visible in benefits.
	res = call(t, s, "POST", "/api/student/learning/offers/"+offerID+"/redeem", studentTok, nil)
	if res.Status != 404 {
		t.Fatalf("claim unpublished offer want 404 not found, got %d %s", res.Status, res.Body)
	}
	exec(`UPDATE system.module_releases SET enabled = true WHERE module_key = 'student_benefits'`)
	res = call(t, s, "GET", "/api/student/benefits", studentTok, nil)
	if res.Status != 200 || contains(string(res.Body), "Data Analytics") {
		t.Fatalf("unpublished offer must be hidden from benefits: %d %s", res.Status, res.Body)
	}
	// Approve the offer.
	res = call(t, s, "POST", "/api/admin/learning/offers/"+offerID+"/moderate", adminTok, []byte(`{"decision":"approve","note":"ok"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "published" {
		t.Fatalf("offer approve want 200 published, got %d %s", res.Status, res.Body)
	}

	// ---- STU-HUB-BENEFITS ----
	res = call(t, s, "GET", "/api/student/benefits", studentTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "Data Analytics") || !contains(string(res.Body), `"final_price_minor":400000`) || !contains(string(res.Body), "Verified members") {
		t.Fatalf("benefits must list live offer with actual terms: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/student/benefits/offers/"+offerID+"/claim", studentTok, nil)
	if res.Status != 201 || !contains(string(res.Body), "ARV-CLAIM-") {
		t.Fatalf("benefit claim want 201 token, got %d %s", res.Status, res.Body)
	}

	// ---- STU-LEARN-CLAIM ----
	res = call(t, s, "POST", "/api/student/learning/offers/"+offerID+"/redeem", studentTok, nil)
	if res.Status != 409 || !contains(string(res.Body), "offer_already_claimed") {
		t.Fatalf("reused claim want 409 offer_already_claimed, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.offer_claims WHERE offer_id = $1::uuid`, offerID); n != 1 {
		t.Fatalf("reused claim must not create a second token, got %d", n)
	}
	// Other student gets the second claim token (limit 2 reached).
	res = call(t, s, "POST", "/api/student/learning/offers/"+offerID+"/redeem", otherStudentTok, nil)
	if res.Status != 201 || !contains(string(res.Body), "ARV-CLAIM-") {
		t.Fatalf("second student claim want 201, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/student/benefits", otherStudentTok, nil)
	if res.Status != 200 || contains(string(res.Body), "Data Analytics") {
		t.Fatalf("exhausted offer must be hidden: %d %s", res.Status, res.Body)
	}
	// Expired offer refuses redemption.
	expiredOfferID := queryID(`INSERT INTO learning.offers (partner_email, course_id, eligibility, price_minor, discount_minor, final_price_minor, claim_limit, expires_at, status) VALUES ($1, $2::uuid, 'Verified members', 1000, 0, 1000, 5, now() - interval '1 hour', 'published') RETURNING id::text`, partnerEmail, courseID)
	res = call(t, s, "POST", "/api/student/learning/offers/"+expiredOfferID+"/redeem", otherStudentTok, nil)
	if res.Status != 409 || !contains(string(res.Body), "offer_expired") {
		t.Fatalf("expired offer claim want 409 offer_expired, got %d %s", res.Status, res.Body)
	}

	// ---- LEARN-ENROL-VERIFY ----
	res = call(t, s, "POST", "/api/student/learning/courses/"+courseID+"/enrol", studentTok, []byte(`{"kind":"paid","offer_id":"`+offerID+`"}`))
	if res.Status != 201 || !contains(string(res.Body), "pending") {
		t.Fatalf("enrol request want 201 pending, got %d %s", res.Status, res.Body)
	}
	enrolID := wave3JSON(t, res.Body)["enrolment_id"].(string)
	res = call(t, s, "POST", "/api/student/learning/courses/"+courseID+"/enrol", studentTok, []byte(`{"kind":"paid"}`))
	if res.Status != 409 {
		t.Fatalf("duplicate enrolment want 409, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/verify", otherPartnerTok, []byte(`{"kind":"paid","payment_ref":"PAY-123456"}`))
	if res.Status != 404 {
		t.Fatalf("other partner verify want 404, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/verify", partnerTok, []byte(`{"kind":"paid","payment_ref":"MOCK_TXN-001"}`))
	if res.Status != 400 || !contains(string(res.Body), "payment") {
		t.Fatalf("mock payment evidence want 400, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.enrolments WHERE id = $1::uuid AND status = 'pending'`, enrolID); n != 1 {
		t.Fatalf("refused payment must leave enrolment pending")
	}
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/verify", partnerTok, []byte(`{"kind":"paid","payment_ref":"PAY-123456"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "active" || !contains(string(res.Body), "Access granted") {
		t.Fatalf("verify enrolment want 200 active with access info, got %d %s", res.Status, res.Body)
	}
	var invoiceAt1 string
	if err := s.Pool.QueryRow(ctx, `SELECT invoice_event_at::text FROM learning.enrolments WHERE id = $1::uuid`, enrolID).Scan(&invoiceAt1); err != nil || invoiceAt1 == "" {
		t.Fatalf("verified enrolment must emit one invoice event: %v", err)
	}
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/verify", partnerTok, []byte(`{"kind":"paid","payment_ref":"PAY-999999"}`))
	if res.Status != 409 || !contains(string(res.Body), "already_verified") {
		t.Fatalf("repeat verify want 409 already_verified, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.enrolments WHERE id = $1::uuid AND invoice_event_at = $2::timestamptz`, enrolID, invoiceAt1); n != 1 {
		t.Fatalf("repeat verify must not emit a second invoice event")
	}
	res = call(t, s, "GET", "/api/student/learning/requests", studentTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "Access granted") || !contains(string(res.Body), "ARV-CLAIM-") {
		t.Fatalf("student requests must show access info and claim token: %d %s", res.Status, res.Body)
	}

	// ---- LEARN-CERT-ISSUE + public /verify ----
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/certificate", partnerTok, []byte(`{"completion_note":""}`))
	if res.Status != 400 {
		t.Fatalf("certificate without completion want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/certificate", partnerTok, []byte(`{"completion_note":"Completed all modules and capstone"}`))
	if res.Status != 201 || !contains(string(res.Body), "ARV-CERT-") {
		t.Fatalf("issue certificate want 201 ref, got %d %s", res.Status, res.Body)
	}
	certRef := wave3JSON(t, res.Body)["verification_ref"].(string)
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/certificate", partnerTok, []byte(`{"completion_note":"Completed all modules and capstone"}`))
	if res.Status != 409 {
		t.Fatalf("repeat certificate want 409, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/verify/certificate/"+certRef, "", nil)
	if res.Status != 200 || !contains(string(res.Body), `"valid":true`) || !contains(string(res.Body), "Acme Learn") || !contains(string(res.Body), "Data Analytics") {
		t.Fatalf("public certificate verify want 200 valid, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/verify/certificate/ARV-CERT-0000000000000000", "", nil)
	if res.Status != 404 {
		t.Fatalf("unknown certificate want 404, got %d %s", res.Status, res.Body)
	}
	// An enrolment that is not active cannot be issued a certificate.
	res = call(t, s, "POST", "/api/student/learning/courses/"+courseID+"/enrol", otherStudentTok, []byte(`{"kind":"free"}`))
	if res.Status != 201 {
		t.Fatalf("free enrol request want 201, got %d %s", res.Status, res.Body)
	}
	otherEnrolID := wave3JSON(t, res.Body)["enrolment_id"].(string)
	res = call(t, s, "POST", "/api/learning/enrolments/"+otherEnrolID+"/certificate", partnerTok, []byte(`{"completion_note":"Premature completion claim"}`))
	if res.Status != 409 || !contains(string(res.Body), "not_active") {
		t.Fatalf("certificate for pending enrolment want 409 not_active, got %d %s", res.Status, res.Body)
	}

	// ---- STU-LEARN-ENQUIRY ----
	res = call(t, s, "POST", "/api/student/learning/courses/"+courseID+"/enquiry", studentTok, []byte(`{"message":"Is the batch evening only?","consent":false}`))
	if res.Status != 400 || !contains(string(res.Body), "consent") {
		t.Fatalf("enquiry without consent want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/student/learning/courses/"+courseID+"/enquiry", studentTok, []byte(`{"message":"Is the batch evening only?","consent":true}`))
	if res.Status != 201 || !contains(string(res.Body), "ARV-ENQ-") {
		t.Fatalf("enquiry want 201 reference, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/learning/enquiries", partnerTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "Is the batch evening only?") {
		t.Fatalf("partner must see consented enquiry: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/learning/enquiries", otherPartnerTok, nil)
	if res.Status != 200 || contains(string(res.Body), "Is the batch evening only?") {
		t.Fatalf("other partner must not see enquiry: %d %s", res.Status, res.Body)
	}

	// ---- LEARN-REFUND-RECORD ----
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/refunds", partnerTok, []byte(`{"amount_minor":200000,"provider_refund_ref":"RF-001","reason":"Batch postponed","verified_refund":false}`))
	if res.Status != 409 || !contains(string(res.Body), "verified_refund") {
		t.Fatalf("unverified refund want 409, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.refunds WHERE enrolment_id = $1::uuid`, enrolID); n != 0 {
		t.Fatalf("unverified refund must not create a ledger adjustment, found %d", n)
	}
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/refunds", partnerTok, []byte(`{"amount_minor":200000,"provider_refund_ref":"RF-001","reason":"Batch postponed","verified_refund":true}`))
	if res.Status != 201 || wave3JSON(t, res.Body)["success_fee_adjustment_minor"].(float64) != 20000 {
		t.Fatalf("verified refund want 201 adjustment 20000, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.enrolments WHERE id = $1::uuid AND status = 'refunded'`, enrolID); n != 1 {
		t.Fatalf("refund must update enrolment status once")
	}
	res = call(t, s, "POST", "/api/learning/enrolments/"+enrolID+"/refunds", partnerTok, []byte(`{"amount_minor":200000,"provider_refund_ref":"RF-002","reason":"Duplicate","verified_refund":true}`))
	if res.Status != 409 || !contains(string(res.Body), "refund_already_recorded") {
		t.Fatalf("repeat refund want 409, got %d %s", res.Status, res.Body)
	}
	if n := queryInt(`SELECT count(*) FROM learning.refunds WHERE enrolment_id = $1::uuid`, enrolID); n != 1 {
		t.Fatalf("repeat refund must not adjust twice, found %d", n)
	}
}

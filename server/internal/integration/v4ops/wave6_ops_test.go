//go:build integration

package v4ops_test

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

func TestWave6CareerHubFlows(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	suffix := harness.Unique(t)
	queryID := func(sql string, args ...any) string {
		t.Helper()
		var id string
		if err := s.Pool.QueryRow(ctx, sql, args...).Scan(&id); err != nil {
			t.Fatalf("query %q: %v", sql, err)
		}
		return id
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := s.Pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("exec %q: %v", sql, err)
		}
	}

	careerEmail := fmt.Sprintf("w6-career-%s@example.test", suffix)
	otherCareerEmail := fmt.Sprintf("w6-career2-%s@example.test", suffix)
	adminEmail := fmt.Sprintf("w6-admin-%s@example.test", suffix)
	studentEmail := fmt.Sprintf("w6-student-%s@example.test", suffix)
	otherStudentEmail := fmt.Sprintf("w6-student2-%s@example.test", suffix)
	adminID := queryID(`INSERT INTO platform.users (email, password_hash, role, name) VALUES ($1, 'x', 'admin', 'W6 Admin') RETURNING id::text`, adminEmail)
	studentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id) VALUES ($1, 'x', 'student', 'W6 Student', $2) RETURNING id::text`, studentEmail, "ARV-STU-W6"+suffix)
	otherStudentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id) VALUES ($1, 'x', 'student', 'W6 Student 2', $2) RETURNING id::text`, otherStudentEmail, "ARV-STU-W62"+suffix)

	// career_hub flag defaults to OFF: student browse is refused cleanly.
	exec(`UPDATE system.module_releases SET enabled = false WHERE module_key = 'career_hub'`)
	exp := time.Now().Add(time.Hour)
	adminTok := mintWave3Token(t, adminID, adminEmail, "admin", "", exp)
	studentTok := mintWave3Token(t, studentID, studentEmail, "student", "", exp)
	otherStudentTok := mintWave3Token(t, otherStudentID, otherStudentEmail, "student", "", exp)
	// Role "career" is a partner claim carrying the partner email.
	careerTok := mintWave3Token(t, "00000000-0000-0000-0000-000000000001", careerEmail, "career", "", exp)
	otherCareerTok := mintWave3Token(t, "00000000-0000-0000-0000-000000000002", otherCareerEmail, "career", "", exp)

	defer func() {
		cctx, cc := context.WithTimeout(context.Background(), 15*time.Second)
		defer cc()
		_, _ = s.Pool.Exec(cctx, `DELETE FROM career.opportunities WHERE employer_email IN ($1, $2)`, careerEmail, otherCareerEmail)
		_, _ = s.Pool.Exec(cctx, `DELETE FROM career.employer_profiles WHERE partner_email IN ($1, $2)`, careerEmail, otherCareerEmail)
		_, _ = s.Pool.Exec(cctx, `DELETE FROM platform.users WHERE id IN ($1::uuid, $2::uuid, $3::uuid)`, adminID, studentID, otherStudentID)
		_, _ = s.Pool.Exec(cctx, `UPDATE system.module_releases SET enabled = false WHERE module_key = 'career_hub'`)
	}()

	res := call(t, s, "GET", "/api/student/career/opportunities", studentTok, nil)
	if res.Status != 403 || !contains(string(res.Body), "module not released") {
		t.Fatalf("career_hub off must refuse student browse: %d %s", res.Status, res.Body)
	}

	// ---- CAREER-KYC-SUBMIT ----
	res = call(t, s, "PUT", "/api/career/profile", studentTok, []byte(`{"company_name":"Acme","enterprise_evidence":"doc-1","authority_evidence":"doc-2"}`))
	if res.Status != 403 {
		t.Fatalf("student career KYC want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "PUT", "/api/career/profile", careerTok, []byte(`{"company_name":"Acme Hiring","enterprise_evidence":"doc-1","authority_evidence":"doc-2","mandate_evidence":""}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "pending_review" {
		t.Fatalf("KYC submit want 200 pending_review, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/career/profile", careerTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "pending_review") {
		t.Fatalf("career sees pending profile: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/career/profile", otherCareerTok, nil)
	if res.Status != 200 || contains(string(res.Body), "Acme Hiring") {
		t.Fatalf("other career must not see profile: %d %s", res.Status, res.Body)
	}
	// Missing evidence refused.
	res = call(t, s, "PUT", "/api/career/profile", careerTok, []byte(`{"company_name":"Acme Hiring","enterprise_evidence":"","authority_evidence":"doc-2"}`))
	if res.Status != 400 {
		t.Fatalf("KYC missing evidence want 400, got %d %s", res.Status, res.Body)
	}
	// Admin approves KYC.
	res = call(t, s, "POST", "/api/admin/career/employers/"+careerEmail+"/status", adminTok, []byte(`{"decision":"approve"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "approved" {
		t.Fatalf("admin approve employer want 200 approved, got %d %s", res.Status, res.Body)
	}

	// ---- CAREER-OPP-SUBMIT ----
	future := time.Now().AddDate(0, 1, 0).Format("2006-01-02")
	badFee := fmt.Sprintf(`{"title":"Data Intern","kind":"internship","eligibility":"Final year","compensation_status":"stipend","vacancies":2,"application_deadline":%q,"selection_terms":"Interview","requires_recruitment_fee":true,"mode":"hybrid","location":"Bengaluru"}`, future)
	res = call(t, s, "POST", "/api/career/opportunities", careerTok, []byte(badFee))
	if res.Status != 400 {
		t.Fatalf("recruitment fee must be refused: %d %s", res.Status, res.Body)
	}
	badComp := fmt.Sprintf(`{"title":"Data Intern","kind":"internship","eligibility":"Final year","compensation_status":"","vacancies":2,"application_deadline":%q,"selection_terms":"Interview","mode":"hybrid","location":"Bengaluru"}`, future)
	res = call(t, s, "POST", "/api/career/opportunities", careerTok, []byte(badComp))
	if res.Status != 400 {
		t.Fatalf("missing compensation status must be refused: %d %s", res.Status, res.Body)
	}
	good := fmt.Sprintf(`{"title":"Data Intern","kind":"internship","eligibility":"Final year","compensation_status":"stipend","compensation_detail":"25k","vacancies":2,"application_deadline":%q,"selection_terms":"Interview","mode":"hybrid","location":"Bengaluru","skills":["sql","python"]}`, future)
	res = call(t, s, "POST", "/api/career/opportunities", careerTok, []byte(good))
	if res.Status != 201 || wave3JSON(t, res.Body)["status"] != "pending_moderation" {
		t.Fatalf("opportunity submit want 201 pending_moderation, got %d %s", res.Status, res.Body)
	}
	oppID, _ := wave3JSON(t, res.Body)["id"].(string)
	res = call(t, s, "POST", "/api/career/opportunities", otherCareerTok, []byte(good))
	if res.Status != 409 {
		t.Fatalf("career without KYC want 409, got %d %s", res.Status, res.Body)
	}
	// Unpublished opportunities are not browsable; admin publishes.
	exec(`UPDATE system.module_releases SET enabled = true WHERE module_key = 'career_hub'`)
	res = call(t, s, "GET", "/api/student/career/opportunities", studentTok, nil)
	if res.Status != 200 || contains(string(res.Body), oppID) {
		t.Fatalf("pending opportunity must not be browsable: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/career/opportunities/"+oppID+"/moderate", adminTok, []byte(`{"decision":"approve","note":"verified"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "published" {
		t.Fatalf("admin publish want 200 published, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/career/opportunities/"+oppID+"/moderate", adminTok, []byte(`{"decision":"approve"}`))
	if res.Status != 409 {
		t.Fatalf("re-moderate want 409, got %d %s", res.Status, res.Body)
	}

	// ---- STU-CAREER-BROWSE ----
	res = call(t, s, "GET", "/api/student/career/opportunities?skill=sql&mode=hybrid&kind=internship", studentTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "Data Intern") {
		t.Fatalf("student browse want the published opportunity: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/student/career/opportunities?skill=cobol", studentTok, nil)
	if res.Status != 200 || contains(string(res.Body), "Data Intern") {
		t.Fatalf("skill filter must exclude non-matching: %d %s", res.Status, res.Body)
	}

	// ---- STU-CAREER-APPLY ----
	applyPath := "/api/student/career/opportunities/" + oppID + "/apply"
	res = call(t, s, "POST", applyPath, studentTok, []byte(`{"resume_summary":"Final year CS student with SQL and Python projects","consent":true}`))
	if res.Status != 201 {
		t.Fatalf("apply want 201, got %d %s", res.Status, res.Body)
	}
	appID, _ := wave3JSON(t, res.Body)["application_id"].(string)
	res = call(t, s, "POST", applyPath, studentTok, []byte(`{"resume_summary":"Final year CS student with SQL and Python projects","consent":true}`))
	if res.Status != 409 {
		t.Fatalf("duplicate apply want 409, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/student/career/opportunities/"+oppID+"/apply", otherStudentTok, []byte(`{"resume_summary":"Final year CS student with SQL and Python projects","consent":false}`))
	if res.Status != 400 {
		t.Fatalf("apply without consent/with consent false want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", applyPath, otherStudentTok, []byte(`{"resume_summary":"Second student resume summary for testing","consent":true}`))
	if res.Status != 201 {
		t.Fatalf("second student apply want 201, got %d %s", res.Status, res.Body)
	}
	app2ID, _ := wave3JSON(t, res.Body)["application_id"].(string)
	// Other career does not see these applicants.
	res = call(t, s, "GET", "/api/career/applications", otherCareerTok, nil)
	if res.Status != 200 || contains(string(res.Body), appID) {
		t.Fatalf("other career must not see applicants: %d %s", res.Status, res.Body)
	}

	// ---- CAREER-APP-SHORTLIST ----
	res = call(t, s, "POST", "/api/career/applications/"+appID+"/shortlist", otherCareerTok, []byte(`{"decision":"shortlist"}`))
	if res.Status != 403 {
		t.Fatalf("other career shortlist want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/career/applications/"+appID+"/shortlist", careerTok, []byte(`{"decision":"maybe"}`))
	if res.Status != 400 {
		t.Fatalf("invalid shortlist decision want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/career/applications/"+appID+"/shortlist", careerTok, []byte(`{"decision":"shortlist","note":"Strong projects"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["stage"] != "shortlisted" {
		t.Fatalf("shortlist want 200 shortlisted, got %d %s", res.Status, res.Body)
	}

	// ---- CAREER-INTERVIEW-SCHEDULE ----
	slot := time.Now().Add(48 * time.Hour).UTC().Format(time.RFC3339)
	res = call(t, s, "POST", "/api/career/applications/"+appID+"/interviews", careerTok, []byte(`{"mode":"video","venue_or_link":"https://meet.example/abc"}`))
	if res.Status != 400 {
		t.Fatalf("interview without time want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/career/applications/"+appID+"/interviews", careerTok, []byte(fmt.Sprintf(`{"scheduled_at":%q,"mode":"video","venue_or_link":"https://meet.example/abc"}`, slot)))
	if res.Status != 201 {
		t.Fatalf("schedule interview want 201, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/student/career/requests", studentTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "https://meet.example/abc") {
		t.Fatalf("student must see interview details: %d %s", res.Status, res.Body)
	}

	// ---- CAREER-OFFER-SEND ----
	start := time.Now().AddDate(0, 2, 0).Format("2006-01-02")
	expires := time.Now().Add(72 * time.Hour).UTC().Format(time.RFC3339)
	offerBody := fmt.Sprintf(`{"role_title":"Data Intern","compensation":"25k stipend","start_date":%q,"expires_at":%q}`, start, expires)
	res = call(t, s, "POST", "/api/career/applications/"+appID+"/offers", careerTok, []byte(offerBody))
	if res.Status != 201 {
		t.Fatalf("send offer want 201, got %d %s", res.Status, res.Body)
	}
	offerID, _ := wave3JSON(t, res.Body)["id"].(string)
	res = call(t, s, "POST", "/api/career/applications/"+appID+"/offers", careerTok, []byte(offerBody))
	if res.Status != 409 {
		t.Fatalf("duplicate offer want 409, got %d %s", res.Status, res.Body)
	}

	// ---- STU-CAREER-OFFER ----
	res = call(t, s, "POST", "/api/student/career/offers/"+offerID+"/respond", otherStudentTok, []byte(`{"decision":"accept"}`))
	if res.Status != 403 && res.Status != 404 && res.Status != 409 {
		t.Fatalf("other student must not answer offer: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/student/career/offers/"+offerID+"/respond", studentTok, []byte(`{"decision":"maybe"}`))
	if res.Status != 400 {
		t.Fatalf("invalid offer response want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/student/career/offers/"+offerID+"/respond", studentTok, []byte(`{"decision":"accept"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "accepted" || wave3JSON(t, res.Body)["stage"] != "hired" {
		t.Fatalf("accept offer want 200 accepted hired, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/student/career/offers/"+offerID+"/respond", studentTok, []byte(`{"decision":"decline"}`))
	if res.Status != 409 {
		t.Fatalf("second offer response want 409, got %d %s", res.Status, res.Body)
	}
	// Expired offer: create a second application/offer already expired via owner SQL.
	var app2Offer string
	res = call(t, s, "POST", "/api/career/applications/"+app2ID+"/shortlist", careerTok, []byte(`{"decision":"shortlist"}`))
	if res.Status != 200 {
		t.Fatalf("shortlist second want 200: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/career/applications/"+app2ID+"/offers", careerTok, []byte(offerBody))
	if res.Status != 201 {
		t.Fatalf("offer second want 201: %d %s", res.Status, res.Body)
	}
	app2Offer, _ = wave3JSON(t, res.Body)["id"].(string)
	exec(`UPDATE career.offers SET expires_at = now() - interval '1 hour' WHERE id = $1::uuid`, app2Offer)
	res = call(t, s, "POST", "/api/student/career/offers/"+app2Offer+"/respond", otherStudentTok, []byte(`{"decision":"accept"}`))
	if res.Status != 409 || !contains(string(res.Body), "offer_expired") {
		t.Fatalf("expired offer accept want 409 offer_expired, got %d %s", res.Status, res.Body)
	}

	// ---- CAREER-JOIN-VERIFY ----
	res = call(t, s, "POST", "/api/career/offers/"+offerID+"/joining", careerTok, []byte(`{"evidence":""}`))
	if res.Status != 400 {
		t.Fatalf("joining without evidence want 400, got %d %s", res.Status, res.Body)
	}
	// App2's offer is not accepted yet: joining verification refused.
	res = call(t, s, "POST", "/api/career/offers/"+app2Offer+"/joining", careerTok, []byte(`{"evidence":"Joining report HR-2026-001"}`))
	if res.Status != 409 {
		t.Fatalf("joining on unaccepted offer want 409, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/career/offers/"+offerID+"/joining", otherCareerTok, []byte(`{"evidence":"Joining report HR-2026-002"}`))
	if res.Status != 403 && res.Status != 409 && res.Status != 404 {
		t.Fatalf("other career joining want refusal, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/career/offers/"+offerID+"/joining", careerTok, []byte(`{"evidence":"Joining report HR-2026-001"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["verified"] != true {
		t.Fatalf("verify joining want 200 verified, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/career/offers/"+offerID+"/joining", careerTok, []byte(`{"evidence":"Joining report HR-2026-001"}`))
	if res.Status != 409 {
		t.Fatalf("repeat joining verification want 409, got %d %s", res.Status, res.Body)
	}
	// Accept app2 offer then verify joining updates stage once.
	res = call(t, s, "POST", "/api/student/career/offers/"+app2Offer+"/respond", otherStudentTok, []byte(`{"decision":"decline"}`))
	if res.Status != 409 {
		t.Fatalf("expired offer decline still refused: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/student/career/requests", studentTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "joined_verified") || !contains(string(res.Body), "Data Intern") {
		t.Fatalf("student requests after joining: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/career/opportunities", careerTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "Data Intern") {
		t.Fatalf("career opportunities list: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/admin/career/opportunities", adminTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "Data Intern") {
		t.Fatalf("admin opportunity queue: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/admin/career/employers", adminTok, nil)
	if res.Status != 200 || !contains(string(res.Body), careerEmail) {
		t.Fatalf("admin employer list: %d %s", res.Status, res.Body)
	}
}

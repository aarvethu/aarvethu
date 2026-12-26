//go:build integration

package v4ops_test

import (
	"context"
	"encoding/json"
	"fmt"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

// TestWave4OpsFlows drives migration-147 endpoints through the real router and
// RLS-enforced app role on a real Postgres:
//   - COLL-GRV-VIEW: only the routed college sees a consenting student's
//     grievance; the other college is refused; unrouted ones are hidden.
//   - COLL-GRV-REPLY: a reply with private evidence is refused, a normal reply
//     is recorded, updates SLA and returns to the student.
//   - ADM-NILA-KB-PUBLISH: publish is blocked without safety review or with a
//     stale/non-official source or exposed partner data; successful publish
//     makes the version the published KB answer and supersedes the prior one.
func TestWave4OpsFlows(t *testing.T) {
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
	newCollege := func(tag string) string {
		return queryID(`INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug)
			VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3) RETURNING id::text`,
			"W4 College "+tag+" "+suffix, "W4-"+tag+"-"+suffix, "w4-"+tag+"-"+suffix)
	}
	collegeA := newCollege("A")
	collegeB := newCollege("B")
	adminEmail := fmt.Sprintf("w4-admin-%s@example.test", suffix)
	adminID := queryID(`INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'admin', 'W4 Admin') RETURNING id::text`, adminEmail)
	collegeAEmail := fmt.Sprintf("w4-college-a-%s@example.test", suffix)
	collegeAUser := queryID(`INSERT INTO platform.users (email, password_hash, role, name, college_id)
		VALUES ($1, 'x', 'college', 'W4 College A', $2::uuid) RETURNING id::text`, collegeAEmail, collegeA)
	collegeBEmail := fmt.Sprintf("w4-college-b-%s@example.test", suffix)
	collegeBUser := queryID(`INSERT INTO platform.users (email, password_hash, role, name, college_id)
		VALUES ($1, 'x', 'college', 'W4 College B', $2::uuid) RETURNING id::text`, collegeBEmail, collegeB)
	studentEmail := fmt.Sprintf("w4-student-%s@example.test", suffix)
	studentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id)
		VALUES ($1, 'x', 'student', 'W4 Student', $2) RETURNING id::text`, studentEmail, "ARV-STU-W4"+suffix)
	otherStudentEmail := fmt.Sprintf("w4-student2-%s@example.test", suffix)
	otherStudentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id)
		VALUES ($1, 'x', 'student', 'W4 Student 2', $2) RETURNING id::text`, otherStudentEmail, "ARV-STU-W42"+suffix)

	exp := time.Now().Add(time.Hour)
	adminTok := mintWave3Token(t, adminID, adminEmail, "admin", "", exp)
	collegeATok := mintWave3Token(t, collegeAUser, collegeAEmail, "college", collegeA, exp)
	collegeBTok := mintWave3Token(t, collegeBUser, collegeBEmail, "college", collegeB, exp)
	studentTok := mintWave3Token(t, studentID, studentEmail, "student", "", exp)
	otherStudentTok := mintWave3Token(t, otherStudentID, otherStudentEmail, "student", "", exp)

	// ---- College grievance routing + reply ----
	evidenceKey := "private-evidence/" + suffix + "/medical.pdf"
	grievanceID := queryID(`INSERT INTO engagement.academic_grievances
		(student_user_id, college_id, subject, body, attachment_object_key, private_evidence_key, private_evidence_label)
		VALUES ($1::uuid, $2::uuid, 'Fee refund not received', 'I paid the admission fee and requested a refund two weeks ago.', $3, $3, 'Medical certificate')
		RETURNING id::text`, studentID, collegeA, evidenceKey)
	unroutedID := queryID(`INSERT INTO engagement.academic_grievances (student_user_id, college_id, subject, body)
		VALUES ($1::uuid, $2::uuid, 'Unrouted complaint', 'This grievance has not consented to be shared with the college.')
		RETURNING id::text`, studentID, collegeA)

	// Other student cannot route someone else's grievance.
	res := call(t, s, "POST", "/api/student/grievances/"+grievanceID+"/route-college", otherStudentTok, nil)
	if res.Status != 403 {
		t.Fatalf("other student route want 403, got %d %s", res.Status, res.Body)
	}
	// Before consent the college cannot see it.
	res = call(t, s, "GET", "/api/college/grievances/"+grievanceID, collegeATok, nil)
	if res.Status != 403 {
		t.Fatalf("college view before consent want 403, got %d %s", res.Status, res.Body)
	}
	// Student consents to route; repeat conflicts.
	res = call(t, s, "POST", "/api/student/grievances/"+grievanceID+"/route-college", studentTok, nil)
	if res.Status != 200 {
		t.Fatalf("route-college want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/student/grievances/"+grievanceID+"/route-college", studentTok, nil)
	if res.Status != 409 {
		t.Fatalf("repeat route want 409, got %d %s", res.Status, res.Body)
	}
	var routed, slaSet bool
	if err := s.Pool.QueryRow(ctx, `SELECT routed_to_college, sla_due_at IS NOT NULL FROM engagement.academic_grievances WHERE id = $1::uuid`, grievanceID).Scan(&routed, &slaSet); err != nil || !routed || !slaSet {
		t.Fatalf("routed=%v slaSet=%v err=%v, want true/true", routed, slaSet, err)
	}

	// COLL-GRV-VIEW: college A lists & views it; college B is refused.
	res = call(t, s, "GET", "/api/college/grievances/", collegeATok, nil)
	if res.Status != 200 {
		t.Fatalf("college A list want 200, got %d %s", res.Status, res.Body)
	}
	var list struct {
		Grievances []map[string]any `json:"grievances"`
	}
	if err := json.Unmarshal(res.Body, &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	found := false
	for _, g := range list.Grievances {
		if g["id"] == grievanceID {
			found = true
		}
		if g["id"] == unroutedID {
			t.Fatalf("unrouted grievance leaked to college list: %v", g)
		}
	}
	if !found {
		t.Fatalf("routed grievance missing from college A list: %s", res.Body)
	}
	res = call(t, s, "GET", "/api/college/grievances/"+grievanceID, collegeBTok, nil)
	if res.Status != 403 {
		t.Fatalf("college B detail want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/college/grievances/"+grievanceID, collegeATok, nil)
	if res.Status != 200 {
		t.Fatalf("college A detail want 200, got %d %s", res.Status, res.Body)
	}
	// Detail never exposes the private evidence key.
	if body := string(res.Body); contains(body, evidenceKey) {
		t.Fatalf("private evidence key leaked in detail: %s", body)
	}

	// COLL-GRV-REPLY: disclosing private evidence is refused and not stored.
	res = call(t, s, "POST", "/api/college/grievances/"+grievanceID+"/reply", collegeATok,
		[]byte(`{"body":"See the attached file at `+evidenceKey+` for details."}`))
	if res.Status != 422 {
		t.Fatalf("disclosure reply want 422, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/college/grievances/"+grievanceID+"/reply", collegeBTok,
		[]byte(`{"body":"We will look into this complaint shortly."}`))
	if res.Status != 403 {
		t.Fatalf("other college reply want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/college/grievances/"+grievanceID+"/reply", collegeATok,
		[]byte(`{"body":"Your refund has been verified and will be credited in three working days.","visibility":"student_visible"}`))
	if res.Status != 201 {
		t.Fatalf("college reply want 201, got %d %s", res.Status, res.Body)
	}
	var replyCount int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM engagement.college_grievance_replies WHERE grievance_id = $1::uuid`, grievanceID).Scan(&replyCount); err != nil || replyCount != 1 {
		t.Fatalf("reply count = %d err=%v, want 1", replyCount, err)
	}
	var status, slaUpdated string
	if err := s.Pool.QueryRow(ctx, `SELECT status, COALESCE(to_char(sla_updated_at, 'YYYY-MM-DD HH24:MI'), '') FROM engagement.academic_grievances WHERE id = $1::uuid`, grievanceID).Scan(&status, &slaUpdated); err != nil || status != "under_review" || slaUpdated == "" {
		t.Fatalf("grievance after reply status=%q slaUpdated=%q err=%v", status, slaUpdated, err)
	}
	var notifCount int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM engagement.notifications WHERE user_email::text = $1 AND text = 'Your college replied to your grievance.'`, studentEmail).Scan(&notifCount); err != nil || notifCount != 1 {
		t.Fatalf("student notification count=%d err=%v, want 1", notifCount, err)
	}

	// ---- ADM-NILA-KB-PUBLISH ----
	createVersion := func(body string) (int64, string, string) {
		t.Helper()
		res := call(t, s, "POST", "/api/admin/nila/kb/versions/", adminTok, []byte(body))
		if res.Status != 201 {
			t.Fatalf("create version want 201, got %d %s", res.Status, res.Body)
		}
		var out struct {
			ID     int64  `json:"id"`
			Status string `json:"status"`
		}
		if err := json.Unmarshal(res.Body, &out); err != nil {
			t.Fatalf("decode version: %v", err)
		}
		return out.ID, out.Status, string(res.Body)
	}
	q := "What is the last date for KCET counselling " + suffix + "?"
	// Draft without approval: publish stays blocked for safety review.
	v1, _, _ := createVersion(`{"question":"` + q + `","answer":"The counselling window closes on 30 July as notified by KEA.","language":"en","tab":"admissions","official_source_required":true,"official_source_url":"https://cetonline.karnataka.gov.in/kea/","source_checked_at":"2026-01-05"}`)
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v1), adminTok, nil)
	if res.Status != 409 || !contains(string(res.Body), "safety_review_required") {
		t.Fatalf("publish before review want 409 safety_review_required, got %d %s", res.Status, res.Body)
	}
	// Approve but stale source date -> blocked source_stale.
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/approve", v1), adminTok,
		[]byte(`{"safety_reviewed":true,"safety_note":"Checked tone and no unsafe advice."}`))
	if res.Status != 200 {
		t.Fatalf("approve want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v1), adminTok, nil)
	if res.Status != 409 || !contains(string(res.Body), "source_stale") {
		t.Fatalf("stale source publish want 409 source_stale, got %d %s", res.Status, res.Body)
	}
	// Fresh official source, but partner data exposed -> blocked.
	v2, _, _ := createVersion(`{"question":"` + q + `","answer":"Contact the admissions partner at partner.demo@example.com or 9876543210 for the closing date.","language":"en","tab":"admissions","official_source_required":true,"official_source_url":"https://cetonline.karnataka.gov.in/kea/","source_checked_at":"` + time.Now().Format("2006-01-02") + `"}`)
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/approve", v2), adminTok,
		[]byte(`{"safety_reviewed":true,"safety_note":"Reviewed, but contact details should not be public."}`))
	if res.Status != 200 {
		t.Fatalf("approve v2 want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v2), adminTok, nil)
	if res.Status != 409 || !contains(string(res.Body), "partner_data_exposed") {
		t.Fatalf("partner data publish want 409 partner_data_exposed, got %d %s", res.Status, res.Body)
	}
	// Non-official source host is refused.
	v3, _, _ := createVersion(`{"question":"` + q + `","answer":"The counselling window closes on 30 July as notified by KEA.","language":"en","tab":"admissions","official_source_required":true,"official_source_url":"https://random-blog.example.com/kcet","source_checked_at":"` + time.Now().Format("2006-01-02") + `"}`)
	call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/approve", v3), adminTok,
		[]byte(`{"safety_reviewed":true,"safety_note":"Checked answer and tab."}`))
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v3), adminTok, nil)
	if res.Status != 409 || !contains(string(res.Body), "source_not_official") {
		t.Fatalf("non-official source publish want 409 source_not_official, got %d %s", res.Status, res.Body)
	}
	// Clean version publishes and becomes the student-facing KB answer.
	v4, _, _ := createVersion(`{"question":"` + q + `","answer":"The counselling window closes on 30 July as notified by KEA.","language":"en","tab":"admissions","official_source_required":true,"official_source_url":"https://cetonline.karnataka.gov.in/kea/","source_checked_at":"` + time.Now().Format("2006-01-02") + `"}`)
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/approve", v4), adminTok,
		[]byte(`{"safety_reviewed":true,"safety_note":"Verified date against the KEA notification."}`))
	if res.Status != 200 {
		t.Fatalf("approve v4 want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v4), adminTok, nil)
	if res.Status != 200 {
		t.Fatalf("publish v4 want 200, got %d %s", res.Status, res.Body)
	}
	var publishedVer int64
	var kbAnswer string
	if err := s.Pool.QueryRow(ctx, `
		SELECT k.published_version_id, k.answer
		  FROM engagement.nila_kb k
		  JOIN engagement.nila_kb_versions v ON v.id = k.published_version_id
		 WHERE v.status = 'published' AND lower(k.question) = lower($1)`, q).Scan(&publishedVer, &kbAnswer); err != nil || publishedVer != v4 || !contains(kbAnswer, "30 July") {
		t.Fatalf("published version=%d answer=%q err=%v, want v4=%d", publishedVer, kbAnswer, err, v4)
	}
	// Support cannot approve or publish (admin-only boundary).
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v4), studentTok, nil)
	if res.Status != 403 {
		t.Fatalf("student publish want 403, got %d %s", res.Status, res.Body)
	}
	// A new version republishes and supersedes the old one.
	v5, _, _ := createVersion(`{"question":"` + q + `","answer":"The counselling window now closes on 5 August as per the updated KEA schedule.","language":"en","tab":"admissions","official_source_required":true,"official_source_url":"https://cetonline.karnataka.gov.in/kea/","source_checked_at":"` + time.Now().Format("2006-01-02") + `"}`)
	call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/approve", v5), adminTok,
		[]byte(`{"safety_reviewed":true,"safety_note":"Verified updated schedule on KEA site."}`))
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v5), adminTok, nil)
	if res.Status != 200 {
		t.Fatalf("publish v5 want 200, got %d %s", res.Status, res.Body)
	}
	var oldStatus string
	var newAnswer string
	if err := s.Pool.QueryRow(ctx, `SELECT status FROM engagement.nila_kb_versions WHERE id = $1`, v4).Scan(&oldStatus); err != nil || oldStatus != "superseded" {
		t.Fatalf("old version status=%q err=%v, want superseded", oldStatus, err)
	}
	if err := s.Pool.QueryRow(ctx, `SELECT answer FROM engagement.nila_kb WHERE published_version_id = $1`, v5).Scan(&newAnswer); err != nil || !contains(newAnswer, "5 August") {
		t.Fatalf("new published answer=%q err=%v", newAnswer, err)
	}
	// Re-publishing a superseded version is refused.
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/nila/kb/versions/%d/publish", v4), adminTok, nil)
	if res.Status != 409 {
		t.Fatalf("republish superseded want 409, got %d %s", res.Status, res.Body)
	}
	_ = exec
	_ = unroutedID
}

func contains(s, sub string) bool {
	if len(sub) == 0 {
		return true
	}
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return true
		}
	}
	return false
}

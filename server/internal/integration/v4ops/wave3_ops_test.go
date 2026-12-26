//go:build integration

package v4ops_test

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
	"github.com/golang-jwt/jwt/v5"
)

type wave3Claims struct {
	UserID    string `json:"user_id"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	CollegeID string `json:"college_id,omitempty"`
	jwt.RegisteredClaims
}

func mintWave3Token(t *testing.T, userID, email, role, collegeID string, exp time.Time) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, wave3Claims{
		UserID: userID, Email: email, Role: role, CollegeID: collegeID,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(time.Now().Add(-time.Minute)),
			ExpiresAt: jwt.NewNumericDate(exp),
		},
	})
	signed, err := tok.SignedString([]byte(harness.JWTSecret))
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	return signed
}

func wave3JSON(t *testing.T, body []byte) map[string]any {
	t.Helper()
	var out map[string]any
	if err := json.Unmarshal(body, &out); err != nil {
		t.Fatalf("decode %q: %v", string(body), err)
	}
	return out
}

// TestWave3OpsFlows drives the migration-146 endpoints through the real
// router and RLS-enforced app role on a real Postgres:
//   - SUP-PARTNER-KYC-REVIEW / ADM-PARTNER-KYC-DECIDE: recommend then decide,
//     support cannot decide, admin cannot skip the recommendation;
//   - ADM-PARTNER-PUBLISH: approval requires an approved KYC case and leaves
//     exactly one public version;
//   - COLL-LEAD-ACQUIRE: own-institution acquire records one charge and reveals
//     contact, other institution is refused, repeats conflict;
//   - GUIDE-LEAD-REPLY / GUIDE-CRM-CONVERT: reply updates stage/SLA/notification,
//     revoked consent refuses, unverified conversion is refused, repeat conflicts.
func TestWave3OpsFlows(t *testing.T) {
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
	newUser := func(role, tag string) (string, string) {
		email := fmt.Sprintf("w3-%s-%s-%s@example.test", role, suffix, tag)
		if role == "student" {
			id := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id)
				VALUES ($1, 'x', 'student', $2, $3) RETURNING id::text`, email, "W3 Student "+tag, "ARV-STU-"+suffix+"-"+tag)
			return id, email
		}
		id := queryID(`INSERT INTO platform.users (email, password_hash, role, name)
			VALUES ($1, 'x', $2::user_role, $3) RETURNING id::text`, email, role, "W3 "+role+" "+tag)
		return id, email
	}
	newCollege := func(tag string) string {
		return queryID(`INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug)
			VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3) RETURNING id::text`,
			"W3 College "+tag+" "+suffix, "W3-"+tag+"-"+suffix, "w3-"+tag+"-"+suffix)
	}

	adminID, adminEmail := newUser("admin", "1")
	supportID, supportEmail := newUser("support", "1")
	collegeAEmail := fmt.Sprintf("w3-college-a-%s@example.test", suffix)
	collegeBEmail := fmt.Sprintf("w3-college-b-%s@example.test", suffix)
	collegeAID := newCollege("A")
	collegeBID := newCollege("B")
	collegeAUser := queryID(`INSERT INTO platform.users (email, password_hash, role, name, college_id)
		VALUES ($1, 'x', 'college', 'W3 College A', $2::uuid) RETURNING id::text`, collegeAEmail, collegeAID)
	collegeBUser := queryID(`INSERT INTO platform.users (email, password_hash, role, name, college_id)
		VALUES ($1, 'x', 'college', 'W3 College B', $2::uuid) RETURNING id::text`, collegeBEmail, collegeBID)
	guideID, guideEmail := newUser("guide", "1")
	studentID, studentEmail := newUser("student", "1")
	exp := time.Now().Add(time.Hour)
	adminTok := mintWave3Token(t, adminID, adminEmail, "admin", "", exp)
	supportTok := mintWave3Token(t, supportID, supportEmail, "support", "", exp)
	collegeATok := mintWave3Token(t, collegeAUser, collegeAEmail, "college", collegeAID, exp)
	collegeBTok := mintWave3Token(t, collegeBUser, collegeBEmail, "college", collegeBID, exp)
	guideTok := mintWave3Token(t, guideID, guideEmail, "guide", "", exp)
	studentTok := mintWave3Token(t, studentID, studentEmail, "student", "", exp)

	// Partner applications back both KYC and publication flows.
	appID := queryID(`INSERT INTO system.partner_applications
		(kind, applicant_email, contact_name, payload, declaration_version, declaration_text, declaration_accepted, declaration_accepted_at)
		VALUES ('college', $1::public.citext, 'W3 College A', '{}'::jsonb, 'v1', 'I declare the information is true.', true, now())
		RETURNING id::text`, collegeAEmail)
	exec(`INSERT INTO system.partner_applications
		(kind, applicant_email, contact_name, payload, declaration_version, declaration_text, declaration_accepted, declaration_accepted_at)
		VALUES ('guide', $1::public.citext, 'W3 Guide', '{}'::jsonb, 'v1', 'I declare the information is true.', true, now())`, guideEmail)

	// ---- Partner KYC: support recommends, admin decides ----
	caseID := queryID(`INSERT INTO system.partner_kyc_cases (partner_kind, partner_email, application_id)
		VALUES ('college', $1::public.citext, $2::uuid) RETURNING id::text`, collegeAEmail, appID)
	res := call(t, s, "POST", "/api/support/partner-kyc/"+caseID+"/recommend", supportTok,
		[]byte(`{"recommendation":"approve","note":"registration matches"}`))
	if res.Status != 200 {
		t.Fatalf("support recommend want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/partner-kyc/"+caseID+"/decide", supportTok,
		[]byte(`{"decision":"approved","note":"self approve"}`))
	if res.Status != 403 {
		t.Fatalf("support decide want 403, got %d %s", res.Status, res.Body)
	}
	// Admin cannot skip support recommendation on a fresh case.
	secondApp := queryID(`INSERT INTO system.partner_applications
		(kind, applicant_email, contact_name, payload, declaration_version, declaration_text, declaration_accepted, declaration_accepted_at)
		VALUES ('guide', $1::public.citext, 'W3 Guide 2', '{}'::jsonb, 'v1', 'I declare.', true, now())
		RETURNING id::text`, "w3-guide2-"+suffix+"@example.test")
	secondCase := queryID(`INSERT INTO system.partner_kyc_cases (partner_kind, partner_email, application_id)
		VALUES ('guide', $1::public.citext, $2::uuid) RETURNING id::text`, "w3-guide2-"+suffix+"@example.test", secondApp)
	res = call(t, s, "POST", "/api/admin/partner-kyc/"+secondCase+"/decide", adminTok,
		[]byte(`{"decision":"approved","note":"skip"}`))
	if res.Status != 409 {
		t.Fatalf("admin decide before recommendation want 409, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/partner-kyc/"+caseID+"/decide", adminTok,
		[]byte(`{"decision":"approved","note":"verified"}`))
	if res.Status != 200 {
		t.Fatalf("admin decide want 200, got %d %s", res.Status, res.Body)
	}
	var status string
	if err := s.Pool.QueryRow(ctx, `SELECT status FROM system.partner_kyc_cases WHERE id = $1::uuid`, caseID).Scan(&status); err != nil || status != "approved" {
		t.Fatalf("case status = %q err=%v, want approved", status, err)
	}

	// ---- Partner publication: unverified partner refused, approved goes public once ----
	unverifiedEmail := "w3-guide-unverified-" + suffix + "@example.test"
	queryID(`INSERT INTO system.partner_applications
		(kind, applicant_email, contact_name, payload, declaration_version, declaration_text, declaration_accepted, declaration_accepted_at)
		VALUES ('guide', $1::public.citext, 'W3 Unverified', '{}'::jsonb, 'v1', 'I declare.', true, now())
		RETURNING id::text`, unverifiedEmail)
	res = call(t, s, "POST", "/api/partner-publications", "",
		[]byte(fmt.Sprintf(`{"kind":"guide","email":%q,"content_version":"v1","content":{"headline":"Unverified"}}`, unverifiedEmail)))
	if res.Status != 201 {
		t.Fatalf("submit publication want 201, got %d %s", res.Status, res.Body)
	}
	unverifiedPub := wave3JSON(t, res.Body)["publication_id"].(string)
	res = call(t, s, "POST", "/api/admin/partner-publications/"+unverifiedPub+"/decide", adminTok,
		[]byte(`{"decision":"approved","note":"ok"}`))
	if res.Status != 409 {
		t.Fatalf("approve publication for unverified partner want 409, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/partner-publications", "",
		[]byte(fmt.Sprintf(`{"kind":"college","email":%q,"content_version":"v1","content":{"headline":"A v1"}}`, collegeAEmail)))
	if res.Status != 201 {
		t.Fatalf("submit publication v1 want 201, got %d %s", res.Status, res.Body)
	}
	pubV1 := wave3JSON(t, res.Body)["publication_id"].(string)
	res = call(t, s, "POST", "/api/admin/partner-publications/"+pubV1+"/decide", adminTok,
		[]byte(`{"decision":"approved","note":"claims checked"}`))
	if res.Status != 200 {
		t.Fatalf("approve publication v1 want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/partner-publications", "",
		[]byte(fmt.Sprintf(`{"kind":"college","email":%q,"content_version":"v2","content":{"headline":"A v2"}}`, collegeAEmail)))
	if res.Status != 201 {
		t.Fatalf("submit publication v2 want 201, got %d %s", res.Status, res.Body)
	}
	pubV2 := wave3JSON(t, res.Body)["publication_id"].(string)
	res = call(t, s, "POST", "/api/admin/partner-publications/"+pubV2+"/decide", adminTok,
		[]byte(`{"decision":"approved","note":"supersede"}`))
	if res.Status != 200 {
		t.Fatalf("approve publication v2 want 200, got %d %s", res.Status, res.Body)
	}
	var publicCount int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM system.partner_publications
		WHERE partner_kind = 'college' AND partner_email = $1::public.citext AND is_public`, collegeAEmail).Scan(&publicCount); err != nil || publicCount != 1 {
		t.Fatalf("public versions = %d err=%v, want exactly 1", publicCount, err)
	}

	// ---- College consented lead acquisition ----
	res = call(t, s, "POST", "/api/student/college-lead-requests", studentTok,
		[]byte(fmt.Sprintf(`{"college_id":%q,"message":"Please share hostel details"}`, collegeAID)))
	if res.Status != 201 {
		t.Fatalf("student lead request want 201, got %d %s", res.Status, res.Body)
	}
	reqID := wave3JSON(t, res.Body)["request_id"].(string)
	res = call(t, s, "POST", "/api/college/lead-requests/"+reqID+"/acquire", collegeBTok, nil)
	if res.Status != 403 {
		t.Fatalf("other college acquire want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/college/lead-requests", collegeATok, nil)
	if res.Status != 200 {
		t.Fatalf("list lead requests want 200, got %d %s", res.Status, res.Body)
	}
	if !containsHidden(res.Body, reqID) {
		t.Fatalf("own college list missing request %s: %s", reqID, res.Body)
	}
	res = call(t, s, "POST", "/api/college/lead-requests/"+reqID+"/acquire", collegeATok, nil)
	if res.Status != 200 {
		t.Fatalf("college A acquire want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/college/lead-requests/"+reqID+"/acquire", collegeATok, nil)
	if res.Status != 409 {
		t.Fatalf("repeat acquire want 409, got %d %s", res.Status, res.Body)
	}
	var acqCount int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM catalog.college_lead_acquisitions WHERE request_id = $1::uuid`, reqID).Scan(&acqCount); err != nil || acqCount != 1 {
		t.Fatalf("acquisitions = %d err=%v, want 1", acqCount, err)
	}
	res = call(t, s, "GET", "/api/college/lead-requests", collegeATok, nil)
	if !containsVisibleEmail(res.Body, studentEmail) {
		t.Fatalf("acquired request should disclose student email: %s", res.Body)
	}

	// ---- Guide lead reply + conversion ----
	leadID := queryID(`INSERT INTO crm.leads (student_id, student_email, student_name, college_id, source, price_credits)
		VALUES ($1::uuid, $2, 'W3 Student', $3::uuid, 'college_card', 0) RETURNING id::text`, studentID, studentEmail, collegeAID)
	queryID(`INSERT INTO crm.lead_acquisitions (lead_id, guide_id, price_credits)
		VALUES ($1::uuid, $2::uuid, 0) RETURNING id::text`, leadID, guideID)
	exec(`INSERT INTO crm.access_grants (student_id, guide_id, granted, granted_at, expires_at)
		VALUES ($1::uuid, $2::uuid, true, now(), now() + interval '30 days')`, studentID, guideID)
	res = call(t, s, "POST", "/api/guide/lead-ops/"+leadID+"/reply", guideTok,
		[]byte(`{"message":"I can call you at 6pm today."}`))
	if res.Status != 200 {
		t.Fatalf("guide reply want 200, got %d %s", res.Status, res.Body)
	}
	var stage string
	if err := s.Pool.QueryRow(ctx, `SELECT stage FROM crm.leads WHERE id = $1::uuid`, leadID).Scan(&stage); err != nil || stage != "contacted" {
		t.Fatalf("lead stage = %q err=%v, want contacted", stage, err)
	}
	var slaEvents, notifs int
	_ = s.Pool.QueryRow(ctx, `SELECT count(*) FROM crm.lead_sla_events WHERE lead_id = $1::uuid AND event_code = 'guide_reply_recorded'`, leadID).Scan(&slaEvents)
	_ = s.Pool.QueryRow(ctx, `SELECT count(*) FROM engagement.notifications WHERE user_email = $1::public.citext AND event_code = 'guide_lead_reply'`, studentEmail).Scan(&notifs)
	if slaEvents != 1 || notifs != 1 {
		t.Fatalf("sla events=%d notifications=%d, want 1/1", slaEvents, notifs)
	}
	// Guide list returns the acquired lead while consent is active.
	res = call(t, s, "GET", "/api/guide/lead-ops", guideTok, nil)
	if res.Status != 200 || !containsHidden(res.Body, leadID) {
		t.Fatalf("guide leads list want 200 containing lead: %d %s", res.Status, res.Body)
	}
	// Revoke consent: the next reply must be refused.
	exec(`UPDATE crm.access_grants SET granted = false, revoked_at = now()
		WHERE student_id = $1::uuid AND guide_id = $2::uuid`, studentID, guideID)
	res = call(t, s, "POST", "/api/guide/lead-ops/"+leadID+"/reply", guideTok,
		[]byte(`{"message":"Following up"}`))
	if res.Status != 403 {
		t.Fatalf("reply after consent revoked want 403, got %d %s", res.Status, res.Body)
	}
	// Unverified admission claim is refused.
	res = call(t, s, "POST", "/api/guide/lead-ops/"+leadID+"/conversion", guideTok,
		[]byte(`{"outcome":"admission_confirmed","reference":"bogus-ref-123","notes":"manual"}`))
	if res.Status != 400 {
		t.Fatalf("unverified conversion want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/guide/lead-ops/"+leadID+"/conversion", guideTok,
		[]byte(`{"outcome":"not_converted","reference":"","notes":"student chose elsewhere"}`))
	if res.Status != 200 {
		t.Fatalf("not_converted want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/guide/lead-ops/"+leadID+"/conversion", guideTok,
		[]byte(`{"outcome":"not_converted","reference":"","notes":"again"}`))
	if res.Status != 409 {
		t.Fatalf("repeat conversion want 409, got %d %s", res.Status, res.Body)
	}
}

func containsHidden(body []byte, needle string) bool {
	return strings.Contains(string(body), needle)
}

func containsVisibleEmail(body []byte, email string) bool {
	return strings.Contains(string(body), email)
}

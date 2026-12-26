//go:build integration

package v4ops_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sync"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"github.com/aarvethu/server/internal/integration/harness"
)

type claims struct {
	UserID string `json:"user_id"`
	Email  string `json:"email"`
	Role   string `json:"role"`
	jwt.RegisteredClaims
}

func mintToken(t *testing.T, userID, email, role string, exp time.Time) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims{
		UserID: userID, Email: email, Role: role,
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

func callE(s *harness.Server, method, path, token string, body []byte) (*harness.Response, error) {
	var reader io.Reader
	if body != nil {
		reader = bytes.NewReader(body)
	}
	req, err := http.NewRequest(method, s.URL+path, reader)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := s.Client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%s %s: %w", method, path, err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read body: %w", err)
	}
	return &harness.Response{Status: resp.StatusCode, Header: resp.Header.Clone(), Body: raw}, nil
}

func call(t *testing.T, s *harness.Server, method, path, token string, body []byte) *harness.Response {
	t.Helper()
	r, err := callE(s, method, path, token, body)
	if err != nil {
		t.Fatalf("%v", err)
	}
	return r
}

// TestVerifyKYCStudentAndGuide exercises POST /api/support/queues/kyc/{id}/verify
// through the real router and RLS-enforced app role:
//   - clean student verify flips student.student_kyc_documents.is_verified;
//   - guide verify keeps crm.guide_kyc_documents behaviour (notes, timestamps);
//   - concurrent double-submit never 500s or duplicates rows;
//   - byte-identical retry is idempotent; reject after verify clears verified_at;
//   - invalid kind / missing id / expired token / wrong role / cross-kind id are
//     refused and leave the row untouched.
func TestVerifyKYCStudentAndGuide(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	nUsers := 0
	insertUser := func(role, studentID string) (id, email string) {
		nUsers++
		email = fmt.Sprintf("kyc-%s-%s-%d@example.test", role, suffix, nUsers)
		var sid *string
		if studentID != "" {
			sid = &studentID
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, student_id)
			VALUES ($1, 'x', $2::user_role, $3, $4)
			RETURNING id::text`, email, role, "KYC "+role, sid).Scan(&id)
		if err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id, email
	}
	supportID, supportEmail := insertUser("support", "")
	adminID, adminEmail := insertUser("admin", "")
	studentID, _ := insertUser("student", "ARV-STU-"+suffix)
	guideID, guideEmail := insertUser("guide", "")
	studentUserID, _ := insertUser("student", "ARV-STU-G-"+suffix)

	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM student.student_kyc_documents WHERE user_id IN ($1,$2)`, studentID, studentUserID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM crm.guide_kyc_documents WHERE guide_id = $1`, guideID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id IN ($1,$2,$3,$4,$5)`,
			supportID, adminID, studentID, guideID, studentUserID)
	}()

	insertStudentDoc := func(userID string, current bool) string {
		var id string
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO student.student_kyc_documents
			  (user_id, document_type, object_key, file_name, content_type, file_size, is_current, is_verified)
			VALUES ($1, 'aadhaar', 'kyc/test.pdf', 'test.pdf', 'application/pdf', 1024, $2, false)
			RETURNING id::text`, userID, current).Scan(&id)
		if err != nil {
			t.Fatalf("insert student kyc: %v", err)
		}
		return id
	}
	insertGuideDoc := func() string {
		var id string
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO crm.guide_kyc_documents
			  (guide_id, document_type, object_key, file_name, content_type, file_size, is_current, is_verified)
			VALUES ($1, 'degree_certificate', 'kyc/guide.pdf', 'guide.pdf', 'application/pdf', 1024, true, false)
			RETURNING id::text`, guideID).Scan(&id)
		if err != nil {
			t.Fatalf("insert guide kyc: %v", err)
		}
		return id
	}

	supportTok := mintToken(t, supportID, supportEmail, "support", time.Now().Add(time.Hour))
	adminTok := mintToken(t, adminID, adminEmail, "admin", time.Now().Add(time.Hour))
	studentTok := mintToken(t, studentUserID, "student@example.test", "student", time.Now().Add(time.Hour))
	guideTok := mintToken(t, guideID, guideEmail, "guide", time.Now().Add(time.Hour))
	expiredTok := mintToken(t, supportID, supportEmail, "support", time.Now().Add(-time.Hour))
	verifyPath := func(id string) string {
		return "/api/support/queues/kyc/" + url.PathEscape(id) + "/verify"
	}
	body := func(kind string, verified bool, notes string) []byte {
		b, _ := json.Marshal(map[string]any{"kind": kind, "verified": verified, "notes": notes})
		return b
	}

	// (a) Clean happy path: queue lists the student row, support verifies it.
	studentDoc := insertStudentDoc(studentID, true)
	queueResp := call(t, s, http.MethodGet, "/api/support/queues/kyc", supportTok, nil)
	if queueResp.Status != http.StatusOK {
		t.Fatalf("queue status = %d body=%s", queueResp.Status, queueResp.Body)
	}
	if !bytes.Contains(queueResp.Body, []byte(`"kind":"student"`)) || !bytes.Contains(queueResp.Body, []byte(studentDoc)) {
		t.Fatalf("queue missing student doc %s: %s", studentDoc, queueResp.Body)
	}

	firstBody := body("student", true, "")
	resp := call(t, s, http.MethodPost, verifyPath(studentDoc), supportTok, firstBody)
	if resp.Status != http.StatusOK {
		t.Fatalf("student verify status = %d body=%s", resp.Status, resp.Body)
	}
	var verified, verifiedAtSet, verifiedByReviewer bool
	var rowCount int
	if err := s.Pool.QueryRow(ctx, `
		SELECT is_verified, verified_at IS NOT NULL, verified_by = $2::uuid,
		       (SELECT count(*) FROM student.student_kyc_documents WHERE user_id = $3)
		  FROM student.student_kyc_documents WHERE id = $1`, studentDoc, supportID, studentID).
		Scan(&verified, &verifiedAtSet, &verifiedByReviewer, &rowCount); err != nil {
		t.Fatalf("read student kyc: %v", err)
	}
	if !verified || !verifiedAtSet || !verifiedByReviewer || rowCount != 1 {
		t.Fatalf("student doc state verified=%v verified_at=%v verified_by=%v rows=%d",
			verified, verifiedAtSet, verifiedByReviewer, rowCount)
	}

	// Distinguish the two tables: a guide-kind verify of the student id is 404
	// and leaves the student row untouched.
	guideOnStudent := call(t, s, http.MethodPost, verifyPath(studentDoc), supportTok, body("guide", false, "wrong table"))
	if guideOnStudent.Status != http.StatusNotFound {
		t.Fatalf("guide verify on student id status = %d body=%s", guideOnStudent.Status, guideOnStudent.Body)
	}
	if n := s.Count(t, `SELECT count(*) FROM crm.guide_kyc_documents WHERE id = $1::uuid`, studentDoc); n != 0 {
		t.Fatalf("student id created guide row: %d", n)
	}

	// (b) Concurrent double-submit: same id, two support reviewers at once.
	// A second current doc per user is impossible (uq_student_kyc_current), so
	// the concurrent-submit fixture is a superseded (is_current = false) row.
	studentDoc2 := insertStudentDoc(studentID, false)
	var wg sync.WaitGroup
	statuses := make([]int, 2)
	errs := make([]error, 2)
	for i, tok := range []string{supportTok, adminTok} {
		wg.Add(1)
		go func(i int, tok string) {
			defer wg.Done()
			r, err := callE(s, http.MethodPost, verifyPath(studentDoc2), tok, body("student", true, ""))
			errs[i] = err
			if err == nil {
				statuses[i] = r.Status
			}
		}(i, tok)
	}
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			t.Fatalf("concurrent verify: %v", err)
		}
	}
	if statuses[0] != http.StatusOK || statuses[1] != http.StatusOK {
		t.Fatalf("concurrent verify statuses = %v", statuses)
	}
	if n := s.Count(t, `SELECT count(*) FROM student.student_kyc_documents WHERE user_id = $1`, studentID); n != 2 {
		t.Fatalf("student docs after double submit = %d, want 2", n)
	}

	// (c) Retry after failed attempt, byte-identical retry, then reject.
	badKind := call(t, s, http.MethodPost, verifyPath(studentDoc2), supportTok, body("invalid", true, ""))
	if badKind.Status != http.StatusBadRequest {
		t.Fatalf("invalid kind status = %d body=%s", badKind.Status, badKind.Body)
	}
	sameRetry := call(t, s, http.MethodPost, verifyPath(studentDoc2), supportTok, body("student", true, ""))
	if sameRetry.Status != http.StatusOK {
		t.Fatalf("re-submit status = %d body=%s", sameRetry.Status, sameRetry.Body)
	}
	if n := s.Count(t, `SELECT count(*) FROM student.student_kyc_documents WHERE id = $1::uuid AND is_verified`, studentDoc2); n != 1 {
		t.Fatalf("re-submit changed state: %d", n)
	}
	rejectResp := call(t, s, http.MethodPost, verifyPath(studentDoc2), supportTok, body("student", false, ""))
	if rejectResp.Status != http.StatusOK {
		t.Fatalf("reject status = %d body=%s", rejectResp.Status, rejectResp.Body)
	}
	if n := s.Count(t, `SELECT count(*) FROM student.student_kyc_documents WHERE id = $1::uuid AND NOT is_verified AND verified_at IS NULL AND verified_by = $2::uuid`, studentDoc2, supportID); n != 1 {
		t.Fatalf("reject state wrong: %d", n)
	}

	// Guide verify keeps crm.guide_kyc_documents semantics (notes stored).
	guideDoc := insertGuideDoc()
	guideResp := call(t, s, http.MethodPost, verifyPath(guideDoc), supportTok, body("guide", true, "looks good"))
	if guideResp.Status != http.StatusOK {
		t.Fatalf("guide verify status = %d body=%s", guideResp.Status, guideResp.Body)
	}
	var gVerified, gAtSet, gByReviewer bool
	var notes string
	if err := s.Pool.QueryRow(ctx, `
		SELECT is_verified, verified_at IS NOT NULL, verified_by = $2::uuid, review_notes
		  FROM crm.guide_kyc_documents WHERE id = $1`, guideDoc, supportID).
		Scan(&gVerified, &gAtSet, &gByReviewer, &notes); err != nil {
		t.Fatalf("read guide kyc: %v", err)
	}
	if !gVerified || !gAtSet || !gByReviewer || notes != "looks good" {
		t.Fatalf("guide doc state verified=%v at=%v by=%v notes=%q", gVerified, gAtSet, gByReviewer, notes)
	}
	studentVerifyRetry := call(t, s, http.MethodPost, verifyPath(studentDoc), supportTok, body("student", false, ""))
	if studentVerifyRetry.Status != http.StatusOK {
		t.Fatalf("student verify retry status = %d body=%s", studentVerifyRetry.Status, studentVerifyRetry.Body)
	}

	// (d) Stale / unauthorized / malformed requests are refused.
	cases := []struct {
		name   string
		path   string
		token  string
		body   []byte
		status int
	}{
		{"expired token", verifyPath(guideDoc), expiredTok, body("guide", false, ""), http.StatusUnauthorized},
		{"student role", verifyPath(guideDoc), studentTok, body("guide", false, ""), http.StatusForbidden},
		{"guide role", verifyPath(guideDoc), guideTok, body("guide", false, ""), http.StatusForbidden},
		// Unauthenticated cookie-less POSTs hit CSRF first (no bearer token, no CSRF header).
		{"no token", verifyPath(guideDoc), "", body("guide", false, ""), http.StatusForbidden},
		{"missing kind", verifyPath(guideDoc), supportTok, []byte(`{"verified":true}`), http.StatusBadRequest},
		{"invalid uuid", verifyPath("not-a-uuid"), supportTok, body("guide", false, ""), http.StatusBadRequest},
		{"unknown id", verifyPath("00000000-0000-0000-0000-000000000000"), supportTok, body("student", true, ""), http.StatusNotFound},
		{"cross-kind student on guide id", verifyPath(guideDoc), supportTok, body("student", false, ""), http.StatusNotFound},
	}
	for _, tc := range cases {
		r := call(t, s, http.MethodPost, tc.path, tc.token, tc.body)
		if r.Status != tc.status {
			t.Errorf("%s: status = %d, want %d body=%s", tc.name, r.Status, tc.status, r.Body)
		}
	}
	// Refused requests never mutate the guide row.
	if n := s.Count(t, `SELECT count(*) FROM crm.guide_kyc_documents WHERE id = $1::uuid AND is_verified AND review_notes = 'looks good'`, guideDoc); n != 1 {
		t.Fatalf("refused requests mutated guide row: %d", n)
	}
}

// TestAdminGuideVerificationsListScansCorrectionNote pins the 21-column scan of
// GET /api/admin/guide-verifications: the correction_note column must map to
// GuideVerificationRow.CorrectionNote instead of returning a 500 scan error.
func TestAdminGuideVerificationsListScansCorrectionNote(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	var adminID, guideID string
	adminEmail := fmt.Sprintf("kyc-admin-%s@example.test", suffix)
	guideEmail := fmt.Sprintf("kyc-guide-list-%s@example.test", suffix)
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'admin', 'KYC Admin') RETURNING id::text`, adminEmail).Scan(&adminID); err != nil {
		t.Fatalf("insert admin: %v", err)
	}
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'guide', 'KYC Guide') RETURNING id::text`, guideEmail).Scan(&guideID); err != nil {
		t.Fatalf("insert guide: %v", err)
	}
	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM crm.guide_profiles WHERE user_id = $1`, guideID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id IN ($1,$2)`, adminID, guideID)
	}()
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.guide_profiles (user_id, display_name, verification_status, correction_note)
		VALUES ($1, 'KYC Guide', 'correction_requested', 'upload clearer degree')`, guideID); err != nil {
		t.Fatalf("insert guide profile: %v", err)
	}
	adminTok := mintToken(t, adminID, adminEmail, "admin", time.Now().Add(time.Hour))
	resp := call(t, s, http.MethodGet, "/api/admin/guide-verifications", adminTok, nil)
	if resp.Status != http.StatusOK {
		t.Fatalf("guide-verifications status = %d body=%s", resp.Status, resp.Body)
	}
	if !bytes.Contains(resp.Body, []byte(`"correction_note":"upload clearer degree"`)) {
		t.Fatalf("guide-verifications missing correction note: %s", resp.Body)
	}
}

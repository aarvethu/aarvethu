// handler_test.go — Phase 0 characterization tests for the guide-recorded
// external-admission endpoints (v4ops).
//
// They pin the behaviour that exists today (migration 107 table, guide submit +
// list, support review) so every Phase 1/3 change is measured against a
// recorded baseline: the role gates, the request-shape validation and the
// "no transaction" guard. No database is touched — every path asserted here
// returns before the repository runs, so a stub transaction is enough to satisfy
// the RLS middleware seam (pmw.GetTx).
package v4ops

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// stubTx satisfies pmw.GetTx (which type-asserts pgx.Tx) without a database.
// The role-gate and validation tests stop before the repository, so the embedded
// nil interface is never dereferenced there; a test that follows a request past
// validation sets row and uses QueryRow.
type stubTx struct {
	pgx.Tx
	row      pgx.Row
	exec     []string
	execArgs [][]any
	queries  []string
}

func (s *stubTx) QueryRow(_ context.Context, sql string, _ ...any) pgx.Row {
	s.queries = append(s.queries, sql)
	return s.row
}

// Exec records the statement so a characterization test can assert the audit
// write without a database.
func (s *stubTx) Exec(_ context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	s.exec = append(s.exec, sql)
	s.execArgs = append(s.execArgs, args)
	return pgconn.CommandTag{}, nil
}

// stubRow returns the fixed values the repository would scan back, so a
// characterization test can follow a request past validation without a database.
type stubRow struct{ values []string }

func (r stubRow) Scan(dest ...any) error {
	for i, d := range dest {
		if p, ok := d.(*string); ok && i < len(r.values) {
			*p = r.values[i]
		}
	}
	return nil
}

const testUserID = "11111111-1111-1111-1111-111111111111"

func requestContext(tx pgx.Tx, userID, role string) context.Context {
	ctx := context.Background()
	if userID != "" {
		ctx = context.WithValue(ctx, pmw.CtxKey.UserID, userID)
	}
	if role != "" {
		ctx = context.WithValue(ctx, pmw.CtxKey.Role, role)
	}
	if tx != nil {
		ctx = pmw.WithTx(ctx, tx)
	}
	return ctx
}

func errorMessage(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode error body %q: %v", rec.Body.String(), err)
	}
	return body.Error
}

func newRequest(method, path, body string, ctx context.Context) *http.Request {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	return req.WithContext(ctx)
}

func TestExternalAdmissionRoutesAreRegistered(t *testing.T) {
	h := NewHandler(NewRepository())
	r := chi.NewRouter()
	h.Routes(r)
	h.RegisterBatch3(r)

	want := map[string]bool{
		"GET /guide/external-admissions/":                      false,
		"POST /guide/external-admissions/":                     false,
		"GET /student/external-admissions":                     false,
		"GET /support/queues/external-admissions":              false,
		"POST /support/queues/external-admissions/{id}/review": false,
	}
	if err := chi.Walk(r, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		key := method + " " + route
		if _, ok := want[key]; ok {
			want[key] = true
		}
		return nil
	}); err != nil {
		t.Fatalf("walk routes: %v", err)
	}
	for key, seen := range want {
		if !seen {
			t.Errorf("route %s is not registered", key)
		}
	}
}

func TestCreateExternalAdmissionRequiresAuth(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodPost, "/guide/external-admissions", `{}`, requestContext(&stubTx{}, "", "guide"))
	h.CreateExternalAdmission(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "unauthorized" {
		t.Errorf("error = %q, want %q", msg, "unauthorized")
	}
}

func TestCreateExternalAdmissionRequiresGuideRole(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodPost, "/guide/external-admissions", `{}`,
		requestContext(&stubTx{}, testUserID, "student"))
	h.CreateExternalAdmission(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "guide role required" {
		t.Errorf("error = %q, want %q", msg, "guide role required")
	}
}

func TestCreateExternalAdmissionRequiresTransaction(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodPost, "/guide/external-admissions", `{}`,
		requestContext(nil, testUserID, "guide"))
	h.CreateExternalAdmission(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "no transaction" {
		t.Errorf("error = %q, want %q", msg, "no transaction")
	}
}

func TestCreateExternalAdmissionRejectsMalformedBody(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodPost, "/guide/external-admissions", `not json`,
		requestContext(&stubTx{}, testUserID, "guide"))
	h.CreateExternalAdmission(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "invalid body" {
		t.Errorf("error = %q, want %q", msg, "invalid body")
	}
}

func TestCreateExternalAdmissionValidatesShape(t *testing.T) {
	// Characterization of the 107 validation: 10-digit mobile plus non-empty
	// college and course, after trimming. Each case must be rejected before the
	// repository runs.
	cases := map[string]string{
		"empty body":             `{}`,
		"short mobile":           `{"student_mobile":"900000001","college_name":"X","course_label":"Y"}`,
		"long mobile":            `{"student_mobile":"90000000123","college_name":"X","course_label":"Y"}`,
		"blank college":          `{"student_mobile":"9000000001","college_name":"   ","course_label":"Y"}`,
		"blank course":           `{"student_mobile":"9000000001","college_name":"X","course_label":"  "}`,
		"non-digit mobile":       `{"student_mobile":"90000abcde","college_name":"X","course_label":"Y"}`,
		"mobile starting with 5": `{"student_mobile":"5000000000","college_name":"X","course_label":"Y"}`,
	}
	h := NewHandler(NewRepository())
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := newRequest(http.MethodPost, "/guide/external-admissions", body,
				requestContext(&stubTx{}, testUserID, "guide"))
			h.CreateExternalAdmission(rec, req)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400 (body %s)", rec.Code, body)
			}
			if msg := errorMessage(t, rec); msg != "mobile must be 10 digits and college/course required" {
				t.Errorf("error = %q", msg)
			}
		})
	}
}

func TestListExternalAdmissionsRequiresGuideRole(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodGet, "/guide/external-admissions", "",
		requestContext(&stubTx{}, testUserID, "admin"))
	h.ListExternalAdmissions(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "guide role required" {
		t.Errorf("error = %q, want %q", msg, "guide role required")
	}
}

func TestSupportExternalQueueRequiresReviewerRole(t *testing.T) {
	h := NewHandler(NewRepository())
	for _, role := range []string{"student", "guide", "college"} {
		t.Run(role, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := newRequest(http.MethodGet, "/support/queues/external-admissions", "",
				requestContext(&stubTx{}, testUserID, role))
			h.ExternalQueue(rec, req)
			if rec.Code != http.StatusForbidden {
				t.Fatalf("status = %d, want 403", rec.Code)
			}
			if msg := errorMessage(t, rec); msg != "admin role required" {
				t.Errorf("error = %q, want %q", msg, "admin role required")
			}
		})
	}
}

func TestReviewExternalRequiresReviewerRole(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodPost, "/support/queues/external-admissions/abc/review",
		`{"verified":true}`, requestContext(&stubTx{}, testUserID, "guide"))
	h.ReviewExternal(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "admin role required" {
		t.Errorf("error = %q, want %q", msg, "admin role required")
	}
}

func TestReviewExternalRejectsMalformedBody(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodPost, "/support/queues/external-admissions/abc/review",
		`not json`, requestContext(&stubTx{}, testUserID, "admin"))
	h.ReviewExternal(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "invalid body" {
		t.Errorf("error = %q, want %q", msg, "invalid body")
	}
}

// TestCreateExternalAdmissionRequiresIdempotencyKey pins A-2 D-6: a valid
// submission without an Idempotency-Key header or body idempotency_key (or with
// one outside the 8-128 char charset) is rejected before the repository runs.
func TestCreateExternalAdmissionRequiresIdempotencyKey(t *testing.T) {
	h := NewHandler(NewRepository())
	good := `{"student_mobile":"9000000001","college_name":"Probe College","course_label":"Probe Course"}`
	for _, tc := range []struct {
		name, body, key string
	}{
		{"missing", good, ""},
		{"too short", good, "short"},
		{"bad character", good, "valid-key-but-has space"},
		{"body key too short", `{"student_mobile":"9000000001","college_name":"P","course_label":"C","idempotency_key":"abc"}`, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := newRequest(http.MethodPost, "/guide/external-admissions", tc.body,
				requestContext(&stubTx{}, testUserID, "guide"))
			if tc.key != "" {
				req.Header.Set("Idempotency-Key", tc.key)
			}
			h.CreateExternalAdmission(rec, req)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400 (body %s)", rec.Code, rec.Body.String())
			}
			if !strings.Contains(errorMessage(t, rec), "Idempotency-Key") {
				t.Errorf("error = %q, want an Idempotency-Key message", errorMessage(t, rec))
			}
		})
	}
}

func TestCreateExternalAdmissionRejectsBadEvidenceURL(t *testing.T) {
	h := NewHandler(NewRepository())
	for _, url := range []string{"ftp://example.com/x", "javascript:alert(1)", "https://example.com/" + strings.Repeat("a", 500)} {
		body, _ := json.Marshal(map[string]string{
			"student_mobile": "9000000001", "college_name": "Probe College",
			"course_label": "Probe Course", "evidence_url": url,
		})
		rec := httptest.NewRecorder()
		req := newRequest(http.MethodPost, "/guide/external-admissions", string(body),
			requestContext(&stubTx{}, testUserID, "guide"))
		req.Header.Set("Idempotency-Key", "probe-key-0001")
		h.CreateExternalAdmission(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("url %q: status = %d, want 400", url, rec.Code)
		}
	}
}

// TestCreateExternalAdmissionCallsWorkflowFunction pins that submission goes
// through crm.fn_submit_external_admission (migration 129, A-2 D-1/D-12) — the
// 500-credit debit-on-reserve happens inside the function, not in Go — and the
// audit row is written. No database is touched.
func TestCreateExternalAdmissionCallsWorkflowFunction(t *testing.T) {
	row := stubRow{values: []string{
		"22222222-2222-2222-2222-222222222222", "9000000001", "Probe College",
		"Probe Course", "", "pending", "2026-12-21",
	}}
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	tx := &stubTx{row: row}
	req := newRequest(http.MethodPost, "/guide/external-admissions",
		`{"student_mobile":"9000000001","college_name":"Probe College","course_label":"Probe Course"}`,
		requestContext(tx, testUserID, "guide"))
	req.Header.Set("Idempotency-Key", "probe-key-0001")
	h.CreateExternalAdmission(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201 (body %s)", rec.Code, rec.Body.String())
	}
	var out ExternalAdmission
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode created row: %v", err)
	}
	if out.ID != "22222222-2222-2222-2222-222222222222" || out.Status != "pending" {
		t.Errorf("row = %+v, want the inserted row echoed back as pending", out)
	}
	usedFn := false
	for _, sql := range tx.queries {
		if strings.Contains(sql, "fn_submit_external_admission") {
			usedFn = true
		}
	}
	if !usedFn {
		t.Errorf("create did not call fn_submit_external_admission (queries = %v)", tx.queries)
	}
	audited := false
	for _, sql := range tx.exec {
		if strings.Contains(sql, "system.audit_log") {
			audited = true
		}
	}
	if !audited {
		t.Errorf("create wrote no audit row (exec = %v)", tx.exec)
	}
}

func TestStudentExternalAdmissionsRequiresStudentRole(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodGet, "/student/external-admissions", "",
		requestContext(&stubTx{}, testUserID, "guide"))
	h.StudentExternalAdmissions(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
}

func TestReviewExternalAcceptsApprovedAlias(t *testing.T) {
	h := NewHandler(NewRepository())
	tx := &stubTx{row: stubRow{values: []string{
		"guide@example.com", "student@example.com", "Probe College", "Probe Course",
	}}}
	rec := httptest.NewRecorder()
	ctx := requestContext(tx, testUserID, "support")
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", "22222222-2222-2222-2222-222222222222")
	ctx = context.WithValue(ctx, chi.RouteCtxKey, rctx)
	req := newRequest(http.MethodPost,
		"/support/queues/external-admissions/22222222-2222-2222-2222-222222222222/review",
		`{"approved":true,"reason":"verified in portal"}`, ctx)
	h.ReviewExternal(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body.String())
	}
	if len(tx.queries) == 0 || !strings.Contains(tx.queries[0], "fn_review_external_admission") {
		t.Errorf("review did not call fn_review_external_admission (queries = %v)", tx.queries)
	}
}

func TestReviewExternalRejectsInvalidID(t *testing.T) {
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	req := newRequest(http.MethodPost, "/support/queues/external-admissions/abc/review",
		`{"verified":true}`, requestContext(&stubTx{}, testUserID, "admin"))
	h.ReviewExternal(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	if msg := errorMessage(t, rec); msg != "invalid admission id" {
		t.Errorf("error = %q, want %q", msg, "invalid admission id")
	}
}

func TestWriteWorkflowErrorMapsSQLStates(t *testing.T) {
	cases := []struct {
		name   string
		pgErr  *pgconn.PgError
		status int
		msg    string
	}{
		{"idempotent replay", &pgconn.PgError{Code: "23505", ConstraintName: "uq_guide_external_idempotency"}, 409,
			"this submission was already sent (idempotent replay)"},
		{"duplicate active", &pgconn.PgError{Code: "23505", ConstraintName: "uq_guide_external_active"}, 409,
			"a pending or approved external admission already exists for this student, college and course"},
		{"already reviewed", &pgconn.PgError{Code: "23505", Message: "external admission already reviewed"}, 409,
			"external admission has already been reviewed"},
		{"insufficient purchased credits", &pgconn.PgError{Code: "P0001", Message: "insufficient purchased AARVETHU Credits"}, 400,
			"insufficient purchased AARVETHU Credits"},
		{"wrong role", &pgconn.PgError{Code: "42501", Message: "reviewer role required"}, 403,
			"reviewer role required"},
		{"validation", &pgconn.PgError{Code: "22023", Message: "student_mobile must be a 10-digit Indian mobile"}, 400,
			"student_mobile must be a 10-digit Indian mobile"},
		{"not found", &pgconn.PgError{Code: "P0002"}, 404, "external admission not found"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			writeWorkflowError(rec, tc.pgErr)
			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d", rec.Code, tc.status)
			}
			if msg := errorMessage(t, rec); msg != tc.msg {
				t.Errorf("error = %q, want %q", msg, tc.msg)
			}
		})
	}
}

func TestReviewExternalAdmissionSendsTypedNotifications(t *testing.T) {
	row := stubRow{values: []string{"guide@example.com", "student@example.com", "Example College", "B.Tech CSE"}}
	cases := []struct {
		name      string
		verified  bool
		eventCode string
	}{
		{"approve", true, EventExternalClaimApproved},
		{"reject", false, EventExternalClaimRejected},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			tx := &stubTx{row: row}
			repo := NewRepository()
			if err := repo.ReviewExternalAdmission(context.Background(), tx, testUserID, tc.verified, "", "admin@example.com", "admin"); err != nil {
				t.Fatal(err)
			}
			// audit + guide + student + linked college partner
			if len(tx.execArgs) != 4 {
				t.Fatalf("expected 4 writes (audit, guide, student, college), got %d", len(tx.execArgs))
			}
			for i, email := range []string{"guide@example.com", "student@example.com"} {
				args := tx.execArgs[i+1]
				if args[0] != email || args[2] != tc.eventCode {
					t.Fatalf("notification %d = (%v, %v), want (%s, %s)", i, args[0], args[2], email, tc.eventCode)
				}
			}
			collegeArgs := tx.execArgs[3]
			if collegeArgs[0] != testUserID || collegeArgs[2] != tc.eventCode {
				t.Fatalf("college partner notification = (%v, %v), want (%s, %s)", collegeArgs[0], collegeArgs[2], testUserID, tc.eventCode)
			}
		})
	}
}

func TestExternalClaimReviewerNotificationsUseTypedRoles(t *testing.T) {
	tx := &stubTx{}
	repo := NewRepository()
	if err := repo.NotifySupportAdmins(context.Background(), tx, "new claim"); err != nil {
		t.Fatal(err)
	}
	if len(tx.execArgs) != 1 {
		t.Fatalf("expected one notification write, got %d", len(tx.execArgs))
	}
	args := tx.execArgs[0]
	if args[0] != "support" || args[2] != EventExternalClaimSubmitted {
		t.Fatalf("support notification = (%v, %v), want (support, %s)", args[0], args[2], EventExternalClaimSubmitted)
	}

	tx = &stubTx{}
	if err := repo.NotifySuperAdminEscalation(context.Background(), tx, "verify claim"); err != nil {
		t.Fatal(err)
	}
	args = tx.execArgs[0]
	if args[0] != "admin" || args[2] != EventExternalClaimSupportVerified {
		t.Fatalf("super admin notification = (%v, %v), want (admin, %s)", args[0], args[2], EventExternalClaimSupportVerified)
	}
}

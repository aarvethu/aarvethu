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
	row  pgx.Row
	exec []string
}

func (s *stubTx) QueryRow(_ context.Context, _ string, _ ...any) pgx.Row {
	return s.row
}

// Exec records the statement so a characterization test can assert the audit
// write without a database.
func (s *stubTx) Exec(_ context.Context, sql string, _ ...any) (pgconn.CommandTag, error) {
	s.exec = append(s.exec, sql)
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
		"GET /guide/external-admissions/":                          false,
		"POST /guide/external-admissions/":                         false,
		"GET /support/queues/external-admissions":                  false,
		"POST /support/queues/external-admissions/{id}/review":      false,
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
		"empty body":    `{}`,
		"short mobile":  `{"student_mobile":"900000001","college_name":"X","course_label":"Y"}`,
		"long mobile":   `{"student_mobile":"90000000123","college_name":"X","course_label":"Y"}`,
		"blank college": `{"student_mobile":"9000000001","college_name":"   ","course_label":"Y"}`,
		"blank course":  `{"student_mobile":"9000000001","college_name":"X","course_label":"  "}`,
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

// TestCreateExternalAdmissionAcceptsTenDigitMobileWithoutDigitCheck records a
// gap in the 107 validator: it checks only len(mobile) == 10, so a 10-character
// alphanumeric value is accepted today. Pinned here so the Phase 3 change to a
// digits-only rule is a deliberate, visible change rather than a silent one.
func TestCreateExternalAdmissionAcceptsTenDigitMobileWithoutDigitCheck(t *testing.T) {
	row := stubRow{values: []string{
		"22222222-2222-2222-2222-222222222222", "90000abcde", "Probe College",
		"Probe Course", "", "pending", "2026-12-21",
	}}
	h := NewHandler(NewRepository())
	rec := httptest.NewRecorder()
	tx := &stubTx{row: row}
	req := newRequest(http.MethodPost, "/guide/external-admissions",
		`{"student_mobile":"90000abcde","college_name":"Probe College","course_label":"Probe Course"}`,
		requestContext(tx, testUserID, "guide"))
	h.CreateExternalAdmission(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201 (body %s)", rec.Code, rec.Body.String())
	}
	var out ExternalAdmission
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode created row: %v", err)
	}
	if out.StudentMobile != "90000abcde" || out.Status != "pending" {
		t.Errorf("row = %+v, want the inserted row echoed back as pending", out)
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

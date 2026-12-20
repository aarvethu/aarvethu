//go:build e2e

// external_admission_pagination_e2e_test.go — P1-4 (CR-8) end-to-end proof of
// keyset pagination for the guide, support-queue and student external-admission
// lists through the real HTTP API and the migrated database.

package e2e

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/router"
)

func TestExternalAdmissionListPagination(t *testing.T) {
	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	maintCfg := cfg.DB
	maintCfg.DSN = cfg.DB.MaintDSN
	maint, err := db.NewPostgres(ctx, maintCfg)
	if err != nil {
		t.Fatalf("connect maintenance pool: %v", err)
	}
	defer maint.Close()
	pool, err := db.NewPostgres(ctx, cfg.DB)
	if err != nil {
		t.Fatalf("connect app pool: %v", err)
	}
	defer pool.Close()
	vclient, err := db.NewValkey(ctx, cfg.Valkey)
	if err != nil {
		t.Fatalf("connect valkey: %v", err)
	}
	defer vclient.Close()

	handler, closeRealtime := router.New(cfg, pool, vclient)
	defer closeRealtime()
	srv := httptest.NewServer(handler)
	defer srv.Close()
	s := &stack{
		t:      t,
		base:   srv.URL,
		client: &http.Client{Timeout: 30 * time.Second},
		secret: cfg.JWT.Secret,
		maint:  maint,
	}

	lookup := func(email, role string) string {
		t.Helper()
		var id string
		if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1 AND role = $2`, email, role).Scan(&id); err != nil {
			t.Fatalf("seeded %s %s missing: %v", role, email, err)
		}
		return id
	}
	guideID := lookup(guideEmail, "guide")
	adminID := lookup(adminEmail, "admin")
	studentID := lookup(studentEmail, "student")

	reset := func() {
		if _, err := maint.Exec(ctx, `DELETE FROM crm.guide_external_admissions WHERE guide_id = $1::uuid`, guideID); err != nil {
			t.Fatalf("cleanup external admissions: %v", err)
		}
		if _, err := maint.Exec(ctx, `UPDATE crm.wallets SET balance = 3000 WHERE user_id = $1::uuid`, guideID); err != nil {
			t.Fatalf("reset wallet: %v", err)
		}
		if _, err := maint.Exec(ctx, `UPDATE crm.credit_lots SET remaining = credits WHERE user_id = $1::uuid AND source = 'topup'`, guideID); err != nil {
			t.Fatalf("reset lots: %v", err)
		}
	}
	reset()
	defer reset()

	var studentMobile string
	if err := maint.QueryRow(ctx, `SELECT mobile FROM platform.users WHERE id = $1::uuid`, studentID).Scan(&studentMobile); err != nil || studentMobile == "" {
		t.Fatalf("seeded student mobile missing: %v", err)
	}

	guideTok := s.token("guide", guideID, guideEmail, "")
	adminTok := s.token("admin", adminID, adminEmail, "")
	studentTok := s.token("student", studentID, studentEmail, "")

	// Four pending rows: two for the seeded student (different colleges so the
	// active-dedupe allows both), two for other mobiles.
	mobiles := []string{studentMobile, studentMobile, "9000000091", "9000000092"}
	ids := make([]string, 0, len(mobiles))
	for i, mobile := range mobiles {
		status, body := s.call(http.MethodPost, "/api/guide/external-admissions", guideTok, map[string]any{
			"student_mobile":  mobile,
			"college_name":    fmt.Sprintf("E2E Page College %d", i+1),
			"course_label":    "E2E Page Course",
			"evidence_url":    "https://example.test/page-evidence",
			"idempotency_key": fmt.Sprintf("e2e-page-%04d", i+1),
		})
		s.expectStatus(status, http.StatusCreated, body, "submit pagination row")
		ids = append(ids, s.str(body, "id"))
	}

	// Guide list: limit=2 returns the two newest first, then the remaining two;
	// the second page carries no next_cursor and every id appears once.
	status, body := s.call(http.MethodGet, "/api/guide/external-admissions?limit=2", guideTok, nil)
	s.expectStatus(status, http.StatusOK, body, "guide page 1")
	page1 := admissionIDs(body)
	next := s.str(body, "next_cursor")
	if len(page1) != 2 || next == "" {
		t.Fatalf("guide page 1 = %d rows, next_cursor=%q; want 2 rows and a cursor", len(page1), next)
	}
	if page1[0] != ids[3] || page1[1] != ids[2] {
		t.Fatalf("guide page 1 ids = %v, want newest first [%s %s]", page1, ids[3], ids[2])
	}
	status, body = s.call(http.MethodGet, "/api/guide/external-admissions?limit=2&cursor="+url.QueryEscape(next), guideTok, nil)
	s.expectStatus(status, http.StatusOK, body, "guide page 2")
	page2 := admissionIDs(body)
	if len(page2) != 2 || s.str(body, "next_cursor") != "" {
		t.Fatalf("guide page 2 = %d rows, next_cursor=%q; want 2 rows and no cursor", len(page2), s.str(body, "next_cursor"))
	}
	if page2[0] != ids[1] || page2[1] != ids[0] {
		t.Fatalf("guide page 2 ids = %v, want [%s %s]", page2, ids[1], ids[0])
	}

	// Invalid limit / cursor are rejected with 400.
	status, body = s.call(http.MethodGet, "/api/guide/external-admissions?limit=0", guideTok, nil)
	if status != http.StatusBadRequest {
		t.Fatalf("limit=0 status = %d, want 400 (body %v)", status, body)
	}
	status, body = s.call(http.MethodGet, "/api/guide/external-admissions?cursor=not-a-cursor", guideTok, nil)
	if status != http.StatusBadRequest {
		t.Fatalf("bad cursor status = %d, want 400 (body %v)", status, body)
	}

	// Support queue walks oldest-first through pages of 2; our four rows appear
	// in submission order with no duplicates and no skipped row.
	wantQueue := append([]string{}, ids...)
	seen := map[string]bool{}
	cursor := ""
	walked := 0
	for {
		walked++
		if walked > 50 {
			t.Fatalf("support queue pagination did not terminate")
		}
		path := "/api/support/queues/external-admissions?limit=2"
		if cursor != "" {
			path += "&cursor=" + url.QueryEscape(cursor)
		}
		status, body = s.call(http.MethodGet, path, adminTok, nil)
		s.expectStatus(status, http.StatusOK, body, "support queue page")
		for _, id := range admissionIDs(body) {
			if seen[id] {
				t.Fatalf("support queue returned duplicate id %s", id)
			}
			seen[id] = true
		}
		cursor = s.str(body, "next_cursor")
		if cursor == "" {
			break
		}
	}
	pos := 0
	queueIDs := []string{}
	// Re-walk in order to assert relative order of our rows.
	cursor = ""
	for {
		path := "/api/support/queues/external-admissions?limit=2"
		if cursor != "" {
			path += "&cursor=" + url.QueryEscape(cursor)
		}
		status, body = s.call(http.MethodGet, path, adminTok, nil)
		s.expectStatus(status, http.StatusOK, body, "support queue page")
		for _, id := range admissionIDs(body) {
			if pos < len(wantQueue) && id == wantQueue[pos] {
				pos++
			}
			queueIDs = append(queueIDs, id)
		}
		cursor = s.str(body, "next_cursor")
		if cursor == "" {
			break
		}
	}
	if pos != len(wantQueue) {
		t.Fatalf("support queue order: matched %d of %d submitted rows in order (queue=%v, want order %v)", pos, len(wantQueue), queueIDs, wantQueue)
	}

	// Approve the two rows linked to the seeded student, then page through the
	// student's decided list one row at a time.
	for i := 0; i < 2; i++ {
		status, body = s.call(http.MethodPost, "/api/support/queues/external-admissions/"+ids[i]+"/review",
			adminTok, map[string]any{"verified": true})
		s.expectStatus(status, http.StatusOK, body, "approve pagination row")
	}
	status, body = s.call(http.MethodGet, "/api/student/external-admissions?limit=1", studentTok, nil)
	s.expectStatus(status, http.StatusOK, body, "student page 1")
	studentPage1 := admissionIDs(body)
	studentNext := s.str(body, "next_cursor")
	if len(studentPage1) != 1 || studentNext == "" {
		t.Fatalf("student page 1 = %d rows, next_cursor=%q; want 1 row and a cursor", len(studentPage1), studentNext)
	}
	status, body = s.call(http.MethodGet, "/api/student/external-admissions?limit=1&cursor="+url.QueryEscape(studentNext), studentTok, nil)
	s.expectStatus(status, http.StatusOK, body, "student page 2")
	studentPage2 := admissionIDs(body)
	if len(studentPage2) != 1 || s.str(body, "next_cursor") != "" {
		t.Fatalf("student page 2 = %d rows, next_cursor=%q; want 1 row and no cursor", len(studentPage2), s.str(body, "next_cursor"))
	}
	if studentPage1[0] == studentPage2[0] {
		t.Fatalf("student pagination repeated row %s", studentPage1[0])
	}
}

func admissionIDs(body map[string]any) []string {
	raw, _ := body["admissions"].([]any)
	out := make([]string, 0, len(raw))
	for _, row := range raw {
		m, _ := row.(map[string]any)
		id, _ := m["id"].(string)
		out = append(out, id)
	}
	return out
}

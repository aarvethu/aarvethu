//go:build e2e

// external_admission_guards_e2e_test.go — CR-9 (guide delete RESTRICT) and
// CR-11 (suspended guide cannot submit; pending claims stay reviewable).

package e2e

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"


	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/router"
)

func TestExternalAdmissionSuspendedGuideAndDeleteRestrict(t *testing.T) {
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
	s := &stack{t: t, base: srv.URL, client: &http.Client{Timeout: 30 * time.Second}, secret: cfg.JWT.Secret, maint: maint}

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

	var originalStatus string
	if err := maint.QueryRow(ctx, `SELECT verification_status::text FROM crm.guide_profiles WHERE user_id = $1::uuid`, guideID).Scan(&originalStatus); err != nil {
		t.Fatalf("read guide verification status: %v", err)
	}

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
		if _, err := maint.Exec(ctx, `UPDATE crm.guide_profiles SET verification_status = $2::crm_guide_verification_status WHERE user_id = $1::uuid`, guideID, originalStatus); err != nil {
			t.Fatalf("restore guide status: %v", err)
		}
	}
	reset()
	defer reset()

	guideTok := s.token("guide", guideID, guideEmail, "")
	adminTok := s.token("admin", adminID, adminEmail, "")

	// 1. A pending submission made before suspension.
	status, body := s.call(http.MethodPost, "/api/guide/external-admissions", guideTok, map[string]any{
		"student_mobile":  "9000000077",
		"college_name":    "E2E Guard College Pending",
		"course_label":    "E2E Guard Course",
		"evidence_url":    "https://example.test/guard-evidence",
		"idempotency_key": "e2e-guard-0001",
	})
	s.expectStatus(status, http.StatusCreated, body, "submit before suspension")
	pendingID := s.str(body, "id")

	// 2. Suspend the guide: a new submission is refused.
	if _, err := maint.Exec(ctx, `UPDATE crm.guide_profiles SET verification_status = 'suspended' WHERE user_id = $1::uuid`, guideID); err != nil {
		t.Fatalf("suspend guide: %v", err)
	}
	status, body = s.call(http.MethodPost, "/api/guide/external-admissions", guideTok, map[string]any{
		"student_mobile":  "9000000078",
		"college_name":    "E2E Guard College Blocked",
		"course_label":    "E2E Guard Course",
		"evidence_url":    "https://example.test/guard-evidence",
		"idempotency_key": "e2e-guard-0002",
	})
	if status < 400 || status >= 500 {
		t.Fatalf("suspended guide submit status = %d, want 4xx (body %v)", status, body)
	}
	if !strings.Contains(strings.ToLower(s.str(body, "error")), "suspended") {
		t.Fatalf("suspended guide submit error = %q, want it to say suspended", s.str(body, "error"))
	}
	var heldCount int
	if err := maint.QueryRow(ctx, `SELECT count(*) FROM crm.guide_external_admissions WHERE guide_id = $1::uuid AND idempotency_key = 'e2e-guard-0002'`, guideID).Scan(&heldCount); err != nil {
		t.Fatalf("count blocked row: %v", err)
	}
	if heldCount != 0 {
		t.Fatalf("blocked submission wrote %d rows, want 0", heldCount)
	}

	// 3. The pending claim submitted before suspension is still reviewable.
	status, body = s.call(http.MethodPost, "/api/support/queues/external-admissions/"+pendingID+"/review",
		adminTok, map[string]any{"verified": true})
	s.expectStatus(status, http.StatusOK, body, "review pending claim while guide suspended")

	// 4. CR-9: all three external-admission guide FKs are ON DELETE RESTRICT
	// (platform.users itself is append-only, so the metadata is the proof).
	for _, tc := range []struct{ table, constraint string }{
		{"crm.guide_external_admissions", "guide_external_admissions_guide_id_fkey"},
		{"crm.external_admission_reservations", "external_admission_reservations_guide_id_fkey"},
		{"crm.external_admission_memberships", "external_admission_memberships_guide_id_fkey"},
	} {
		var delType string
		if err := maint.QueryRow(ctx, `SELECT confdeltype::text FROM pg_constraint WHERE conrelid = $1::regclass AND conname = $2`, tc.table, tc.constraint).Scan(&delType); err != nil {
			t.Fatalf("read FK %s on %s: %v", tc.constraint, tc.table, err)
		}
		if delType != "r" {
			t.Fatalf("FK %s on %s confdeltype = %q, want 'r' (RESTRICT)", tc.constraint, tc.table, delType)
		}
	}
}

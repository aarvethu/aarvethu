//go:build e2e

// external_admission_e2e_test.go — Phase 1b end-to-end test of the
// guide-recorded external-admission endpoints through the real HTTP API and the
// migrated, seeded database (run only from .github/workflows/model-e2e.yml).
//
// What it proves for the approved behaviour:
//
//  1. A guide submits evidence: 201, row stored pending under their own guide
//     id, and one append-only audit row written for the submission.
//  2. A guide reads back only their own submission.
//  3. An admin rejects it: 200, status rejected, one audit row for the review,
//     and — the approved decision — one notification to the guide.
//  4. Approving a second submission notifies nobody (the approved decision
//     covers rejection only).
package e2e

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/router"
)

const guideEmail = "guide@aarvethu.com"

func TestExternalAdmissionSubmitRejectNotify(t *testing.T) {
	if os.Getenv("AARVETHU_E2E") != "1" {
		t.Skip("AARVETHU_E2E=1 is not set — run through .github/workflows/model-e2e.yml")
	}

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

	var guideID, adminID string
	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1 AND role = 'guide'`, guideEmail).Scan(&guideID); err != nil {
		t.Fatalf("seeded guide %s missing — did the seed run? %v", guideEmail, err)
	}
	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1 AND role = 'admin'`, adminEmail).Scan(&adminID); err != nil {
		t.Fatalf("seeded super admin %s missing — did the seed run? %v", adminEmail, err)
	}

	guideToken := s.token("guide", guideID, guideEmail, "")
	adminToken := s.token("admin", adminID, adminEmail, "")

	// Clean the guide's earlier rows so the scenario starts from a known state.
	cleanup := func() {
		if _, err := maint.Exec(ctx, `DELETE FROM crm.guide_external_admissions WHERE guide_id = $1::uuid`, guideID); err != nil {
			t.Fatalf("cleanup external admissions: %v", err)
		}
	}
	cleanup()
	defer cleanup()

	// 1. Submit: 201, stored pending for that guide, audited.
	status, body := s.call(http.MethodPost, "/api/guide/external-admissions", guideToken, map[string]any{
		"student_mobile": "9000000041",
		"college_name":   "E2E External College",
		"course_label":   "E2E Course",
		"evidence_url":   "https://example.test/evidence",
	})
	s.expectStatus(status, http.StatusCreated, body, "submit external admission")
	firstID := s.str(body, "id")
	if s.str(body, "status") != "pending" {
		t.Fatalf("created row status = %q, want pending", s.str(body, "status"))
	}

	var storedGuide, storedStatus, storedReviewedBy string
	var storedReviewedAt *time.Time
	if err := maint.QueryRow(ctx, `
		SELECT guide_id::text, status, COALESCE(reviewed_by::text, ''), reviewed_at
		  FROM crm.guide_external_admissions WHERE id = $1::uuid`, firstID).
		Scan(&storedGuide, &storedStatus, &storedReviewedBy, &storedReviewedAt); err != nil {
		t.Fatalf("read stored submission: %v", err)
	}
	if storedGuide != guideID || storedStatus != "pending" {
		t.Fatalf("stored row guide=%s status=%s, want %s/pending", storedGuide, storedStatus, guideID)
	}
	if storedReviewedBy != "" || storedReviewedAt != nil {
		t.Fatalf("new submission already has a review trail: by=%q at=%v", storedReviewedBy, storedReviewedAt)
	}
	var auditSubmit int
	if err := maint.QueryRow(ctx, `
		SELECT count(*) FROM system.audit_log
		 WHERE action = 'external_admission_submit'
		   AND resource = $1`, "guide_external_admissions/"+firstID).Scan(&auditSubmit); err != nil {
		t.Fatalf("count submit audit rows: %v", err)
	}
	if auditSubmit != 1 {
		t.Fatalf("submit audit rows = %d, want 1", auditSubmit)
	}

	// 2. The guide reads back exactly their own submission.
	status, body = s.call(http.MethodGet, "/api/guide/external-admissions", guideToken, nil)
	s.expectStatus(status, http.StatusOK, body, "list own external admissions")
	rows, _ := body["admissions"].([]any)
	if len(rows) != 1 {
		t.Fatalf("guide sees %d external admissions, want 1", len(rows))
	}

	// 3. Reject with an optional reason: 200, status rejected, audited, the
	//    reason stored, and the guide notified with that reason (decision A-1).
	status, body = s.call(http.MethodPost, "/api/support/queues/external-admissions/"+firstID+"/review",
		adminToken, map[string]any{"verified": false, "reason": "Evidence unreadable"})
	s.expectStatus(status, http.StatusOK, body, "reject external admission")

	var finalStatus, finalReviewedBy, finalReason string
	var finalReviewedAt *time.Time
	if err := maint.QueryRow(ctx, `
		SELECT status, COALESCE(reviewed_by::text, ''), reviewed_at, review_reason
		  FROM crm.guide_external_admissions WHERE id = $1::uuid`, firstID).
		Scan(&finalStatus, &finalReviewedBy, &finalReviewedAt, &finalReason); err != nil {
		t.Fatalf("read rejected submission: %v", err)
	}
	if finalStatus != "rejected" {
		t.Fatalf("status after reject = %q, want rejected", finalStatus)
	}
	if finalReviewedBy != adminEmail || finalReviewedAt == nil {
		t.Fatalf("reject review trail = by:%q at:%v, want %s and a timestamp", finalReviewedBy, finalReviewedAt, adminEmail)
	}
	if finalReason != "Evidence unreadable" {
		t.Fatalf("review_reason = %q, want %q", finalReason, "Evidence unreadable")
	}
	var auditReview int
	if err := maint.QueryRow(ctx, `
		SELECT count(*) FROM system.audit_log
		 WHERE action = 'external_admission_review'
		   AND resource = $1`, "guide_external_admissions/"+firstID).Scan(&auditReview); err != nil {
		t.Fatalf("count review audit rows: %v", err)
	}
	if auditReview != 1 {
		t.Fatalf("review audit rows = %d, want 1", auditReview)
	}
	var rejectedNotifs int
	if err := maint.QueryRow(ctx, `
		SELECT count(*) FROM engagement.notifications
		 WHERE user_email = $1
		   AND text = 'Your external admission submission for E2E External College (E2E Course) was rejected. Reason: Evidence unreadable'`,
		guideEmail).Scan(&rejectedNotifs); err != nil {
		t.Fatalf("count rejection notifications: %v", err)
	}
	if rejectedNotifs != 1 {
		t.Fatalf("rejection notifications = %d, want 1", rejectedNotifs)
	}

	// 4. Approving a second submission notifies nobody (rejection-only decision).
	status, body = s.call(http.MethodPost, "/api/guide/external-admissions", guideToken, map[string]any{
		"student_mobile": "9000000042",
		"college_name":   "E2E Approved College",
		"course_label":   "E2E Approved Course",
		"evidence_url":   "https://example.test/evidence-2",
	})
	s.expectStatus(status, http.StatusCreated, body, "submit second external admission")
	secondID := s.str(body, "id")
	if _, err := uuid.Parse(secondID); err != nil {
		t.Fatalf("second id %q is not a uuid: %v", secondID, err)
	}

	status, body = s.call(http.MethodPost, "/api/support/queues/external-admissions/"+secondID+"/review",
		adminToken, map[string]any{"verified": true})
	s.expectStatus(status, http.StatusOK, body, "approve external admission")

	var approvedStatus, approvedBy string
	var approvedAt *time.Time
	if err := maint.QueryRow(ctx, `
		SELECT status, COALESCE(reviewed_by::text, ''), reviewed_at
		  FROM crm.guide_external_admissions WHERE id = $1::uuid`, secondID).
		Scan(&approvedStatus, &approvedBy, &approvedAt); err != nil {
		t.Fatalf("read approved submission: %v", err)
	}
	if approvedStatus != "verified" || approvedBy != adminEmail || approvedAt == nil {
		t.Fatalf("approve review trail = status:%q by:%q at:%v, want verified/%s/timestamp", approvedStatus, approvedBy, approvedAt, adminEmail)
	}

	var approvedNotifs int
	if err := maint.QueryRow(ctx, `
		SELECT count(*) FROM engagement.notifications
		 WHERE user_email = $1
		   AND text LIKE '%E2E Approved College%'`, guideEmail).Scan(&approvedNotifs); err != nil {
		t.Fatalf("count approval notifications: %v", err)
	}
	if approvedNotifs != 0 {
		t.Fatalf("approval notifications = %d, want 0 (rejection-only decision)", approvedNotifs)
	}
}

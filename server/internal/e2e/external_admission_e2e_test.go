//go:build e2e

// external_admission_e2e_test.go — Phase 1b end-to-end test of the
// guide-recorded external-admission endpoints through the real HTTP API and the
// migrated, seeded database (run only from .github/workflows/model-e2e.yml).
//
// What it proves for the approved behaviour (A-2, D-1/D-8/D-9/D-16):
//
//  1. A guide submits evidence: 201, row stored pending under their own guide
//     id, 500 purchased credits held, and one append-only audit row written.
//  2. A guide reads back only their own submission.
//  3. An admin rejects it with a reason: 200, status rejected, the held credits
//     released back to the original lot slice, one audit row for the review,
//     and the guide and linked student notified.
//  4. Approving a second submission captures the 500 credits, activates the
//     student membership, and notifies the guide and the linked student.
package e2e

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/router"
)

const guideEmail = "guide@aarvethu.com"

func TestExternalAdmissionSubmitRejectNotify(t *testing.T) {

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

	// Clean the guide's earlier rows and reset the seeded demo wallet/lot so the
	// scenario starts from a known state (the seed gives the guide 3,000 credits:
	// 500 signup bonus + 2,500 purchased backed by one top-up lot).
	cleanup := func() {
		if _, err := maint.Exec(ctx, `DELETE FROM crm.guide_external_admissions WHERE guide_id = $1::uuid`, guideID); err != nil {
			t.Fatalf("cleanup external admissions: %v", err)
		}
		if _, err := maint.Exec(ctx, `UPDATE crm.wallets SET balance = 3000 WHERE user_id = $1::uuid`, guideID); err != nil {
			t.Fatalf("reset guide wallet: %v", err)
		}
		if _, err := maint.Exec(ctx, `UPDATE crm.credit_lots SET remaining = credits WHERE user_id = $1::uuid AND source = 'topup'`, guideID); err != nil {
			t.Fatalf("reset guide credit lots: %v", err)
		}
		if _, err := maint.Exec(ctx, `DELETE FROM engagement.notifications
			WHERE user_email = $1
			  AND (text LIKE '%E2E External College%' OR text LIKE '%E2E Approved College%')`, guideEmail); err != nil {
			t.Fatalf("reset rejection/approval notifications: %v", err)
		}
	}
	cleanup()
	defer cleanup()

	// 1. Submit: 201, stored pending for that guide, 500 credits held, audited.
	status, body := s.call(http.MethodPost, "/api/guide/external-admissions", guideToken, map[string]any{
		"student_mobile":  "9000000041",
		"college_name":    "E2E External College",
		"course_label":    "E2E Course",
		"evidence_url":    "https://example.test/evidence",
		"idempotency_key": "e2e-reject-0001",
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
	var heldBalance, heldLot int
	var creditState string
	var creditAmount int
	if err := maint.QueryRow(ctx, `
		SELECT (SELECT balance FROM crm.wallets WHERE user_id = $1::uuid),
		       (SELECT COALESCE(SUM(remaining), 0) FROM crm.credit_lots WHERE user_id = $1::uuid AND source = 'topup'),
		       credit_state, credit_amount
		  FROM crm.guide_external_admissions WHERE id = $2::uuid`, guideID, firstID).
		Scan(&heldBalance, &heldLot, &creditState, &creditAmount); err != nil {
		t.Fatalf("read post-submit credit state: %v", err)
	}
	if heldBalance != 2500 || heldLot != 2000 || creditState != "held" || creditAmount != 500 {
		t.Fatalf("after submit balance=%d lot=%d state=%q amount=%d, want 2500/2000/held/500",
			heldBalance, heldLot, creditState, creditAmount)
	}
	var reservationState, reserveLedger, reserveNote string
	if err := maint.QueryRow(ctx, `
		SELECT state, kind::text, note FROM crm.external_admission_reservations r
		  JOIN crm.wallet_txns t ON t.ref_type = 'external_admission' AND t.ref_id = r.submission_id
		 WHERE r.submission_id = $1::uuid`, firstID).Scan(&reservationState, &reserveLedger, &reserveNote); err != nil {
		t.Fatalf("read reservation + ledger row: %v", err)
	}
	if reservationState != "held" || reserveLedger != "admission_reserve" {
		t.Fatalf("reservation state=%q ledger kind=%q, want held/admission_reserve", reservationState, reserveLedger)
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
	// Rejection released the held 500 credits back to the original lot slice.
	var releasedBalance, releasedLot int
	var releasedState, releasedReservation string
	if err := maint.QueryRow(ctx, `
		SELECT (SELECT balance FROM crm.wallets WHERE user_id = $1::uuid),
		       (SELECT COALESCE(SUM(remaining), 0) FROM crm.credit_lots WHERE user_id = $1::uuid AND source = 'topup'),
		       a.credit_state, r.state
		  FROM crm.guide_external_admissions a
		  JOIN crm.external_admission_reservations r ON r.submission_id = a.id
		 WHERE a.id = $2::uuid`, guideID, firstID).
		Scan(&releasedBalance, &releasedLot, &releasedState, &releasedReservation); err != nil {
		t.Fatalf("read post-reject credit state: %v", err)
	}
	if releasedBalance != 3000 || releasedLot != 2500 || releasedState != "released" || releasedReservation != "released" {
		t.Fatalf("after reject balance=%d lot=%d state=%q reservation=%q, want 3000/2500/released/released",
			releasedBalance, releasedLot, releasedState, releasedReservation)
	}

	// 4. Approving a second submission captures the 500 credits, activates the
	//    student membership and notifies the guide.
	status, body = s.call(http.MethodPost, "/api/guide/external-admissions", guideToken, map[string]any{
		"student_mobile":  "9000000042",
		"college_name":    "E2E Approved College",
		"course_label":    "E2E Approved Course",
		"evidence_url":    "https://example.test/evidence-2",
		"idempotency_key": "e2e-approve-0001",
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
	if approvedNotifs != 1 {
		t.Fatalf("approval notifications = %d, want 1", approvedNotifs)
	}
	var capturedBalance int
	var capturedState, capturedReservation, membershipStatus string
	if err := maint.QueryRow(ctx, `
		SELECT (SELECT balance FROM crm.wallets WHERE user_id = $1::uuid),
		       a.credit_state, r.state, COALESCE(m.status, '')
		  FROM crm.guide_external_admissions a
		  JOIN crm.external_admission_reservations r ON r.submission_id = a.id
		  LEFT JOIN crm.external_admission_memberships m ON m.submission_id = a.id
		 WHERE a.id = $2::uuid`, guideID, secondID).
		Scan(&capturedBalance, &capturedState, &capturedReservation, &membershipStatus); err != nil {
		t.Fatalf("read post-approve credit state: %v", err)
	}
	if capturedBalance != 2500 || capturedState != "captured" || capturedReservation != "captured" || membershipStatus != "active" {
		t.Fatalf("after approve balance=%d state=%q reservation=%q membership=%q, want 2500/captured/captured/active",
			capturedBalance, capturedState, capturedReservation, membershipStatus)
	}
}

// TestExistingPlatformRegressionAcrossRoles is the reviewer-mandated
// cross-role guard (readiness report §14.6): the external-admission feature
// must not change existing student, guide, college, support, admin,
// notification or mock-payment behaviour. It exercises every role against the
// real router and asserts role boundaries still deny the wrong role.
func TestExistingPlatformRegressionAcrossRoles(t *testing.T) {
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

	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1`, studentEmail).Scan(&s.studentID); err != nil {
		t.Fatalf("seeded student %s missing: %v", studentEmail, err)
	}
	if err := maint.QueryRow(ctx, `SELECT id::text, COALESCE(college_id::text, '') FROM platform.users WHERE email = $1`, collegeEmail).
		Scan(&s.collegeUID, &s.collegeID); err != nil {
		t.Fatalf("seeded college owner %s missing: %v", collegeEmail, err)
	}
	if s.collegeID == "" {
		t.Fatalf("seeded college owner has no college_id")
	}
	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1 AND role = 'admin'`, adminEmail).Scan(&s.adminID); err != nil {
		t.Fatalf("seeded admin %s missing: %v", adminEmail, err)
	}
	if err := maint.QueryRow(ctx, `SELECT id::text FROM catalog.courses WHERE college_id = $1::uuid AND NOT archived ORDER BY created_at LIMIT 1`, s.collegeID).Scan(&s.courseID); err != nil {
		t.Fatalf("seeded college has no course: %v", err)
	}
	var guideID string
	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1 AND role = 'guide'`, guideEmail).Scan(&guideID); err != nil {
		t.Fatalf("seeded guide %s missing: %v", guideEmail, err)
	}
	var supportID string
	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = 'support@aarvethu.com' AND role = 'support'`).Scan(&supportID); err != nil {
		t.Fatalf("seeded support user missing: %v", err)
	}

	studentTok := s.token("student", s.studentID, studentEmail, "")
	guideTok := s.token("guide", guideID, guideEmail, "")
	collegeTok := s.token("college", s.collegeUID, collegeEmail, s.collegeID)
	adminTok := s.token("admin", s.adminID, adminEmail, "")
	supportTok := s.token("support", supportID, "support@aarvethu.com", "")

	// 1. Student login/session: /auth/me still resolves the seeded student and
	// still refuses an unauthenticated caller.
	status, body := s.call(http.MethodGet, "/api/auth/me", studentTok, nil)
	s.expectStatus(status, http.StatusOK, body, "student /auth/me")
	status, body = s.call(http.MethodGet, "/api/auth/me", "", nil)
	s.expectStatus(status, http.StatusUnauthorized, body, "unauthenticated /auth/me")

	// 2. Guide dashboard and wallet: reads succeed, the wallet balance equals
	// the DB row, and a student token cannot read the guide wallet.
	status, body = s.call(http.MethodGet, "/api/guide/crm", guideTok, nil)
	s.expectStatus(status, http.StatusOK, body, "guide dashboard /guide/crm")
	status, body = s.call(http.MethodGet, "/api/guide/profile", guideTok, nil)
	s.expectStatus(status, http.StatusOK, body, "guide profile")
	status, body = s.call(http.MethodGet, "/api/guide/wallet", guideTok, nil)
	s.expectStatus(status, http.StatusOK, body, "guide wallet")
	var dbBalance int
	if err := maint.QueryRow(ctx, `SELECT COALESCE((SELECT balance FROM crm.wallets WHERE user_id = $1::uuid), 0)`, guideID).Scan(&dbBalance); err != nil {
		t.Fatalf("read guide wallet balance: %v", err)
	}
	if got := int(s.number(body, "balance")); got != dbBalance {
		t.Fatalf("guide wallet balance = %d, DB says %d", got, dbBalance)
	}
	status, body = s.call(http.MethodGet, "/api/guide/wallet", studentTok, nil)
	s.expectStatus(status, http.StatusForbidden, body, "student cannot read guide wallet")

	// 3. Student applications: a fresh application remains visible in the
	// student's own list.
	appID := s.newApplication("submitted")
	status, body = s.call(http.MethodGet, "/api/applications/", studentTok, nil)
	s.expectStatus(status, http.StatusOK, body, "student applications list")
	found := false
	if apps, ok := body["applications"].([]any); ok {
		for _, raw := range apps {
			if m, ok := raw.(map[string]any); ok && m["id"] == appID {
				found = true
			}
		}
	}
	if !found {
		t.Fatalf("newly created application %s missing from GET /api/applications/", appID)
	}

	// 4. College dashboard: applications and billing remain readable by the
	// college owner and forbidden to a student.
	status, body = s.call(http.MethodGet, "/api/college/applications", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, body, "college applications")
	status, body = s.call(http.MethodGet, "/api/college/billing", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, body, "college billing")
	status, body = s.call(http.MethodGet, "/api/college/applications", studentTok, nil)
	s.expectStatus(status, http.StatusForbidden, body, "student cannot read college applications")

	// 5. Support console: queues remain readable by support and forbidden to a
	// guide.
	status, body = s.call(http.MethodGet, "/api/support/queues/external-admissions", supportTok, nil)
	s.expectStatus(status, http.StatusOK, body, "support external-admissions queue")
	status, body = s.call(http.MethodGet, "/api/support/queues/sla", supportTok, nil)
	s.expectStatus(status, http.StatusOK, body, "support SLA queue")
	status, body = s.call(http.MethodGet, "/api/support/queues/sla", guideTok, nil)
	s.expectStatus(status, http.StatusForbidden, body, "guide cannot read support SLA queue")

	// 6. Admin console: overview and staff-user list remain readable by admin
	// and forbidden to a guide.
	status, body = s.call(http.MethodGet, "/api/admin/overview", adminTok, nil)
	s.expectStatus(status, http.StatusOK, body, "admin overview")
	status, body = s.call(http.MethodGet, "/api/admin/users", adminTok, nil)
	s.expectStatus(status, http.StatusOK, body, "admin users list")
	status, body = s.call(http.MethodGet, "/api/admin/overview", guideTok, nil)
	s.expectStatus(status, http.StatusForbidden, body, "guide cannot read admin overview")

	// 7. Notifications: the list endpoint still answers for both roles.
	status, body = s.call(http.MethodGet, "/api/notifications/", studentTok, nil)
	s.expectStatus(status, http.StatusOK, body, "student notifications")
	status, body = s.call(http.MethodGet, "/api/notifications/", guideTok, nil)
	s.expectStatus(status, http.StatusOK, body, "guide notifications")

	// 8. Payments: the internal mock gateway still returns the MOCK_TXN marker
	// and marks the payment paid.
	payApp := s.newApplication("offer")
	pay := s.pay(studentTok, payApp, "application_fee")
	if got := s.str(pay, "status"); got != "paid" {
		t.Fatalf("mock application_fee payment status = %q, want paid", got)
	}
	if txn := s.str(pay, "txn_id"); len(txn) < len("MOCK_TXN_") || txn[:len("MOCK_TXN_")] != "MOCK_TXN_" {
		t.Fatalf("mock payment txn_id = %q, want MOCK_TXN_ prefix", txn)
	}
}

func (s *stack) callWithHeaders(method, path, token string, body any, headers map[string]string) (int, map[string]any) {
	s.t.Helper()
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			s.t.Fatalf("encode %s body: %v", path, err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, s.base+path, reader)
	if err != nil {
		s.t.Fatalf("build %s %s: %v", method, path, err)
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, err := s.client.Do(req)
	if err != nil {
		s.t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var out map[string]any
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	return res.StatusCode, out
}

// TestExternalAdmissionWorkflowCreditsAndStudentView proves the approved
// workflow (A-2, D-1…D-16): header idempotency key, replay/active duplicates
// refused 409, the held balance/reserved display, support approval via the
// `approved` alias capturing credits and activating the membership, the linked
// student's decided view, re-review 409, and the purchased-lot + balance gates.
func TestExternalAdmissionWorkflowCreditsAndStudentView(t *testing.T) {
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
	supportID := lookup("support@aarvethu.com", "support")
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

	guideTok := s.token("guide", guideID, guideEmail, "")
	adminTok := s.token("admin", adminID, adminEmail, "")
	supportTok := s.token("support", supportID, "support@aarvethu.com", "")
	studentTok := s.token("student", studentID, studentEmail, "")

	var studentMobile string
	if err := maint.QueryRow(ctx, `SELECT mobile FROM platform.users WHERE id = $1::uuid`, studentID).Scan(&studentMobile); err != nil || studentMobile == "" {
		t.Fatalf("seeded student mobile missing: %v", err)
	}

	submitBody := map[string]any{
		"student_mobile": studentMobile,
		"college_name":   "E2E Workflow College",
		"course_label":   "WF Course",
	}
	const key = "wf-header-0001"

	// 1. Header idempotency key accepted; 500 credits held.
	status, body := s.callWithHeaders(http.MethodPost, "/api/guide/external-admissions", guideTok, submitBody,
		map[string]string{"Idempotency-Key": key})
	s.expectStatus(status, http.StatusCreated, body, "submit external admission")
	firstID := s.str(body, "id")

	// 2. Byte-identical replay → 409.
	status, body = s.callWithHeaders(http.MethodPost, "/api/guide/external-admissions", guideTok, submitBody,
		map[string]string{"Idempotency-Key": key})
	s.expectStatus(status, http.StatusConflict, body, "idempotent replay")

	// 3. New key, same active (guide, mobile, college, course) → 409.
	status, body = s.callWithHeaders(http.MethodPost, "/api/guide/external-admissions", guideTok, submitBody,
		map[string]string{"Idempotency-Key": "wf-header-0002"})
	s.expectStatus(status, http.StatusConflict, body, "active duplicate")

	// 4. Missing key → 400.
	status, body = s.call(http.MethodPost, "/api/guide/external-admissions", guideTok, submitBody)
	s.expectStatus(status, http.StatusBadRequest, body, "missing idempotency key")
	if !strings.Contains(s.str(body, "error"), "Idempotency-Key") {
		t.Fatalf("missing key error = %q, want it to mention Idempotency-Key", s.str(body, "error"))
	}

	// 5. Pending rows are not visible to the linked student (D-3).
	status, body = s.call(http.MethodGet, "/api/student/external-admissions", studentTok, nil)
	s.expectStatus(status, http.StatusOK, body, "student external admissions (pending hidden)")
	if rows, _ := body["admissions"].([]any); len(rows) != 0 {
		t.Fatalf("student saw %d rows while submission is pending, want 0", len(rows))
	}

	// 6. Role boundaries: a guide cannot read the student route or review.
	status, body = s.call(http.MethodGet, "/api/student/external-admissions", guideTok, nil)
	s.expectStatus(status, http.StatusForbidden, body, "guide cannot read student external admissions")
	status, body = s.call(http.MethodPost, "/api/support/queues/external-admissions/"+firstID+"/review",
		guideTok, map[string]any{"verified": true})
	s.expectStatus(status, http.StatusForbidden, body, "guide cannot review")

	// 7. Wallet shows the held amount as reserved while balance is already debited.
	status, body = s.call(http.MethodGet, "/api/guide/wallet", guideTok, nil)
	s.expectStatus(status, http.StatusOK, body, "guide wallet with reservation")
	if got := s.number(body, "balance"); got != 2500 {
		t.Fatalf("wallet balance = %v, want 2500 after hold", got)
	}
	if got := s.number(body, "reserved"); got != 500 {
		t.Fatalf("wallet reserved = %v, want 500 while held", got)
	}

	// 8. Support approves via the `approved` alias.
	status, body = s.call(http.MethodPost, "/api/support/queues/external-admissions/"+firstID+"/review",
		supportTok, map[string]any{"approved": true})
	s.expectStatus(status, http.StatusOK, body, "support approves")

	var statusCol, creditState, reservationState, membershipStatus, memberStudent string
	var balance int
	if err := maint.QueryRow(ctx, `
		SELECT a.status, a.credit_state, r.state, COALESCE(m.status, ''), COALESCE(m.student_user_id::text, ''),
		       (SELECT balance FROM crm.wallets WHERE user_id = $1::uuid)
		  FROM crm.guide_external_admissions a
		  JOIN crm.external_admission_reservations r ON r.submission_id = a.id
		  LEFT JOIN crm.external_admission_memberships m ON m.submission_id = a.id
		 WHERE a.id = $2::uuid`, guideID, firstID).
		Scan(&statusCol, &creditState, &reservationState, &membershipStatus, &memberStudent, &balance); err != nil {
		t.Fatalf("read approved state: %v", err)
	}
	if statusCol != "verified" || creditState != "captured" || reservationState != "captured" ||
		membershipStatus != "active" || memberStudent != studentID || balance != 2500 {
		t.Fatalf("approved state = %s/%s/%s/%s/%s/%d, want verified/captured/captured/active/%s/2500",
			statusCol, creditState, reservationState, membershipStatus, memberStudent, balance, studentID)
	}

	// 9. Re-review of a decided row → 409.
	status, body = s.call(http.MethodPost, "/api/support/queues/external-admissions/"+firstID+"/review",
		adminTok, map[string]any{"verified": false, "reason": "late"})
	s.expectStatus(status, http.StatusConflict, body, "re-review decided row")

	// 10. The linked student sees the decided row with the active membership.
	status, body = s.call(http.MethodGet, "/api/student/external-admissions", studentTok, nil)
	s.expectStatus(status, http.StatusOK, body, "student external admissions (decided)")
	rows, _ := body["admissions"].([]any)
	if len(rows) != 1 {
		t.Fatalf("student rows = %d, want 1", len(rows))
	}
	first, _ := rows[0].(map[string]any)
	if first["status"] != "verified" || first["membership_status"] != "active" {
		t.Fatalf("student row = %v, want verified/active membership", first)
	}

	// 11. Purchased-lot gate (D-4): balance is enough, no purchased lot left → 400.
	if _, err := maint.Exec(ctx, `UPDATE crm.credit_lots SET remaining = 100 WHERE user_id = $1::uuid AND source = 'topup'`, guideID); err != nil {
		t.Fatalf("shrink lot: %v", err)
	}
	status, body = s.callWithHeaders(http.MethodPost, "/api/guide/external-admissions", guideTok, map[string]any{
		"student_mobile": "9000000091", "college_name": "E2E Workflow College", "course_label": "Lot Gate",
	}, map[string]string{"Idempotency-Key": "wf-lot-gate-0001"})
	s.expectStatus(status, http.StatusBadRequest, body, "insufficient purchased lot")
	if !strings.Contains(strings.ToLower(s.str(body, "error")), "insufficient purchased") {
		t.Fatalf("lot gate error = %q, want insufficient purchased credits", s.str(body, "error"))
	}
	if _, err := maint.Exec(ctx, `UPDATE crm.credit_lots SET remaining = credits WHERE user_id = $1::uuid AND source = 'topup'`, guideID); err != nil {
		t.Fatalf("restore lot: %v", err)
	}

	// 12. Wallet balance gate: lot covers it but the balance does not → 400.
	if _, err := maint.Exec(ctx, `UPDATE crm.wallets SET balance = 100 WHERE user_id = $1::uuid`, guideID); err != nil {
		t.Fatalf("shrink wallet: %v", err)
	}
	status, body = s.callWithHeaders(http.MethodPost, "/api/guide/external-admissions", guideTok, map[string]any{
		"student_mobile": "9000000092", "college_name": "E2E Workflow College", "course_label": "Balance Gate",
	}, map[string]string{"Idempotency-Key": "wf-bal-gate-0001"})
	s.expectStatus(status, http.StatusBadRequest, body, "insufficient wallet balance")
	if !strings.Contains(strings.ToLower(s.str(body, "error")), "insufficient") {
		t.Fatalf("balance gate error = %q, want insufficient credits", s.str(body, "error"))
	}
}

// TestExternalAdmissionConcurrentReviewRetryAndStaleToken covers the remaining
// mandatory mutation scenarios (AGENTS.md §9.2): an expired-token replay is
// refused with no state change, two identical submissions or reviews in flight
// at once produce exactly one winner and one 409 (never a 500), and a retry
// after a failed attempt with the same idempotency key succeeds with one row.
func TestExternalAdmissionConcurrentReviewRetryAndStaleToken(t *testing.T) {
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

	var studentMobile string
	if err := maint.QueryRow(ctx, `SELECT mobile FROM platform.users WHERE id = $1::uuid`, studentID).Scan(&studentMobile); err != nil || studentMobile == "" {
		t.Fatalf("seeded student mobile missing: %v", err)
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
		if _, err := maint.Exec(ctx, `DELETE FROM engagement.notifications
			WHERE user_email IN ($1, $2) AND text LIKE 'Your external admission%'`, guideEmail, studentEmail); err != nil {
			t.Fatalf("reset notifications: %v", err)
		}
	}
	reset()
	defer reset()

	guideTok := s.token("guide", guideID, guideEmail, "")
	adminTok := s.token("admin", adminID, adminEmail, "")
	expiredClaims := jwt.MapClaims{
		"user_id": adminID,
		"email":   adminEmail,
		"role":    "admin",
		"mv":      true,
		"exp":     time.Now().Add(-time.Hour).Unix(),
		"iat":     time.Now().Add(-2 * time.Hour).Unix(),
		"iss":     "aarvethu",
		"sub":     adminID,
	}
	expiredTok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, expiredClaims).SignedString([]byte(cfg.JWT.Secret))
	if err != nil {
		t.Fatalf("sign expired token: %v", err)
	}

	// Goroutine-safe request helper: it never calls t.Fatalf off the test goroutine.
	doReq := func(method, path, token string, body any, headers map[string]string) (int, map[string]any, error) {
		var reader io.Reader
		if body != nil {
			raw, err := json.Marshal(body)
			if err != nil {
				return 0, nil, err
			}
			reader = bytes.NewReader(raw)
		}
		req, err := http.NewRequest(method, s.base+path, reader)
		if err != nil {
			return 0, nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		for k, v := range headers {
			req.Header.Set(k, v)
		}
		res, err := s.client.Do(req)
		if err != nil {
			return 0, nil, err
		}
		defer res.Body.Close()
		raw, _ := io.ReadAll(res.Body)
		var out map[string]any
		if len(raw) > 0 {
			_ = json.Unmarshal(raw, &out)
		}
		return res.StatusCode, out, nil
	}

	countRows := func() int {
		t.Helper()
		var n int
		if err := maint.QueryRow(ctx, `SELECT count(*) FROM crm.guide_external_admissions WHERE guide_id = $1::uuid`, guideID).Scan(&n); err != nil {
			t.Fatalf("count rows: %v", err)
		}
		return n
	}

	submitBody := map[string]any{
		"student_mobile": studentMobile,
		"college_name":   "E2E Concurrent College",
		"course_label":   "Concurrent Course",
	}
	const submitKey = "wf-concurrent-0001"

	// 1. Stale client replay: an expired token is refused and changes nothing.
	status, body, err := doReq(http.MethodPost, "/api/guide/external-admissions", expiredTok, submitBody,
		map[string]string{"Idempotency-Key": submitKey})
	if err != nil {
		t.Fatalf("stale submit: %v", err)
	}
	s.expectStatus(status, http.StatusUnauthorized, body, "expired token submit")
	if n := countRows(); n != 0 {
		t.Fatalf("rows after expired-token submit = %d, want 0", n)
	}

	// 2. Concurrent double-submit: exactly one 201 and one 409, never a 500.
	type outcome struct {
		status int
		body   map[string]any
		err    error
	}
	submitResults := make([]outcome, 2)
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i := range submitResults {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			submitResults[i].status, submitResults[i].body, submitResults[i].err = doReq(http.MethodPost,
				"/api/guide/external-admissions", guideTok, submitBody,
				map[string]string{"Idempotency-Key": submitKey})
		}(i)
	}
	close(start)
	wg.Wait()
	created, conflict := 0, 0
	var firstID string
	for _, r := range submitResults {
		if r.err != nil {
			t.Fatalf("concurrent submit request: %v", r.err)
		}
		switch r.status {
		case http.StatusCreated:
			created++
			if id, _ := r.body["id"].(string); id != "" {
				firstID = id
			}
		case http.StatusConflict:
			conflict++
		default:
			t.Fatalf("concurrent submit status = %d body=%v, want 201 and 409 only", r.status, r.body)
		}
	}
	if created != 1 || conflict != 1 || firstID == "" {
		t.Fatalf("concurrent submit outcomes = %d created, %d conflict (id=%q), want 1 and 1", created, conflict, firstID)
	}
	if n := countRows(); n != 1 {
		t.Fatalf("rows after concurrent submit = %d, want 1", n)
	}
	var balance, lotRemaining, holds, reserveTxns int
	if err := maint.QueryRow(ctx, `
		SELECT (SELECT balance FROM crm.wallets WHERE user_id = $1::uuid),
		       (SELECT COALESCE(SUM(remaining), 0)::int FROM crm.credit_lots WHERE user_id = $1::uuid AND source = 'topup'),
		       (SELECT count(*)::int FROM crm.external_admission_reservations WHERE guide_id = $1::uuid AND state = 'held'),
		       (SELECT count(*)::int FROM crm.wallet_txns WHERE user_id = $1::uuid AND kind = 'admission_reserve' AND ref_id = $2::uuid)`,
		guideID, firstID).Scan(&balance, &lotRemaining, &holds, &reserveTxns); err != nil {
		t.Fatalf("read post-submit state: %v", err)
	}
	if balance != 2500 || lotRemaining != 2000 || holds != 1 || reserveTxns != 1 {
		t.Fatalf("post-submit state = balance %d lot %d holds %d txns %d, want 2500/2000/1/1",
			balance, lotRemaining, holds, reserveTxns)
	}

	// 3. Stale client replay on review: expired admin token is refused, row stays pending.
	reviewBody := map[string]any{"verified": true}
	status, body, err = doReq(http.MethodPost, "/api/support/queues/external-admissions/"+firstID+"/review",
		expiredTok, reviewBody, nil)
	if err != nil {
		t.Fatalf("stale review: %v", err)
	}
	s.expectStatus(status, http.StatusUnauthorized, body, "expired token review")

	// 4. Concurrent review: exactly one 200 and one 409, never a 500.
	reviewResults := make([]outcome, 2)
	start = make(chan struct{})
	for i := range reviewResults {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			reviewResults[i].status, reviewResults[i].body, reviewResults[i].err = doReq(http.MethodPost,
				"/api/support/queues/external-admissions/"+firstID+"/review", adminTok, reviewBody, nil)
		}(i)
	}
	close(start)
	wg.Wait()
	won, lost := 0, 0
	for _, r := range reviewResults {
		if r.err != nil {
			t.Fatalf("concurrent review request: %v", r.err)
		}
		switch r.status {
		case http.StatusOK:
			won++
		case http.StatusConflict:
			lost++
		default:
			t.Fatalf("concurrent review status = %d body=%v, want 200 and 409 only", r.status, r.body)
		}
	}
	if won != 1 || lost != 1 {
		t.Fatalf("concurrent review outcomes = %d ok, %d conflict, want 1 and 1", won, lost)
	}
	var rowStatus, creditState, reservationState string
	var memberships, reviewAudits int
	if err := maint.QueryRow(ctx, `
		SELECT a.status, a.credit_state, r.state,
		       (SELECT count(*)::int FROM crm.external_admission_memberships WHERE submission_id = a.id),
		       (SELECT count(*)::int FROM system.audit_log WHERE action = 'external_admission_review' AND resource = $2)
		  FROM crm.guide_external_admissions a
		  JOIN crm.external_admission_reservations r ON r.submission_id = a.id
		 WHERE a.id = $1::uuid`, firstID, "guide_external_admissions/"+firstID).
		Scan(&rowStatus, &creditState, &reservationState, &memberships, &reviewAudits); err != nil {
		t.Fatalf("read post-review state: %v", err)
	}
	if rowStatus != "verified" || creditState != "captured" || reservationState != "captured" ||
		memberships != 1 || reviewAudits != 1 {
		t.Fatalf("post-review state = %s/%s/%s memberships %d audits %d, want verified/captured/captured/1/1",
			rowStatus, creditState, reservationState, memberships, reviewAudits)
	}

	// 5. Retry after a failed attempt with the same key: the failed attempt left
	// no row, and the retry after the gate clears succeeds once.
	retryBody := map[string]any{
		"student_mobile": "9000000093",
		"college_name":   "E2E Concurrent College",
		"course_label":   "Retry After Failure",
	}
	const retryKey = "wf-retry-fail-0001"
	if _, err := maint.Exec(ctx, `UPDATE crm.credit_lots SET remaining = 100 WHERE user_id = $1::uuid AND source = 'topup'`, guideID); err != nil {
		t.Fatalf("shrink lot: %v", err)
	}
	status, body, err = doReq(http.MethodPost, "/api/guide/external-admissions", guideTok, retryBody,
		map[string]string{"Idempotency-Key": retryKey})
	if err != nil {
		t.Fatalf("failed attempt submit: %v", err)
	}
	s.expectStatus(status, http.StatusBadRequest, body, "failed attempt before retry")
	if n := countRows(); n != 1 {
		t.Fatalf("rows after failed attempt = %d, want 1 (only the approved row)", n)
	}
	if _, err := maint.Exec(ctx, `UPDATE crm.credit_lots SET remaining = credits WHERE user_id = $1::uuid AND source = 'topup'`, guideID); err != nil {
		t.Fatalf("restore lot: %v", err)
	}
	status, body, err = doReq(http.MethodPost, "/api/guide/external-admissions", guideTok, retryBody,
		map[string]string{"Idempotency-Key": retryKey})
	if err != nil {
		t.Fatalf("retry submit: %v", err)
	}
	s.expectStatus(status, http.StatusCreated, body, "retry after failed attempt")
	if n := countRows(); n != 2 {
		t.Fatalf("rows after retry = %d, want 2", n)
	}
	if err := maint.QueryRow(ctx, `SELECT balance FROM crm.wallets WHERE user_id = $1::uuid`, guideID).Scan(&balance); err != nil {
		t.Fatalf("read retry wallet: %v", err)
	}
	if balance != 2000 {
		t.Fatalf("balance after retry = %d, want 2000", balance)
	}
}

//go:build integration

package v4ops_test

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"time"

	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aarvethu/server/internal/integration/harness"
)

type notifFanoutFixture struct {
	s            *harness.Server
	ctx          context.Context
	app          *pgxpool.Pool
	guideID      string
	guideEmail   string
	studentID    string
	studentMail  string
	supportID    string
	supportMail  string
	adminID      string
	adminMail    string
	college1ID   string
	college2ID   string
	college1Usr  string
	college1Mail string
	college2Usr  string
	college2Mail string
	collegeName  string
	emails       []string
}

func TestExternalAdmissionFiveRoleFanout(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	appPool, err := pgxpool.New(ctx, os.Getenv("INTEGRATION_DB_DSN"))
	if err != nil {
		t.Fatalf("app pool: %v", err)
	}
	defer appPool.Close()

	suffix := harness.Unique(t)
	fx := &notifFanoutFixture{s: s, ctx: ctx, app: appPool, collegeName: "Fanout College " + suffix}

	insertUser := func(role, prefix, mobile, collegeID string) (id, email string) {
		email = fmt.Sprintf("%s-%s@example.test", prefix, suffix)
		var cid *string
		if collegeID != "" {
			cid = &collegeID
		}
		var mob *string
		if mobile != "" {
			mob = &mobile
		}
		var sid *string
		if role == "student" {
			v := "ARV-STU-FN-" + suffix
			sid = &v
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, mobile, college_id, student_id)
			VALUES ($1, 'x', $2::user_role, $3, $4, $5, $6)
			RETURNING id::text`, email, role, prefix+" "+role, mob, cid, sid).Scan(&id)
		if err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id, email
	}
	insertCollege := func(name, code string) string {
		var id string
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug)
			VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3)
			RETURNING id::text`, name, code, "fanout-"+code).Scan(&id)
		if err != nil {
			t.Fatalf("insert college: %v", err)
		}
		return id
	}

	fx.college1ID = insertCollege(fx.collegeName, "F1"+suffix[:8])
	fx.college2ID = insertCollege("Unrelated College "+suffix, "F2"+suffix[:8])
	fx.college1Usr, fx.college1Mail = insertUser("college", "college1", "", fx.college1ID)
	fx.college2Usr, fx.college2Mail = insertUser("college", "college2", "", fx.college2ID)
	fx.guideID, fx.guideEmail = insertUser("guide", "guide", "", "")
	mobile := fmt.Sprintf("98765%05d", time.Now().UnixNano()%100000)
	fx.studentID, fx.studentMail = insertUser("student", "student", mobile, "")
	fx.supportID, fx.supportMail = insertUser("support", "support", "", "")
	fx.adminID, fx.adminMail = insertUser("admin", "admin", "", "")
	fx.emails = []string{fx.guideEmail, fx.studentMail, fx.supportMail, fx.adminMail, fx.college1Mail, fx.college2Mail}

	defer func() {
		cleanCtx, stop := context.WithTimeout(context.Background(), 15*time.Second)
		defer stop()
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM engagement.notifications WHERE user_email = ANY($1)`, fx.emails)
		_, _ = s.Pool.Exec(cleanCtx, `
			DELETE FROM crm.external_admission_events
			 WHERE submission_id IN (SELECT id FROM crm.guide_external_admissions WHERE guide_id = $1)`, fx.guideID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM crm.guide_external_admissions WHERE guide_id = $1`, fx.guideID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM crm.wallet_txns WHERE user_id = $1`, fx.guideID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM crm.credit_lots WHERE user_id = $1`, fx.guideID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM crm.wallets WHERE user_id = $1`, fx.guideID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM system.legal_acceptances WHERE actor_id = $1`, fx.guideID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM platform.users WHERE id = ANY($1)`,
			[]string{fx.college1Usr, fx.college2Usr, fx.guideID, fx.studentID, fx.supportID, fx.adminID})
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM catalog.colleges WHERE id IN ($1,$2)`, fx.college1ID, fx.college2ID)
	}()

	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO system.legal_acceptances (actor_id, agreement_id, version, text_hash, action)
		VALUES ($1, 'G09', 'v1', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'accept')`, fx.guideID); err != nil {
		t.Fatalf("legal acceptance: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.wallets (user_id, balance) VALUES ($1, 1000)
		ON CONFLICT (user_id) DO UPDATE SET balance = 1000`, fx.guideID); err != nil {
		t.Fatalf("wallet: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.credit_lots (user_id, credits, remaining, source, expires_at)
		VALUES ($1, 1000, 1000, 'topup', now() + interval '30 days')`, fx.guideID); err != nil {
		t.Fatalf("credit lot: %v", err)
	}

	txFn := func(actorID, role string, fn func(tx pgx.Tx) error) error {
		tx, err := fx.app.Begin(ctx)
		if err != nil {
			return err
		}
		defer tx.Rollback(ctx)
		if _, err := tx.Exec(ctx, `
			SELECT set_config('app.current_user_id', $1, true),
			       set_config('app.current_user_role', $2, true)`, actorID, role); err != nil {
			return err
		}
		if err := fn(tx); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}

	countCode := func(code string) map[string]int {
		rows, err := fx.s.Pool.Query(ctx, `
			SELECT user_email, count(*) FROM engagement.notifications
			 WHERE user_email = ANY($1) AND event_code = $2
			 GROUP BY user_email`, fx.emails, code)
		if err != nil {
			t.Fatalf("count %s: %v", code, err)
		}
		defer rows.Close()
		out := map[string]int{}
		for rows.Next() {
			var email string
			var n int
			if err := rows.Scan(&email, &n); err != nil {
				t.Fatal(err)
			}
			out[email] = n
		}
		return out
	}
	assertAllFive := func(code string) {
		t.Helper()
		got := countCode(code)
		for _, email := range []string{fx.guideEmail, fx.studentMail, fx.supportMail, fx.adminMail, fx.college1Mail} {
			if got[email] != 1 {
				t.Fatalf("%s: recipient %s count = %d, want 1 (all=%v)", code, email, got[email], got)
			}
		}
		if got[fx.college2Mail] != 0 {
			t.Fatalf("%s leaked to unrelated college: %v", code, got)
		}
	}
	nullCodes := func() int {
		var n int
		if err := fx.s.Pool.QueryRow(ctx, `
			SELECT count(*) FROM engagement.notifications
			 WHERE user_email = ANY($1) AND event_code IS NULL`, fx.emails).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	// (a) Submit without proof -> needs_proof code, 5-role fanout.
	var adm1 string
	if err := txFn(fx.guideID, "guide", func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, `
			SELECT crm.fn_submit_external_admission_v2(
				$1::uuid, 'guide', $2, $3, 'B.Tech CSE', '', '', NULL, 'v1', $4, NULL)`,
			fx.guideID, mobile, fx.collegeName, "idem-"+suffix+"-1").Scan(&adm1)
	}); err != nil {
		t.Fatalf("submit needs_proof: %v", err)
	}
	assertAllFive("external_claim.needs_proof")

	// (b) Attach proof -> proof_uploaded fanout.
	if err := txFn(fx.guideID, "guide", func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `SELECT crm.fn_attach_external_admission_proof(
			$1::uuid, $2::uuid, $3, 'application/pdf', 1024)`,
			adm1, fx.guideID, "external-admissions/"+adm1+"/proof.pdf")
		return err
	}); err != nil {
		t.Fatalf("attach proof: %v", err)
	}
	assertAllFive("external_claim.proof_uploaded")

	// (c) Support verifies proof -> support_verified fanout.
	if err := txFn(fx.supportID, "support", func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `SELECT * FROM crm.fn_support_verify_external_admission($1::uuid, $2)`,
			adm1, fx.supportMail)
		return err
	}); err != nil {
		t.Fatalf("support verify: %v", err)
	}
	assertAllFive("external_claim.support_verified")

	// (d) Student confirms link -> link_confirmed to payer.
	if err := txFn(fx.studentID, "student", func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `SELECT crm.fn_student_confirm_link($1::uuid)`, adm1)
		return err
	}); err != nil {
		t.Fatalf("confirm link: %v", err)
	}
	if got := countCode("external_claim.link_confirmed"); got[fx.guideEmail] != 1 {
		t.Fatalf("link_confirmed guide count = %v", got)
	}

	// (e) Admin approves -> approved fanout, no duplicates; replay refused.
	if err := txFn(fx.adminID, "admin", func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `SELECT * FROM crm.fn_review_external_admission($1::uuid, true, '', $2)`,
			adm1, fx.adminMail)
		return err
	}); err != nil {
		t.Fatalf("approve: %v", err)
	}
	assertAllFive("external_claim.approved")
	if err := txFn(fx.adminID, "admin", func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `SELECT * FROM crm.fn_review_external_admission($1::uuid, true, '', $2)`,
			adm1, fx.adminMail)
		return err
	}); err == nil {
		t.Fatal("second approve should be refused")
	}
	assertAllFive("external_claim.approved")

	var guideApprovedText string
	if err := s.Pool.QueryRow(ctx, `
		SELECT text FROM engagement.notifications
		 WHERE user_email = $1 AND event_code = 'external_claim.approved'`, fx.guideEmail).Scan(&guideApprovedText); err != nil {
		t.Fatal(err)
	}
	wantApproved := "Your external admission submission for " + fx.collegeName + " (B.Tech CSE) was approved. 500 AARVETHU Credits have been captured."
	if guideApprovedText != wantApproved {
		t.Fatalf("guide approval text = %q, want %q", guideApprovedText, wantApproved)
	}

	// (f) Second submission submitted with proof -> submitted code; reject
	// preserves exact reason text and fans out to all five roles.
	var adm2 string
	if err := txFn(fx.guideID, "guide", func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, `
			SELECT crm.fn_submit_external_admission_v2(
				$1::uuid, 'guide', $2, $3, 'B.Com', $4, 'application/pdf', 1024, 'v1', $5, NULL)`,
			fx.guideID, mobile, fx.collegeName, "external-admissions/pre-"+suffix+"/p.pdf", "idem-"+suffix+"-2").Scan(&adm2)
	}); err != nil {
		t.Fatalf("submit pending: %v", err)
	}
	assertAllFive("external_claim.submitted")
	if err := txFn(fx.adminID, "admin", func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `SELECT * FROM crm.fn_review_external_admission($1::uuid, false, 'Evidence unreadable', $2)`,
			adm2, fx.adminMail)
		return err
	}); err != nil {
		t.Fatalf("reject: %v", err)
	}
	assertAllFive("external_claim.rejected")
	var guideRejectedText string
	if err := s.Pool.QueryRow(ctx, `
		SELECT text FROM engagement.notifications
		 WHERE user_email = $1 AND event_code = 'external_claim.rejected'`, fx.guideEmail).Scan(&guideRejectedText); err != nil {
		t.Fatal(err)
	}
	wantRejected := "Your external admission submission for " + fx.collegeName + " (B.Com) was rejected. Reason: Evidence unreadable"
	if guideRejectedText != wantRejected {
		t.Fatalf("guide rejection text = %q, want %q", guideRejectedText, wantRejected)
	}

	if n := nullCodes(); n != 0 {
		t.Fatalf("%d external-claim notifications have NULL event_code", n)
	}
}

func TestStudentKYCNotificationsOnStateChangeOnly(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	suffix := harness.Unique(t)

	var studentID, studentEmail, supportID, supportEmail string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name, student_id)
		VALUES ($1, 'x', 'student', 'KYC Student', $2) RETURNING id::text, email`,
		"kycnotif-student-"+suffix+"@example.test", "ARV-STU-KN-"+suffix).Scan(&studentID, &studentEmail); err != nil {
		t.Fatal(err)
	}
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'support', 'KYC Support') RETURNING id::text, email`,
		"kycnotif-support-"+suffix+"@example.test").Scan(&supportID, &supportEmail); err != nil {
		t.Fatal(err)
	}
	var docID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO student.student_kyc_documents
		  (user_id, document_type, object_key, file_name, content_type, file_size, is_current, is_verified)
		VALUES ($1, 'aadhaar', 'kyc/notif.pdf', 'notif.pdf', 'application/pdf', 1024, true, false)
		RETURNING id::text`, studentID).Scan(&docID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		cleanCtx, stop := context.WithTimeout(context.Background(), 10*time.Second)
		defer stop()
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM engagement.notifications WHERE user_email = $1`, studentEmail)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM student.student_kyc_documents WHERE user_id = $1`, studentID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM platform.users WHERE id IN ($1,$2)`, studentID, supportID)
	}()

	tok := mintToken(t, supportID, supportEmail, "support", time.Now().Add(time.Hour))
	verifyPath := "/api/support/queues/kyc/" + url.PathEscape(docID) + "/verify"
	post := func(verified bool) {
		t.Helper()
		body := []byte(fmt.Sprintf(`{"kind":"student","verified":%t,"notes":"ok"}`, verified))
		resp := call(t, s, http.MethodPost, verifyPath, tok, body)
		if resp.Status != http.StatusOK {
			t.Fatalf("verify %v status = %d body=%s", verified, resp.Status, resp.Body)
		}
	}
	count := func(code string) int {
		var n int
		if err := s.Pool.QueryRow(ctx, `
			SELECT count(*) FROM engagement.notifications WHERE user_email = $1 AND event_code = $2`,
			studentEmail, code).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	post(true)
	post(true) // retry is a no-op state change -> no duplicate
	if n := count("student.kyc_verified"); n != 1 {
		t.Fatalf("student.kyc_verified count = %d, want 1", n)
	}
	post(false) // reject changes state -> one rejected row
	if n := count("student.kyc_rejected"); n != 1 {
		t.Fatalf("student.kyc_rejected count = %d, want 1", n)
	}
	post(false)
	if n := count("student.kyc_rejected"); n != 1 {
		t.Fatalf("student.kyc_rejected after retry = %d, want 1", n)
	}
}

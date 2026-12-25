//go:build integration

package v4ops_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

func TestStudentDisputeWritesAuditRow(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	insertUser := func(role, prefix string) (id, email string) {
		email = fmt.Sprintf("%s-%s@example.test", prefix, suffix)
		var sid, mob *string
		if role == "student" {
			v := "ARV-STU-DSP-" + prefix + "-" + suffix
			sid = &v
			m := fmt.Sprintf("98765%05d", time.Now().UnixNano()%100000)
			mob = &m
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, mobile, student_id)
			VALUES ($1, 'x', $2::user_role, $3, $4, $5)
			RETURNING id::text`, email, role, prefix+" "+role, mob, sid).Scan(&id)
		if err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id, email
	}
	guideID, _ := insertUser("guide", "guide")
	studentAID, studentAEmail := insertUser("student", "studentA")
	studentBID, studentBEmail := insertUser("student", "studentB")

	mobile := fmt.Sprintf("98765%05d", time.Now().UnixNano()%100000)
	var claimID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO crm.guide_external_admissions
			(guide_id, student_mobile, college_name, course_label, status,
			 student_user_id, payer_user_id, idempotency_key)
		VALUES ($1, $2, 'Dispute Test College', 'B.Tech CSE', 'pending', $3, $1, $4)
		RETURNING id::text`, guideID, mobile, studentAID, "dispute-"+suffix).Scan(&claimID); err != nil {
		t.Fatalf("insert external admission: %v", err)
	}

	defer func() {
		cleanCtx, stop := context.WithTimeout(context.Background(), 15*time.Second)
		defer stop()
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM engagement.notifications WHERE user_email = ANY($1)`,
			[]string{studentAEmail, studentBEmail})
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM crm.external_admission_events WHERE submission_id = $1`, claimID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM crm.guide_external_admissions WHERE id = $1`, claimID)
		_, _ = s.Pool.Exec(cleanCtx, `DELETE FROM platform.users WHERE id = ANY($1)`,
			[]string{guideID, studentAID, studentBID})
	}()

	tokA := mintVerifiedStudentToken(t, studentAID, studentAEmail)
	tokB := mintVerifiedStudentToken(t, studentBID, studentBEmail)
	body, _ := json.Marshal(map[string]string{"reason": "wrong college link"})
	path := "/api/student/external-admissions/" + claimID + "/dispute"

	if res := call(t, s, http.MethodPost, path, tokB, body); res.Status != http.StatusForbidden {
		t.Fatalf("non-owner dispute status=%d body=%s, want 403", res.Status, res.Body)
	}
	if res := call(t, s, http.MethodPost, path, tokA, body); res.Status != http.StatusOK {
		t.Fatalf("owner dispute status=%d body=%s, want 200", res.Status, res.Body)
	}

	var status, disputeStatus, disputeReason string
	if err := s.Pool.QueryRow(ctx, `
		SELECT status, dispute_status, dispute_reason
		  FROM crm.guide_external_admissions WHERE id = $1`, claimID).
		Scan(&status, &disputeStatus, &disputeReason); err != nil {
		t.Fatalf("read claim: %v", err)
	}
	if status != "disputed" || disputeStatus != "open" || disputeReason != "wrong college link" {
		t.Fatalf("claim state = (%q,%q,%q), want (disputed, open, wrong college link)",
			status, disputeStatus, disputeReason)
	}

	var auditRows int
	if err := s.Pool.QueryRow(ctx, `
		SELECT count(*) FROM system.audit_log
		 WHERE user_email = $1 AND role = 'student'
		   AND action = 'external_admission.dispute'
		   AND resource = $2`, studentAEmail, "external_admission:"+claimID).Scan(&auditRows); err != nil {
		t.Fatalf("count audit rows: %v", err)
	}
	if auditRows != 1 {
		t.Fatalf("audit rows = %d, want 1", auditRows)
	}

	if res := call(t, s, http.MethodPost, path, tokA, body); res.Status != http.StatusConflict {
		t.Fatalf("repeat dispute status=%d body=%s, want 409", res.Status, res.Body)
	}
}

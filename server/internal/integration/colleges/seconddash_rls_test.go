//go:build integration

package colleges_test

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aarvethu/server/internal/integration/harness"
)

// TestSecondDashboardRLS pins migration 135 §C/§D + 136:
//   - a student sees and inserts only their own academic grievance;
//   - migration 136 lets a student attach proof while status is open, and
//     refuses the update once support resolves it;
//   - a duplicate pending NILA question (same scrubbed text) is deduplicated;
//   - legal acceptances are immutable on UPDATE.
//
// Runs under the real non-BYPASSRLS app role with per-transaction claims.
func TestSecondDashboardRLS(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	appDSN := os.Getenv("INTEGRATION_DB_DSN")
	if appDSN == "" {
		t.Fatal("INTEGRATION_DB_DSN is unset (run `make db-verify`)")
	}
	appPool, err := pgxpool.New(ctx, appDSN)
	if err != nil {
		t.Fatalf("app pool: %v", err)
	}
	defer appPool.Close()

	uniq := harness.Unique(t)
	seq := 0
	mkUser := func(role, tag string) string {
		t.Helper()
		seq++
		suffix := (time.Now().UnixNano()/1000 + int64(seq)*7919) % 1_000_000_000
		mobile := "9" + fmt.Sprintf("%09d", suffix)
		var id string
		studentID := any(nil)
		if role == "student" {
			studentID = "ARV-STU-" + tag + "-" + uniq
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, mobile, student_id)
			VALUES ($1, 'x', $2, $3, $4, $5)
			RETURNING id::text`,
			tag+"."+uniq+"@integration.test", role, "SecondDash "+tag,
			mobile, studentID).Scan(&id)
		if err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id
	}
	studentA := mkUser("student", "ga")
	studentB := mkUser("student", "gb")
	staff := mkUser("support", "gs")
	t.Cleanup(func() {
		_, _ = s.Pool.Exec(context.Background(),
			`DELETE FROM platform.users WHERE id = ANY($1::uuid[])`,
			[]string{studentA, studentB, staff})
	})

	asUser := func(role, userID string) pgx.Tx {
		t.Helper()
		tx, err := appPool.Begin(ctx)
		if err != nil {
			t.Fatalf("begin app tx: %v", err)
		}
		if _, err := tx.Exec(ctx,
			`SELECT set_config('app.current_user_role', $1, true),
			        set_config('app.current_user_id', $2, true)`, role, userID); err != nil {
			t.Fatalf("set claims: %v", err)
		}
		return tx
	}

	// Student A inserts a grievance as the student role.
	txA := asUser("student", studentA)
	var grievanceID string
	if err := txA.QueryRow(ctx, `
		INSERT INTO engagement.academic_grievances (student_user_id, subject, body)
		VALUES ($1, $2, $3) RETURNING id::text`,
		studentA, "RLS grievance "+uniq, "Full description of the academic issue.").Scan(&grievanceID); err != nil {
		t.Fatalf("student A insert grievance: %v", err)
	}
	if err := txA.Commit(ctx); err != nil {
		t.Fatalf("commit student A insert: %v", err)
	}
	// Student A cannot insert a grievance attributed to student B.
	txSpoof := asUser("student", studentA)
	if _, err := txSpoof.Exec(ctx, `
		INSERT INTO engagement.academic_grievances (student_user_id, subject, body)
		VALUES ($1, $2, $3)`, studentB, "Spoofed "+uniq, "Should be rejected by RLS."); err == nil {
		t.Errorf("student A inserted a grievance for student B: want RLS rejection")
	}
	_ = txSpoof.Rollback(ctx)

	// Student B sees nothing and cannot update student A's row.
	txB := asUser("student", studentB)
	var visible int
	if err := txB.QueryRow(ctx,
		`SELECT COUNT(*) FROM engagement.academic_grievances WHERE id = $1`, grievanceID).Scan(&visible); err != nil {
		t.Fatalf("student B select: %v", err)
	}
	if visible != 0 {
		t.Errorf("student B sees %d rows of student A's grievance, want 0", visible)
	}
	tag, err := txB.Exec(ctx, `
		UPDATE engagement.academic_grievances SET attachment_object_key = 'steal', attachment_mime = 'application/pdf'
		WHERE id = $1`, grievanceID)
	if err != nil {
		t.Fatalf("student B update: %v", err)
	}
	if tag.RowsAffected() != 0 {
		t.Errorf("student B updated %d rows of student A's grievance, want 0", tag.RowsAffected())
	}
	_ = txB.Commit(ctx)

	// Student A may attach while open (migration 136 policy).
	txA2 := asUser("student", studentA)
	tag, err = txA2.Exec(ctx, `
		UPDATE engagement.academic_grievances
		   SET attachment_object_key = 'academic-grievances/' || $1 || '/proof.pdf',
		       attachment_mime = 'application/pdf', attachment_size_bytes = 1024
		 WHERE id = $1`, grievanceID)
	if err != nil {
		t.Fatalf("student A attach while open: %v", err)
	}
	if tag.RowsAffected() != 1 {
		t.Errorf("student A attach rows affected = %d, want 1", tag.RowsAffected())
	}
	_ = txA2.Commit(ctx)

	// Support resolves the grievance; then student A may no longer update it.
	txS := asUser("support", staff)
	if _, err := txS.Exec(ctx, `
		UPDATE engagement.academic_grievances
		   SET status = 'resolved', resolution_note = 'Reviewed and closed.', resolved_at = now()
		 WHERE id = $1`, grievanceID); err != nil {
		t.Fatalf("support resolve grievance: %v", err)
	}
	if err := txS.Commit(ctx); err != nil {
		t.Fatalf("commit support resolve: %v", err)
	}
	txA3 := asUser("student", studentA)
	tag, err = txA3.Exec(ctx, `
		UPDATE engagement.academic_grievances SET attachment_object_key = 'after-close'
		 WHERE id = $1`, grievanceID)
	if err != nil {
		t.Fatalf("student A update after resolve: %v", err)
	}
	if tag.RowsAffected() != 0 {
		t.Errorf("student A updated resolved grievance rows = %d, want 0", tag.RowsAffected())
	}
	_ = txA3.Commit(ctx)

	// NILA unanswered dedupe: same scrubbed question twice -> one pending row.
	dupQ := "duplicate pending question " + uniq
	for _, uid := range []string{studentA, studentB} {
		tx := asUser("student", uid)
		if _, err := tx.Exec(ctx, `
			INSERT INTO engagement.nila_unanswered_queries (student_user_id, question, scrubbed_question)
			VALUES ($1, $2, $2)
			ON CONFLICT (lower(scrubbed_question)) WHERE status = 'pending' DO NOTHING`,
			uid, dupQ); err != nil {
			t.Fatalf("insert unanswered for %s: %v", uid, err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatalf("commit unanswered: %v", err)
		}
	}
	if got := s.Count(t, `
		SELECT COUNT(*) FROM engagement.nila_unanswered_queries
		 WHERE lower(scrubbed_question) = lower($1) AND status = 'pending'`, dupQ); got != 1 {
		t.Errorf("pending duplicate rows = %d, want 1", got)
	}

	// Legal acceptances reject UPDATE even for the owner.
	var legalID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO system.legal_acceptances (actor_id, agreement_id, version, text_hash, action)
		VALUES ($1, 'G01', 'v-test-' || $2, repeat('a', 64), 'test_accept')
		RETURNING id::text`, studentA, uniq).Scan(&legalID); err != nil {
		t.Fatalf("insert legal acceptance: %v", err)
	}
	t.Cleanup(func() {
		_, _ = s.Pool.Exec(context.Background(), `DELETE FROM system.legal_acceptances WHERE id = $1`, legalID)
	})
	if _, err := s.Pool.Exec(ctx,
		`UPDATE system.legal_acceptances SET version = 'tampered' WHERE id = $1`, legalID); err == nil {
		t.Errorf("legal acceptance UPDATE succeeded: want immutability error")
	}
}

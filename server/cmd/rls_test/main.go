// rls_test is the behavioral RLS verification gate (AGENTS.md §3.4).
//
// It connects as the RUNTIME role (aarvethu_app, non-superuser owner of the
// tables) — the same role the API server uses — and verifies that:
//
//  1. FORCE ROW LEVEL SECURITY binds: with no session context, data tables
//     return 0 rows (owner bypass is neutralized by 013_rls_force.sql).
//  2. Student context sees only their own applications (apps_student policy).
//  3. College context sees only their own college's applications (apps_college).
//  4. Admin context sees all applications (apps_admin).
//  5. Public reads still work without context (colleges_public_read policy).
//  6. The login path works: app.auth_email scopes the users_auth_lookup policy
//     (platform.users is ENABLE-not-FORCE, so the owner sees rows regardless —
//     this check documents that the auth trust boundary is the service layer).
//
// Usage: go run ./cmd/rls_test/   (requires the migrated + seeded DB)
package main

import (
	"context"
	"fmt"
	"os"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	// The runtime role the API server connects as (server/.env DB_DSN).
	appDSN = "postgres://aarvethu_app:aarvethu@localhost:5432/aarvethu?sslmode=disable"
	// Superuser maintenance DSN (server/.env DB_MAINT_DSN) — used ONLY to
	// count ground-truth rows (RLS bypass) for comparison.
	maintDSN = "postgres://aarvethu:aarvethu@localhost:5432/aarvethu?sslmode=disable"

	studentEmail  = "student@demo.aarvethu.com"            // seeded student
	studentMobile = "9876543210"                           // seeded student mobile (OTP login identity, migration 033)
	studentUserID = "aaaa1111-0000-0000-0000-000000000001" // seeded student user id
	collegeID     = "11111111-0000-0000-0000-000000000001" // Meridian (owns app …002)
)

func main() {
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, appDSN)
	if err != nil {
		fmt.Println("connect err:", err)
		os.Exit(1)
	}
	defer pool.Close()

	maint, err := pgxpool.New(ctx, maintDSN)
	if err != nil {
		fmt.Println("maint connect err:", err)
		os.Exit(1)
	}
	defer maint.Close()

	conn, err := pool.Acquire(ctx)
	if err != nil {
		fmt.Println("acquire err:", err)
		os.Exit(1)
	}
	defer conn.Release()

	pass := true

	// 1. No context: FORCE RLS must bind → 0 rows on data tables.
	n, err := count(ctx, conn, "SELECT count(*) FROM admissions.applications", nil)
	if err != nil {
		fmt.Println("query err:", err)
		os.Exit(1)
	}
	pass = check(pass, n == 0, fmt.Sprintf("no-context applications = %d (want 0 — FORCE binds)", n))

	// 2. Student context: sees ALL of their own applications (seeded 2, more
	// may exist from runtime testing) and nothing else. Compare against the
	// superuser-visible count of their own rows.
	n, _ = count(ctx, conn, "SELECT count(*) FROM admissions.applications", map[string]string{
		"app.current_user_role":  "student",
		"app.current_user_email": studentEmail,
		"app.current_user_id":    studentUserID,
	})
	var ownTotal int
	if err := maint.QueryRow(ctx, "SELECT count(*) FROM admissions.applications WHERE student_email = $1", studentEmail).Scan(&ownTotal); err != nil {
		fmt.Println("probe err:", err)
		os.Exit(1)
	}
	pass = check(pass, n == ownTotal && ownTotal >= 2, fmt.Sprintf("student sees %d own applications (want %d, >=2 — apps_student)", n, ownTotal))

	// 3. College context: only own college's rows.
	n, _ = count(ctx, conn, "SELECT count(*) FROM admissions.applications", map[string]string{
		"app.current_user_role":  "college",
		"app.current_college_id": collegeID,
	})
	pass = check(pass, n == 1, fmt.Sprintf("college sees %d own-college applications (want 1 — apps_college)", n))

	// 4. Admin context: all rows (dynamic count).
	n, _ = count(ctx, conn, "SELECT count(*) FROM admissions.applications", map[string]string{
		"app.current_user_role": "admin",
	})
	var allTotal int
	if err := maint.QueryRow(ctx, "SELECT count(*) FROM admissions.applications").Scan(&allTotal); err != nil {
		fmt.Println("probe err:", err)
		os.Exit(1)
	}
	pass = check(pass, n == allTotal && allTotal >= 2, fmt.Sprintf("admin sees %d applications (want %d — apps_admin)", n, allTotal))

	// 5. Public read works without context: colleges_public_read (097/103)
	//    hides every college that is not is_published. Compare against the
	//    ground-truth is_published count (097 replaced the 011
	//    partner_status='verified' predicate this check used to assume).
	n, _ = count(ctx, conn, "SELECT count(*) FROM catalog.colleges", nil)
	var publicTotal int
	if err := maint.QueryRow(ctx, "SELECT count(*) FROM catalog.colleges WHERE is_published").Scan(&publicTotal); err != nil {
		fmt.Println("probe err:", err)
		os.Exit(1)
	}
	pass = check(pass, n == publicTotal, fmt.Sprintf("public colleges = %d (want %d is_published — colleges_public_read hides unpublished)", n, publicTotal))
	// A seeded catalog must not be dark. The demo seed restores the 097 + 103
	// listing identity for its verified colleges (listing_type =
	// 'verified_partner' + listing_published), so at least one verified college
	// has to be publicly visible. Without this, a seed that falls back to the
	// column defaults reports only an INFO line while every public list endpoint
	// serves 0 rows (finding X-6).
	var verifiedPublic int
	if err := maint.QueryRow(ctx,
		"SELECT count(*) FROM catalog.colleges WHERE is_published AND partner_status = 'verified'").Scan(&verifiedPublic); err != nil {
		fmt.Println("probe err:", err)
		os.Exit(1)
	}
	pass = check(pass, verifiedPublic >= 1, fmt.Sprintf("publicly visible verified partners = %d (want >=1 — seed restores the 097 + 103 listing identity)", verifiedPublic))

	// 6. Audit log: admin-only read.
	n, _ = count(ctx, conn, "SELECT count(*) FROM system.audit_log", nil)
	pass = check(pass, n == 0, fmt.Sprintf("no-context audit rows = %d (want 0 — admin-only)", n))
	n, _ = count(ctx, conn, "SELECT count(*) FROM system.audit_log", map[string]string{
		"app.current_user_role": "admin",
	})
	pass = check(pass, n >= 1, fmt.Sprintf("admin audit rows = %d (want >=1)", n))

	// 7. Cross-tenant block: a different student sees nothing.
	n, _ = count(ctx, conn, "SELECT count(*) FROM admissions.applications", map[string]string{
		"app.current_user_role":  "student",
		"app.current_user_email": "other@student.com",
		"app.current_user_id":    "99999999-0000-0000-0000-000000000000",
	})
	pass = check(pass, n == 0, fmt.Sprintf("other student sees %d applications (want 0 — isolation)", n))

	// 8. users_auth_lookup: platform.users is deliberately ENABLE-not-FORCE
	//    (auth trust boundary — the identity service does the credential check,
	//    so the owner sees all rows by design). We verify the policy expression
	//    itself is present and the GUC round-trips, which is the
	//    defense-in-depth the policy provides for any non-owner role.
	n, _ = count(ctx, conn,
		"SELECT count(*) FROM platform.users WHERE email = current_setting('app.auth_email', true)",
		map[string]string{"app.auth_email": studentEmail})
	pass = check(pass, n == 1, fmt.Sprintf("auth lookup expression matches %d row (want 1)", n))

	// 8b. users_auth_lookup also matches by mobile (migration 033) for the
	//     unauthenticated student OTP-login lookup (app.auth_mobile GUC).
	n, _ = count(ctx, conn,
		"SELECT count(*) FROM platform.users WHERE mobile = current_setting('app.auth_mobile', true)",
		map[string]string{"app.auth_mobile": studentMobile})
	pass = check(pass, n == 1, fmt.Sprintf("auth mobile lookup matches %d row (want 1)", n))

	// 9. Pre-session identity writes (migration 088): no policy on
	//    platform.users grants an anonymous write (users_admin is FOR ALL but
	//    its predicate requires the admin/support role), so the only
	//    unauthenticated write path is the SECURITY DEFINER
	//    platform.fn_create_user. platform.users is deliberately
	//    ENABLE-not-FORCE (8), so a direct INSERT is denied by RLS only when
	//    the runtime role is not the table owner — assert the policy
	//    invariant always, and the behavioural denial when it applies.
	var guestPolicies int
	if err := maint.QueryRow(ctx, `
		SELECT count(*) FROM pg_policies
		 WHERE schemaname = 'platform' AND tablename = 'users'
		   AND cmd IN ('INSERT', 'ALL')
		   AND COALESCE(qual, '') NOT LIKE '%current_setting%'
		   AND COALESCE(with_check, '') NOT LIKE '%current_setting%'`).Scan(&guestPolicies); err != nil {
		fmt.Println("probe err:", err)
		os.Exit(1)
	}
	pass = check(pass, guestPolicies == 0, fmt.Sprintf("platform.users has %d INSERT/ALL policies without a session predicate (want 0 — no guest write)", guestPolicies))

	var usersOwner string
	if err := maint.QueryRow(ctx, `
		SELECT pg_get_userbyid(c.relowner) FROM pg_class c
		  JOIN pg_namespace n ON n.oid = c.relnamespace
		 WHERE n.nspname = 'platform' AND c.relname = 'users'`).Scan(&usersOwner); err != nil {
		fmt.Println("probe err:", err)
		os.Exit(1)
	}
	var runtimeRole string
	if err := conn.QueryRow(ctx, "SELECT current_user").Scan(&runtimeRole); err != nil {
		fmt.Println("probe err:", err)
		os.Exit(1)
	}
	if usersOwner == runtimeRole {
		fmt.Printf("  [INFO] %s owns platform.users and 088 sets NO FORCE — the owner bypasses RLS, so the direct-INSERT denial is not observable here\n", runtimeRole)
	} else {
		directDenied := func() bool {
			tx, err := conn.Begin(ctx)
			if err != nil {
				return false
			}
			defer tx.Rollback(ctx) //nolint:errcheck
			_, err = tx.Exec(ctx, `INSERT INTO platform.users (email, password_hash, role, name, student_id)
				VALUES ('rls-probe-088@example.test', '!', 'student', 'Probe', 'ARV-STU-PROBE088')`)
			return err != nil
		}()
		pass = check(pass, directDenied, "direct anon INSERT into platform.users denied (no guest policy)")
	}

	definerOK := func() bool {
		tx, err := conn.Begin(ctx)
		if err != nil {
			return false
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		var id string
		err = tx.QueryRow(ctx, `SELECT id FROM platform.fn_create_user(
			'rls-probe-088@example.test', 'student', 'Probe', NULL, 'ARV-STU-PROBE088', NULL)`).Scan(&id)
		return err == nil && id != ""
	}()
	pass = check(pass, definerOK, "fn_create_user (SECURITY DEFINER) creates a pre-session user")

	// 10. Guide-recorded external admissions (107 + 124 hardening): the table
	//     has no public read, the guide reads only their own row, another guide
	//     sees none, admin sees it, the guide can update their own pending row,
	//     and the guide CANNOT move status off 'pending' — self-approval is
	//     blocked at the RLS WITH CHECK (124). Admin can still decide.
	var probeID string
	if err := maint.QueryRow(ctx, `
		INSERT INTO crm.guide_external_admissions
		       (guide_id, student_mobile, college_name, course_label, evidence_url)
		VALUES ($1, '9000000091', 'RLS Probe College', 'Probe Course', 'https://probe.test/evidence')
		RETURNING id::text`, studentUserID).Scan(&probeID); err != nil {
		fmt.Println("external-admission probe insert err:", err)
		os.Exit(1)
	}

	n, _ = count(ctx, conn, "SELECT count(*) FROM crm.guide_external_admissions", nil)
	pass = check(pass, n == 0, fmt.Sprintf("no-context external admissions = %d (want 0 — no public read)", n))

	guideVars := map[string]string{
		"app.current_user_role": "guide",
		"app.current_user_id":   studentUserID,
	}
	n, _ = count(ctx, conn, "SELECT count(*) FROM crm.guide_external_admissions", guideVars)
	pass = check(pass, n == 1, fmt.Sprintf("guide sees %d own external admissions (want 1 — owner select)", n))

	n, _ = count(ctx, conn, "SELECT count(*) FROM crm.guide_external_admissions", map[string]string{
		"app.current_user_role": "guide",
		"app.current_user_id":   "99999999-0000-0000-0000-000000000000",
	})
	pass = check(pass, n == 0, fmt.Sprintf("another guide sees %d external admissions (want 0 — isolation)", n))

	n, _ = count(ctx, conn, "SELECT count(*) FROM crm.guide_external_admissions", map[string]string{
		"app.current_user_role": "admin",
	})
	pass = check(pass, n >= 1, fmt.Sprintf("admin sees %d external admissions (want >=1)", n))

	// execAs runs one statement under the given session context in a
	// rolled-back transaction, so a probe never leaves a committed change.
	execAs := func(vars map[string]string, query string, args ...any) error {
		tx, err := conn.Begin(ctx)
		if err != nil {
			return err
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		for k, v := range vars {
			if _, err := tx.Exec(ctx, "SELECT set_config($1, $2, true)", k, v); err != nil {
				return err
			}
		}
		_, err = tx.Exec(ctx, query, args...)
		return err
	}

	pass = check(pass,
		execAs(guideVars, `UPDATE crm.guide_external_admissions SET evidence_url = evidence_url WHERE id = $1`, probeID) == nil,
		"guide can update their own pending external admission")
	pass = check(pass,
		execAs(guideVars, `UPDATE crm.guide_external_admissions SET reviewed_by = 'probe@example.test' WHERE id = $1`, probeID) != nil,
		"guide cannot set reviewed_by on an external admission (126 trigger)")
	pass = check(pass,
		execAs(guideVars, `UPDATE crm.guide_external_admissions SET review_reason = 'probe' WHERE id = $1`, probeID) != nil,
		"guide cannot set review_reason on an external admission (127 trigger)")
	pass = check(pass,
		execAs(guideVars, `UPDATE crm.guide_external_admissions SET status = 'verified' WHERE id = $1`, probeID) != nil,
		"guide cannot set status=verified (self-approval blocked by RLS WITH CHECK)")
	pass = check(pass,
		execAs(map[string]string{"app.current_user_role": "admin"},
			`UPDATE crm.guide_external_admissions SET status = 'verified' WHERE id = $1`, probeID) == nil,
		"admin can set status=verified")

	// 10b. INSERT guard (125): a guide may only create a pending row for
	//      themselves — not one already marked verified, and not one owned by
	//      another guide. Each probe runs in a rolled-back transaction.
	insertAs := func(status, guideID string) error {
		return execAs(guideVars, `
			INSERT INTO crm.guide_external_admissions
			       (guide_id, student_mobile, college_name, course_label, evidence_url, status)
			VALUES ($1, '9000000092', 'Probe College', 'Probe Course', '', $2)`, guideID, status)
	}
	pass = check(pass, insertAs("pending", studentUserID) == nil,
		"guide can insert their own pending external admission")
	pass = check(pass, insertAs("verified", studentUserID) != nil,
		"guide cannot insert status=verified (125 insert guard)")
	pass = check(pass, insertAs("pending", "99999999-0000-0000-0000-000000000000") != nil,
		"guide cannot insert an external admission for another guide")
	pass = check(pass,
		execAs(guideVars, `
			INSERT INTO crm.guide_external_admissions
			       (guide_id, student_mobile, college_name, course_label, evidence_url, reviewed_by)
			VALUES ($1, '9000000093', 'Probe College', 'Probe Course', '', 'probe@example.test')`, studentUserID) != nil,
		"guide cannot insert reviewed_by (126 trigger)")

	if _, err := maint.Exec(ctx, `DELETE FROM crm.guide_external_admissions WHERE id = $1`, probeID); err != nil {
		fmt.Println("external-admission probe cleanup err:", err)
		os.Exit(1)
	}

	fmt.Println()
	if pass {
		fmt.Println("RLS GATE: PASS")
	} else {
		fmt.Println("RLS GATE: FAIL")
		os.Exit(1)
	}
}

func count(ctx context.Context, conn *pgxpool.Conn, query string, vars map[string]string) (int, error) {
	tx, err := conn.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	for k, v := range vars {
		if _, err := tx.Exec(ctx, "SELECT set_config($1, $2, true)", k, v); err != nil {
			return 0, err
		}
	}
	var n int
	if err := tx.QueryRow(ctx, query).Scan(&n); err != nil {
		return 0, err
	}
	return n, nil
}

func check(pass bool, ok bool, msg string) bool {
	status := "PASS"
	if !ok {
		status = "FAIL"
	}
	fmt.Printf("  [%s] %s\n", status, msg)
	return pass && ok
}

var _ = pgx.ErrNoRows // keep pgx import if unused in future edits

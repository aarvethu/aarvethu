// Package admin — Super Admin / Support operations (M5).
//
// Reference logic (aarvethu-app-v8.html AdminArea L1409–1487, SupportArea
// L1376–1407):
//
//	College verification (L1470–1471):
//	  approve:   submitted | under_verification → verified  (audit
//	             "College status → verified", L1417)
//	  correct:   → correction_required + correction_note. The college vanishes
//	             from student search immediately (search filters verified-only).
//	Suspend/restore (L1418–1436): toggle verified ↔ suspended + reason
//	             (required). Student suspend sets users.suspended (blocks
//	             login, L618–621).
//	Global search (L1449–1460): students (name/email), colleges (name),
//	             applications (by internal id), courses (name).
//	Funnel (L1463–1465): stages submitted→confirmed; count = apps at-or-beyond
//	             each stage in STATUS_FLOW.
//	Overview (L1465): total colleges, verified count, total apps, revenue =
//	             SUM(payments), recent applications (5).
//	Review moderation (L1400–1407): approve / hide / report.
//	Audit log (L1479): read-only list.
//
// All queries run as admin/support; the *_admin RLS policies (011) scope them.
package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
)

// Repository handles all admin SQL.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// CollegeRow is a college list item for the admin colleges tab.
type CollegeRow struct {
	ID             string  `json:"id"`
	Name           string  `json:"name"`
	City           string  `json:"city"`
	State          string  `json:"state"`
	Status         string  `json:"partner_status"`
	CorrectionNote string  `json:"correction_note,omitempty"`
	Rating         float64 `json:"rating"`
	Score          int     `json:"score"`
	Completion     int     `json:"completion"`
}

// CreateCollegeAccountParams is the persistence shape for a support-provisioned
// college login and its draft catalog profile.
type CreateCollegeAccountParams struct {
	Name, ShortName, Ownership                      string
	CategoryIds                                     []string
	State, City, District, Locality, Pin, Address   string
	Website, OfficialEmail, OfficialPhone, AltPhone string
	RepName, RepDesignation, RepEmail, RepMobile    string
	EstablishedYear                                 *int
	PasswordHash                                    string
}

// CreateCollegeAccount reuses the registration SECURITY DEFINER function and
// creates the linked college user in the same request transaction.
func (r *Repository) CreateCollegeAccount(ctx context.Context, tx pgx.Tx, p CreateCollegeAccountParams) (string, error) {
	var collegeID, collegeCode string
	err := tx.QueryRow(ctx, `
		SELECT college_id, college_code FROM platform.fn_create_college(
		  $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::uuid[])`,
		p.Name, nullString(p.ShortName), p.Ownership, p.State, p.City,
		nullString(p.District), nullString(p.Locality), nullString(p.Pin), nullString(p.Address),
		nullString(p.Website), p.OfficialEmail, nullString(p.OfficialPhone), nullString(p.AltPhone),
		p.EstablishedYear, p.RepName, nullString(p.RepDesignation), nullString(p.RepEmail), nullString(p.RepMobile),
		p.CategoryIds,
	).Scan(&collegeID, &collegeCode)
	if err != nil {
		return "", err
	}
	_, err = tx.Exec(ctx, `INSERT INTO platform.users (email,password_hash,role,name,college_id)
		VALUES ($1,$2,'college',$3,$4::uuid)`, p.OfficialEmail, p.PasswordHash, p.RepName, collegeID)
	return collegeID, err
}

func (r *Repository) EmailExists(ctx context.Context, tx pgx.Tx, email string) (bool, error) {
	var exists bool
	err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM platform.users WHERE email=$1)`, email).Scan(&exists)
	return exists, err
}

func (r *Repository) ResetCollegePassword(ctx context.Context, tx pgx.Tx, collegeID, hash string) (string, error) {
	var email string
	err := tx.QueryRow(ctx, `UPDATE platform.users SET password_hash=$2, updated_at=now()
		WHERE college_id=$1::uuid AND role='college' AND deleted_at IS NULL RETURNING email::text`, collegeID, hash).Scan(&email)
	return email, err
}

func (r *Repository) SoftDeleteCollege(ctx context.Context, tx pgx.Tx, collegeID, reason string) error {
	tag, err := tx.Exec(ctx, `UPDATE catalog.colleges SET deleted_at=now(), suspend_reason=$2, updated_at=now()
		WHERE id=$1::uuid AND deleted_at IS NULL`, collegeID, reason)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	_, err = tx.Exec(ctx, `UPDATE platform.users SET deleted_at=now(), updated_at=now()
		WHERE college_id=$1::uuid AND role='college' AND deleted_at IS NULL`, collegeID)
	return err
}

func nullString(value string) any {
	if value == "" {
		return nil
	}
	return value
}

// StudentRow is a user row for the admin students tab.
type StudentRow struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	Name          string `json:"name"`
	Suspended     bool   `json:"suspended"`
	SuspendReason string `json:"suspend_reason,omitempty"`
	AppsCount     int    `json:"applications_count"`
}

// SetCollegeStatus sets a college's partner_status (admin only; RLS
// colleges_admin FOR ALL applies). Used for verify/correct/suspend/restore.
func (r *Repository) SetCollegeStatus(ctx context.Context, tx pgx.Tx, collegeID, status string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE catalog.colleges SET partner_status = $2::college_status
 		WHERE id = $1::uuid`, collegeID, status)
	return err
}

// SetCorrectionNote sets the correction note (request-correction flow L1471).
func (r *Repository) SetCorrectionNote(ctx context.Context, tx pgx.Tx, collegeID, note string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE catalog.colleges SET correction_note = $2
 		WHERE id = $1::uuid`, collegeID, note)
	return err
}

// GetCollegeStatus returns a college's current partner_status.
func (r *Repository) GetCollegeStatus(ctx context.Context, tx pgx.Tx, collegeID string) (string, error) {
	var s string
	err := tx.QueryRow(ctx,
		`SELECT partner_status::text FROM catalog.colleges WHERE id = $1::uuid`, collegeID).Scan(&s)
	return s, err
}

// SetStudentSuspended toggles a student's suspension (reference L1420–1424).
func (r *Repository) SetStudentSuspended(ctx context.Context, tx pgx.Tx, userID string, suspended bool, reason string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE platform.users SET suspended = $2, suspend_reason = $3
 		WHERE id = $1::uuid`, userID, suspended, reason)
	return err
}

// ListColleges returns all colleges with status (admin colleges tab).
func (r *Repository) ListColleges(ctx context.Context, tx pgx.Tx) ([]CollegeRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT c.id::text, c.name, COALESCE(c.city,''), COALESCE(c.state,''),
		       c.partner_status::text, COALESCE(c.correction_note,''),
		       c.rating, c.score
		FROM catalog.colleges c
		WHERE c.deleted_at IS NULL ORDER BY c.created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CollegeRow{}
	for rows.Next() {
		var c CollegeRow
		if err := rows.Scan(&c.ID, &c.Name, &c.City, &c.State, &c.Status,
			&c.CorrectionNote, &c.Rating, &c.Score); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// ListStudents returns all student users with application counts.
func (r *Repository) ListStudents(ctx context.Context, tx pgx.Tx) ([]StudentRow, error) {
	rows, err := tx.Query(ctx, `
 		SELECT u.id::text, u.email, COALESCE(u.name,''), u.suspended,
 		       COALESCE(u.suspend_reason,''),
 		       (SELECT count(*) FROM admissions.applications a WHERE a.student_email = u.email)
 		FROM platform.users u
 		WHERE u.role = 'student'
 		ORDER BY u.created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []StudentRow{}
	for rows.Next() {
		var s StudentRow
		if err := rows.Scan(&s.ID, &s.Email, &s.Name, &s.Suspended, &s.SuspendReason, &s.AppsCount); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// OverviewStats aggregates the admin overview numbers (reference L1447/L1465):
// total colleges, verified count, total applications, total revenue.
func (r *Repository) OverviewStats(ctx context.Context, tx pgx.Tx) (map[string]interface{}, error) {
	var colleges, verified, apps int
	var revenue float64
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM catalog.colleges`).Scan(&colleges); err != nil {
		return nil, err
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM catalog.colleges WHERE partner_status='verified'`).Scan(&verified); err != nil {
		return nil, err
	}
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM admissions.applications`).Scan(&apps); err != nil {
		return nil, err
	}
	if err := tx.QueryRow(ctx, `SELECT COALESCE(SUM(amount),0) FROM admissions.payments WHERE status='paid'`).Scan(&revenue); err != nil {
		return nil, err
	}
	return map[string]interface{}{
		"total_colleges":     colleges,
		"verified_colleges":  verified,
		"total_applications": apps,
		"revenue":            revenue,
	}, nil
}

// Funnel returns the application funnel counts (reference L1463–1465):
// for each stage, the number of applications at-or-beyond it in STATUS_FLOW.
func (r *Repository) Funnel(ctx context.Context, tx pgx.Tx) (map[string]int, error) {
	stages := []string{"submitted", "under_review", "shortlisted", "offer", "confirmed"}
	out := map[string]int{}
	for _, s := range stages {
		var n int
		// at-or-beyond: all apps whose status has reached this stage.
		if err := tx.QueryRow(ctx, `
 			SELECT count(*) FROM admissions.applications
 			WHERE CASE $1
				WHEN 'submitted' THEN status IN ('submitted','under_review','correction_required','shortlisted','offer','fee_pending','confirmed','rejected','withdrawn','offer_unavailable')
				WHEN 'under_review' THEN status IN ('under_review','correction_required','shortlisted','offer','fee_pending','confirmed')
 				WHEN 'shortlisted' THEN status IN ('shortlisted','offer','fee_pending','confirmed')
 				WHEN 'offer' THEN status IN ('offer','fee_pending','confirmed')
 				WHEN 'confirmed' THEN status = 'confirmed'
 			END`, s).Scan(&n); err != nil {
			return nil, err
		}
		out[s] = n
	}
	return out, nil
}

// RecentApplications returns the 5 most recent applications (reference
// L1464–1466, sorted by created_at desc).
func (r *Repository) RecentApplications(ctx context.Context, tx pgx.Tx, limit int) ([]map[string]interface{}, error) {
	if limit <= 0 {
		limit = 5
	}
	rows, err := tx.Query(ctx, `
 		SELECT a.id::text, a.app_number, a.status::text, a.created_at::text,
 		       COALESCE(u.name,''), COALESCE(c.name,''), COALESCE(co.name,'')
 		FROM admissions.applications a
 		LEFT JOIN platform.users u ON u.email = a.student_email
 		LEFT JOIN catalog.colleges c ON c.id = a.college_id
 		LEFT JOIN catalog.courses co ON co.id = a.course_id
 		ORDER BY a.created_at DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, num, status, created, student, college, course string
		if err := rows.Scan(&id, &num, &status, &created, &student, &college, &course); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "app_number": num, "status": status, "created_at": created,
			"student": student, "college": college, "course": course,
		})
	}
	return out, rows.Err()
}

// SetReviewStatus approves/hides/reports a review (reference L1400–1407).
func (r *Repository) SetReviewStatus(ctx context.Context, tx pgx.Tx, reviewID, status string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE catalog.reviews SET status = $2::review_status
 		WHERE id = $1::uuid`, reviewID, status)
	return err
}

// ListReviews returns all reviews with college names (moderation panel).
func (r *Repository) ListReviews(ctx context.Context, tx pgx.Tx) ([]map[string]interface{}, error) {
	rows, err := tx.Query(ctx, `
 		SELECT r.id::text, r.college_id::text, COALESCE(c.name,''), r.student_email::text,
 		       r.text, r.status::text, COALESCE(r.college_response,'')
 		FROM catalog.reviews r
 		JOIN catalog.colleges c ON c.id = r.college_id
 		ORDER BY r.created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, cid, college, student, text, status, response string
		if err := rows.Scan(&id, &cid, &college, &student, &text, &status, &response); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "college_id": cid, "college": college, "student_email": student,
			"text": text, "status": status, "college_response": response,
		})
	}
	return out, rows.Err()
}

// AuditFilter narrows the audit-log read. Limit is clamped by the repository
// (never trust a query param); Q matches action/resource/actor; Role and Result
// are exact enum matches.
type AuditFilter struct {
	Limit  int
	Offset int
	Q      string
	Role   string
	Result string
}

// clampAuditLimit bounds the page size to 1..500 with a 100 default. Pure so the
// clamp is unit-testable.
func clampAuditLimit(n int) int {
	if n <= 0 {
		return 100
	}
	if n > 500 {
		return 500
	}
	return n
}

// ListAuditLog returns the append-only audit log, newest first, with the total
// row count for the current filter so the 7-day retention window is navigable.
// (Retention is enforced by the nightly 00:00 IST job; migration 071.)
func (r *Repository) ListAuditLog(ctx context.Context, tx pgx.Tx, f AuditFilter) ([]map[string]interface{}, int, error) {
	limit := clampAuditLimit(f.Limit)
	if f.Offset < 0 {
		f.Offset = 0
	}

	var where []string
	var args []any
	if f.Role != "" {
		args = append(args, f.Role)
		where = append(where, fmt.Sprintf("role::text = $%d", len(args)))
	}
	if f.Result != "" {
		args = append(args, f.Result)
		where = append(where, fmt.Sprintf("result::text = $%d", len(args)))
	}
	if f.Q != "" {
		args = append(args, "%"+f.Q+"%")
		n := len(args)
		where = append(where, fmt.Sprintf(
			"(action ILIKE $%d OR resource ILIKE $%d OR user_email::text ILIKE $%d)", n, n, n))
	}
	clause := ""
	if len(where) > 0 {
		clause = " WHERE " + strings.Join(where, " AND ")
	}

	var total int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM system.audit_log`+clause, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	// Pagination args come only AFTER the filter args, so the WHERE placeholders
	// above stay valid.
	args = append(args, limit, f.Offset)
	query := fmt.Sprintf(`
		SELECT id::text, user_email::text, role::text, action, resource, result::text, metadata, created_at::text
		FROM system.audit_log%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d`, clause, len(args)-1, len(args))

	rows, err := tx.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, action, resource, result, created string
		var email, role *string
		var metaRaw []byte
		if err := rows.Scan(&id, &email, &role, &action, &resource, &result, &metaRaw, &created); err != nil {
			return nil, 0, err
		}
		var metadata interface{}
		if len(metaRaw) > 0 {
			_ = json.Unmarshal(metaRaw, &metadata)
		}
		out = append(out, map[string]interface{}{
			"id": id, "user_email": email, "role": role, "action": action,
			"resource": resource, "result": result, "metadata": metadata, "created_at": created,
		})
	}
	return out, total, rows.Err()
}

// InsertAuditLog appends an admin action to the audit trail (reference audit()
// call sites L1417/L1433/L1210).
func (r *Repository) InsertAuditLog(ctx context.Context, tx pgx.Tx, email, role, action, resource string) error {
	_, err := tx.Exec(ctx, `
 		INSERT INTO system.audit_log (user_email, role, action, resource, result)
 		VALUES ($1, $2, $3, $4, 'success')`,
		nullIfEmpty(email), nullIfEmpty(role), action, resource)
	return err
}

// GlobalSearch runs the reference admin search (L1449–1460): students,
// colleges, applications (by internal id), courses (by name).
type GlobalSearchResult struct {
	Students     []map[string]interface{} `json:"students"`
	Colleges     []map[string]interface{} `json:"colleges"`
	Applications []map[string]interface{} `json:"applications"`
	Courses      []map[string]interface{} `json:"courses"`
}

func (r *Repository) GlobalSearch(ctx context.Context, tx pgx.Tx, q string) (*GlobalSearchResult, error) {
	res := &GlobalSearchResult{
		Students:     []map[string]interface{}{},
		Colleges:     []map[string]interface{}{},
		Applications: []map[string]interface{}{},
		Courses:      []map[string]interface{}{},
	}
	pattern := "%" + q + "%"

	// students
	srows, err := tx.Query(ctx, `
 		SELECT id::text, email, COALESCE(name,'') FROM platform.users
 		WHERE role='student' AND (lower(email) LIKE lower($1) OR lower(COALESCE(name,'')) LIKE lower($1))
 		LIMIT 10`, pattern)
	if err == nil {
		defer srows.Close()
		for srows.Next() {
			var id, email, name string
			if err := srows.Scan(&id, &email, &name); err == nil {
				res.Students = append(res.Students, map[string]interface{}{"id": id, "email": email, "name": name})
			}
		}
	}

	// colleges
	crows, err := tx.Query(ctx, `
 		SELECT id::text, name FROM catalog.colleges WHERE lower(name) LIKE lower($1) LIMIT 10`, pattern)
	if err == nil {
		defer crows.Close()
		for crows.Next() {
			var id, name string
			if err := crows.Scan(&id, &name); err == nil {
				res.Colleges = append(res.Colleges, map[string]interface{}{"id": id, "name": name})
			}
		}
	}

	// applications (by internal id — reference L1454 uses a.id)
	arows, err := tx.Query(ctx, `
 		SELECT id::text, app_number FROM admissions.applications WHERE id::text LIKE $1 LIMIT 10`, pattern)
	if err == nil {
		defer arows.Close()
		for arows.Next() {
			var id, num string
			if err := arows.Scan(&id, &num); err == nil {
				res.Applications = append(res.Applications, map[string]interface{}{"id": id, "app_number": num})
			}
		}
	}

	// courses
	corows, err := tx.Query(ctx, `
 		SELECT co.id::text, co.name, COALESCE(c.name,'') FROM catalog.courses co
 		JOIN catalog.colleges c ON c.id = co.college_id
 		WHERE lower(co.name) LIKE lower($1) LIMIT 10`, pattern)
	if err == nil {
		defer corows.Close()
		for corows.Next() {
			var id, name, college string
			if err := corows.Scan(&id, &name, &college); err == nil {
				res.Courses = append(res.Courses, map[string]interface{}{"id": id, "name": name, "college": college})
			}
		}
	}
	return res, nil
}

func nullIfEmpty(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}

// ─── Admin console (Super Admin read/query side, M5) ────────────────────────

// ListVerifiedCollegeSummaries returns the id+name of every verified college
// (for the data-quality overview panel — completion is computed via the
// portal provider, single source of truth).
func (r *Repository) ListVerifiedCollegeSummaries(ctx context.Context, tx pgx.Tx) ([]VerifiedCollegeSummary, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, name FROM catalog.colleges
		WHERE deleted_at IS NULL AND partner_status = 'verified'
		ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []VerifiedCollegeSummary
	for rows.Next() {
		var s VerifiedCollegeSummary
		if err := rows.Scan(&s.ID, &s.Name); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// ListApplicationsForAdmin returns every application as student → college →
// course rows (reference AdminArea applications tab L1471–1478).
func (r *Repository) ListApplicationsForAdmin(ctx context.Context, tx pgx.Tx) ([]map[string]interface{}, error) {
	rows, err := tx.Query(ctx, `
		SELECT a.id::text, COALESCE(u.name,''), COALESCE(c.name,''),
		       COALESCE(co.name,''), a.status::text
		FROM admissions.applications a
		LEFT JOIN platform.users u ON u.email = a.student_email
		LEFT JOIN catalog.colleges c ON c.id = a.college_id
		LEFT JOIN catalog.courses co ON co.id = a.course_id
		ORDER BY a.created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, student, college, course, status string
		if err := rows.Scan(&id, &student, &college, &course, &status); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "student": student, "college": college,
			"course": course, "status": status,
		})
	}
	return out, rows.Err()
}

// ListPaymentsForAdmin returns every payment as txnId · college · method rows
// (reference AdminArea payments tab L1479).
func (r *Repository) ListPaymentsForAdmin(ctx context.Context, tx pgx.Tx) ([]map[string]interface{}, error) {
	rows, err := tx.Query(ctx, `
		SELECT p.id::text, p.txn_id, COALESCE(c.name,''), p.method::text,
		       p.amount, p.status::text
		FROM admissions.payments p
		JOIN admissions.applications a ON a.id = p.application_id
		LEFT JOIN catalog.colleges c ON c.id = a.college_id
		ORDER BY p.created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, txn, college, method, status string
		var amount float64
		if err := rows.Scan(&id, &txn, &college, &method, &amount, &status); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "txn_id": txn, "college": college,
			"method": method, "amount": amount, "status": status,
		})
	}
	return out, rows.Err()
}

// InsertQuestion inserts an admin/support question (reference L1438). Runs
// under the questions_admin RLS policy (admin|support FOR ALL).
func (r *Repository) InsertQuestion(ctx context.Context, tx pgx.Tx, fromEmail, toUserEmail, subject, message string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO engagement.questions (from_email, to_user_email, subject, message)
		VALUES ($1, $2, $3, $4)`,
		nullIfEmpty(fromEmail), nullIfEmpty(toUserEmail), subject, message)
	return err
}

// InsertNotification creates a student notification (reference L1440, exact
// template). Same pattern as the existing admissions refund decision flow.
func (r *Repository) InsertNotification(ctx context.Context, tx pgx.Tx, userEmail, text string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`,
		userEmail, text)
	return err
}

// ListQuestions returns all admin/support questions, newest first.
func (r *Repository) ListQuestions(ctx context.Context, tx pgx.Tx) ([]map[string]interface{}, error) {
	rows, err := tx.Query(ctx, `
		SELECT q.id::text, q.from_email, COALESCE(q.to_user_email,''),
		       COALESCE(q.to_college_id::text,''), q.subject, q.message,
		       q.status::text, q.created_at::text
		FROM engagement.questions q
		ORDER BY q.created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, from, toUser, toCollege, subject, message, status, created string
		if err := rows.Scan(&id, &from, &toUser, &toCollege, &subject, &message, &status, &created); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "from_email": from, "to_user_email": toUser,
			"to_college_id": toCollege, "subject": subject, "message": message,
			"status": status, "created_at": created,
		})
	}
	return out, rows.Err()
}

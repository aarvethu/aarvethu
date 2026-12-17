// Package admissions — repository layer.
// SQL queries for admissions.applications, application_timeline, and
// application_drafts. Uses the pgx.Tx from the RLS middleware context.
// RLS policies (§11.3, §11.10) scope every read/write to the current user's
// student_email; we also pass the authenticated identity in for correctness.
package admissions

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

var ErrNotFound = errors.New("admissions: not found")

// Repository handles all SQL for the admissions domain.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// codeAlphabet is the reference genCode alphabet (L341).
const codeAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"

// genCode implements the reference code generator (L340–346):
// "ARV-" + prefix + "-" + 8 random chars from the alphabet — e.g.
// ARV-APP-A1B2C3D4. Random (not sequential) by design: works under RLS where
// each student only sees their own rows, and matches seed values like
// ARV-APP-00000001 / ARV-STU-A1B2C3D4.
func genCode(prefix string) string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		// crypto/rand failure is unrecoverable; fall back deterministically.
		return fmt.Sprintf("ARV-%s-%08d", prefix, time.Now().UnixNano()%1e8)
	}
	for i, v := range b {
		b[i] = codeAlphabet[int(v)%len(codeAlphabet)]
	}
	return fmt.Sprintf("ARV-%s-%s", prefix, string(b))
}

// nextAppNumber returns the application number for a new application
// (reference: genCode("APP")).
//
// NOTE: there are intentionally TWO ARV-APP- generators — this Go genCode and
// the SQL fallback in 046_crm_application_binding.sql. Both emit
// "ARV-APP-" + 8 chars, so the format is compatible; do not "unify" one to a
// different shape or seeded numbers (ARV-APP-00000001) stop matching.
func (r *Repository) nextAppNumber(ctx context.Context, tx pgx.Tx) (string, error) {
	return genCode("APP"), nil
}

// CourseBelongsToCollege verifies a course exists and belongs to the given college.
func (r *Repository) CourseBelongsToCollege(ctx context.Context, tx pgx.Tx, collegeID, courseID string) (bool, error) {
	var one int
	if err := tx.QueryRow(ctx, `
 		SELECT 1 FROM catalog.courses
 		WHERE id = $1 AND college_id = $2 AND archived = false`, courseID, collegeID).Scan(&one); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// FindActiveApplication returns the student's non-terminal application for the
// college+course pair, if any. Reference duplicate rule (L1117/L1127): an
// existing application blocks a new one unless it is rejected or withdrawn.
func (r *Repository) FindActiveApplication(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, courseID string) (*Application, error) {
	row := tx.QueryRow(ctx, `
 		SELECT id::text, app_number, student_id, student_email,
 		       college_id::text, course_id::text, status,
 		       COALESCE(admission_number,''), created_at::text, updated_at::text
 		FROM admissions.applications
 		WHERE student_email = $1 AND college_id = $2::uuid AND course_id = $3::uuid
		  AND status NOT IN ('rejected', 'withdrawn', 'offer_unavailable')`,
		studentEmail, collegeID, courseID)

	var a Application
	err := row.Scan(&a.ID, &a.AppNumber, &a.StudentID, &a.StudentEmail,
		&a.CollegeID, &a.CourseID, &a.Status, &a.AdmissionNumber, &a.CreatedAt, &a.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

// HasPaidPayment checks the payment invariant while the caller holds the
// application row lock. That lock serializes same-application attempts; this
// check prevents a second gateway call, duplicate receipt, or seat decrement.
func (r *Repository) HasPaidPayment(ctx context.Context, tx pgx.Tx, applicationID, ptype string) (bool, error) {
	var paid bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM admissions.payments
			WHERE application_id = $1::uuid
			  AND type = $2::payment_type
			  AND status = 'paid'
		)`, applicationID, ptype).Scan(&paid)
	return paid, err
}

// ListApplicationsForCollege returns applications for the caller's college
// (RLS apps_college policy scopes visibility; college portal review tab).
// Includes student name/mobile for the reference college portal display.
func (r *Repository) ListApplicationsForCollege(ctx context.Context, tx pgx.Tx, collegeID string) ([]ApplicationListItem, error) {
	rows, err := tx.Query(ctx, `
 		SELECT a.id::text, a.app_number, a.college_id::text, c.name, COALESCE(c.short_name,''),
 		       a.course_id::text, co.name, co.degree, a.status::text,
 		       COALESCE(a.admission_number,''), a.created_at::text, a.updated_at::text,
 		       COALESCE(u.student_id,''), a.student_email, COALESCE(u.name,''),
 		       COALESCE(pay.amount,0), COALESCE(pay.college_fee,0), COALESCE(pay.platform_fee,0),
 		       COALESCE(pay.txn_id,''), COALESCE(pay.status::text,''), COALESCE(pay.method::text,'')
 		FROM admissions.applications a
 		JOIN catalog.colleges c ON c.id = a.college_id
 		JOIN catalog.courses co ON co.id = a.course_id
 		LEFT JOIN platform.users u ON u.email = a.student_email
 		LEFT JOIN LATERAL (
 		    SELECT amount, college_fee, platform_fee, txn_id, status, method
 		    FROM admissions.payments p
 		    WHERE p.application_id = a.id AND p.type = 'application_fee' AND p.status = 'paid'
 		    ORDER BY p.created_at LIMIT 1
 		) pay ON true
 		WHERE a.college_id = $1::uuid
 		ORDER BY a.created_at DESC`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []ApplicationListItem
	for rows.Next() {
		var it ApplicationListItem
		if err := rows.Scan(&it.ID, &it.AppNumber, &it.CollegeID, &it.CollegeName, &it.CollegeShort,
			&it.CourseID, &it.CourseName, &it.CourseDegree, &it.Status,
			&it.AdmissionNumber, &it.CreatedAt, &it.UpdatedAt,
			&it.StudentCode, &it.StudentEmail, &it.StudentName,
			&it.AppFeeAmount, &it.AppFeeCollege, &it.AppFeePlatform,
			&it.PaymentTxnID, &it.PaymentStatus, &it.PaymentMethod); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// Attach the latest timeline entry + masked/revealed contact per application.
	for i := range items {
		latest, err := r.LatestTimeline(ctx, tx, items[i].ID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if latest != nil {
			items[i].LatestEntry = latest
		}
		mobile, revealed, err := r.CollegeAppContact(ctx, tx, items[i].ID)
		if err != nil {
			return nil, err
		}
		items[i].StudentMobile = mobile
		items[i].MobileRevealed = revealed
	}
	return items, nil
}

// CollegeAppContact returns the masked (or revealed) mobile for one of the
// college's applications via the SECURITY DEFINER helper (055).
func (r *Repository) CollegeAppContact(ctx context.Context, tx pgx.Tx, applicationID string) (string, bool, error) {
	var mobile string
	var revealed bool
	err := tx.QueryRow(ctx,
		`SELECT mobile, revealed FROM catalog.fn_college_app_contact($1::uuid)`,
		applicationID).Scan(&mobile, &revealed)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", false, nil
		}
		return "", false, err
	}
	return mobile, revealed, nil
}

// RevealCollegeAppContact spends 100 credits to reveal the application's phone
// (idempotent) and returns the full number.
func (r *Repository) RevealCollegeAppContact(ctx context.Context, tx pgx.Tx, applicationID string) (string, error) {
	var mobile string
	err := tx.QueryRow(ctx,
		`SELECT catalog.fn_college_reveal_contact($1::uuid)`, applicationID).Scan(&mobile)
	return mobile, err
}

// CollegeApplicantProfile returns the full applicant profile for one of the
// college's applications via the SECURITY DEFINER helper (058). Returns nil
// when the application is not the caller-college's (the function yields no row).
func (r *Repository) CollegeApplicantProfile(ctx context.Context, tx pgx.Tx, applicationID string) (*ApplicantProfile, error) {
	var a ApplicantProfile
	err := tx.QueryRow(ctx, `
		SELECT full_name, student_code, email, mobile, mobile_revealed,
		       dob, gender, address, state, district, city, pin,
		       tenth_pct, tenth_year, twelfth_pct, twelfth_year, diploma,
		       degree_academic, entrance_exam, marks, profile_completion_pct,
		       pref_course, stream, degree_pref, interest_course,
		       preferred_states, preferred_cities, budget, hostel, placement,
		       study_mode, career_interests
		FROM catalog.fn_college_applicant_profile($1::uuid)`, applicationID).
		Scan(&a.FullName, &a.StudentCode, &a.Email, &a.Mobile, &a.MobileRevealed,
			&a.Personal.DOB, &a.Personal.Gender, &a.Personal.Address, &a.Personal.State,
			&a.Personal.District, &a.Personal.City, &a.Personal.Pin,
			&a.Academic.Tenth, &a.Academic.TenthYear, &a.Academic.Twelfth, &a.Academic.TwelfthYear,
			&a.Academic.Diploma, &a.Academic.Degree, &a.Academic.EntranceExam, &a.Academic.Marks,
			&a.ProfileCompletionPct,
			&a.Preferences.Course, &a.Preferences.Stream, &a.Preferences.Degree,
			&a.Preferences.InterestCourse, &a.Preferences.States, &a.Preferences.Cities,
			&a.Preferences.Budget, &a.Preferences.Hostel, &a.Preferences.Placement,
			&a.Preferences.StudyMode, &a.Preferences.CareerInterests)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &a, nil
}

// ListApplications returns the current student's applications with college/course
// display info and their latest timeline entry.
func (r *Repository) ListApplications(ctx context.Context, tx pgx.Tx, studentEmail string) ([]ApplicationListItem, error) {
	rows, err := tx.Query(ctx, `
 		SELECT a.id::text, a.app_number, a.college_id::text, c.name, COALESCE(c.short_name,''),
 		       a.course_id::text, co.name, co.degree, a.status::text,
 		       COALESCE(a.admission_number,''), a.offer_accepted_at::text, a.created_at::text, a.updated_at::text,
 		       COALESCE(u.student_id,''), COALESCE(pay.amount,0), COALESCE(pay.college_fee,0), COALESCE(pay.platform_fee,0)
 		FROM admissions.applications a
 		JOIN catalog.colleges c ON c.id = a.college_id
 		JOIN catalog.courses co ON co.id = a.course_id
 		LEFT JOIN platform.users u ON u.id = a.student_id
 		LEFT JOIN LATERAL (
 		    SELECT amount, college_fee, platform_fee
 		    FROM admissions.payments p
 		    WHERE p.application_id = a.id AND p.type = 'application_fee' AND p.status = 'paid'
 		    ORDER BY p.created_at LIMIT 1
 		) pay ON true
 		WHERE a.student_email = $1
 		ORDER BY a.created_at DESC`, studentEmail)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []ApplicationListItem
	for rows.Next() {
		var it ApplicationListItem
		if err := rows.Scan(&it.ID, &it.AppNumber, &it.CollegeID, &it.CollegeName, &it.CollegeShort,
			&it.CourseID, &it.CourseName, &it.CourseDegree, &it.Status,
			&it.AdmissionNumber, &it.OfferAcceptedAt, &it.CreatedAt, &it.UpdatedAt,
			&it.StudentCode, &it.AppFeeAmount, &it.AppFeeCollege, &it.AppFeePlatform); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// Attach the latest timeline entry for each application.
	for i := range items {
		latest, err := r.LatestTimeline(ctx, tx, items[i].ID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if latest != nil {
			items[i].LatestEntry = latest
		}
	}
	if items == nil {
		items = []ApplicationListItem{}
	}
	return items, nil
}

// CreateApplication inserts a new application (initial status 'submitted') plus
// its initial timeline entry, and returns the created application.
func (r *Repository) CreateApplication(ctx context.Context, tx pgx.Tx, studentEmail string, studentID, collegeID, courseID string) (*Application, error) {
	appNumber, err := r.nextAppNumber(ctx, tx)
	if err != nil {
		return nil, err
	}

	var id, createdAt, updatedAt string
	err = tx.QueryRow(ctx, `
 		INSERT INTO admissions.applications (app_number, student_id, student_email, college_id, course_id, status)
 		VALUES ($1, $2, $3, $4, $5, 'submitted')
 		RETURNING id::text, created_at::text, updated_at::text`,
		appNumber, studentID, studentEmail, collegeID, courseID,
	).Scan(&id, &createdAt, &updatedAt)
	if err != nil {
		return nil, err
	}

	app := &Application{
		ID:           id,
		AppNumber:    appNumber,
		StudentID:    studentID,
		StudentEmail: studentEmail,
		CollegeID:    collegeID,
		CourseID:     courseID,
		Status:       "submitted",
		CreatedAt:    createdAt,
		UpdatedAt:    updatedAt,
	}

	// Initial timeline entry.
	if _, err := tx.Exec(ctx, `
 		INSERT INTO admissions.application_timeline (application_id, status, note, actor_email, actor_role)
 		VALUES ($1, 'submitted', 'Application submitted', $2, 'student')`,
		id, studentEmail); err != nil {
		return nil, err
	}

	return app, nil
}

// GetDraft returns the current user's draft for a college+course (or the first/
// all drafts when ids are empty — handler decides). Returns nil when not found.
func (r *Repository) GetDraft(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, courseID string) (*ApplicationDraft, error) {
	query := `
 		SELECT id::text, student_email, college_id::text, course_id::text,
 		       step::int, form_data, created_at::text, updated_at::text
 		FROM admissions.application_drafts
 		WHERE student_email = $1`
	args := []interface{}{studentEmail}
	if collegeID != "" && courseID != "" {
		query += ` AND college_id = $2 AND course_id = $3`
		args = append(args, collegeID, courseID)
	} else {
		// If filtering by college only, fall back to that college.
		if collegeID != "" {
			query += ` AND college_id = $2`
			args = append(args, collegeID)
		}
	}
	query += ` ORDER BY updated_at DESC LIMIT 1`

	row := tx.QueryRow(ctx, query, args...)
	var d ApplicationDraft
	if err := row.Scan(&d.ID, &d.StudentEmail, &d.CollegeID, &d.CourseID,
		&d.Step, &d.FormData, &d.CreatedAt, &d.UpdatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &d, nil
}

// ListDrafts returns all of the current user's drafts.
func (r *Repository) ListDrafts(ctx context.Context, tx pgx.Tx, studentEmail string) ([]ApplicationDraft, error) {
	rows, err := tx.Query(ctx, `
 		SELECT id::text, student_email, college_id::text, course_id::text,
 		       step::int, form_data, created_at::text, updated_at::text
 		FROM admissions.application_drafts
 		WHERE student_email = $1
 		ORDER BY updated_at DESC`, studentEmail)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var drafts []ApplicationDraft
	for rows.Next() {
		var d ApplicationDraft
		if err := rows.Scan(&d.ID, &d.StudentEmail, &d.CollegeID, &d.CourseID,
			&d.Step, &d.FormData, &d.CreatedAt, &d.UpdatedAt); err != nil {
			return nil, err
		}
		drafts = append(drafts, d)
	}
	if drafts == nil {
		drafts = []ApplicationDraft{}
	}
	return drafts, rows.Err()
}

// DeleteDraft clears the current user's draft for a college+course
// (reference: delete d.drafts[draftKey] on submit). Only deletes when the row
// belongs to the caller — RLS also enforces this.
func (r *Repository) DeleteDraft(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, courseID string) error {
	_, err := tx.Exec(ctx, `
 		DELETE FROM admissions.application_drafts
 		WHERE student_email = $1 AND college_id = $2::uuid AND course_id = $3::uuid`,
		studentEmail, collegeID, courseID)
	return err
}

// UpsertDraft inserts or updates the current user's draft for a college+course.
func (r *Repository) UpsertDraft(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, courseID string, step int, formData []byte) (*ApplicationDraft, error) {
	var id, createdAt, updatedAt string
	// string, never []byte: QueryExecModeExec encodes []byte as bytea and jsonb
	// rejects it (SQLSTATE 22P02). Keep nil → SQL NULL, not "" (which would
	// violate NOT NULL / write an empty document). See server-architecture §5.19.
	var fd any
	if formData != nil {
		fd = string(formData)
	}
	err := tx.QueryRow(ctx, `
 		INSERT INTO admissions.application_drafts (student_email, college_id, course_id, step, form_data)
 		VALUES ($1, $2, $3, $4, $5)
 		ON CONFLICT (student_email, college_id, course_id) DO UPDATE SET
 			step = EXCLUDED.step,
 			form_data = EXCLUDED.form_data,
 			updated_at = now()
 		RETURNING id::text, created_at::text, updated_at::text`,
		studentEmail, collegeID, courseID, step, fd,
	).Scan(&id, &createdAt, &updatedAt)
	if err != nil {
		return nil, err
	}
	return &ApplicationDraft{
		ID:           id,
		StudentEmail: studentEmail,
		CollegeID:    collegeID,
		CourseID:     courseID,
		Step:         step,
		FormData:     formData,
		CreatedAt:    createdAt,
		UpdatedAt:    updatedAt,
	}, nil
}

// ListTimeline returns the full timeline for the given application (scoped to
// the current student by RLS on applications).
func (r *Repository) ListTimeline(ctx context.Context, tx pgx.Tx, applicationID string) ([]TimelineEntry, error) {
	rows, err := tx.Query(ctx, `
 		SELECT t.id::text, t.application_id::text, t.status::text,
 		       COALESCE(t.note,''), COALESCE(t.actor_email,''), COALESCE(t.actor_role::text,''),
 		       t.created_at::text
 		FROM admissions.application_timeline t
 		WHERE t.application_id = $1
 		ORDER BY t.created_at ASC`, applicationID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var entries []TimelineEntry
	for rows.Next() {
		var e TimelineEntry
		if err := rows.Scan(&e.ID, &e.ApplicationID, &e.Status, &e.Note,
			&e.ActorEmail, &e.ActorRole, &e.CreatedAt); err != nil {
			return nil, err
		}
		entries = append(entries, e)
	}
	if entries == nil {
		entries = []TimelineEntry{}
	}
	return entries, rows.Err()
}

// LatestTimeline returns the most recent timeline entry for an application, or nil.
func (r *Repository) LatestTimeline(ctx context.Context, tx pgx.Tx, applicationID string) (*TimelineEntry, error) {
	row := tx.QueryRow(ctx, `
 		SELECT t.id::text, t.application_id::text, t.status::text,
 		       COALESCE(t.note,''), COALESCE(t.actor_email,''), COALESCE(t.actor_role::text,''),
 		       t.created_at::text
 		FROM admissions.application_timeline t
 		WHERE t.application_id = $1
 		ORDER BY t.created_at DESC NULLS LAST
 		LIMIT 1`, applicationID)
	var e TimelineEntry
	if err := row.Scan(&e.ID, &e.ApplicationID, &e.Status, &e.Note,
		&e.ActorEmail, &e.ActorRole, &e.CreatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &e, nil
}

// ApplicationExistsByID checks whether an application belongs to the current student.
func (r *Repository) ApplicationOwnedBy(ctx context.Context, tx pgx.Tx, applicationID, studentEmail string) (bool, error) {
	var one int
	if err := tx.QueryRow(ctx, `
 		SELECT 1 FROM admissions.applications WHERE id = $1 AND student_email = $2`,
		applicationID, studentEmail).Scan(&one); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// GetApplicationByID fetches one application (RLS scopes visibility to the
// caller — students see own, colleges see own-college, admin sees all).
// Returns nil when not found or not visible.
func (r *Repository) GetApplicationByID(ctx context.Context, tx pgx.Tx, applicationID string) (*Application, error) {
	row := tx.QueryRow(ctx, `
 		SELECT id::text, app_number, student_id, student_email,
 		       college_id::text, course_id::text, status,
 		       COALESCE(admission_number,''), created_at::text, updated_at::text
 		FROM admissions.applications
 		WHERE id = $1::uuid`, applicationID)
	var a Application
	err := row.Scan(&a.ID, &a.AppNumber, &a.StudentID, &a.StudentEmail,
		&a.CollegeID, &a.CourseID, &a.Status, &a.AdmissionNumber, &a.CreatedAt, &a.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

// ─── Eligibility check (micro-commitment, apply-flow step 1) ─────────────────

// EligibilityCheckCourse fetches the course fields needed for the eligibility
// check: name, free-text eligibility, exam, and admission flags.
func (r *Repository) EligibilityCheckCourse(ctx context.Context, tx pgx.Tx, collegeID, courseID string) (*EligibilityCourse, error) {
	var c EligibilityCourse
	err := tx.QueryRow(ctx, `
		SELECT co.name, COALESCE(co.eligibility,''), COALESCE(co.exam,''), co.admission_open, co.archived
		FROM catalog.courses co
		WHERE co.id = $1::uuid AND co.college_id = $2::uuid`, courseID, collegeID,
	).Scan(&c.Name, &c.Eligibility, &c.Exam, &c.AdmissionOpen, &c.Archived)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	c.ID = courseID
	return &c, nil
}

// EligibilityCheckStudent fetches the student's academic record for the
// eligibility check. Returns nil when the student has no academic row yet.
func (r *Repository) EligibilityCheckStudent(ctx context.Context, tx pgx.Tx, userID string) (*EligibilityStudent, error) {
	var st EligibilityStudent
	err := tx.QueryRow(ctx, `
		SELECT COALESCE(tenth_pct::text,''), COALESCE(twelfth_pct::text,''), COALESCE(entrance_exam,'')
		FROM student.student_academic WHERE user_id = $1::uuid`, userID,
	).Scan(&st.TenthPct, &st.TwelfthPct, &st.EntranceExam)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &st, nil
}

// EligibilityCourse is the course side of the eligibility check.
type EligibilityCourse struct {
	ID            string
	Name          string
	Eligibility   string
	Exam          string
	AdmissionOpen bool
	Archived      bool
}

// EligibilityStudent is the student's academic record used by the check.
type EligibilityStudent struct {
	TenthPct     string
	TwelfthPct   string
	EntranceExam string
}

// InsertAuditLog appends to the append-only audit trail (trust rule §12.8).
func (r *Repository) InsertAuditLog(ctx context.Context, tx pgx.Tx, email, role, action, resource string) error {
	_, err := tx.Exec(ctx, `
 		INSERT INTO system.audit_log (user_email, role, action, resource, result)
 		VALUES ($1, $2, $3, $4, 'success')`,
		nullIfEmpty(email), nullIfEmpty(role), action, resource)
	return err
}

// nullIfEmpty maps "" to SQL NULL.
func nullIfEmpty(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}

// nullFloat maps a zero breakdown component to SQL NULL (admission-fee rows
// carry no application-fee split).
func nullFloat(f float64) interface{} {
	if f == 0 {
		return nil
	}
	return f
}

// ─── Status machine (M2) ─────────────────────────────────────────────────────

// LockApplicationForCollege fetches an application FOR UPDATE (row lock for
// the status transition), RLS-scoped to the college caller. Returns nil when
// not found or not the college's application.
func (r *Repository) LockApplicationForCollege(ctx context.Context, tx pgx.Tx, applicationID, collegeID string) (*Application, error) {
	row := tx.QueryRow(ctx, `
 		SELECT id::text, app_number, student_id, student_email,
 		       college_id::text, course_id::text, status,
 		       COALESCE(admission_number,''), created_at::text, updated_at::text
 		FROM admissions.applications
 		WHERE id = $1::uuid AND college_id = $2::uuid
 		FOR UPDATE`, applicationID, collegeID)
	var a Application
	err := row.Scan(&a.ID, &a.AppNumber, &a.StudentID, &a.StudentEmail,
		&a.CollegeID, &a.CourseID, &a.Status, &a.AdmissionNumber, &a.CreatedAt, &a.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

// LockApplicationForStudent fetches an application FOR UPDATE, RLS-scoped to
// the student caller.
func (r *Repository) LockApplicationForStudent(ctx context.Context, tx pgx.Tx, applicationID, studentEmail string) (*Application, error) {
	row := tx.QueryRow(ctx, `
 		SELECT id::text, app_number, student_id, student_email,
 		       college_id::text, course_id::text, status,
 		       COALESCE(admission_number,''), created_at::text, updated_at::text
 		FROM admissions.applications
 		WHERE id = $1::uuid AND student_email = $2
 		FOR UPDATE`, applicationID, studentEmail)
	var a Application
	err := row.Scan(&a.ID, &a.AppNumber, &a.StudentID, &a.StudentEmail,
		&a.CollegeID, &a.CourseID, &a.Status, &a.AdmissionNumber, &a.CreatedAt, &a.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

// UpdateApplicationStatus sets the status (updated_at handled by trigger).
func (r *Repository) UpdateApplicationStatus(ctx context.Context, tx pgx.Tx, applicationID, status string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE admissions.applications SET status = $2 WHERE id = $1::uuid`,
		applicationID, status)
	return err
}

// InsertTimeline appends a timeline entry (append-only via trigger, §12.8).
func (r *Repository) InsertTimeline(ctx context.Context, tx pgx.Tx, applicationID, status, note, actorEmail, actorRole string) error {
	_, err := tx.Exec(ctx, `
 		INSERT INTO admissions.application_timeline (application_id, status, note, actor_email, actor_role)
 		VALUES ($1::uuid, $2, $3, $4, $5)`,
		applicationID, status, note, nullIfEmpty(actorEmail), nullIfEmpty(actorRole))
	return err
}

// InsertNotification creates a student notification (reference record shape:
// {userEmail, text, read:false}, L1142/L1237).
func (r *Repository) InsertNotification(ctx context.Context, tx pgx.Tx, userEmail, text string) error {
	_, err := tx.Exec(ctx, `
 		INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`,
		userEmail, text)
	return err
}

// InsertPayment records a completed payment with the consent snapshot
// (reference: {termsVersion, refundPolicyVersion, acceptedAt}, L935).
func (r *Repository) InsertPayment(ctx context.Context, tx pgx.Tx, applicationID string, ptype, method, txnID, gatewayRef, termsVersion, refundVersion string, amount, collegeFee, platformFee float64) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `
 		INSERT INTO admissions.payments
 			(application_id, type, amount, college_fee, platform_fee, method, status, txn_id, gateway_ref,
 			 consent_terms_version, consent_refund_version, consent_accepted_at)
 		VALUES ($1::uuid, $2::payment_type, $3, $4, $5, $6::payment_method, 'paid', $7, $8, $9, $10, now())
 		RETURNING id::text`,
		applicationID, ptype, amount, nullFloat(collegeFee), nullFloat(platformFee), method, txnID, nullIfEmpty(gatewayRef),
		nullIfEmpty(termsVersion), nullIfEmpty(refundVersion)).Scan(&id)
	return id, err
}

// FindPayment returns the student's first payment of the given type for an
// application (reference: payments.find(p => p.type === ...)).
func (r *Repository) FindPayment(ctx context.Context, tx pgx.Tx, applicationID, ptype string) (*Payment, error) {
	row := tx.QueryRow(ctx, `
 		SELECT id::text, application_id::text, type::text, amount,
 		       COALESCE(college_fee,0), COALESCE(platform_fee,0), status::text,
 		       COALESCE(txn_id,''), COALESCE(gateway_ref,''), created_at::text
 		FROM admissions.payments
 		WHERE application_id = $1::uuid AND type = $2::payment_type
 		ORDER BY created_at LIMIT 1`, applicationID, ptype)
	var p Payment
	err := row.Scan(&p.ID, &p.ApplicationID, &p.Type, &p.Amount, &p.CollegeFee, &p.PlatformFee, &p.Status,
		&p.TxnID, &p.GatewayRef, &p.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// ListPayments returns every payment for an application (reference
// ApplicationCard: app.payments — receipts per application). RLS scopes rows.
func (r *Repository) ListPayments(ctx context.Context, tx pgx.Tx, applicationID string) ([]Payment, error) {
	rows, err := tx.Query(ctx, `
 		SELECT id::text, application_id::text, type::text, amount,
 		       COALESCE(college_fee,0), COALESCE(platform_fee,0),
 		       method::text, status::text,
 		       COALESCE(txn_id,''), COALESCE(gateway_ref,''), created_at::text
 		FROM admissions.payments
 		WHERE application_id = $1::uuid
 		ORDER BY created_at`, applicationID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Payment
	for rows.Next() {
		var p Payment
		if err := rows.Scan(&p.ID, &p.ApplicationID, &p.Type, &p.Amount,
			&p.CollegeFee, &p.PlatformFee, &p.Method, &p.Status,
			&p.TxnID, &p.GatewayRef, &p.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// GetCancellationDays returns the college's admission cancellation window
// (reference: college.admission.admissionCancellationDays, L156/L181; nil when
// the college has not configured one).
func (r *Repository) GetCancellationDays(ctx context.Context, tx pgx.Tx, collegeID string) (*int, error) {
	var days *int
	err := tx.QueryRow(ctx, `
 		SELECT admission_cancellation_days FROM catalog.college_admission
 		WHERE college_id = $1::uuid`, collegeID).Scan(&days)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return days, nil
}

// GetCollegeApplicationFee returns the college's own application fee
// (catalog.college_admission.application_fee), 0 when unset. The student pays
// exactly this fee — AARVETHU's service charge is deducted from it, never
// added on top (AY 2027–28 deduction model).
func (r *Repository) GetCollegeApplicationFee(ctx context.Context, tx pgx.Tx, collegeID string) (float64, error) {
	var fee float64
	err := tx.QueryRow(ctx, `
		SELECT COALESCE(application_fee, 0) FROM catalog.college_admission
		WHERE college_id = $1::uuid`, collegeID).Scan(&fee)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	return fee, err
}

// PlatformCharge returns the AARVETHU service charge deducted from a paid
// college fee: ₹250 on a paid application fee, ₹750 on a paid admission fee.
// kind is "application" or "admission". The college's agreed contract terms
// (Founding 100 grandfathering, migration 119) win over the platform default
// in pricing_master. The SQL reader is SECURITY DEFINER because the contract
// table and pricing_master are not readable from the student's payment.
func (r *Repository) PlatformCharge(ctx context.Context, tx pgx.Tx, collegeID, kind string) (float64, error) {
	var charge float64
	err := tx.QueryRow(ctx, `SELECT crm.fn_platform_charge_for($1::uuid, $2)`, collegeID, kind).Scan(&charge)
	return charge, err
}

// InsertCollegeEarning appends the college's split of a paid application fee to
// the sandbox earnings ledger (idempotent per payment).
func (r *Repository) InsertCollegeEarning(ctx context.Context, tx pgx.Tx, collegeID, applicationID, paymentID string, collegeAmount, platformAmount float64, txnID string) error {
	var cu, role, email string
	var vis bool
	diagErr := tx.QueryRow(ctx, `SELECT current_user::text, COALESCE(current_setting('app.current_user_role', true), '<null>'), COALESCE(current_setting('app.current_user_email', true), '<null>')`).Scan(&cu, &role, &email)
	visErr := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM admissions.applications a WHERE a.id = $1::uuid)`, applicationID).Scan(&vis)
	var pols string
	polErr := tx.QueryRow(ctx, `SELECT COALESCE(string_agg(policyname || ':' || permissive || ':' || cmd || ':' || COALESCE(qual,'-') || ':' || COALESCE(with_check,'-'), ' | '), '<none>') FROM pg_policies WHERE schemaname = 'catalog' AND tablename = 'college_earnings'`).Scan(&pols)
	probe := "<none>"
	if sp, serr := tx.Begin(ctx); serr == nil {
		_, perr := sp.Exec(ctx, `
			INSERT INTO catalog.college_earnings
				(college_id, application_id, payment_id, college_amount, platform_amount, txn_id)
			VALUES ($1::uuid, $2::uuid, gen_random_uuid(), 0, 0, 'diag-probe')`, collegeID, applicationID)
		probe = fmt.Sprintf("%v", perr)
		_ = sp.Rollback(ctx)
	} else {
		probe = fmt.Sprintf("savepoint: %v", serr)
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO catalog.college_earnings
			(college_id, application_id, payment_id, college_amount, platform_amount, txn_id)
		VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6)
		ON CONFLICT (payment_id) DO NOTHING`,
		collegeID, applicationID, paymentID, collegeAmount, platformAmount, txnID)
	if err != nil {
		return fmt.Errorf("%w [diag user=%s role=%s email=%s application=%s college=%s payment=%s diagErr=%v visible=%v visErr=%v polErr=%v probe=%s]", err, cu, role, email, applicationID, collegeID, paymentID, diagErr, vis, visErr, polErr, probe)
	}
	return nil
}

// GetCollegeName returns the college's display name (for notifications —
// reference template uses the college name, L1237).
func (r *Repository) GetCollegeName(ctx context.Context, tx pgx.Tx, collegeID string) (string, error) {
	var name string
	err := tx.QueryRow(ctx, `
 		SELECT name FROM catalog.colleges WHERE id = $1::uuid`, collegeID).Scan(&name)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return name, err
}

// ─── Refunds (M2) ───────────────────────────────────────────────────────────

const refundJoinColumns = `
 	rr.id::text, rr.application_id::text, a.student_email,
 	COALESCE(c.name, ''), rr.type::text, rr.pct,
 	rr.reason, rr.amount, rr.status::text,
 	COALESCE(rr.decision_note,''), COALESCE(rr.decided_by,''),
 	COALESCE(rr.decided_at::text,''), rr.created_at::text`

func scanRefund(row pgx.Row) (*RefundRequest, error) {
	var rr RefundRequest
	err := row.Scan(&rr.ID, &rr.ApplicationID, &rr.StudentEmail, &rr.CollegeName,
		&rr.Type, &rr.RefundPercent, &rr.Reason, &rr.Amount, &rr.Status,
		&rr.DecisionNote, &rr.DecidedBy, &rr.DecidedAt, &rr.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &rr, nil
}

// GetRefundByID fetches one refund request (RLS-scoped: admin sees all,
// students see own via the join through their applications).
func (r *Repository) GetRefundByID(ctx context.Context, tx pgx.Tx, refundID string) (*RefundRequest, error) {
	return scanRefund(tx.QueryRow(ctx, `
 		SELECT `+refundJoinColumns+`
 		FROM admissions.refund_requests rr
 		JOIN admissions.applications a ON a.id = rr.application_id
 		JOIN catalog.colleges c ON c.id = a.college_id
 		WHERE rr.id = $1::uuid`, refundID))
}

// ListRefundsForStudent returns the student's refund requests.
func (r *Repository) ListRefundsForStudent(ctx context.Context, tx pgx.Tx, studentEmail string) ([]RefundRequest, error) {
	rows, err := tx.Query(ctx, `
 		SELECT `+refundJoinColumns+`
 		FROM admissions.refund_requests rr
 		JOIN admissions.applications a ON a.id = rr.application_id
 		JOIN catalog.colleges c ON c.id = a.college_id
 		WHERE a.student_email = $1
 		ORDER BY rr.created_at DESC`, studentEmail)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []RefundRequest{}
	for rows.Next() {
		rr := RefundRequest{}
		if err := rows.Scan(&rr.ID, &rr.ApplicationID, &rr.StudentEmail, &rr.CollegeName,
			&rr.Type, &rr.RefundPercent, &rr.Reason, &rr.Amount, &rr.Status,
			&rr.DecisionNote, &rr.DecidedBy, &rr.DecidedAt, &rr.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, rr)
	}
	return out, rows.Err()
}

// ListAllRefunds returns every refund request with context (admin panel,
// reference RefundRequestsPanel L1383–1398).
func (r *Repository) ListAllRefunds(ctx context.Context, tx pgx.Tx) ([]RefundRequest, error) {
	rows, err := tx.Query(ctx, `
 		SELECT `+refundJoinColumns+`
 		FROM admissions.refund_requests rr
 		JOIN admissions.applications a ON a.id = rr.application_id
 		JOIN catalog.colleges c ON c.id = a.college_id
 		ORDER BY rr.created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []RefundRequest{}
	for rows.Next() {
		rr := RefundRequest{}
		if err := rows.Scan(&rr.ID, &rr.ApplicationID, &rr.StudentEmail, &rr.CollegeName,
			&rr.Type, &rr.RefundPercent, &rr.Reason, &rr.Amount, &rr.Status,
			&rr.DecisionNote, &rr.DecidedBy, &rr.DecidedAt, &rr.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, rr)
	}
	return out, rows.Err()
}

// SetRefundDecision records the admin decision (reference L1385–1395).
func (r *Repository) SetRefundDecision(ctx context.Context, tx pgx.Tx, refundID, decision, adminEmail string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE admissions.refund_requests
 		SET status = $2::refund_status, decided_by = $3, decided_at = now()
 		WHERE id = $1::uuid`, refundID, decision, adminEmail)
	return err
}

// InsertRefundRequest creates a refund request (reference shapes: withdraw
// 60% L902; auto 60% L858; admission cancellation pct NULL L913).
// Schema columns: type (refund_type enum), pct (smallint, nullable) — no
// payment_id column (db-schema.md §7.5).
func (r *Repository) InsertRefundRequest(ctx context.Context, tx pgx.Tx, applicationID, rtype, reason string, pct *int, amount float64) (*RefundRequest, error) {
	var id, createdAt string
	var pctVal interface{}
	if pct != nil {
		pctVal = *pct
	}
	err := tx.QueryRow(ctx, `
 		INSERT INTO admissions.refund_requests
 			(application_id, type, pct, reason, amount, status)
 		VALUES ($1::uuid, $2::refund_type, $3, $4, $5, 'requested')
 		RETURNING id::text, created_at::text`,
		applicationID, rtype, pctVal, reason, amount).Scan(&id, &createdAt)
	if err != nil {
		return nil, err
	}
	pctCopy := pct
	return &RefundRequest{
		ID:            id,
		ApplicationID: applicationID,
		Type:          rtype,
		RefundPercent: pctCopy,
		Reason:        reason,
		Amount:        amount,
		Status:        "requested",
		CreatedAt:     createdAt,
	}, nil
}

// HasRefundOfType reports whether the application already has a refund
// request of the given type (reference: !other.refundRequests / the cancel
// window block, L424).
func (r *Repository) HasRefundOfType(ctx context.Context, tx pgx.Tx, applicationID, rtype string) (bool, error) {
	var one int
	err := tx.QueryRow(ctx, `
 		SELECT 1 FROM admissions.refund_requests
 		WHERE application_id = $1::uuid AND type = $2::refund_type LIMIT 1`,
		applicationID, rtype).Scan(&one)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// ─── Course seats (M2) ──────────────────────────────────────────────────────

// DecrementSeat atomically decrements seats_remaining, floored at 0
// (reference: co.seatsRemaining = Math.max(0, seatsRemaining - 1), L851).
// Runs via the SECURITY DEFINER function platform.fn_decrement_seat (017) —
// the caller is the student's payment transaction, which must not hold
// UPDATE rights on college-owned catalog rows.
func (r *Repository) DecrementSeat(ctx context.Context, tx pgx.Tx, courseID string) (int, error) {
	var remaining int
	err := tx.QueryRow(ctx, `SELECT platform.fn_decrement_seat($1::uuid)`, courseID).Scan(&remaining)
	return remaining, err
}

// GetCollegeAdmissionFee returns the college's listed admission fee
// (catalog.college_admission.admission_fee), or nil when the college has not
// published one. The student pays exactly this fee (user-directed 2026-09-28);
// AARVETHU deducts its confirmed admission charge from it before settling the
// balance to the college (AY 2027–28 deduction model). The retired
// round(tuition × 0.1) formula is gone.
func (r *Repository) GetCollegeAdmissionFee(ctx context.Context, tx pgx.Tx, collegeID string) (*float64, error) {
	var fee *float64
	err := tx.QueryRow(ctx, `
 		SELECT admission_fee FROM catalog.college_admission
 		WHERE college_id = $1::uuid`, collegeID).Scan(&fee)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return fee, nil
}

// FeeBounds returns the configured [min,max] for a fee field from the
// Super-Admin profile schema (system.profile_fields). Missing bounds fall back
// to the historical hard caps so payment can never silently drift.
func (r *Repository) FeeBounds(ctx context.Context, tx pgx.Tx, section, key string, defMin, defMax float64) (float64, float64, error) {
	var minV, maxV *float64
	err := tx.QueryRow(ctx, `
 		SELECT CASE WHEN has_min THEN min_value END,
 		       CASE WHEN has_max THEN max_value END
 		FROM system.profile_fields
 		WHERE section_key = $1 AND key = $2`, section, key).Scan(&minV, &maxV)
	if errors.Is(err, pgx.ErrNoRows) {
		return defMin, defMax, nil
	}
	if err != nil {
		return defMin, defMax, err
	}
	min, max := defMin, defMax
	if minV != nil {
		min = *minV
	}
	if maxV != nil {
		max = *maxV
	}
	return min, max, nil
}

// SetAdmissionNumber stores the generated admission number on confirmation.
func (r *Repository) SetAdmissionNumber(ctx context.Context, tx pgx.Tx, applicationID, admissionNumber string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE admissions.applications SET admission_number = $2 WHERE id = $1::uuid`,
		applicationID, admissionNumber)
	return err
}

// SetOfferAccepted records offer acceptance metadata (reference L918 — does
// NOT change status).
func (r *Repository) SetOfferAccepted(ctx context.Context, tx pgx.Tx, applicationID, email string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE admissions.applications
 		SET offer_accepted_at = now(), offer_accepted_by = $2
 		WHERE id = $1::uuid`, applicationID, email)
	return err
}

// HasCurrentKYCForUser reports whether the student has a current KYC document
// (migration 091). Read-only cross-schema check for the offer-acceptance soft
// gate; the student's own row is visible through the kyc_self RLS policy.
func (r *Repository) HasCurrentKYCForUser(ctx context.Context, tx pgx.Tx, userID string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM student.student_kyc_documents
			WHERE user_id = $1 AND is_current
		)`, userID).Scan(&ok)
	if err != nil {
		return false, err
	}
	return ok, nil
}

// StudentHasConfirmedElsewhere checks the one-active-admission invariant
// (reference L836–839: any other application with status confirmed).
func (r *Repository) StudentHasConfirmedElsewhere(ctx context.Context, tx pgx.Tx, studentEmail, excludeApplicationID string) (bool, error) {
	var one int
	err := tx.QueryRow(ctx, `
 		SELECT 1 FROM admissions.applications
 		WHERE student_email = $1 AND id != $2::uuid AND status = 'confirmed'
 		LIMIT 1`, studentEmail, excludeApplicationID).Scan(&one)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// ListOffersElsewhere returns the student's other applications currently in
// status 'offer' (targets of the auto offer_unavailable + 70% refund rule,
// reference L852–861).
func (r *Repository) ListOffersElsewhere(ctx context.Context, tx pgx.Tx, studentEmail, excludeApplicationID string) ([]Application, error) {
	rows, err := tx.Query(ctx, `
 		SELECT a.id::text, a.app_number, a.student_id, a.student_email,
 		       a.college_id::text, c.name, a.course_id::text, co.name, a.status,
 		       COALESCE(a.admission_number,''), a.created_at::text, a.updated_at::text
 		FROM admissions.applications a
 		JOIN catalog.colleges c ON c.id = a.college_id
 		JOIN catalog.courses co ON co.id = a.course_id
 		WHERE a.student_email = $1 AND a.id != $2::uuid AND a.status = 'offer'`,
		studentEmail, excludeApplicationID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var apps []Application
	for rows.Next() {
		var a Application
		if err := rows.Scan(&a.ID, &a.AppNumber, &a.StudentID, &a.StudentEmail,
			&a.CollegeID, &a.CollegeName, &a.CourseID, &a.CourseName, &a.Status,
			&a.AdmissionNumber, &a.CreatedAt, &a.UpdatedAt); err != nil {
			return nil, err
		}
		apps = append(apps, a)
	}
	return apps, rows.Err()
}

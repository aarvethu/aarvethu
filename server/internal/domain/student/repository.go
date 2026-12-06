// Package student — repository layer.
// SQL queries for student.student_profiles, student_personal, student_academic,
// student_preferences, saved_colleges, and compare_list.
// Uses the pgx.Tx from the RLS middleware context. RLS policies (§11.6) filter
// every row to the current user; we additionally scope by the authenticated
// user_id passed in for correctness (defense-in-depth).
package student

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
)

var ErrNotFound = errors.New("student: not found")

// CompareCap is the maximum number of colleges allowed in a student's compare list.
// Mirrors the reference implementation's limit of 5 (aarvethu-app-v8.html).
const CompareCap = 5

// CompareMaxErrorFrag is a substring of the error raised by the database trigger
// fn_compare_max5 (migration 012) when the compare list is full.
const CompareMaxErrorFrag = "Compare list maximum is 5 colleges"

// Repository handles all SQL for the student domain.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// GetProfile loads the current user's full profile (personal + academic + preferences)
// plus their saved_college and compare_list ids.
// All rows are scoped to userID (which equals the RLS current_user_id).
func (r *Repository) GetProfile(ctx context.Context, tx pgx.Tx, userID string) (*StudentProfile, error) {
	prof := &StudentProfile{UserID: userID}

	// Personal — dob is DATE and must be cast ::text; nullable text uses COALESCE.
	// updated_at is the personal row's timestamp (for the profile "Last updated").
	err := tx.QueryRow(ctx, `
		SELECT COALESCE(dob::text, ''), COALESCE(gender,''), COALESCE(address,''),
		       COALESCE(state,''), COALESCE(district,''), COALESCE(city,''), COALESCE(pin,''),
		       COALESCE(updated_at::text,'')
		FROM student.student_personal
		WHERE user_id = $1`, userID,
	).Scan(&prof.Personal.DOB, &prof.Personal.Gender, &prof.Personal.Address,
		&prof.Personal.State, &prof.Personal.District, &prof.Personal.City, &prof.Personal.Pin,
		&prof.PersonalUpdatedAt)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	// Academic — NUMERIC cast ::text for the percentage fields, SMALLINT cast
	// ::text for the year fields.
	err = tx.QueryRow(ctx, `
 		SELECT COALESCE(tenth_pct::text,''), COALESCE(tenth_year::text,''),
 		       COALESCE(twelfth_pct::text,''), COALESCE(twelfth_year::text,''),
 		       COALESCE(degree,''), COALESCE(entrance_exam,''), COALESCE(marks,'')
 		FROM student.student_academic
 		WHERE user_id = $1`, userID,
	).Scan(&prof.Academic.Tenth, &prof.Academic.TenthYear, &prof.Academic.Twelfth,
		&prof.Academic.TwelfthYear, &prof.Academic.Degree, &prof.Academic.EntranceExam,
		&prof.Academic.Marks)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	// Preferences — preferred_college_id is UUID ::text; preferred_states/cities are TEXT[].
	err = tx.QueryRow(ctx, `
 		SELECT COALESCE(preferred_college_id::text,''), COALESCE(course,''), COALESCE(stream,''),
 		       COALESCE(degree,''), COALESCE(interest_course,''),
 		       COALESCE(preferred_states,'{}'), COALESCE(preferred_cities,'{}'),
 		       COALESCE(budget,''), COALESCE(hostel,''), COALESCE(study_mode,''),
 		       COALESCE(career_interests,''), COALESCE(discipline,''),
 		       COALESCE(admission_year::text,''), COALESCE(qualification,''),
 		       COALESCE(marks::text,''), COALESCE(entrance_exam,''),
 		       COALESCE(entrance_score::text,''), COALESCE(district,''),
 		       COALESCE(transport,'')
 		FROM student.student_preferences
 		WHERE user_id = $1`, userID,
	).Scan(&prof.Preferences.CollegeID, &prof.Preferences.Course, &prof.Preferences.Stream,
		&prof.Preferences.Degree, &prof.Preferences.InterestCourse,
		&prof.Preferences.States, &prof.Preferences.Cities,
		&prof.Preferences.Budget, &prof.Preferences.Hostel, &prof.Preferences.StudyMode,
		&prof.Preferences.CareerInterests, &prof.Preferences.Discipline,
		&prof.Preferences.AdmissionYear, &prof.Preferences.Qualification,
		&prof.Preferences.Marks, &prof.Preferences.EntranceExam,
		&prof.Preferences.EntranceScore, &prof.Preferences.District,
		&prof.Preferences.Transport)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	return prof, nil
}

// GetSavedColleges returns the current user's saved college ids.
func (r *Repository) GetSavedColleges(ctx context.Context, tx pgx.Tx, userID string) ([]string, error) {
	rows, err := tx.Query(ctx, `
 		SELECT college_id::text FROM student.saved_colleges
 		WHERE user_id = $1 ORDER BY saved_at ASC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	if ids == nil {
		ids = []string{}
	}
	return ids, rows.Err()
}

// GetCompareList returns the current user's compare list college ids, ordered by position.
func (r *Repository) GetCompareList(ctx context.Context, tx pgx.Tx, userID string) ([]string, error) {
	rows, err := tx.Query(ctx, `
 		SELECT college_id::text FROM student.compare_list
 		WHERE user_id = $1 ORDER BY position ASC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	if ids == nil {
		ids = []string{}
	}
	return ids, rows.Err()
}

// CountCompare returns the number of colleges currently in the user's compare list.
func (r *Repository) CountCompare(ctx context.Context, tx pgx.Tx, userID string) (int, error) {
	var n int
	if err := tx.QueryRow(ctx, `
 		SELECT count(*) FROM student.compare_list WHERE user_id = $1`, userID).Scan(&n); err != nil {
		return 0, err
	}
	return n, nil
}

// HasCompare reports whether the college is already in the user's compare list.
func (r *Repository) HasCompare(ctx context.Context, tx pgx.Tx, userID, collegeID string) (bool, error) {
	var one int
	if err := tx.QueryRow(ctx, `
 		SELECT 1 FROM student.compare_list WHERE user_id = $1 AND college_id = $2`,
		userID, collegeID).Scan(&one); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// AddSavedCollege upserts a college into the user's saved_colleges (toggle-on semantics).
func (r *Repository) AddSavedCollege(ctx context.Context, tx pgx.Tx, userID, collegeID string) error {
	_, err := tx.Exec(ctx, `
 		INSERT INTO student.saved_colleges (user_id, college_id)
 		VALUES ($1, $2)
 		ON CONFLICT (user_id, college_id) DO NOTHING`, userID, collegeID)
	return err
}

// RemoveSavedCollege deletes a college from the user's saved_colleges. Returns true if a row was removed.
func (r *Repository) RemoveSavedCollege(ctx context.Context, tx pgx.Tx, userID, collegeID string) (bool, error) {
	ct, err := tx.Exec(ctx, `
 		DELETE FROM student.saved_colleges WHERE user_id = $1 AND college_id = $2`, userID, collegeID)
	if err != nil {
		return false, err
	}
	return ct.RowsAffected() > 0, nil
}

// ErrCompareFull is returned when the database-level BEFORE INSERT trigger
// (fn_compare_max5, migration 012) rejects an insert because the compare list
// already has CompareCap colleges.
var ErrCompareFull = errors.New("student: compare list is full")

// AddCompare adds a college to the compare list at the next position.
// The database triggers fn_compare_max5 (migration 012) as an authoritative
// cap on 5; when that trigger raises, we surface ErrCompareFull.
func (r *Repository) AddCompare(ctx context.Context, tx pgx.Tx, userID, collegeID string) error {
	var max int
	if err := tx.QueryRow(ctx, `
 		SELECT COALESCE(MAX(position), 0) FROM student.compare_list WHERE user_id = $1`, userID).Scan(&max); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
 		INSERT INTO student.compare_list (user_id, college_id, position)
 		VALUES ($1, $2, $3)
 		ON CONFLICT (user_id, college_id) DO UPDATE SET position = EXCLUDED.position`,
		userID, collegeID, max+1)
	if err != nil {
		if strings.Contains(err.Error(), CompareMaxErrorFrag) {
			return ErrCompareFull
		}
		return err
	}
	return nil
}

// RemoveCompare deletes a college from the compare list. Returns true if a row was removed.
func (r *Repository) RemoveCompare(ctx context.Context, tx pgx.Tx, userID, collegeID string) (bool, error) {
	ct, err := tx.Exec(ctx, `
 		DELETE FROM student.compare_list WHERE user_id = $1 AND college_id = $2`, userID, collegeID)
	if err != nil {
		return false, err
	}
	return ct.RowsAffected() > 0, nil
}

// UpdatePersonal upserts the current user's personal row.
func (r *Repository) UpdatePersonal(ctx context.Context, tx pgx.Tx, userID string, p PersonalInfo) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO student.student_personal (user_id, dob, gender, address, state, district, city, pin)
		VALUES ($1, NULLIF($2,'')::date, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (user_id) DO UPDATE SET
			dob = EXCLUDED.dob,
			gender = EXCLUDED.gender,
			address = EXCLUDED.address,
			state = EXCLUDED.state,
			district = EXCLUDED.district,
			city = EXCLUDED.city,
			pin = EXCLUDED.pin,
			updated_at = now()`,
		userID, p.DOB, p.Gender, p.Address, p.State, p.District, p.City, p.Pin)
	return err
}

// UpdateAcademic upserts the current user's academic row.
// tenth_pct/twelfth_pct are NUMERIC — store as text and cast, or NULL when empty.
func (r *Repository) UpdateAcademic(ctx context.Context, tx pgx.Tx, userID string, a AcademicInfo) error {
	_, err := tx.Exec(ctx, `
 		INSERT INTO student.student_academic (user_id, tenth_pct, tenth_year, twelfth_pct, twelfth_year, degree, entrance_exam, marks)
 		VALUES ($1, NULLIF($2,'')::numeric, NULLIF($3,'')::smallint,
 		        NULLIF($4,'')::numeric, NULLIF($5,'')::smallint, $6, $7, $8)
 		ON CONFLICT (user_id) DO UPDATE SET
 			tenth_pct = EXCLUDED.tenth_pct,
 			tenth_year = EXCLUDED.tenth_year,
 			twelfth_pct = EXCLUDED.twelfth_pct,
 			twelfth_year = EXCLUDED.twelfth_year,
 			degree = EXCLUDED.degree,
 			entrance_exam = EXCLUDED.entrance_exam,
 			marks = EXCLUDED.marks,
 			updated_at = now()`,
		userID, a.Tenth, a.TenthYear, a.Twelfth, a.TwelfthYear, a.Degree, a.EntranceExam, a.Marks)
	return err
}

// UpdatePreferences upserts the current user's preferences row.
func (r *Repository) UpdatePreferences(ctx context.Context, tx pgx.Tx, userID string, p PreferenceInfo) error {
	_, err := tx.Exec(ctx, `
 		INSERT INTO student.student_preferences (user_id, preferred_college_id, course, stream, degree,
 			interest_course, preferred_states, preferred_cities, budget, hostel, study_mode, career_interests,
 			discipline, admission_year, qualification, marks, entrance_exam, entrance_score, district, transport)
 		VALUES ($1, NULLIF($2,'')::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
 		        NULLIF($13,''), NULLIF($14,'')::smallint, NULLIF($15,''), NULLIF($16,'')::numeric,
 		        NULLIF($17,''), NULLIF($18,'')::numeric, NULLIF($19,''), NULLIF($20,''))
 		ON CONFLICT (user_id) DO UPDATE SET
 			preferred_college_id = EXCLUDED.preferred_college_id,
 			course = EXCLUDED.course,
 			stream = EXCLUDED.stream,
 			degree = EXCLUDED.degree,
 			interest_course = EXCLUDED.interest_course,
 			preferred_states = EXCLUDED.preferred_states,
 			preferred_cities = EXCLUDED.preferred_cities,
 			budget = EXCLUDED.budget,
 			hostel = EXCLUDED.hostel,
 			study_mode = EXCLUDED.study_mode,
 			career_interests = EXCLUDED.career_interests,
 			discipline = EXCLUDED.discipline,
 			admission_year = EXCLUDED.admission_year,
 			qualification = EXCLUDED.qualification,
 			marks = EXCLUDED.marks,
 			entrance_exam = EXCLUDED.entrance_exam,
 			entrance_score = EXCLUDED.entrance_score,
 			district = EXCLUDED.district,
 			transport = EXCLUDED.transport,
 			updated_at = now()`,
		userID, p.CollegeID, p.Course, p.Stream, p.Degree, p.InterestCourse,
		p.States, p.Cities, p.Budget, p.Hostel, p.StudyMode, p.CareerInterests,
		p.Discipline, p.AdmissionYear, p.Qualification, p.Marks, p.EntranceExam,
		p.EntranceScore, p.District, p.Transport)
	return err
}

// collegeExists verifies a college exists (and is not deleted) in the catalog.
func (r *Repository) collegeExists(ctx context.Context, tx pgx.Tx, collegeID string) (bool, error) {
	var one int
	if err := tx.QueryRow(ctx, `
 		SELECT 1 FROM catalog.colleges WHERE id = $1 AND deleted_at IS NULL`, collegeID).Scan(&one); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// EnsureCollegeExists returns an error string formatting helper used by the service.
func (r *Repository) CheckCollege(ctx context.Context, tx pgx.Tx, collegeID string) error {
	if collegeID == "" {
		return fmt.Errorf("missing college_id")
	}
	ok, err := r.collegeExists(ctx, tx, collegeID)
	if err != nil {
		return err
	}
	if !ok {
		return ErrNotFound
	}
	return nil
}

// ListImportantDates returns the admin-curated platform reference calendar,
// ordered by due_date (then sort_order) with a cap of 8. Read-only public data
// via the dates_public RLS policy (migration 029) — no user scoping needed.
func (r *Repository) ListImportantDates(ctx context.Context, tx pgx.Tx) ([]ImportantDate, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, title, COALESCE(category,''), due_date::text,
		       COALESCE(link,''), sort_order
		FROM system.important_dates
		ORDER BY due_date ASC, sort_order ASC
		LIMIT 8`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var dates []ImportantDate
	for rows.Next() {
		var d ImportantDate
		if err := rows.Scan(&d.ID, &d.Title, &d.Category, &d.DueDate, &d.Link, &d.SortOrder); err != nil {
			return nil, err
		}
		dates = append(dates, d)
	}
	if dates == nil {
		dates = []ImportantDate{}
	}
	return dates, rows.Err()
}

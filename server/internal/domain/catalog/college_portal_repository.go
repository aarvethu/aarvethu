// college_portal_repository.go — SQL for the college portal write side (M3).
// All writes are RLS-scoped to the caller's college (app.current_college_id).
package catalog

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/pgjson"
)

// GetPartnerStatus returns the college's current partner_status.
func (r *Repository) GetPartnerStatus(ctx context.Context, tx pgx.Tx, collegeID string) (string, error) {
	var status string
	err := tx.QueryRow(ctx,
		`SELECT partner_status::text FROM catalog.colleges WHERE id = $1::uuid`, collegeID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", fmt.Errorf("college not found")
	}
	return status, err
}

// GetCompletionPercent reads catalog.colleges.completion_percent (migration 063).
// Used by the server-side submit guard so the 100% rule is enforced beyond the UI.
func (r *Repository) GetCompletionPercent(ctx context.Context, tx pgx.Tx, collegeID string) (int, error) {
	var pct int
	err := tx.QueryRow(ctx,
		`SELECT completion_percent FROM catalog.colleges WHERE id = $1::uuid`, collegeID).Scan(&pct)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, fmt.Errorf("college not found")
	}
	return pct, err
}

// SetPartnerStatus updates the college's partner status (college submit path;
// admin verify/suspend path calls this too under the admin context).
func (r *Repository) SetPartnerStatus(ctx context.Context, tx pgx.Tx, collegeID, status string) error {
	_, err := tx.Exec(ctx, `
 		UPDATE catalog.colleges SET partner_status = $2::college_status
 		WHERE id = $1::uuid`, collegeID, status)
	return err
}

// UpdateCollegeFields patches whitelisted basic-detail columns.
func (r *Repository) UpdateCollegeFields(ctx context.Context, tx pgx.Tx, collegeID string, fields map[string]interface{}, allowed map[string]bool) error {
	var sets []string
	var args []interface{}
	for col, val := range fields {
		if !allowed[col] {
			continue
		}
		args = append(args, val)
		if col == "ownership" {
			// Explicit enum cast: pgx does not know public.ownership_type at
			// prepare time, and the Super-Admin correction path passes text.
			sets = append(sets, fmt.Sprintf("ownership = $%d::public.ownership_type", len(args)))
			continue
		}
		sets = append(sets, fmt.Sprintf("%s = $%d", col, len(args)))
	}
	if len(sets) == 0 {
		return nil
	}
	args = append(args, collegeID)
	query := fmt.Sprintf(`UPDATE catalog.colleges SET %s WHERE id = $%d::uuid`,
		strings.Join(sets, ", "), len(args))
	_, err := tx.Exec(ctx, query, args...)
	return err
}

// GetCollegeColumns reads the requested catalog.colleges columns for the
// merged-row mandatory check. Column names come only from the fixed
// basic/location allowlists in the service, never from request input.
func (r *Repository) GetCollegeColumns(ctx context.Context, tx pgx.Tx, collegeID string, columns []string) (map[string]interface{}, error) {
	if len(columns) == 0 {
		return map[string]interface{}{}, nil
	}
	query := fmt.Sprintf(`SELECT %s FROM catalog.colleges WHERE id = $1::uuid`, strings.Join(columns, ", "))
	rows, err := tx.Query(ctx, query, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	if !rows.Next() {
		return nil, phttp.NewNotFound("college not found")
	}
	values, err := rows.Values()
	if err != nil {
		return nil, err
	}
	out := make(map[string]interface{}, len(columns))
	for i, col := range columns {
		out[col] = values[i]
	}
	return out, nil
}

// GetSectionColumn reads one stored column of a 1:1 college section table. The
// table and column come only from the fixed sectionTables registry, never
// request input. A section that was never saved has no row and returns "".
func (r *Repository) GetSectionColumn(ctx context.Context, tx pgx.Tx, collegeID, section, column string) (string, error) {
	cfg, ok := sectionTables[section]
	if !ok {
		return "", fmt.Errorf("unknown section: %s", section)
	}
	col, ok := cfg.cols[column]
	if !ok {
		return "", fmt.Errorf("unknown column %s for section %s", column, section)
	}
	var out *string
	err := tx.QueryRow(ctx,
		fmt.Sprintf(`SELECT %s FROM catalog.%s WHERE college_id = $1::uuid`, col, cfg.table),
		collegeID).Scan(&out)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if out == nil {
		return "", nil
	}
	return *out, nil
}

// SetCollegeImageURL records the R2 object key of the college's uploaded
// building photo (migration 032). RLS colleges_own scopes the write to the
// caller's own college.
func (r *Repository) SetCollegeImageURL(ctx context.Context, tx pgx.Tx, collegeID, key string) error {
	_, err := tx.Exec(ctx,
		`UPDATE catalog.colleges SET image_url = $2 WHERE id = $1::uuid`, collegeID, key)
	return err
}

func (r *Repository) SetCollegeLogoURL(ctx context.Context, tx pgx.Tx, collegeID, key string) error {
	_, err := tx.Exec(ctx, `UPDATE catalog.colleges SET logo_url=$2 WHERE id=$1::uuid`, collegeID, key)
	return err
}

func (r *Repository) CountCollegePhotos(ctx context.Context, tx pgx.Tx, collegeID string) (int, error) {
	var count int
	err := tx.QueryRow(ctx, `SELECT count(*) FROM catalog.college_photos WHERE college_id=$1::uuid`, collegeID).Scan(&count)
	return count, err
}

func (r *Repository) InsertCollegePhoto(ctx context.Context, tx pgx.Tx, collegeID, key string, position int) (CollegePhoto, error) {
	var photo CollegePhoto
	err := tx.QueryRow(ctx, `INSERT INTO catalog.college_photos (college_id, object_key, position)
		VALUES ($1::uuid, $2, $3) RETURNING id::text, object_key, position`, collegeID, key, position).
		Scan(&photo.ID, &photo.ObjectKey, &photo.Position)
	return photo, err
}

func (r *Repository) DeleteCollegePhoto(ctx context.Context, tx pgx.Tx, collegeID, photoID string) (string, error) {
	var key string
	err := tx.QueryRow(ctx, `DELETE FROM catalog.college_photos
		WHERE id=$1::uuid AND college_id=$2::uuid RETURNING object_key`, photoID, collegeID).Scan(&key)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", phttp.NewNotFound("photo not found")
	}
	return key, err
}

func (r *Repository) SetCollegePhotoPosition(ctx context.Context, tx pgx.Tx, collegeID, photoID string, position int) error {
	tag, err := tx.Exec(ctx, `UPDATE catalog.college_photos SET position=$3
		WHERE id=$1::uuid AND college_id=$2::uuid`, photoID, collegeID, position)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return phttp.NewNotFound("photo not found")
	}
	return nil
}

// sectionTables maps section names to their tables + upsertable columns.
var sectionTables = map[string]struct {
	table string
	cols  map[string]string // json field -> column
}{
	"legal": {table: "college_legal", cols: map[string]string{
		"aishe": "aishe", "ugc": "ugc", "aicte": "aicte", "naac": "naac",
		"nba": "nba", "nirf": "nirf", "affiliation_number": "affiliation_number", "validity": "validity",
	}},
	"representative": {table: "college_representative", cols: map[string]string{
		"name": "name", "designation": "designation", "email": "email",
		"mobile": "mobile", "department": "department",
	}},
	"bank": {table: "college_bank_details", cols: map[string]string{
		"account_name": "account_name", "account_number": "account_number", "ifsc": "ifsc",
	}},
	"infra": {table: "college_infra", cols: map[string]string{
		"campus_area": "campus_area", "buildings": "buildings", "classrooms": "classrooms", "labs": "labs",
		"library": "library", "hostel_boys": "hostel_boys", "hostel_girls": "hostel_girls",
		"cafeteria": "cafeteria", "sports": "sports", "gym": "gym", "auditorium": "auditorium",
		"medical": "medical", "transport": "transport", "wifi": "wifi",
		"accessibility": "accessibility", "parking": "parking",
	}},
	"admission": {table: "college_admission", cols: map[string]string{
		"eligibility": "eligibility", "entrance_exam": "entrance_exam", "merit_criteria": "merit_criteria",
		"cutoff": "cutoff", "counselling": "counselling", "required_documents": "required_documents",
		"application_fee": "application_fee", "admission_fee": "admission_fee", "selection_process": "selection_process",
		"interview": "interview", "deadline": "deadline", "refund_cancellation": "refund_cancellation",
		"admission_cancellation_days": "admission_cancellation_days",
	}},
	"placement": {table: "college_placement", cols: map[string]string{
		"percentage": "percentage", "avg_package": "avg_package", "median_package": "median_package",
		"highest_package": "highest_package", "lowest_package": "lowest_package",
		"students_placed": "students_placed", "recruiters": "recruiters", "year": "year",
		"training_mock_interviews": "training_mock_interviews", "training_resume_support": "training_resume_support",
		"training_aptitude": "training_aptitude", "training_soft_skills": "training_soft_skills",
		"training_industry_interaction": "training_industry_interaction",
	}},
	"hostel": {table: "college_hostel", cols: map[string]string{
		"boys_available": "boys_available", "boys_capacity": "boys_capacity", "boys_room_types": "boys_room_types",
		"girls_available": "girls_available", "girls_capacity": "girls_capacity", "girls_room_types": "girls_room_types",
		"fee": "fee", "deposit": "deposit", "mess_fee": "mess_fee", "electricity": "electricity",
		"laundry": "laundry", "amenities": "amenities", "visitor_rules": "visitor_rules",
		"curfew": "curfew", "distance_from_academic": "distance_from_academic",
	}},
	"food": {table: "college_food", cols: map[string]string{
		"options": "options",
	}},
}

// customFieldTables maps an API section slug to the table that owns its
// admin-created (source='custom') JSONB. basic/location live on the college row.
var customFieldTables = map[string]string{
	"basic": "colleges", "location": "colleges",
	"legal": "college_legal", "representative": "college_representative",
	"bank": "college_bank_details", "infra": "college_infra",
	"admission": "college_admission", "placement": "college_placement",
	"hostel": "college_hostel", "food": "college_food",
}

// MergeCustomFields upserts the admin-created field values as a JSONB merge on
// the section's owning table (migration 064). It never runs DDL and never
// touches column-backed data. No-op when there are no custom fields.
func (r *Repository) MergeCustomFields(ctx context.Context, tx pgx.Tx, collegeID, section string, fields map[string]interface{}) error {
	if len(fields) == 0 {
		return nil
	}
	table, ok := customFieldTables[section]
	if !ok {
		return nil
	}
	payload, err := pgjson.Marshal(fields)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, fmt.Sprintf(`
 		INSERT INTO catalog.%[1]s (college_id, custom_fields)
 		VALUES ($1::uuid, $2::jsonb)
 		ON CONFLICT (college_id) DO UPDATE
 			SET custom_fields = catalog.%[1]s.custom_fields || EXCLUDED.custom_fields`, table),
		collegeID, payload)
	return err
}

// textArrayColumns lists the TEXT[] columns written through UpsertSection.
// pgx in QueryExecModeExec has no OID for a JSON-decoded []interface{}, so an
// uncast array arg fails with "cannot find encode plan" (OID 0). These columns
// are coerced to []string and bound as $n::text[].
var textArrayColumns = map[string]bool{
	"college_placement.recruiters":    true,
	"college_hostel.boys_room_types":  true,
	"college_hostel.girls_room_types": true,
	"college_hostel.amenities":        true,
	"college_food.options":            true,
}

// toStringSlice coerces a JSON-decoded array value to []string for a TEXT[]
// column. Non-string elements are stringified via fmt.Sprint so a numeric
// checkbox value can never 500 the write; nil stays an empty array (the
// columns are NOT NULL DEFAULT '{}').
func toStringSlice(v interface{}) []string {
	switch t := v.(type) {
	case nil:
		return []string{}
	case []string:
		if t == nil {
			return []string{}
		}
		return t
	case []interface{}:
		out := make([]string, 0, len(t))
		for _, e := range t {
			if s, ok := e.(string); ok {
				out = append(out, s)
			} else if e != nil {
				out = append(out, fmt.Sprint(e))
			}
		}
		return out
	case string:
		if strings.TrimSpace(t) == "" {
			return []string{}
		}
		return []string{t}
	default:
		return []string{fmt.Sprint(v)}
	}
}

// UpsertSection INSERT ... ON CONFLICT (college_id) DO UPDATE for a 1:1
// extension table, restricted to the whitelisted columns.
func (r *Repository) UpsertSection(ctx context.Context, tx pgx.Tx, collegeID, section string, fields map[string]interface{}) error {
	cfg, ok := sectionTables[section]
	if !ok {
		return fmt.Errorf("unknown section: %s", section)
	}
	var colList, valList, updateList []string
	var args []interface{}
	for json, col := range cfg.cols {
		val, present := fields[json]
		if !present {
			continue
		}
		if textArrayColumns[cfg.table+"."+col] {
			val = toStringSlice(val)
		}
		args = append(args, val)
		n := len(args)
		colList = append(colList, col)
		if textArrayColumns[cfg.table+"."+col] {
			valList = append(valList, fmt.Sprintf("$%d::text[]", n))
		} else {
			valList = append(valList, fmt.Sprintf("$%d", n))
		}
		updateList = append(updateList, fmt.Sprintf("%s = EXCLUDED.%s", col, col))
	}
	if len(colList) == 0 {
		return nil
	}
	args = append(args, collegeID)
	query := fmt.Sprintf(`
 		INSERT INTO catalog.%s (college_id, %s)
 		VALUES ($%d::uuid, %s)
 		ON CONFLICT (college_id) DO UPDATE SET %s`,
		cfg.table,
		strings.Join(colList, ", "),
		len(args), strings.Join(valList, ", "), strings.Join(updateList, ", "))
	_, err := tx.Exec(ctx, query, args...)
	return err
}

// UpsertFoodMenu writes one day's meals and stamps last_updated (reference
// CollegeFoodEditor sets last_updated = today).
func (r *Repository) UpsertFoodMenu(ctx context.Context, tx pgx.Tx, collegeID, day string, meals map[string]interface{}) error {
	get := func(k string) interface{} {
		if v, ok := meals[k]; ok {
			return v
		}
		return nil
	}
	_, err := tx.Exec(ctx, `
 		INSERT INTO catalog.college_food_menu (college_id, day, breakfast, lunch, snacks, dinner)
 		VALUES ($1::uuid, $2, $3, $4, $5, $6)
 		ON CONFLICT (college_id, day) DO UPDATE SET
 			breakfast = EXCLUDED.breakfast, lunch = EXCLUDED.lunch,
 			snacks = EXCLUDED.snacks, dinner = EXCLUDED.dinner`,
		collegeID, day, get("breakfast"), get("lunch"), get("snacks"), get("dinner"))
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
 		UPDATE catalog.college_food SET last_updated = CURRENT_DATE
 		WHERE college_id = $1::uuid`, collegeID)
	return err
}

// InsertCourse creates a course + its fees row with the reference defaults.
// course_code (NOT NULL) is generated as "CRS-" + 8 random chars when absent.
//
// Since migration 086 the course_definition_id is the authoritative identity and
// name/degree/duration are written as DERIVED mirrors of it (the service has
// already resolved the definition and put the derived values on the struct).
// The statement is deliberately a single INSERT … SELECT from
// course_definitions rather than an INSERT of values the caller supplied: even a
// future caller bug cannot write a name that contradicts the definition it points
// at, because the database derives it.
func (r *Repository) InsertCourse(ctx context.Context, tx pgx.Tx, collegeID string, c *CourseDetail, tuition float64) error {
	code := c.CourseCode
	if code == "" {
		code = genCourseCode()
	}
	var id string
	err := tx.QueryRow(ctx, `
		INSERT INTO catalog.courses
			(college_id, course_code, course_definition_id, name, degree, department,
			 specialization, duration, study_mode, eligibility, exam,
			 seats_total, seats_remaining, seat_status, admission_open)
		SELECT $1::uuid, $2, d.id,
		       d.degree || ' ' || d.shortform, d.degree, d.branch,
		       NULL, d.duration, 'Full-time', $3, $4,
		       $5, $5, 'information_only', true
		FROM catalog.course_definitions d
		WHERE d.id = $6::uuid
		RETURNING id::text`,
		collegeID, code, c.Eligibility, orDefault(c.Exam, "None"), c.SeatsTotal, c.CourseDefinitionID,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		// The SELECT found no definition row. The service resolves one before
		// this call, so this is unreachable in normal flow — mapped anyway rather
		// than surfacing a bare "no rows in result set" 500 to a college console.
		return phttp.NewBadRequest("That course is no longer available to add. Choose another course.")
	}
	if err != nil {
		return err
	}
	c.ID = id
	c.CollegeID = collegeID
	c.CourseCode = code
	_, err = tx.Exec(ctx, `
		INSERT INTO catalog.course_fees (course_id, tuition, total)
		VALUES ($1::uuid, $2, $2)`, id, tuition)
	return err
}

// genCourseCode generates a course code in the reference genCode style:
// "CRS-" + 8 chars from the reference alphabet.
func genCourseCode() string {
	const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("CRS-%08d", time.Now().UnixNano()%1e8)
	}
	for i, v := range b {
		b[i] = alphabet[int(v)%len(alphabet)]
	}
	return "CRS-" + string(b)
}

// UpdateCourse edits the operational fields and recomputes fees.total as the sum
// of all fee components (reference saveEdit L1313).
//
// An empty course_definition_id means "identity unchanged": the join is made
// against COALESCE($3, co.course_definition_id), so exactly one row always
// matches and the derived mirrors are rewritten from whichever definition is in
// effect — the newly picked one, or the current one (an idempotent re-sync).
// Note the earlier `... AND ($3 IS NULL OR d.id = $3)` form would silently update
// NOTHING when $3 is NULL, because UPDATE … FROM is an inner join and
// `d.id = NULL` never matches.
func (r *Repository) UpdateCourse(ctx context.Context, tx pgx.Tx, collegeID, courseID string, req UpdateCourseRequest) error {
	tag, err := tx.Exec(ctx, `
		UPDATE catalog.courses co SET
			course_definition_id = d.id,
			name = d.degree || ' ' || d.shortform,
			degree = d.degree,
			department = d.branch,
			duration = d.duration,
			eligibility = $4,
			exam = $5
		FROM catalog.course_definitions d
		WHERE co.id = $1::uuid AND co.college_id = $2::uuid
		  AND d.id = COALESCE($3::uuid, co.course_definition_id)`,
		courseID, collegeID, nullableUUID(req.CourseDefinitionID), req.Eligibility, req.Exam)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("course not found")
	}
	_, err = tx.Exec(ctx, `
		UPDATE catalog.course_fees SET
			tuition = $2,
			total = $2 + COALESCE(admission,0) + COALESCE(exam,0) + COALESCE(hostel,0)
			         + COALESCE(mess,0) + COALESCE(other,0)
		WHERE course_id = $1::uuid`, courseID, req.Tuition)
	return err
}

// nullableUUID maps "" to a SQL NULL so a partial PATCH can distinguish "change
// the definition" from "leave the definition alone".
func nullableUUID(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

// CourseHasApplications reports whether any application references the course
// (reference removeCourse L1314: linked → archive, else delete).
func (r *Repository) CourseHasApplications(ctx context.Context, tx pgx.Tx, courseID string) (bool, error) {
	var one int
	err := tx.QueryRow(ctx, `
 		SELECT 1 FROM admissions.applications WHERE course_id = $1::uuid LIMIT 1`,
		courseID).Scan(&one)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// ArchiveCourse sets archived = true/false on the college's own course.
func (r *Repository) ArchiveCourse(ctx context.Context, tx pgx.Tx, collegeID, courseID string, archived bool) error {
	tag, err := tx.Exec(ctx, `
 		UPDATE catalog.courses SET archived = $3
 		WHERE id = $1::uuid AND college_id = $2::uuid`,
		courseID, collegeID, archived)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("course not found")
	}
	return nil
}

// DeleteCourse removes the college's own course (only when unlinked).
func (r *Repository) DeleteCourse(ctx context.Context, tx pgx.Tx, collegeID, courseID string) error {
	tag, err := tx.Exec(ctx, `
 		DELETE FROM catalog.courses
 		WHERE id = $1::uuid AND college_id = $2::uuid`,
		courseID, collegeID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("course not found")
	}
	return nil
}

// UpdateSeats patches seatsTotal/seatsRemaining/seatStatus on the college's
// own course (nil params are skipped).
func (r *Repository) UpdateSeats(ctx context.Context, tx pgx.Tx, collegeID, courseID string, seatsTotal, seatsRemaining *int, seatStatus *string) error {
	var sets []string
	var args []interface{}
	if seatsTotal != nil {
		args = append(args, *seatsTotal)
		sets = append(sets, fmt.Sprintf("seats_total = $%d", len(args)))
	}
	if seatsRemaining != nil {
		args = append(args, *seatsRemaining)
		sets = append(sets, fmt.Sprintf("seats_remaining = $%d", len(args)))
	}
	if seatStatus != nil {
		args = append(args, *seatStatus)
		sets = append(sets, fmt.Sprintf("seat_status = $%d::seat_status", len(args)))
	}
	if len(sets) == 0 {
		return nil
	}
	args = append(args, courseID, collegeID)
	query := fmt.Sprintf(`
 		UPDATE catalog.courses SET %s
 		WHERE id = $%d::uuid AND college_id = $%d::uuid`,
		strings.Join(sets, ", "), len(args)-1, len(args))
	tag, err := tx.Exec(ctx, query, args...)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("course not found")
	}
	return nil
}

// TouchSeatsUpdated stamps the college's seat-freshness timestamp (used by the
// trustscan worker to detect stale seat data).
func (r *Repository) TouchSeatsUpdated(ctx context.Context, tx pgx.Tx, collegeID string) error {
	_, err := tx.Exec(ctx,
		`UPDATE catalog.colleges SET seats_updated_at = now() WHERE id = $1::uuid`, collegeID)
	return err
}

// SetReviewResponse writes the college's response on its own review.
func (r *Repository) SetReviewResponse(ctx context.Context, tx pgx.Tx, collegeID, reviewID, response string) error {
	tag, err := tx.Exec(ctx, `
 		UPDATE catalog.reviews SET college_response = $3
 		WHERE id = $1::uuid AND college_id = $2::uuid`,
		reviewID, collegeID, response)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("review not found")
	}
	return nil
}

// PortalAnalytics computes the college's analytics tab numbers (reference
// L1264: conversion = ROUND(100 * confirmed / total); views/shortlists are
// demo constants supplied by the service layer).
func (r *Repository) PortalAnalytics(ctx context.Context, tx pgx.Tx, collegeID string) (*PortalAnalytics, error) {
	var total, confirmed, shortlists int
	err := tx.QueryRow(ctx, `
 		SELECT count(*),
 		       count(*) FILTER (WHERE status = 'confirmed')
 		FROM admissions.applications WHERE college_id = $1::uuid`,
		collegeID).Scan(&total, &confirmed)
	if err != nil {
		return nil, err
	}
	conversion := 0
	if total > 0 {
		conversion = (confirmed * 100) / total
	}

	// Real counters (implementation decision — replaces the reference's
	// hardcoded demo constants): views from catalog.college_profile_views
	// (migration 021), shortlists from the applications timeline.
	var views int
	if err := tx.QueryRow(ctx, `
 		SELECT count(*) FROM catalog.college_profile_views
 		WHERE college_id = $1::uuid AND viewed_on >= CURRENT_DATE - INTERVAL '30 days'`,
		collegeID).Scan(&views); err != nil {
		return nil, err
	}
	if err := tx.QueryRow(ctx, `
 		SELECT count(DISTINCT t.application_id)
 		FROM admissions.application_timeline t
 		JOIN admissions.applications a ON a.id = t.application_id
 		WHERE a.college_id = $1::uuid AND t.status = 'shortlisted'`,
		collegeID).Scan(&shortlists); err != nil {
		return nil, err
	}

	return &PortalAnalytics{
		ProfileViews30d: views,
		Shortlists:      shortlists,
		ConversionRate:  conversion,
		TotalApps:       total,
		ConfirmedApps:   confirmed,
	}, nil
}

// UpdateFlags merges whitelisted fields into a JSONB flag column
// (startup_flags / career_flags). The column is chosen from a fixed map —
// never interpolated from input.
func (r *Repository) UpdateFlags(ctx context.Context, tx pgx.Tx, collegeID, column string, fields map[string]interface{}, allowed map[string]bool) error {
	flagCols := map[string]bool{"startup_flags": true, "career_flags": true}
	if !flagCols[column] {
		return phttp.NewBadRequest("unknown flag column")
	}
	filtered := map[string]interface{}{}
	for k, v := range fields {
		if allowed[k] {
			filtered[k] = v
		}
	}
	if len(filtered) == 0 {
		return nil
	}
	payload, err := pgjson.Marshal(filtered)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, fmt.Sprintf(
		`UPDATE catalog.colleges SET %s = %s || $2::jsonb WHERE id = $1::uuid`, column, column),
		collegeID, payload)
	return err
}

// RecordCollegeView records one profile view via the SECURITY DEFINER helper
// (migration 021). A viewer counts once per college per UTC day. Anonymous
// visitors pass an empty viewer email.
func (r *Repository) RecordCollegeView(ctx context.Context, tx pgx.Tx, collegeID, viewerEmail string) error {
	_, err := tx.Exec(ctx,
		`SELECT platform.fn_record_college_view($1::uuid, $2)`, collegeID, viewerEmail)
	return err
}

// PortalLeads counts the college's growth "leads": profile views + submitted
// applications + student questions (user-directed lead definition 2026-09-24).
func (r *Repository) PortalLeads(ctx context.Context, tx pgx.Tx, collegeID string) (int, error) {
	var leads int
	err := tx.QueryRow(ctx, `
		SELECT
			(SELECT count(*) FROM catalog.college_profile_views WHERE college_id = $1::uuid)
		  + (SELECT count(*) FROM admissions.applications WHERE college_id = $1::uuid)
		  + (SELECT count(*) FROM engagement.questions WHERE to_college_id = $1::uuid)`,
		collegeID).Scan(&leads)
	return leads, err
}

// GrowthUnlockRow is one persisted growth-tier unlock.
type GrowthUnlockRow struct {
	Level          int
	Source         string
	CreditsGranted int
	TxnID          string
	GrantedAt      string
}

// GrowthUnlockState reads the college's unlocked tiers (RLS scopes the read to
// the caller's college; the explicit filter is defense-in-depth).
func (r *Repository) GrowthUnlockState(ctx context.Context, tx pgx.Tx, collegeID string) (map[int]GrowthUnlockRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT level, source, credits_granted, COALESCE(txn_id, ''), granted_at::text
		FROM catalog.college_growth_unlocks WHERE college_id = $1::uuid`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[int]GrowthUnlockRow{}
	for rows.Next() {
		var u GrowthUnlockRow
		if err := rows.Scan(&u.Level, &u.Source, &u.CreditsGranted, &u.TxnID, &u.GrantedAt); err != nil {
			return nil, err
		}
		out[u.Level] = u
	}
	return out, rows.Err()
}

// RecordGrowthUnlock delegates the atomic, idempotent wallet grant + unlock row
// write to the SECURITY DEFINER function (061). Returns whether this call
// granted the level, the credits tied to it, and the resulting wallet balance.
func (r *Repository) RecordGrowthUnlock(ctx context.Context, tx pgx.Tx, collegeID string, level int, source, txnID string) (bool, int, int, error) {
	var granted bool
	var credits, balance int
	err := tx.QueryRow(ctx,
		`SELECT r_granted, r_credits, r_balance FROM catalog.fn_record_growth_unlock($1::uuid, $2, $3, NULLIF($4, ''))`,
		collegeID, level, source, txnID).Scan(&granted, &credits, &balance)
	return granted, credits, balance, err
}

// PortalEarnings is the analytics-tab sandbox money summary.
type PortalEarnings struct {
	Holdings         float64 `json:"holdings"`
	LockedAmount     float64 `json:"locked_amount"`
	EligibleAmount   float64 `json:"eligible_amount"`
	NextPayoutAmount float64 `json:"next_payout_amount"`
	NextPayoutDate   string  `json:"next_payout_date"`
}

// PortalEarnings sums the college's unpaid earnings (its share, not the platform
// margin) and projects the next payout date. Money clears a settlement lock
// first, and the lock length is the AY 2027–28 policy's (application fee
// settles in 5 days, admission fee reserves for 3 days —
// pricing_master.settlement_days through catalog.fn_settlement_days); only
// unlocked money is payable, and locked money is reported separately.
func (r *Repository) PortalEarnings(ctx context.Context, tx pgx.Tx, collegeID string, payoutDays int) (*PortalEarnings, error) {
	if payoutDays <= 0 {
		payoutDays = 7
	}
	var eligible, locked float64
	var lastEnd *time.Time
	err := tx.QueryRow(ctx, `
		WITH e AS (
			SELECT e.college_amount, e.created_at,
			       e.created_at + make_interval(
			           days => catalog.fn_settlement_days_for(e.college_id, p.type::text)) AS eligible_at
			FROM catalog.college_earnings e
			LEFT JOIN admissions.payments p ON p.id = e.payment_id
			WHERE e.college_id = $1::uuid
		)
		SELECT
			COALESCE((SELECT sum(college_amount) FROM e
			          WHERE eligible_at <= now()
			            AND created_at > COALESCE((SELECT max(cycle_end) FROM catalog.college_payouts
			                                       WHERE college_id = $1::uuid), 'epoch'::timestamptz)), 0),
			COALESCE((SELECT sum(college_amount) FROM e WHERE eligible_at > now()), 0),
			(SELECT max(cycle_end) FROM catalog.college_payouts WHERE college_id = $1::uuid)`,
		collegeID).Scan(&eligible, &locked, &lastEnd)
	if err != nil {
		return nil, err
	}
	next := time.Now().UTC()
	if lastEnd != nil {
		next = lastEnd.AddDate(0, 0, payoutDays)
	}
	return &PortalEarnings{
		Holdings:         eligible + locked,
		LockedAmount:     locked,
		EligibleAmount:   eligible,
		NextPayoutAmount: eligible,
		NextPayoutDate:   next.Format("2006-01-02"),
	}, nil
}

// MotivationBanner is the honest loss-aversion aggregate (Phase F): the
// college's own 30-day views vs its total applications, plus the platform-wide
// weekly application count.
type MotivationBanner struct {
	Views30d           int `json:"views_30d"`
	ApplicationsTotal  int `json:"applications_total"`
	PlatformWeeklyApps int `json:"platform_weekly_apps"`
}

// PortalMotivation returns the banner aggregates for the college's own
// analytics tab.
func (r *Repository) PortalMotivation(ctx context.Context, tx pgx.Tx, collegeID string) (*MotivationBanner, error) {
	var views, apps, weekly int
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM catalog.college_profile_views
		WHERE college_id = $1::uuid AND viewed_on >= CURRENT_DATE - INTERVAL '30 days'`,
		collegeID).Scan(&views); err != nil {
		return nil, err
	}
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM admissions.applications WHERE college_id = $1::uuid`,
		collegeID).Scan(&apps); err != nil {
		return nil, err
	}
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM admissions.applications
		WHERE created_at >= now() - INTERVAL '7 days'`).Scan(&weekly); err != nil {
		return nil, err
	}
	return &MotivationBanner{
		Views30d:           views,
		ApplicationsTotal:  apps,
		PlatformWeeklyApps: weekly,
	}, nil
}

// ListCollegeCategoryRefs returns the college's categories for the portal
// payload (primary first). Read path for the profile editor's category card.
func (r *Repository) ListCollegeCategoryRefs(ctx context.Context, tx pgx.Tx, collegeID string) ([]CategoryRef, error) {
	rows, err := tx.Query(ctx, `
		SELECT cc.id::text, cc.slug, cc.name, cc.icon
		FROM catalog.college_category_links l
		JOIN system.college_categories cc ON cc.id = l.category_id
		WHERE l.college_id = $1::uuid
		ORDER BY l.is_primary DESC, cc.sort_order, cc.name`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CategoryRef{}
	for rows.Next() {
		var c CategoryRef
		if err := rows.Scan(&c.ID, &c.Slug, &c.Name, &c.Icon); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// CountActiveCategories returns how many of the supplied ids exist and are
// active (used to validate a category pick before it reaches the FK).
func (r *Repository) CountActiveCategories(ctx context.Context, tx pgx.Tx, ids []string) (int, error) {
	var n int
	err := tx.QueryRow(ctx,
		`SELECT count(*) FROM system.college_categories WHERE id = ANY($1::uuid[]) AND active`, ids).Scan(&n)
	return n, err
}

// ReplaceCollegeCategories replaces the college's category links in one
// transaction (delete-all then insert, primary first) and keeps the derived
// institution_type mirror equal to the primary category's name. The deferred
// constraint trigger (074) validates the ≥1 invariant at commit.
func (r *Repository) ReplaceCollegeCategories(ctx context.Context, tx pgx.Tx, collegeID string, categoryIDs []string) error {
	if _, err := tx.Exec(ctx,
		`DELETE FROM catalog.college_category_links WHERE college_id = $1::uuid`, collegeID); err != nil {
		return err
	}
	for i, cid := range categoryIDs {
		if _, err := tx.Exec(ctx, `
			INSERT INTO catalog.college_category_links (college_id, category_id, is_primary)
			VALUES ($1::uuid, $2::uuid, $3)`, collegeID, cid, i == 0); err != nil {
			return err
		}
	}
	_, err := tx.Exec(ctx, `
		UPDATE catalog.colleges
		SET institution_type = (SELECT name FROM system.college_categories WHERE id = $2::uuid),
		    updated_at = now()
		WHERE id = $1::uuid`, collegeID, categoryIDs[0])
	return err
}

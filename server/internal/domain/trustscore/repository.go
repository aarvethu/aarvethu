// repository.go — SQL for the AARVETHU Score ledger.
// All statements run on the request-scoped pgx.Tx; RLS still applies.
package trustscore

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// Repository handles all SQL for the score engine.
type Repository struct{}

// NewRepository creates the trustscore repository.
func NewRepository() *Repository { return &Repository{} }

// RecordEvent appends one ledger row through the SECURITY DEFINER helper
// (single mutation path, §3.5).
func (r *Repository) RecordEvent(ctx context.Context, tx pgx.Tx, p RecordParams) (string, error) {
	var id string
	err := tx.QueryRow(ctx,
		`SELECT catalog.fn_record_score_event($1::uuid, $2, $3, $4, $5, $6::uuid, $7)`,
		p.CollegeID, p.Type, p.Weight, p.Description, p.RelatedType, nullUUID(p.RelatedID), p.ExpiresAt).
		Scan(&id)
	return id, err
}

// ActiveEvents returns the college's unexpired ledger rows, newest first.
func (r *Repository) ActiveEvents(ctx context.Context, tx pgx.Tx, collegeID string) ([]Event, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, event_type, weight, description, related_type,
		       COALESCE(related_id::text, ''), created_at::text, expires_at::text
		FROM catalog.college_score_events
		WHERE college_id = $1::uuid AND expires_at > now()
		ORDER BY created_at DESC`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var events []Event
	for rows.Next() {
		var e Event
		if err := rows.Scan(&e.ID, &e.EventType, &e.Weight, &e.Description,
			&e.RelatedType, &e.RelatedID, &e.CreatedAt, &e.ExpiresAt); err != nil {
			return nil, err
		}
		events = append(events, e)
	}
	return events, rows.Err()
}

// CountSince counts events of a type created on/after `since` (used for weekly
// and cycle caps).
func (r *Repository) CountSince(ctx context.Context, tx pgx.Tx, collegeID, eventType string, since time.Time) (int, error) {
	var n int
	err := tx.QueryRow(ctx, `
		SELECT count(*) FROM catalog.college_score_events
		WHERE college_id = $1::uuid AND event_type = $2 AND created_at >= $3`,
		collegeID, eventType, since).Scan(&n)
	return n, err
}

// HasEventForRelated reports whether an event of this type already exists for
// the related row (dedup for per-application / per-course events).
func (r *Repository) HasEventForRelated(ctx context.Context, tx pgx.Tx, collegeID, eventType, relatedID string) (bool, error) {
	if relatedID == "" {
		return false, nil
	}
	var one int
	err := tx.QueryRow(ctx, `
		SELECT 1 FROM catalog.college_score_events
		WHERE college_id = $1::uuid AND event_type = $2 AND related_id = $3::uuid
		LIMIT 1`, collegeID, eventType, relatedID).Scan(&one)
	if err == pgx.ErrNoRows {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// HasActiveEventType reports whether an unexpired event of the type tied to a
// related row exists (dedup for rolling stale-seat events).
func (r *Repository) HasActiveEventType(ctx context.Context, tx pgx.Tx, collegeID, eventType, relatedID string) (bool, error) {
	if relatedID == "" {
		return false, nil
	}
	var one int
	err := tx.QueryRow(ctx, `
		SELECT 1 FROM catalog.college_score_events
		WHERE college_id = $1::uuid AND event_type = $2 AND related_id = $3::uuid
		  AND expires_at > now()
		LIMIT 1`, collegeID, eventType, relatedID).Scan(&one)
	if err == pgx.ErrNoRows {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// PersistScore writes the recomputed final score back to catalog.colleges so
// the public catalog and indexes always read a fresh value.
func (r *Repository) PersistScore(ctx context.Context, tx pgx.Tx, collegeID string, score int) error {
	_, err := tx.Exec(ctx,
		`UPDATE catalog.colleges SET score = $2 WHERE id = $1::uuid`, collegeID, score)
	return err
}

// SuspendCollege flips a college to suspended with a reason (auto-suspension).
func (r *Repository) SuspendCollege(ctx context.Context, tx pgx.Tx, collegeID, reason string) error {
	_, err := tx.Exec(ctx, `
		UPDATE catalog.colleges
		SET partner_status = 'suspended', suspend_reason = $2
		WHERE id = $1::uuid`, collegeID, reason)
	return err
}

// InsertAudit appends one audit-log row (auto-suspension trail).
func (r *Repository) InsertAudit(ctx context.Context, tx pgx.Tx, email, role, action, resource string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO system.audit_log (user_email, role, action, resource, result)
		VALUES ($1, $2, $3, $4, 'success')`,
		nullText(email), nullText(role), action, resource)
	return err
}

// InsertNotification notifies a user (college warning / admin alert).
func (r *Repository) InsertNotification(ctx context.Context, tx pgx.Tx, userEmail, text string) error {
	if userEmail == "" {
		return nil
	}
	_, err := tx.Exec(ctx,
		`INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`,
		userEmail, text)
	return err
}

// AdminEmails returns admin/support email addresses for platform alerts.
func (r *Repository) AdminEmails(ctx context.Context, tx pgx.Tx) ([]string, error) {
	rows, err := tx.Query(ctx, `
		SELECT email FROM platform.users
		WHERE role IN ('admin', 'support') AND NOT suspended`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var e string
		if err := rows.Scan(&e); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

// CollegeUserEmail returns the college account email (for warnings).
func (r *Repository) CollegeUserEmail(ctx context.Context, tx pgx.Tx, collegeID string) (string, error) {
	var email string
	err := tx.QueryRow(ctx, `
		SELECT COALESCE(email::text, '') FROM platform.users
		WHERE college_id = $1::uuid AND role = 'college'
		ORDER BY created_at LIMIT 1`, collegeID).Scan(&email)
	if err == pgx.ErrNoRows {
		return "", nil
	}
	return email, err
}

// StaleCourse identifies a course whose college seat data is stale.
type StaleCourse struct {
	CollegeID string
	CourseID  string
}

// StaleSeatCourses returns courses whose college seat timestamp is older than
// deductHours (colleges that have never updated seats are skipped).
func (r *Repository) StaleSeatCourses(ctx context.Context, tx pgx.Tx, deductHours int) ([]StaleCourse, error) {
	rows, err := tx.Query(ctx, `
		SELECT c.id::text, co.id::text
		FROM catalog.colleges c
		JOIN catalog.courses co ON co.college_id = c.id AND co.archived = false
		WHERE c.deleted_at IS NULL
		  AND c.seats_updated_at IS NOT NULL
		  AND c.seats_updated_at < now() - make_interval(hours => $1)`, deductHours)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []StaleCourse
	for rows.Next() {
		var s StaleCourse
		if err := rows.Scan(&s.CollegeID, &s.CourseID); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// StaleSeatHours returns the hours since the college last refreshed its seat
// data, or -1 when it has never been updated.
func (r *Repository) StaleSeatHours(ctx context.Context, tx pgx.Tx, collegeID string) (int, error) {
	var hours int
	err := tx.QueryRow(ctx, `
		SELECT COALESCE(EXTRACT(EPOCH FROM (now() - seats_updated_at))/3600, -1)::int
		FROM catalog.colleges WHERE id = $1::uuid`, collegeID).Scan(&hours)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return -1, nil
		}
		return -1, err
	}
	return hours, nil
}

// SumWeightsSince returns the summed weight of one event type created since a
// cutoff — used for point-based monthly earn-back caps.
func (r *Repository) SumWeightsSince(ctx context.Context, tx pgx.Tx, collegeID, eventType string, since time.Time) (int, error) {
	var sum int
	err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(weight),0) FROM catalog.college_score_events
		WHERE college_id = $1::uuid AND event_type = $2 AND created_at >= $3`,
		collegeID, eventType, since).Scan(&sum)
	return sum, err
}

// CountActiveCourses returns the number of non-archived courses for a college
// (the seat-staleness warning covers every course sharing the college's seat
// snapshot).
func (r *Repository) CountActiveCourses(ctx context.Context, tx pgx.Tx, collegeID string) (int, error) {
	var n int
	err := tx.QueryRow(ctx, `
		SELECT COUNT(*) FROM catalog.courses
		WHERE college_id = $1::uuid AND archived = false`, collegeID).Scan(&n)
	return n, err
}

// BreachApp identifies a submitted application past the review SLA.
type BreachApp struct {
	CollegeID string
	AppID     string
}

// SLABreachApplications returns submitted applications older than slaHours with
// no existing breach event.
func (r *Repository) SLABreachApplications(ctx context.Context, tx pgx.Tx, slaHours int) ([]BreachApp, error) {
	rows, err := tx.Query(ctx, `
		SELECT a.college_id::text, a.id::text
		FROM admissions.applications a
		WHERE a.status = 'submitted'
		  AND a.created_at < now() - make_interval(hours => $1)
		  AND NOT EXISTS (
		      SELECT 1 FROM catalog.college_score_events e
		      WHERE e.college_id = a.college_id AND e.event_type = 'sla_breach'
		        AND e.related_id = a.id
		  )`, slaHours)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []BreachApp
	for rows.Next() {
		var b BreachApp
		if err := rows.Scan(&b.CollegeID, &b.AppID); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

// ListCollegeIDs returns every non-deleted college id (score recompute pass).
func (r *Repository) ListCollegeIDs(ctx context.Context, tx pgx.Tx) ([]string, error) {
	rows, err := tx.Query(ctx, `SELECT id::text FROM catalog.colleges WHERE deleted_at IS NULL`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// ClosePayoutCycles creates pending payout rows for any college whose payout
// cycle has closed with unpaid earnings. Returns how many were created.
func (r *Repository) ClosePayoutCycles(ctx context.Context, tx pgx.Tx, payoutDays int) (int, error) {
	rows, err := tx.Query(ctx, `
		SELECT c.id::text,
		       COALESCE((SELECT max(cycle_end) FROM catalog.college_payouts p WHERE p.college_id = c.id), c.created_at) AS last_end
		FROM catalog.colleges c
		WHERE c.deleted_at IS NULL
		  AND EXISTS (SELECT 1 FROM catalog.college_earnings e WHERE e.college_id = c.id)`)
	if err != nil {
		return 0, err
	}
	type row struct {
		collegeID string
		lastEnd   time.Time
	}
	var pending []row
	for rows.Next() {
		var rr row
		if err := rows.Scan(&rr.collegeID, &rr.lastEnd); err != nil {
			rows.Close()
			return 0, err
		}
		pending = append(pending, rr)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}

	created := 0
	for _, p := range pending {
		windowEnd := p.lastEnd.AddDate(0, 0, payoutDays)
		if time.Now().UTC().Before(windowEnd) {
			continue
		}
		// The cycle's college share, and when it becomes releasable: after the
		// last earning in the window has cleared its settlement lock (AY
		// 2027–28 — application fee 5 days, admission fee 3 days through
		// catalog.fn_settlement_days).
		var amount float64
		var availableAt time.Time
		if err := tx.QueryRow(ctx, `
			SELECT COALESCE(sum(e.college_amount), 0),
			       COALESCE(max(e.created_at + make_interval(
			           days => catalog.fn_settlement_days_for(e.college_id, pay.type::text))), now())
			FROM catalog.college_earnings e
			LEFT JOIN admissions.payments pay ON pay.id = e.payment_id
			WHERE e.college_id = $1::uuid AND e.created_at >= $2 AND e.created_at < $3`,
			p.collegeID, p.lastEnd, windowEnd).Scan(&amount, &availableAt); err != nil {
			return created, err
		}
		if amount <= 0 {
			continue
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO catalog.college_payouts
				(college_id, cycle_start, cycle_end, amount, status, available_at)
			VALUES ($1::uuid, $2, $3, $4, 'pending', $5)`,
			p.collegeID, p.lastEnd, windowEnd, amount, availableAt); err != nil {
			return created, err
		}
		created++
	}
	return created, nil
}

func nullText(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}

// nullUUID maps an empty string to a SQL NULL for an optional ::uuid param.
func nullUUID(id string) interface{} {
	if id == "" {
		return nil
	}
	return id
}

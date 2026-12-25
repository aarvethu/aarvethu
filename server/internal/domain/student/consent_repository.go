package student

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

const consentDurationDays = 7

var consentScope = ConsentScope{
	Purpose:        "Guidance and application assistance",
	Fields:         []string{"name", "email", "mobile"},
	ContactChannel: "call",
	DurationDays:   consentDurationDays,
}

type consentRow struct {
	id        string
	guideID   string
	guideName string
	granted   bool
	grantedAt time.Time
	expiresAt *time.Time
	revokedAt *time.Time
}

func (r consentRow) toGuideConsent(now time.Time) GuideConsent {
	active := r.granted && r.revokedAt == nil && (r.expiresAt == nil || r.expiresAt.After(now))
	out := GuideConsent{
		Reference: r.id,
		GuideID:   r.guideID,
		GuideName: r.guideName,
		Granted:   r.granted,
		Active:    active,
		GrantedAt: r.grantedAt.UTC().Format(time.RFC3339),
	}
	if r.expiresAt != nil {
		s := r.expiresAt.UTC().Format(time.RFC3339)
		out.ExpiresAt = &s
	}
	if r.revokedAt != nil {
		s := r.revokedAt.UTC().Format(time.RFC3339)
		out.RevokedAt = &s
	}
	return out
}

const consentSelect = `
	SELECT g.id::text, g.guide_id::text, COALESCE(gp.display_name, ''),
	       g.granted, g.granted_at, g.expires_at, g.revoked_at
	  FROM crm.access_grants g
	  LEFT JOIN crm.guide_profiles gp ON gp.user_id = g.guide_id`

func scanConsent(row pgx.Row) (consentRow, error) {
	var c consentRow
	err := row.Scan(&c.id, &c.guideID, &c.guideName, &c.granted, &c.grantedAt, &c.expiresAt, &c.revokedAt)
	return c, err
}

// ListConsents returns every consent row for the calling student (RLS scopes
// crm.access_grants to student_id = current_user_id).
func (r *Repository) ListConsents(ctx context.Context, tx pgx.Tx, studentID string) ([]consentRow, error) {
	rows, err := tx.Query(ctx, consentSelect+`
		 WHERE g.student_id = $1
		 ORDER BY g.granted_at DESC`, studentID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []consentRow{}
	for rows.Next() {
		c, err := scanConsent(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (r *Repository) GetConsent(ctx context.Context, tx pgx.Tx, studentID, guideID string) (*consentRow, error) {
	c, err := scanConsent(tx.QueryRow(ctx, consentSelect+`
		 WHERE g.student_id = $1 AND g.guide_id = $2`, studentID, guideID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// GuideExists checks the recipient against the publicly readable guide profile
// table (crm.guide_profiles) so the student RLS session never needs to read
// platform.users.
func (r *Repository) GuideExists(ctx context.Context, tx pgx.Tx, guideID string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM crm.guide_profiles WHERE user_id = $1)`, guideID).Scan(&ok)
	return ok, err
}

// GrantConsent atomically upserts an active 7-day grant. The WHERE clause makes
// a duplicate grant a no-op (no row returned) and the upsert row lock
// serialises concurrent grant/revoke calls.
func (r *Repository) GrantConsent(ctx context.Context, tx pgx.Tx, studentID, guideID string) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `
		INSERT INTO crm.access_grants (student_id, guide_id, granted, granted_at, expires_at, revoked_at)
		VALUES ($1, $2, true, now(), now() + make_interval(days => $3), NULL)
		ON CONFLICT (student_id, guide_id) DO UPDATE SET
			granted = true,
			granted_at = now(),
			expires_at = now() + make_interval(days => $3),
			revoked_at = NULL
		WHERE NOT (
			crm.access_grants.granted
			AND crm.access_grants.revoked_at IS NULL
			AND (crm.access_grants.expires_at IS NULL OR crm.access_grants.expires_at > now())
		)
		RETURNING id::text`, studentID, guideID, consentDurationDays).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return id, err
}

// RevokeConsent flips an existing consent row to revoked and records
// revoked_at. Already-revoked rows are a no-op; a missing row returns
// ErrNotFound.
func (r *Repository) RevokeConsent(ctx context.Context, tx pgx.Tx, studentID, guideID string) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `
		UPDATE crm.access_grants
		   SET granted = false, revoked_at = now()
		 WHERE student_id = $1 AND guide_id = $2
		   AND (granted OR revoked_at IS NULL)
		RETURNING id::text`, studentID, guideID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return id, err
}

// InsertConsentAudit writes the append-only audit row in the caller's
// transaction. The action contains "consent", so migration 096 classes it as
// permanently retained (never pruned).
func (r *Repository) InsertConsentAudit(ctx context.Context, tx pgx.Tx, email, action, resource string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO system.audit_log (user_email, role, action, resource, result)
		VALUES (NULLIF($1, ''), 'student', $2, $3, 'success')`, email, action, resource)
	return err
}

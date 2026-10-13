// repository.go — SQL for the partner-request intake. All reads/writes run on
// the request transaction so RLS (partner_requests_admin) is the enforcement
// layer; the anonymous insert goes through the SECURITY DEFINER capture function
// system.fn_create_partner_request.
package partnerreq

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

// ErrNotFound is returned when a request row does not exist (or RLS hides it).
var ErrNotFound = errors.New("partnerreq: not found")

// Repository handles all SQL for the partner-request domain.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

const requestColumns = `
	id::text, kind, name, email,
	coalesce(phone, ''), coalesce(org, ''), coalesce(website, ''), coalesce(message, ''),
	status, created_at::text, updated_at::text`

// Capture inserts one request through the anonymous capture function and
// returns its id. The function validates the shape again server-side.
func (r *Repository) Capture(ctx context.Context, tx pgx.Tx, in CreateInput) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `
		SELECT system.fn_create_partner_request($1, $2, $3, $4, $5, $6, $7)`,
		in.Kind, in.Name, in.Email, in.Phone, in.Org, in.Website, in.Message).Scan(&id)
	return id, err
}

// List returns requests for the admin console, newest first, optionally
// filtered by kind and/or status (empty = no filter).
func (r *Repository) List(ctx context.Context, tx pgx.Tx, kind, status string) ([]PartnerRequest, error) {
	rows, err := tx.Query(ctx, `
		SELECT `+requestColumns+`
		FROM system.partner_requests
		WHERE ($1 = '' OR kind = $1)
		  AND ($2 = '' OR status = $2)
		ORDER BY created_at DESC`, kind, status)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	requests := []PartnerRequest{}
	for rows.Next() {
		req, err := scanRequest(rows)
		if err != nil {
			return nil, err
		}
		requests = append(requests, req)
	}
	return requests, rows.Err()
}

// GetByID loads one request.
func (r *Repository) GetByID(ctx context.Context, tx pgx.Tx, id string) (*PartnerRequest, error) {
	row := tx.QueryRow(ctx, `
		SELECT `+requestColumns+`
		FROM system.partner_requests
		WHERE id = $1::uuid`, id)
	req, err := scanRequest(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &req, nil
}

// UpdateStatus advances a request's triage state.
func (r *Repository) UpdateStatus(ctx context.Context, tx pgx.Tx, id, status string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE system.partner_requests
		SET status = $2, updated_at = now()
		WHERE id = $1::uuid`, id, status)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// InsertAuditLog appends to the append-only audit trail (trust rule §12.8).
func (r *Repository) InsertAuditLog(ctx context.Context, tx pgx.Tx, email, role, action, resource string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO system.audit_log (user_email, role, action, resource, result)
		VALUES ($1, $2, $3, $4, 'success')`,
		nullIfEmpty(email), nullIfEmpty(role), action, resource)
	return err
}

// rowScanner is satisfied by pgx.Row and pgx.Rows.
type rowScanner interface {
	Scan(dest ...any) error
}

func scanRequest(row rowScanner) (PartnerRequest, error) {
	var req PartnerRequest
	err := row.Scan(&req.ID, &req.Kind, &req.Name, &req.Email,
		&req.Phone, &req.Org, &req.Website, &req.Message,
		&req.Status, &req.CreatedAt, &req.UpdatedAt)
	return req, err
}

func nullIfEmpty(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}
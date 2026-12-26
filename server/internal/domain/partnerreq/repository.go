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

var (
	// ErrNotFound is returned when a request row does not exist (or RLS hides it).
	ErrNotFound = errors.New("partnerreq: not found")
	// ErrClosed is returned when a closed request refuses a correction request.
	ErrClosed = errors.New("partnerreq: request is closed")
	// ErrNotApproved is returned when an invitation cannot be issued yet.
	ErrNotApproved = errors.New("partnerreq: request is not approved")
	// ErrAlreadyRedeemed is returned when the slot's invitation is already redeemed.
	ErrAlreadyRedeemed = errors.New("partnerreq: invitation already redeemed")
)

// Repository handles all SQL for the partner-request domain.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

const requestColumns = `
	id::text, kind, name, email,
	coalesce(phone, ''), coalesce(org, ''), coalesce(website, ''), coalesce(message, ''),
	status, coalesce(correction_note, ''),
	coalesce(correction_requested_at::text, ''), coalesce(correction_expires_at::text, ''),
	created_at::text, updated_at::text`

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
		&req.Status, &req.CorrectionNote, &req.CorrectionRequestedAt, &req.CorrectionExpiresAt,
		&req.CreatedAt, &req.UpdatedAt)
	return req, err
}

// RequestCorrection records a correction note on an open request and returns it
// to the correction-requested queue. Approved/rejected requests stay closed.
func (r *Repository) RequestCorrection(ctx context.Context, tx pgx.Tx, id, note string) (*PartnerRequest, error) {
	var status string
	err := tx.QueryRow(ctx, `
		SELECT status FROM system.partner_requests WHERE id = $1::uuid FOR UPDATE`, id).Scan(&status)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if status == string(StatusApproved) || status == string(StatusRejected) {
		return nil, ErrClosed
	}
	row := tx.QueryRow(ctx, `
		UPDATE system.partner_requests
		   SET status = 'correction_requested',
		       correction_note = $2,
		       correction_token = gen_random_uuid(),
		       correction_requested_at = now(),
		       correction_expires_at = now() + interval '7 days',
		       updated_at = now()
		 WHERE id = $1::uuid
		RETURNING `+requestColumns, id, note)
	req, err := scanRequest(row)
	if err != nil {
		return nil, err
	}
	return &req, nil
}

// ResendInvite issues a fresh invitation for an approved slot, superseding any
// still-issued invitation and preserving the email and retry count.
func (r *Repository) ResendInvite(ctx context.Context, tx pgx.Tx, id, actor string) (*PartnerInvite, string, error) {
	var status, email string
	err := tx.QueryRow(ctx, `
		SELECT status, email FROM system.partner_requests WHERE id = $1::uuid FOR UPDATE`, id).
		Scan(&status, &email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, "", ErrNotFound
		}
		return nil, "", err
	}
	if status != string(StatusApproved) {
		return nil, "", ErrNotApproved
	}
	var redeemed bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM system.partner_invites
			 WHERE request_id = $1::uuid AND status = 'redeemed')`, id).Scan(&redeemed); err != nil {
		return nil, "", err
	}
	if redeemed {
		return nil, "", ErrAlreadyRedeemed
	}
	var attempts int
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(MAX(delivery_attempts), 0) FROM system.partner_invites
		 WHERE request_id = $1::uuid`, id).Scan(&attempts); err != nil {
		return nil, "", err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE system.partner_invites
		   SET status = 'superseded', superseded_at = now(), expires_at = LEAST(expires_at, now())
		 WHERE request_id = $1::uuid AND status = 'issued'`, id); err != nil {
		return nil, "", err
	}
	var inv PartnerInvite
	var token string
	err = tx.QueryRow(ctx, `
		INSERT INTO system.partner_invites (request_id, email, issued_by, delivery_attempts)
		VALUES ($1::uuid, $2, $3, $4)
		RETURNING id::text, request_id::text, email, status, expires_at::text, delivery_attempts, token::text`,
		id, email, nullIfEmpty(actor), attempts+1).
		Scan(&inv.ID, &inv.RequestID, &inv.Email, &inv.Status, &inv.ExpiresAt, &inv.DeliveryAttempts, &token)
	if err != nil {
		return nil, "", err
	}
	inv.Delivery = "queued"
	return &inv, token, nil
}

func nullIfEmpty(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}
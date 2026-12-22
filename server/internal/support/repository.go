// Package support — the Support / Admin console data side (P7).
//
// Reference logic (aarvethu-app-v8.html SupportArea L1376–1383):
//
//	TicketsPanel (L1381): list support tickets with subject (category), a
//	  status pill, and "Mark resolved" → status closed.
//
// There is deliberately NO student-facing ticket-creation API (the client's
// guidelines page covers this): support is list/close only.
//
// All queries run through the per-request RLS transaction; the tickets_admin
// policies scope reads/writes to admin|support roles.
package support

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Repository handles support console SQL.
type Repository struct{}

// NewRepository creates the support repository.
func NewRepository() *Repository { return &Repository{} }

// Ticket is a support ticket list item (reference TicketsPanel L1381).
type Ticket struct {
	ID        string `json:"id"`
	Subject   string `json:"subject"`
	Category  string `json:"category"`
	Message   string `json:"message"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at,omitempty"`
}

// ListTickets returns all support tickets, oldest first.
func (r *Repository) ListTickets(ctx context.Context, tx pgx.Tx) ([]Ticket, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, subject, category, COALESCE(message,''), status::text
		FROM engagement.support_tickets
		ORDER BY created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Ticket{}
	for rows.Next() {
		var t Ticket
		if err := rows.Scan(&t.ID, &t.Subject, &t.Category, &t.Message, &t.Status); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// ListMyTickets returns the signed-in user's own support tickets (RLS tickets_self).
func (r *Repository) ListMyTickets(ctx context.Context, tx pgx.Tx, email string) ([]Ticket, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, subject, category, COALESCE(message,''), status::text,
		       to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM engagement.support_tickets
		 WHERE user_email = $1::citext
		 ORDER BY created_at DESC`, email)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Ticket{}
	for rows.Next() {
		var t Ticket
		if err := rows.Scan(&t.ID, &t.Subject, &t.Category, &t.Message, &t.Status, &t.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// CreateTicket inserts one student support ticket.
func (r *Repository) CreateTicket(ctx context.Context, tx pgx.Tx, email, subject, category, message string) (Ticket, error) {
	var t Ticket
	err := tx.QueryRow(ctx, `
		INSERT INTO engagement.support_tickets (user_email, subject, category, message)
		VALUES ($1::citext, $2, $3, $4)
		RETURNING id::text, subject, category, COALESCE(message,''), status::text,
		          to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')`,
		email, subject, category, message).
		Scan(&t.ID, &t.Subject, &t.Category, &t.Message, &t.Status, &t.CreatedAt)
	return t, err
}

// CloseTicket marks a ticket closed (no-op if already closed). Reference
// "Mark resolved" → status closed (L1381).
func (r *Repository) CloseTicket(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `
		UPDATE engagement.support_tickets
		SET status = 'closed', closed_at = now(), updated_at = now()
		WHERE id = $1::uuid AND status = 'open'`, id)
	return err
}

// Package support — the Support / Admin console data side (P7).
//
// Reference logic (aarvethu-app-v8.html SupportArea L1376–1383):
//
//   TicketsPanel (L1381): list support tickets with subject (category), a
//     status pill, and "Mark resolved" → status closed.
//   Documents tab (L1381): flat list of all application documents as
//     "document — college" with a verified/copper pill.
//
// There is deliberately NO student-facing ticket-creation API (the client's
// guidelines page documents this): support is list/close/documents only.
//
// All queries run through the per-request RLS transaction; the tickets_admin
// and docs_admin policies scope reads/writes to admin|support roles.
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
	ID       string `json:"id"`
	Subject  string `json:"subject"`
	Category string `json:"category"`
	Message  string `json:"message"`
	Status   string `json:"status"`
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
	var out []Ticket
	for rows.Next() {
		var t Ticket
		if err := rows.Scan(&t.ID, &t.Subject, &t.Category, &t.Message, &t.Status); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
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

// Doc is a flat application-document row for the support documents tab.
type Doc struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	CollegeName string `json:"college_name"`
	Status      string `json:"status"`
}

// ListDocuments returns all application documents joined with their college
// name (reference documents flat list L1381).
func (r *Repository) ListDocuments(ctx context.Context, tx pgx.Tx) ([]Doc, error) {
	rows, err := tx.Query(ctx, `
		SELECT d.id::text, d.name, COALESCE(c.name,''), d.status::text
		FROM admissions.application_documents d
		JOIN admissions.applications a ON a.id = d.application_id
		LEFT JOIN catalog.colleges c ON c.id = a.college_id
		ORDER BY d.created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Doc
	for rows.Next() {
		var d Doc
		if err := rows.Scan(&d.ID, &d.Name, &d.CollegeName, &d.Status); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// Package student — KYC document repository.
// All rows are scoped to the authenticated user (RLS + explicit user_id filter,
// defence-in-depth) and run inside the request transaction.
package student

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// ListKYCDocuments returns the student's documents, current first then newest.
// Object keys are carried on the unexported field for the service to presign;
// they are never serialised to the client.
func (r *Repository) ListKYCDocuments(ctx context.Context, tx pgx.Tx, userID string) ([]KYCDocument, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, document_type, object_key, file_name, content_type,
		       file_size, is_current, is_verified, created_at::text
		FROM student.student_kyc_documents
		WHERE user_id = $1
		ORDER BY is_current DESC, created_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	documents := make([]KYCDocument, 0)
	for rows.Next() {
		var d KYCDocument
		if err := rows.Scan(&d.ID, &d.DocumentType, &d.objectKey, &d.FileName, &d.ContentType,
			&d.FileSize, &d.IsCurrent, &d.IsVerified, &d.CreatedAt); err != nil {
			return nil, err
		}
		documents = append(documents, d)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return documents, nil
}

// ReplaceCurrentKYC deactivates the student's current document and inserts the
// new upload as the sole current row, in one transaction. Returns the new row.
func (r *Repository) ReplaceCurrentKYC(ctx context.Context, tx pgx.Tx, userID, documentType, objectKey, fileName, contentType string, fileSize int64) (*KYCDocument, error) {
	if _, err := tx.Exec(ctx, `
		UPDATE student.student_kyc_documents
		SET is_current = false, updated_at = now()
		WHERE user_id = $1 AND is_current`, userID); err != nil {
		return nil, err
	}

	var d KYCDocument
	if err := tx.QueryRow(ctx, `
		INSERT INTO student.student_kyc_documents
			(user_id, document_type, object_key, file_name, content_type, file_size, is_current)
		VALUES ($1, $2, $3, $4, $5, $6, true)
		RETURNING id::text, document_type, file_name, content_type, file_size,
		          is_current, is_verified, created_at::text`,
		userID, documentType, objectKey, fileName, contentType, fileSize,
	).Scan(&d.ID, &d.DocumentType, &d.FileName, &d.ContentType, &d.FileSize,
		&d.IsCurrent, &d.IsVerified, &d.CreatedAt); err != nil {
		return nil, err
	}
	d.objectKey = objectKey
	return &d, nil
}

// HasCurrentKYC reports whether the user has a current KYC document. Used by the
// offer-acceptance soft gate; a read that must never block the caller.
func (r *Repository) HasCurrentKYC(ctx context.Context, tx pgx.Tx, userID string) (bool, error) {
	var ok bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM student.student_kyc_documents
			WHERE user_id = $1 AND is_current
		)`, userID).Scan(&ok); err != nil {
		return false, err
	}
	return ok, nil
}

// Package student — KYC document service.
// Single mutation path (§3.5): handler → service (validate) → repository
// (persist) with the object write performed server-side through the narrow
// KYCStore. Server-side validation is authoritative (§3.4): extension, MIME
// agreement, non-empty and ≤10MB are checked BEFORE anything reaches R2.
package student

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// MaxKYCDocumentSize caps an uploaded KYC document at 10 MB.
const MaxKYCDocumentSize = 10 << 20

// kycPresignTTL is the lifetime of a document's display URL (15 minutes).
const kycPresignTTL = 15 * time.Minute

// KYCStore is the narrow object-storage surface the student domain needs.
// Satisfied by *r2.Service; kept as an interface so the domain stays independent
// of the storage client and tests can substitute a stub.
type KYCStore interface {
	Put(ctx context.Context, key string, body io.Reader, contentType string) error
	Delete(ctx context.Context, key string) error
	PresignGet(ctx context.Context, key string, expiry time.Duration) (string, error)
	// IsMock reports whether storage is unconfigured (dev). Upload returns a
	// clear message instead of an opaque storage error.
	IsMock() bool
}

// UploadKYC validates and stores a student's KYC document, replacing the
// previous current document (soft-set to non-current, preserved for audit).
func (s *Service) UploadKYC(ctx context.Context, tx pgx.Tx, userID, documentType, filename, contentType string, body io.Reader) (*KYCDocument, error) {
	if s.kyc == nil || s.kyc.IsMock() {
		return nil, phttp.NewBadRequest("document storage is not configured")
	}

	documentType = strings.ToLower(strings.TrimSpace(documentType))
	if !allowedKYCDocumentTypes[documentType] {
		return nil, phttp.NewBadRequest("choose a valid KYC document type")
	}

	ext := strings.ToLower(filepath.Ext(filename))
	ct, ok := allowedKYCExt[ext]
	if !ok {
		return nil, phttp.NewBadRequest("only PDF, JPG, PNG or WEBP documents are allowed")
	}
	if contentType != "" && contentType != ct {
		return nil, phttp.NewBadRequest("document content type does not match its extension")
	}

	data, err := io.ReadAll(io.LimitReader(body, MaxKYCDocumentSize+1))
	if err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, phttp.NewBadRequest("the uploaded document is empty")
	}
	if int64(len(data)) > MaxKYCDocumentSize {
		return nil, phttp.NewBadRequest("document must be 10MB or smaller")
	}

	// User-isolated key: kyc/{user_id}/{unix_millis}-{document_type}.{ext}
	key := fmt.Sprintf("kyc/%s/%d-%s%s", userID, time.Now().UTC().UnixMilli(), documentType, ext)
	if err := s.kyc.Put(ctx, key, bytes.NewReader(data), ct); err != nil {
		return nil, err
	}

	doc, err := s.repo.ReplaceCurrentKYC(ctx, tx, userID, documentType, key, filename, ct, int64(len(data)))
	if err != nil {
		// Best-effort cleanup of the freshly written object; the previous
		// current document is untouched because the transaction rolled back.
		_ = s.kyc.Delete(ctx, key)
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, phttp.NewConflict("another KYC upload is in progress; please retry")
		}
		return nil, err
	}
	if url, perr := s.kyc.PresignGet(ctx, key, kycPresignTTL); perr == nil {
		doc.URL = url
	}
	return doc, nil
}

// ListKYC returns the student's document history (current first) with a
// short-lived display URL per document and a has_current convenience flag.
func (s *Service) ListKYC(ctx context.Context, tx pgx.Tx, userID string) (*KYCStatus, error) {
	documents, err := s.repo.ListKYCDocuments(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	status := &KYCStatus{Documents: documents}
	for i := range documents {
		if documents[i].IsCurrent {
			status.HasCurrent = true
		}
		// Presigning is best-effort: never hide history on a storage hiccup.
		if s.kyc != nil && documents[i].objectKey != "" {
			if url, perr := s.kyc.PresignGet(ctx, documents[i].objectKey, kycPresignTTL); perr == nil {
				documents[i].URL = url
			}
		}
	}
	return status, nil
}

// HasCurrentKYC reports whether the student has a current document (offer
// acceptance soft gate).
func (s *Service) HasCurrentKYC(ctx context.Context, tx pgx.Tx, userID string) (bool, error) {
	return s.repo.HasCurrentKYC(ctx, tx, userID)
}

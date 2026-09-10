 // Package system — repository layer for the system domain.
 // SQL for system.terms_documents read (public current docs).
 package system
 
 import (
 	"context"
 	"errors"
 
 	"github.com/jackc/pgx/v5"
 )
 
 var ErrNotFound = errors.New("system: not found")
 
 // Repository handles all SQL for the system domain.
 type Repository struct{}
 
 func NewRepository() *Repository { return &Repository{} }
 
 // GetCurrentTermsDoc returns the current published document of the given type.
 // RLS policy terms_public restricts reads to is_current = true rows.
 func (r *Repository) GetCurrentTermsDoc(ctx context.Context, tx pgx.Tx, docType string) (*TermsDoc, error) {
 	var d TermsDoc
 	err := tx.QueryRow(ctx, `
 		SELECT id, doc_type, version, effective_date::text,
 		       coalesce(last_updated::text, ''), content,
 		       coalesce(published_by::text, ''), is_current, created_at::text
 		FROM system.terms_documents
 		WHERE doc_type = $1 AND is_current = true
 		ORDER BY effective_date DESC
 		LIMIT 1`, docType).Scan(&d.ID, &d.DocType, &d.Version, &d.EffectiveDate,
 		&d.LastUpdated, &d.Content, &d.PublishedBy, &d.IsCurrent, &d.CreatedAt)
 	if err != nil {
 		if errors.Is(err, pgx.ErrNoRows) {
 			return nil, ErrNotFound
 		}
 		return nil, err
 	}
 	return &d, nil
 }
 
 // CurrentVersions returns the current terms and refund-policy versions
 // (used by the admissions payment service for consent snapshots — reference
 // stores {termsVersion, refundPolicyVersion} per payment, L935).
 func (r *Repository) CurrentVersions(ctx context.Context, tx pgx.Tx) (terms, refundPolicy string, err error) {
 	rows, err := tx.Query(ctx, `
 		SELECT doc_type, version FROM system.terms_documents
 		WHERE is_current = true AND doc_type IN ('terms', 'refund_policy')`)
 	if err != nil {
 		return "", "", err
 	}
 	defer rows.Close()
 	for rows.Next() {
 		var dt, v string
 		if err := rows.Scan(&dt, &v); err != nil {
 			return "", "", err
 		}
 		switch dt {
 		case "terms":
 			terms = v
 		case "refund_policy":
 			refundPolicy = v
 		}
 	}
 	return terms, refundPolicy, rows.Err()
 }
 
 // PlatformStats returns platform-wide trust-strip numbers from the SECURITY
 // DEFINER aggregate platform.fn_platform_stats() (migration 024). Real data,
 // never fabricated — verified colleges and total applications processed.
 func (r *Repository) PlatformStats(ctx context.Context, tx pgx.Tx) (*PlatformStats, error) {
 	var s PlatformStats
 	err := tx.QueryRow(ctx, `SELECT verified_colleges, applications_total
 		FROM platform.fn_platform_stats()`).Scan(&s.VerifiedColleges, &s.ApplicationsTotal)
 	if err != nil {
 		return nil, err
 	}
 	return &s, nil
 }

(End of file - total 78 lines)
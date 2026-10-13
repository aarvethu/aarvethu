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
//
// doc_type is compared as text (doc_type::text = $1), not as the enum. The
// allowlist in legal.go admits the three types 081 added, but on a database
// where 081 has not yet committed, comparing against the enum raises
// `invalid input value for enum legal_doc_type` — a parse error, because the
// label is not valid input until it exists. Casting the column to text instead
// returns zero rows, which the handler maps to 404 ("not published"). The
// schema drift still surfaces loudly through cmd/migrate --verify and the
// startup guard; the public page just degrades instead of alarming. The table
// holds a handful of rows, so losing the doc_type index for this read costs
// nothing.
func (r *Repository) GetCurrentTermsDoc(ctx context.Context, tx pgx.Tx, docType string) (*TermsDoc, error) {
	var d TermsDoc
	err := tx.QueryRow(ctx, `
		SELECT id, doc_type, version, effective_date::text,
		       coalesce(last_updated::text, ''), content,
		       coalesce(published_by::text, ''), is_current, created_at::text
		FROM system.terms_documents
		WHERE doc_type::text = $1 AND is_current = true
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

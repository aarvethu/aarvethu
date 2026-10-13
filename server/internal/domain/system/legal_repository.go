 // Package system — repository layer for the system domain.
 // SQL for system.terms_documents read (public current docs) and admin
 // publish/history + company-profile reads.
 package system
 
 import (
 	"context"
 	"encoding/json"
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

// GetHistory returns the most recent published versions of a document type
// (current first by effective date, then most recently created). It powers the
// admin Site Pages history list and the republish action. RLS: terms_admin
// admits admin/support.
func (r *Repository) GetHistory(ctx context.Context, tx pgx.Tx, docType string) ([]TermsDoc, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, doc_type::text, version, effective_date::text,
		       coalesce(last_updated::text, ''), content,
		       coalesce(published_by::text, ''), is_current, created_at::text
		FROM system.terms_documents
		WHERE doc_type::text = $1
		ORDER BY effective_date DESC, created_at DESC
		LIMIT 20`, docType)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TermsDoc{}
	for rows.Next() {
		var d TermsDoc
		if err := rows.Scan(&d.ID, &d.DocType, &d.Version, &d.EffectiveDate,
			&d.LastUpdated, &d.Content, &d.PublishedBy, &d.IsCurrent, &d.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// PublishNewVersion writes a new current version of a document in the caller's
// transaction: it clears the is_current flag on the existing row first (the
// partial unique index idx_terms_current forbids two current rows for one
// doc_type), then inserts the new row and returns it. The caller appends the
// audit row in the same transaction, so a publish and its audit record commit
// together — the append-only trail can never miss a publication.
//
// DocType is a validated allowlist key; content is expected to have been
// sanitized by the caller before it reaches SQL. version must be unused for the
// doc_type (uk_terms_doc_version); a duplicate is surfaced to the caller as a
// pg unique-violation to map to 409.
func (r *Repository) PublishNewVersion(ctx context.Context, tx pgx.Tx, docType, version, effectiveDate, content, publishedBy string) (*TermsDoc, error) {
	if _, err := tx.Exec(ctx, `
		UPDATE system.terms_documents
		SET is_current = false
		WHERE doc_type::text = $1 AND is_current`, docType); err != nil {
		return nil, err
	}
	var d TermsDoc
	err := tx.QueryRow(ctx, `
		INSERT INTO system.terms_documents
			(doc_type, version, effective_date, last_updated, content, published_by, is_current)
		VALUES ($1::legal_doc_type, $2, $3::date, now()::date, $4, $5, true)
		RETURNING id::text, doc_type::text, version, effective_date::text,
		          coalesce(last_updated::text, ''), content,
		          coalesce(published_by::text, ''), is_current, created_at::text`,
		docType, version, effectiveDate, content, publishedBy).Scan(
		&d.ID, &d.DocType, &d.Version, &d.EffectiveDate, &d.LastUpdated,
		&d.Content, &d.PublishedBy, &d.IsCurrent, &d.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// GetCompanyProfile reads the structured company profile from
// system.app_config via the SECURITY DEFINER helper, so it works both for the
// public /contact read (no admin session) and the admin console. An absent key
// returns an empty profile; the client falls back to lib/company.ts.
func (r *Repository) GetCompanyProfile(ctx context.Context, tx pgx.Tx) (*CompanyProfile, error) {
	var raw []byte
	if err := tx.QueryRow(ctx, `SELECT system.fn_get_app_config('company_profile')`).Scan(&raw); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return &CompanyProfile{}, nil
		}
		return nil, err
	}
	p := &CompanyProfile{}
	if len(raw) == 0 {
		return p, nil
	}
	if err := json.Unmarshal(raw, p); err != nil {
		// A malformed stored profile must not break /contact: fall back to
		// empty and let the client render lib/company.ts defaults.
		return &CompanyProfile{}, nil
	}
	return p, nil
}

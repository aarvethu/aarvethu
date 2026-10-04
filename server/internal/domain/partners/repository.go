// repository.go — SQL for the landing-partner domain. All reads/writes run on
// the request transaction so RLS (partners_public_read / partners_admin) is the
// enforcement layer.
package partners

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

// ErrNotFound is returned when a partner row does not exist (or RLS hides it).
var ErrNotFound = errors.New("partners: not found")

// Repository handles all SQL for the partners domain.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

const partnerColumns = `
	id::text, kind, title, website_url,
	coalesce(object_key, ''), coalesce(image_path, ''),
	width, height, position, updated_at::text`

// List returns every partner ordered deterministically for the rails
// (kind, position, created_at).
func (r *Repository) List(ctx context.Context, tx pgx.Tx) ([]Partner, error) {
	rows, err := tx.Query(ctx, `
		SELECT `+partnerColumns+`
		FROM system.landing_partners
		ORDER BY kind, position, created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	partners := []Partner{}
	for rows.Next() {
		p, err := scanPartner(rows)
		if err != nil {
			return nil, err
		}
		partners = append(partners, p)
	}
	return partners, rows.Err()
}

// GetByID loads one partner by id.
func (r *Repository) GetByID(ctx context.Context, tx pgx.Tx, id string) (*Partner, error) {
	row := tx.QueryRow(ctx, `
		SELECT `+partnerColumns+`
		FROM system.landing_partners
		WHERE id = $1::uuid`, id)
	p, err := scanPartner(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &p, nil
}

// Insert appends a partner to the end of its rail (position = max+1 within kind).
func (r *Repository) Insert(ctx context.Context, tx pgx.Tx, kind Kind, title, websiteURL string) (*Partner, error) {
	row := tx.QueryRow(ctx, `
		INSERT INTO system.landing_partners (kind, title, website_url, position)
		VALUES ($1, $2, $3,
			COALESCE((SELECT MAX(position) + 1 FROM system.landing_partners WHERE kind = $1), 0))
		RETURNING `+partnerColumns, string(kind), title, websiteURL)
	p, err := scanPartner(row)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// Update patches the editable fields (title + website). Kind is immutable.
func (r *Repository) Update(ctx context.Context, tx pgx.Tx, id, title, websiteURL string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE system.landing_partners
		SET title = $2, website_url = $3, updated_at = now()
		WHERE id = $1::uuid`, id, title, websiteURL)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// SetImage records an uploaded logo key + its parsed dimensions. An empty
// objectKey clears the upload (falling back to image_path).
func (r *Repository) SetImage(ctx context.Context, tx pgx.Tx, id, objectKey string, width, height *int) error {
	tag, err := tx.Exec(ctx, `
		UPDATE system.landing_partners
		SET object_key = NULLIF($2, ''), width = $3, height = $4, updated_at = now()
		WHERE id = $1::uuid`, id, objectKey, width, height)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// Delete removes a partner and returns its stored object key (empty when the
// row only had a static fallback) so the service can clean up R2.
func (r *Repository) Delete(ctx context.Context, tx pgx.Tx, id string) (string, error) {
	var key string
	err := tx.QueryRow(ctx, `
		DELETE FROM system.landing_partners
		WHERE id = $1::uuid
		RETURNING coalesce(object_key, '')`, id).Scan(&key)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", ErrNotFound
		}
		return "", err
	}
	return key, nil
}

// SetPosition assigns one row's position within its rail.
func (r *Repository) SetPosition(ctx context.Context, tx pgx.Tx, id string, position int) error {
	tag, err := tx.Exec(ctx, `
		UPDATE system.landing_partners
		SET position = $2, updated_at = now()
		WHERE id = $1::uuid`, id, position)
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

// ─── Landing hero (system.landing_assets, slot 'hero') ──────────────────────

const heroColumns = `coalesce(object_key, ''), coalesce(width, 0), coalesce(height, 0), updated_at::text`

// GetHero loads the hero slot. A missing row is not an error for callers that
// fall back to the static default, so it returns ErrNotFound and the service
// maps it to an empty HeroImage.
func (r *Repository) GetHero(ctx context.Context, tx pgx.Tx) (*HeroImage, error) {
	row := tx.QueryRow(ctx, `
		SELECT `+heroColumns+`
		FROM system.landing_assets
		WHERE slot = 'hero'`)
	var h HeroImage
	if err := row.Scan(&h.ObjectKey, &h.Width, &h.Height, &h.UpdatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &h, nil
}

// SetHero upserts the hero slot's object key + parsed dimensions.
func (r *Repository) SetHero(ctx context.Context, tx pgx.Tx, objectKey string, width, height int, updatedBy string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO system.landing_assets (slot, object_key, width, height, updated_by, updated_at)
		VALUES ('hero', $1, $2, $3, $4, now())
		ON CONFLICT (slot) DO UPDATE
		SET object_key = EXCLUDED.object_key,
		    width = EXCLUDED.width,
		    height = EXCLUDED.height,
		    updated_by = EXCLUDED.updated_by,
		    updated_at = now()`, objectKey, width, height, nullIfEmpty(updatedBy))
	return err
}

// ClearHero removes the hero row and returns the object key it held (empty when
// none) so the service can delete the R2 object.
func (r *Repository) ClearHero(ctx context.Context, tx pgx.Tx) (string, error) {
	var key string
	err := tx.QueryRow(ctx, `
		DELETE FROM system.landing_assets
		WHERE slot = 'hero'
		RETURNING coalesce(object_key, '')`).Scan(&key)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", ErrNotFound
		}
		return "", err
	}
	return key, nil
}

// rowScanner is satisfied by pgx.Row and pgx.Rows.
type rowScanner interface {
	Scan(dest ...any) error
}

func scanPartner(row rowScanner) (Partner, error) {
	var p Partner
	err := row.Scan(&p.ID, &p.Kind, &p.Title, &p.WebsiteURL,
		&p.ObjectKey, &p.ImagePath, &p.Width, &p.Height, &p.Position, &p.UpdatedAt)
	return p, err
}

func nullIfEmpty(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}

// guides.go — Support console guide (consultant) CRUD.
//
//	GET    /support/guides         list guides
//	POST   /support/guides         create a guide account + profile
//	PATCH  /support/guides/{id}    update name / profile / suspend
//	DELETE /support/guides/{id}    soft delete
//
// Admin + support may manage guides (the control-plane role scope in the plan:
// support touches guide accounts only; admin touches guide+support+admin via
// /admin/users). Every write is recorded in the append-only audit log.
package support

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/aarvethu/server/internal/domain/identity"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

var guideEmailRegex = regexp.MustCompile(`^[^@]+@[^@]+\.[^@]+$`)

// Guide is a guide account row for the support console.
type Guide struct {
	ID              string   `json:"id"`
	Email           string   `json:"email"`
	Name            string   `json:"name"`
	DisplayName     string   `json:"display_name"`
	Headline        string   `json:"headline"`
	Specialties     []string `json:"specialties"`
	Regions         []string `json:"regions"`
	ExperienceYears int      `json:"experience_years"`
	GuidanceFee     int      `json:"guidance_fee_default"`
	Verified        bool     `json:"verified"`
	Suspended       bool     `json:"suspended"`
	CreatedAt       string   `json:"created_at"`
}

type guideRequest struct {
	Email           string   `json:"email"`
	Password        string   `json:"password"`
	Name            string   `json:"name"`
	DisplayName     string   `json:"display_name"`
	Headline        string   `json:"headline"`
	Specialties     []string `json:"specialties"`
	Regions         []string `json:"regions"`
	ExperienceYears int      `json:"experience_years"`
	GuidanceFee     int      `json:"guidance_fee_default"`
}

type guideUpdateRequest struct {
	Name            *string   `json:"name"`
	DisplayName     *string   `json:"display_name"`
	Headline        *string   `json:"headline"`
	Specialties     *[]string `json:"specialties"`
	Regions         *[]string `json:"regions"`
	ExperienceYears *int      `json:"experience_years"`
	GuidanceFee     *int      `json:"guidance_fee_default"`
	Verified        *bool     `json:"verified"`
	Suspend         *bool     `json:"suspend"`
	Reason          string    `json:"reason"`
}

// ListGuides handles GET /support/guides.
func (h *Handler) ListGuides(w http.ResponseWriter, r *http.Request) {
	if !h.requireSupport(w, r) {
		return
	}
	guides, err := h.repo.ListGuides(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"guides": guides})
}

// CreateGuide handles POST /support/guides.
func (h *Handler) CreateGuide(w http.ResponseWriter, r *http.Request) {
	if !h.requireSupport(w, r) {
		return
	}
	var req guideRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))
	req.Name = strings.TrimSpace(req.Name)
	req.DisplayName = strings.TrimSpace(req.DisplayName)
	if !guideEmailRegex.MatchString(req.Email) {
		phttp.Error(w, http.StatusBadRequest, "a valid email is required")
		return
	}
	if req.Name == "" {
		phttp.Error(w, http.StatusBadRequest, "name is required")
		return
	}
	if len(req.Password) < 8 {
		phttp.Error(w, http.StatusBadRequest, "password must be at least 8 characters")
		return
	}
	if req.DisplayName == "" {
		req.DisplayName = req.Name
	}
	hash, err := identity.HashPassword(req.Password)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	id, err := h.repo.CreateGuide(r.Context(), tx, req, hash)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			phttp.Error(w, http.StatusConflict, "email already registered")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.insertAudit(r.Context(), tx, pmw.GetEmail(r.Context()), pmw.GetRole(r.Context()), "Guide account created", "user:"+id)
	phttp.JSON(w, http.StatusCreated, map[string]string{"id": id})
}

// UpdateGuide handles PATCH /support/guides/{id}.
func (h *Handler) UpdateGuide(w http.ResponseWriter, r *http.Request) {
	if !h.requireSupport(w, r) {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid guide id")
		return
	}
	var req guideUpdateRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.repo.UpdateGuide(r.Context(), tx, id, req); err != nil {
		if err == pgx.ErrNoRows {
			phttp.Error(w, http.StatusNotFound, "guide not found")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.insertAudit(r.Context(), tx, pmw.GetEmail(r.Context()), pmw.GetRole(r.Context()), "Guide account updated", "user:"+id)
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

// DeleteGuide handles DELETE /support/guides/{id} (soft delete).
func (h *Handler) DeleteGuide(w http.ResponseWriter, r *http.Request) {
	if !h.requireSupport(w, r) {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid guide id")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.repo.SoftDeleteGuide(r.Context(), tx, id); err != nil {
		if err == pgx.ErrNoRows {
			phttp.Error(w, http.StatusNotFound, "guide not found")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.insertAudit(r.Context(), tx, pmw.GetEmail(r.Context()), pmw.GetRole(r.Context()), "Guide account deleted", "user:"+id)
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// asPg is a tiny errors.As wrapper kept local to avoid importing errors twice.
func asPg(err error, target **pgconn.PgError) bool {
	if pe, ok := err.(*pgconn.PgError); ok {
		*target = pe
		return true
	}
	return false
}

// ── repository ─────────────────────────────────────────────────────────────

// ListGuides returns guide accounts + profiles.
func (r *Repository) ListGuides(ctx context.Context, tx pgx.Tx) ([]Guide, error) {
	rows, err := tx.Query(ctx, `
		SELECT u.id::text, u.email::text, u.name, gp.display_name, gp.headline,
		       gp.specialties, gp.regions, gp.experience_years, gp.guidance_fee_default,
		       gp.verified, u.suspended, u.created_at
		FROM platform.users u
		LEFT JOIN crm.guide_profiles gp ON gp.user_id = u.id
		WHERE u.role = 'guide' AND u.deleted_at IS NULL
		ORDER BY u.created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	guides := []Guide{}
	for rows.Next() {
		var g Guide
		var createdAt time.Time
		var displayName, headline *string
		var specialties, regions []string
		var exp, fee *int
		var verified *bool
		if err := rows.Scan(&g.ID, &g.Email, &g.Name, &displayName, &headline,
			&specialties, &regions, &exp, &fee, &verified, &g.Suspended, &createdAt); err != nil {
			return nil, err
		}
		g.DisplayName = deref(displayName)
		g.Headline = deref(headline)
		if specialties != nil {
			g.Specialties = specialties
		}
		if regions != nil {
			g.Regions = regions
		}
		if exp != nil {
			g.ExperienceYears = *exp
		}
		if fee != nil {
			g.GuidanceFee = *fee
		}
		if verified != nil {
			g.Verified = *verified
		}
		g.CreatedAt = createdAt.Format(time.RFC3339)
		guides = append(guides, g)
	}
	return guides, rows.Err()
}

// CreateGuide inserts the guide user + profile in one transaction.
func (r *Repository) CreateGuide(ctx context.Context, tx pgx.Tx, req guideRequest, hash string) (string, error) {
	var id string
	if err := tx.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, $2, 'guide', $3)
		RETURNING id::text`, req.Email, hash, req.Name).Scan(&id); err != nil {
		return "", err
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO crm.guide_profiles (user_id, display_name, headline, specialties, regions, experience_years, guidance_fee_default)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)`,
		id, req.DisplayName, req.Headline, req.Specialties, req.Regions, req.ExperienceYears, req.GuidanceFee)
	if err != nil {
		return "", err
	}
	return id, nil
}

// UpdateGuide updates the user row and/or profile. Returns pgx.ErrNoRows when
// the id is not a live guide.
func (r *Repository) UpdateGuide(ctx context.Context, tx pgx.Tx, id string, req guideUpdateRequest) error {
	var exists bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM platform.users WHERE id = $1::uuid AND role = 'guide' AND deleted_at IS NULL)`,
		id).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return pgx.ErrNoRows
	}

	if req.Name != nil {
		if _, err := tx.Exec(ctx, `UPDATE platform.users SET name = $2, updated_at = now() WHERE id = $1::uuid`, id, strings.TrimSpace(*req.Name)); err != nil {
			return err
		}
	}
	if req.Suspend != nil {
		if _, err := tx.Exec(ctx, `
			UPDATE platform.users SET suspended = $2, suspend_reason = NULLIF($3, ''), updated_at = now()
			WHERE id = $1::uuid`, id, *req.Suspend, strings.TrimSpace(req.Reason)); err != nil {
			return err
		}
	}

	// Profile writes: ensure a profile row exists, then coalesce each field.
	if _, err := tx.Exec(ctx, `
		INSERT INTO crm.guide_profiles (user_id, display_name) VALUES ($1::uuid, '')
		ON CONFLICT (user_id) DO NOTHING`, id); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
		UPDATE crm.guide_profiles SET
			display_name = COALESCE($2, display_name),
			headline = COALESCE($3, headline),
			specialties = COALESCE($4, specialties),
			regions = COALESCE($5, regions),
			experience_years = COALESCE($6, experience_years),
			guidance_fee_default = COALESCE($7, guidance_fee_default),
			verified = COALESCE($8, verified),
			updated_at = now()
		WHERE user_id = $1::uuid`,
		id, req.DisplayName, req.Headline, req.Specialties, req.Regions, req.ExperienceYears, req.GuidanceFee, req.Verified)
	return err
}

// SoftDeleteGuide marks a guide account deleted.
func (r *Repository) SoftDeleteGuide(ctx context.Context, tx pgx.Tx, id string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE platform.users SET deleted_at = now(), updated_at = now()
		WHERE id = $1::uuid AND role = 'guide' AND deleted_at IS NULL`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

// insertAudit writes an audit entry (support has no shared helper).
func (r *Repository) insertAudit(ctx context.Context, tx pgx.Tx, email, role, action, resource string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO system.audit_log (user_email, role, action, resource, result)
		VALUES (NULLIF($1,''), NULLIF($2,''), $3, $4, 'success')`, email, role, action, resource)
	return err
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

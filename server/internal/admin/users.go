// users.go — Super-Admin staff user management + login-attempt feed.
//
//	GET    /admin/users?role=admin,support&q=   list staff accounts (admin only)
//	POST   /admin/users                         create an admin/support account
//	PATCH  /admin/users/{id}                    rename / suspend / reset password
//	DELETE /admin/users/{id}                    soft delete
//	GET    /admin/login-attempts?role=college|guide   unregistered login attempts
//
// Staff management is Super-Admin only (requireSuperAdmin). The login-attempt
// feed is readable by admin + support, but the guide slice is admin-only
// (support sees the college slice). Attempt capture itself happens silently in
// identity.CheckEmailRegistered; this is read-only.
//
// Every write is recorded in the append-only audit log (trust rule §12.8).
package admin

import (
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/aarvethu/server/internal/domain/identity"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// StaffUser is a staff account row (never carries a password hash).
type StaffUser struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	Name          string `json:"name"`
	Role          string `json:"role"`
	Suspended     bool   `json:"suspended"`
	SuspendReason string `json:"suspend_reason,omitempty"`
	CreatedAt     string `json:"created_at"`
}

// LoginAttempt is a deduplicated college/guide login-page attempt.
type LoginAttempt struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	AttemptedRole string `json:"attempted_role"`
	AttemptCount  int    `json:"attempt_count"`
	FirstSeenAt   string `json:"first_seen_at"`
	LastSeenAt    string `json:"last_seen_at"`
	Converted     bool   `json:"converted"`
}

type staffUserRequest struct {
	Email    string `json:"email"`
	Name     string `json:"name"`
	Role     string `json:"role"`
	Password string `json:"password"`
}

type staffUpdateRequest struct {
	Name          *string `json:"name"`
	Suspend       *bool   `json:"suspend"`
	Reason        string  `json:"reason"`
	ResetPassword bool    `json:"reset_password"`
}

// ListStaffUsers handles GET /admin/users.
func (h *Handler) ListStaffUsers(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireSuperAdmin(w, r); !ok {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	users, err := h.repo.ListStaffUsers(r.Context(), pmw.GetTx(r.Context()), q)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"users": users})
}

// CreateStaffUser handles POST /admin/users.
func (h *Handler) CreateStaffUser(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var req staffUserRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))
	req.Name = strings.TrimSpace(req.Name)
	if !adminEmailRegex.MatchString(req.Email) {
		phttp.Error(w, http.StatusBadRequest, "a valid email is required")
		return
	}
	if req.Role != "admin" && req.Role != "support" {
		phttp.Error(w, http.StatusBadRequest, "role must be 'admin' or 'support'")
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
	hash, err := identity.HashPassword(req.Password)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	u, err := h.repo.CreateStaffUser(r.Context(), pmw.GetTx(r.Context()), req.Email, req.Name, req.Role, hash)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			phttp.Error(w, http.StatusConflict, "email already registered")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), pmw.GetTx(r.Context()), email, pmw.GetRole(r.Context()), "Staff account created", "user:"+u.ID)
	phttp.JSON(w, http.StatusCreated, u)
}

// UpdateStaffUser handles PATCH /admin/users/{id}.
func (h *Handler) UpdateStaffUser(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid user id")
		return
	}
	var req staffUpdateRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	tx := pmw.GetTx(r.Context())

	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" {
			phttp.Error(w, http.StatusBadRequest, "name cannot be empty")
			return
		}
		if err := h.repo.UpdateStaffName(r.Context(), tx, id, name); err != nil {
			writeStaffErr(w, err)
			return
		}
	}
	if req.Suspend != nil {
		if *req.Suspend && strings.TrimSpace(req.Reason) == "" {
			phttp.Error(w, http.StatusBadRequest, "suspend reason is required")
			return
		}
		if err := h.repo.SetStaffSuspended(r.Context(), tx, id, *req.Suspend, strings.TrimSpace(req.Reason)); err != nil {
			writeStaffErr(w, err)
			return
		}
	}
	if req.ResetPassword {
		pw, err := generateCollegePassword()
		if err != nil {
			phttp.WriteError(w, err)
			return
		}
		hash, err := identity.HashPassword(pw)
		if err != nil {
			phttp.WriteError(w, err)
			return
		}
		if err := h.repo.SetStaffPassword(r.Context(), tx, id, hash); err != nil {
			writeStaffErr(w, err)
			return
		}
		_ = h.repo.InsertAuditLog(r.Context(), tx, email, pmw.GetRole(r.Context()), "Staff password reset", "user:"+id)
		phttp.JSON(w, http.StatusOK, map[string]string{"password": pw})
		return
	}

	_ = h.repo.InsertAuditLog(r.Context(), tx, email, pmw.GetRole(r.Context()), "Staff account updated", "user:"+id)
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

// DeleteStaffUser handles DELETE /admin/users/{id} (soft delete).
func (h *Handler) DeleteStaffUser(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid user id")
		return
	}
	if err := h.repo.SoftDeleteStaffUser(r.Context(), pmw.GetTx(r.Context()), id); err != nil {
		writeStaffErr(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), pmw.GetTx(r.Context()), email, pmw.GetRole(r.Context()), "Staff account deleted", "user:"+id)
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// ListLoginAttempts handles GET /admin/login-attempts?role=college|guide.
func (h *Handler) ListLoginAttempts(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	role := r.URL.Query().Get("role")
	if role != "college" && role != "guide" {
		phttp.Error(w, http.StatusBadRequest, "role must be 'college' or 'guide'")
		return
	}
	// Support may read the college slice only.
	if role == "guide" && pmw.GetRole(r.Context()) != "admin" {
		phttp.Error(w, http.StatusForbidden, "super admin role required")
		return
	}
	attempts, err := h.repo.ListLoginAttempts(r.Context(), pmw.GetTx(r.Context()), role)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"attempts": attempts})
}

func writeStaffErr(w http.ResponseWriter, err error) {
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Error(w, http.StatusNotFound, "staff account not found")
		return
	}
	phttp.WriteError(w, err)
}

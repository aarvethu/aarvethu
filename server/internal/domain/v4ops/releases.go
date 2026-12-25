// releases.go — Dec 31 module release toggles (ADM-RELEASE-FLAG).
//
// system.module_releases (migration 140) stores one row per Second Dashboard
// module key (canonical list: client/web/src/lib/campus-modules.ts) plus the
// sandboxed learning catalogue. Any signed-in role may read the enabled flags;
// only Super Admin reads the full metadata and toggles a module. Every toggle
// is audited inside the same request transaction.
package v4ops

import (
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

var moduleKeyRe = regexp.MustCompile(`^[a-z][a-z0-9_]{1,48}$`)

const maxModuleReasonRunes = 500

type moduleFlag struct {
	Key     string `json:"key"`
	Enabled bool   `json:"enabled"`
}

type moduleRelease struct {
	Key            string  `json:"key"`
	Enabled        bool    `json:"enabled"`
	Reason         string  `json:"reason"`
	UpdatedBy      *string `json:"updated_by"`
	UpdatedByEmail *string `json:"updated_by_email"`
	UpdatedAt      string  `json:"updated_at"`
}

// RegisterModuleReleases mounts the module release routes.
func (h *Handler) RegisterModuleReleases(r chi.Router) {
	r.Get("/modules", h.ListModuleFlags)
	r.Get("/admin/module-releases", h.ListModuleReleases)
	r.Patch("/admin/module-releases/{key}", h.ToggleModuleRelease)
}

// ListModuleFlags handles GET /modules for any signed-in role. It exposes only
// the enabled state (never admin notes or actor metadata).
func (h *Handler) ListModuleFlags(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student", "guide", "college", "support", "admin") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT module_key, enabled
		  FROM system.module_releases
		 ORDER BY module_key`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []moduleFlag{}
	for rows.Next() {
		var m moduleFlag
		if err := rows.Scan(&m.Key, &m.Enabled); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, m)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"modules": out})
}

// ListModuleReleases handles GET /admin/module-releases (Super Admin only).
func (h *Handler) ListModuleReleases(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT m.module_key, m.enabled, m.reason,
		       m.updated_by::text, u.email::text,
		       to_char(m.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
		  FROM system.module_releases m
		  LEFT JOIN platform.users u ON u.id = m.updated_by
		 ORDER BY m.module_key`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []moduleRelease{}
	for rows.Next() {
		var m moduleRelease
		if err := rows.Scan(&m.Key, &m.Enabled, &m.Reason, &m.UpdatedBy, &m.UpdatedByEmail, &m.UpdatedAt); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, m)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"modules": out})
}

// ToggleModuleRelease handles PATCH /admin/module-releases/{key}.
func (h *Handler) ToggleModuleRelease(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	key := strings.TrimSpace(chi.URLParam(r, "key"))
	if !moduleKeyRe.MatchString(key) {
		phttp.Error(w, http.StatusBadRequest, "invalid module key")
		return
	}
	var in struct {
		Enabled *bool  `json:"enabled"`
		Reason  string `json:"reason"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if in.Enabled == nil {
		phttp.Error(w, http.StatusBadRequest, "enabled is required")
		return
	}
	reason := strings.TrimSpace(in.Reason)
	if len([]rune(reason)) > maxModuleReasonRunes {
		phttp.Error(w, http.StatusBadRequest, "reason must be at most 500 characters")
		return
	}
	ctx := r.Context()
	tx := pmw.GetTx(ctx)
	var out moduleRelease
	err := tx.QueryRow(ctx, `
		UPDATE system.module_releases
		   SET enabled = $1,
		       reason = $2,
		       updated_by = $3::uuid,
		       updated_at = now()
		 WHERE module_key = $4
		RETURNING module_key, enabled, reason, updated_by::text,
		          to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
		*in.Enabled, reason, pmw.GetUserID(ctx), key).
		Scan(&out.Key, &out.Enabled, &out.Reason, &out.UpdatedBy, &out.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "module not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	state := "disabled"
	if out.Enabled {
		state = "enabled"
	}
	if err := h.repo.InsertAuditLog(ctx, tx, pmw.GetEmail(ctx), "admin",
		"module_release.toggle", "system.module_releases/"+key+" "+state); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"module": out})
}

// gated wraps a handler with the module release gate.
func (h *Handler) gated(key string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !h.requireModule(w, r, key) {
			return
		}
		next(w, r)
	}
}

// requireModule enforces a release flag server-side. A missing row is treated
// as disabled (fail closed).
func (h *Handler) requireModule(w http.ResponseWriter, r *http.Request, key string) bool {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return false
	}
	var enabled bool
	err := tx.QueryRow(r.Context(),
		`SELECT enabled FROM system.module_releases WHERE module_key = $1`, key).Scan(&enabled)
	if err != nil || !enabled {
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, "module is disabled")
		return false
	}
	return true
}

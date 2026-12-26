// config.go — Super-Admin Growth engine + Profile Form Builder endpoints.
//
//	GET    /admin/growth-levels         list growth levels
//	PUT    /admin/growth-levels         replace (2–6 active, ascending)
//	GET    /admin/growth-metrics        list metrics + the source registry
//	PUT    /admin/growth-metrics        replace (bands per active level)
//	GET    /admin/profile-schema        sections + fields
//	POST   /admin/profile-schema/sections
//	PATCH  /admin/profile-schema/sections/{id}
//	DELETE /admin/profile-schema/sections/{id}
//	POST   /admin/profile-schema/fields
//	PATCH  /admin/profile-schema/fields/{id}
//	DELETE /admin/profile-schema/fields/{id}
//
// Every write is Super-Admin only, validated through internal/domain/configschema
// (the bounded-magic guardrails) and recorded in the append-only audit log.
// Growth moved out of the Trust tab (which keeps score rules only).
package admin

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/aarvethu/server/internal/domain/configschema"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// requireSuperAdmin rejects support-role callers (config writes are admin-only).
func (h *Handler) requireSuperAdmin(w http.ResponseWriter, r *http.Request) (string, bool) {
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin") {
		return "", false
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return "", false
	}
	return pmw.GetEmail(r.Context()), true
}

// GetGrowthLevels handles GET /admin/growth-levels.
func (h *Handler) GetGrowthLevels(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	levels, err := h.cfg.LoadGrowthLevels(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"levels": levels})
}

// PutGrowthLevels handles PUT /admin/growth-levels {levels:[...]}.
func (h *Handler) PutGrowthLevels(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var body struct {
		Levels []configschema.GrowthLevel `json:"levels"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := configschema.ValidateGrowthLevels(body.Levels); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.cfg.ReplaceGrowthLevels(r.Context(), tx, activeLevels(body.Levels)); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Growth levels updated", "system.growth_levels")
	levels, err := h.cfg.LoadGrowthLevels(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"levels": levels})
}

// GetGrowthMetrics handles GET /admin/growth-metrics.
func (h *Handler) GetGrowthMetrics(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	metrics, err := h.cfg.LoadGrowthMetrics(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"metrics": metrics,
		"sources": growthSources(),
	})
}

// PutGrowthMetrics handles PUT /admin/growth-metrics {metrics:[...]}.
func (h *Handler) PutGrowthMetrics(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var body struct {
		Metrics []configschema.GrowthMetric `json:"metrics"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	tx := pmw.GetTx(r.Context())
	levels, err := h.cfg.LoadGrowthLevels(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	levelNums := make([]int, 0, len(levels))
	for _, l := range levels {
		if l.Active {
			levelNums = append(levelNums, l.Level)
		}
	}
	if err := configschema.ValidateGrowthMetrics(body.Metrics, levelNums); err != nil {
		phttp.WriteError(w, err)
		return
	}
	if err := h.cfg.ReplaceGrowthMetrics(r.Context(), tx, activeMetrics(body.Metrics)); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Growth metrics updated", "system.growth_metrics")
	metrics, err := h.cfg.LoadGrowthMetrics(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"metrics": metrics, "sources": growthSources()})
}

// GetProfileSchema handles GET /admin/profile-schema.
func (h *Handler) GetProfileSchema(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	schema, err := h.cfg.LoadSchema(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, schema)
}

// CreateSchemaSection handles POST /admin/profile-schema/sections.
func (h *Handler) CreateSchemaSection(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var s configschema.Section
	if err := phttp.Decode(r, &s); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := configschema.ValidateSection(s); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	created, err := h.cfg.CreateSection(r.Context(), tx, s)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Profile section created: "+s.Key, "system.profile_sections")
	phttp.JSON(w, http.StatusCreated, created)
}

// UpdateSchemaSection handles PATCH /admin/profile-schema/sections/{id}.
func (h *Handler) UpdateSchemaSection(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid section id")
		return
	}
	var s configschema.Section
	if err := phttp.Decode(r, &s); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	s.ID = id
	if err := configschema.ValidateSection(s); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.cfg.UpdateSection(r.Context(), tx, s); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Profile section updated: "+s.Key, "system.profile_sections")
	schema, err := h.cfg.LoadSchema(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, schema)
}

// DeleteSchemaSection handles DELETE /admin/profile-schema/sections/{id}.
func (h *Handler) DeleteSchemaSection(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid section id")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.cfg.SoftDeleteSection(r.Context(), tx, id); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Profile section disabled", "system.profile_sections")
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Section disabled."})
}

// CreateSchemaField handles POST /admin/profile-schema/fields.
func (h *Handler) CreateSchemaField(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var f configschema.Field
	if err := phttp.Decode(r, &f); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := configschema.ValidateField(f); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	created, err := h.cfg.CreateField(r.Context(), tx, f)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Profile field created: "+f.SectionKey+"."+f.Key, "system.profile_fields")
	phttp.JSON(w, http.StatusCreated, created)
}

// UpdateSchemaField handles PATCH /admin/profile-schema/fields/{id}.
func (h *Handler) UpdateSchemaField(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid field id")
		return
	}
	var f configschema.Field
	if err := phttp.Decode(r, &f); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	f.ID = id
	if err := configschema.ValidateField(f); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.cfg.UpdateField(r.Context(), tx, f); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Profile field updated: "+f.SectionKey+"."+f.Key, "system.profile_fields")
	schema, err := h.cfg.LoadSchema(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, schema)
}

// DeleteSchemaField handles DELETE /admin/profile-schema/fields/{id}.
func (h *Handler) DeleteSchemaField(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid field id")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.cfg.SoftDeleteField(r.Context(), tx, id); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "Profile field disabled", "system.profile_fields")
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Field disabled."})
}

// ── College categories (migration 074) ──────────────────────────────────────

// GetCollegeCategories handles GET /admin/college-categories.
func (h *Handler) GetCollegeCategories(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	cats, err := h.cfg.LoadCollegeCategories(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"categories": cats,
		"icons":      configschema.CollegeCategoryIcons,
	})
}

// CreateCollegeCategory handles POST /admin/college-categories.
func (h *Handler) CreateCollegeCategory(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var c configschema.CollegeCategory
	if err := phttp.Decode(r, &c); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := configschema.ValidateCollegeCategory(c); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	created, err := h.cfg.CreateCollegeCategory(r.Context(), tx, c)
	if err != nil {
		if writeCategoryConflict(w, err) {
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "College category created: "+c.Name, "system.college_categories")
	phttp.JSON(w, http.StatusCreated, created)
}

// UpdateCollegeCategory handles PATCH /admin/college-categories/{id}.
func (h *Handler) UpdateCollegeCategory(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid category id")
		return
	}
	var c configschema.CollegeCategory
	if err := phttp.Decode(r, &c); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	c.ID = id
	if err := configschema.ValidateCollegeCategory(c); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.cfg.UpdateCollegeCategory(r.Context(), tx, c); err != nil {
		if writeCategoryConflict(w, err) {
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "College category updated: "+c.Name, "system.college_categories")
	cats, err := h.cfg.LoadCollegeCategories(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"categories": cats,
		"icons":      configschema.CollegeCategoryIcons,
	})
}

// DeleteCollegeCategory handles DELETE /admin/college-categories/{id}. A
// category still linked to colleges cannot be deleted; the admin is told to
// deactivate instead (409).
func (h *Handler) DeleteCollegeCategory(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid category id")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.cfg.DeleteCollegeCategory(r.Context(), tx, id); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			phttp.Error(w, http.StatusConflict, "This category is in use by colleges. Deactivate it instead of deleting.")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "College category deleted", "system.college_categories")
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Category deleted."})
}

// writeCategoryConflict maps the unique-slug/name and FK violations to friendly
// 409s, returning true when it wrote a response.
func writeCategoryConflict(w http.ResponseWriter, err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			phttp.Error(w, http.StatusConflict, "A category with that name or slug already exists.")
			return true
		case "23503":
			phttp.Error(w, http.StatusConflict, "This category is in use by colleges. Deactivate it instead of deleting.")
			return true
		}
	}
	return false
}

// growthSources returns the code-provided data-source registry for the dropdown.
func growthSources() []map[string]string {
	out := make([]map[string]string, 0, len(configschema.GrowthSourceKeys))
	for _, k := range configschema.GrowthSourceKeys {
		out = append(out, map[string]string{"key": k, "name": configschema.GrowthSourceNames[k]})
	}
	return out
}

func activeLevels(in []configschema.GrowthLevel) []configschema.GrowthLevel {
	out := make([]configschema.GrowthLevel, 0, len(in))
	for _, l := range in {
		if l.Active {
			out = append(out, l)
		}
	}
	return out
}

func activeMetrics(in []configschema.GrowthMetric) []configschema.GrowthMetric {
	out := make([]configschema.GrowthMetric, 0, len(in))
	for _, m := range in {
		if m.Active {
			out = append(out, m)
		}
	}
	return out
}

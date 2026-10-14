// handler.go — HTTP handlers for the landing-partner domain.
//
// Routes (mounted under /api):
//
//	GET    /partners                     public read of the two rails
//	GET    /admin/partners               admin read (same payload)
//	POST   /admin/partners               create
//	PATCH  /admin/partners/{id}          edit title/website
//	PATCH  /admin/partners/order         reorder
//	POST   /admin/partners/{id}/image    upload WEBP logo (multipart)
//	DELETE /admin/partners/{id}          delete
//
//	GET    /landing/hero                 public read of the hero image
//	POST   /admin/landing/hero/image     upload WEBP hero (multipart, 10MB)
//	DELETE /admin/landing/hero/image     remove the hero (revert to default)
//
// The public reads are unauthenticated; every mutation is admin-only (enforced
// here and again by RLS — trust rule §3.4).
package partners

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the partners HTTP handler dependencies.
type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// Routes registers the partners routes (mounted under /api).
func (h *Handler) Routes(r chi.Router) {
	r.Get("/partners", h.List)
	r.Get("/landing/hero", h.GetHero)
	r.Route("/admin/partners", func(r chi.Router) {
		r.Get("/", h.AdminList)
		r.Post("/", h.Create)
		r.Patch("/order", h.Reorder)
		r.Patch("/{id}", h.Update)
		r.Delete("/{id}", h.Delete)
		r.Post("/{id}/image", h.UploadImage)
	})
	r.Route("/admin/landing/hero", func(r chi.Router) {
		r.Post("/image", h.UploadHero)
		r.Delete("/image", h.DeleteHero)
	})
}

// List handles GET /api/partners (public).
func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	partners, err := h.svc.List(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"partners": partners})
}

// AdminList handles GET /api/admin/partners.
func (h *Handler) AdminList(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	partners, err := h.svc.List(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"partners": partners})
}

// Create handles POST /api/admin/partners.
func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var req CreateRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, phttp.DecodeErrorMessage(err))
		return
	}
	partner, err := h.svc.Create(r.Context(), pmw.GetTx(r.Context()), email, req)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{"partner": partner, "message": "Partner added."})
}

// Update handles PATCH /api/admin/partners/{id}.
func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid partner id")
		return
	}
	var req UpdateRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, phttp.DecodeErrorMessage(err))
		return
	}
	partner, err := h.svc.Update(r.Context(), pmw.GetTx(r.Context()), email, id, req)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"partner": partner, "message": "Partner updated."})
}

// Delete handles DELETE /api/admin/partners/{id}.
func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid partner id")
		return
	}
	if err := h.svc.Delete(r.Context(), pmw.GetTx(r.Context()), email, id); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Partner deleted."})
}

// Reorder handles PATCH /api/admin/partners/order {ids: [...]}.
func (h *Handler) Reorder(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var req ReorderRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, phttp.DecodeErrorMessage(err))
		return
	}
	for _, id := range req.IDs {
		if !phttp.ValidUUID(id) {
			phttp.Error(w, http.StatusBadRequest, "invalid partner id")
			return
		}
	}
	if err := h.svc.Reorder(r.Context(), pmw.GetTx(r.Context()), email, req.IDs); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Partner order updated."})
}

// UploadImage handles POST /api/admin/partners/{id}/image (multipart).
func (h *Handler) UploadImage(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid partner id")
		return
	}
	if err := r.ParseMultipartForm(MaxPartnerLogoSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 5MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()
	partner, err := h.svc.UploadImage(r.Context(), pmw.GetTx(r.Context()), email, id,
		header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"partner": partner, "message": "Logo uploaded."})
}

// GetHero handles GET /api/landing/hero (public). A missing slot returns an
// empty hero object (uploaded=false) so the client renders its static fallback.
func (h *Handler) GetHero(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	hero, err := h.svc.GetHero(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"hero": hero})
}

// UploadHero handles POST /api/admin/landing/hero/image (multipart).
func (h *Handler) UploadHero(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	if err := r.ParseMultipartForm(MaxHeroImageSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 10MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()
	hero, err := h.svc.UploadHero(r.Context(), pmw.GetTx(r.Context()), email,
		header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"hero": hero, "message": "Hero image uploaded."})
}

// DeleteHero handles DELETE /api/admin/landing/hero/image.
func (h *Handler) DeleteHero(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	if err := h.svc.DeleteHero(r.Context(), pmw.GetTx(r.Context()), email); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Hero image removed."})
}

// requireAdmin verifies the caller holds the admin role (support is not
// sufficient — landing content is Super-Admin-managed).
func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) (string, bool) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return "", false
	}
	email := pmw.GetEmail(r.Context())
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin") {
		return "", false
	}
	return email, true
}

// Package support — HTTP handlers for the Support / Admin console (P7).
//
// Routes (mounted under /api; admin/support role only):
//
//	GET  /support/tickets            list support tickets
//	POST /support/tickets/{id}/resolve  mark a ticket closed
//	GET  /support/documents          flat application-documents list
package support

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the support HTTP handler dependencies.
type Handler struct {
	repo *Repository
}

// NewHandler creates the support handler.
func NewHandler(repo *Repository) *Handler {
	return &Handler{repo: repo}
}

// Routes registers the support routes (mounted under /api).
func (h *Handler) Routes(r chi.Router) {
	r.Route("/support", func(r chi.Router) {
		r.Get("/tickets", h.ListTickets)
		r.Post("/tickets/{id}/resolve", h.ResolveTicket)
		r.Get("/documents", h.ListDocuments)
	})
}

// requireSupport verifies the caller is admin or support (same role gate as
// the admin handler).
func (h *Handler) requireSupport(w http.ResponseWriter, r *http.Request) bool {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return false
	}
	role := pmw.GetRole(r.Context())
	if role != "admin" && role != "support" {
		phttp.Error(w, http.StatusForbidden, "admin role required")
		return false
	}
	return true
}

// ListTickets handles GET /support/tickets.
func (h *Handler) ListTickets(w http.ResponseWriter, r *http.Request) {
	if !h.requireSupport(w, r) {
		return
	}
	tx := pmw.GetTx(r.Context())
	tickets, err := h.repo.ListTickets(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"tickets": tickets})
}

// ResolveTicket handles POST /support/tickets/{id}/resolve.
func (h *Handler) ResolveTicket(w http.ResponseWriter, r *http.Request) {
	if !h.requireSupport(w, r) {
		return
	}
	tx := pmw.GetTx(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid ticket id")
		return
	}
	if err := h.repo.CloseTicket(r.Context(), tx, id); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Ticket resolved."})
}

// ListDocuments handles GET /support/documents.
func (h *Handler) ListDocuments(w http.ResponseWriter, r *http.Request) {
	if !h.requireSupport(w, r) {
		return
	}
	tx := pmw.GetTx(r.Context())
	docs, err := h.repo.ListDocuments(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"documents": docs})
}

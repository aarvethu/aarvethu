// Package support — HTTP handlers for the Support / Admin console (P7).
//
// Routes (mounted under /api; admin/support role only):
//
//	GET  /support/tickets            list support tickets
//	POST /support/tickets/{id}/resolve  mark a ticket closed
package support

import (
	"net/http"
	"strings"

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
		// Guide (consultant) management (user-directed 2026-10-11).
		r.Get("/guides", h.ListGuides)
		r.Post("/guides", h.CreateGuide)
		r.Patch("/guides/{id}", h.UpdateGuide)
		r.Delete("/guides/{id}", h.DeleteGuide)
	})
	r.Get("/student/support/tickets", h.ListStudentTickets)
	r.Post("/student/support/tickets", h.CreateStudentTicket)
}

func (h *Handler) requireStudent(w http.ResponseWriter, r *http.Request) bool {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return false
	}
	return phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "student")
}

// ListStudentTickets handles GET /student/support/tickets.
func (h *Handler) ListStudentTickets(w http.ResponseWriter, r *http.Request) {
	if !h.requireStudent(w, r) {
		return
	}
	tickets, err := h.repo.ListMyTickets(r.Context(), pmw.GetTx(r.Context()), pmw.GetEmail(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"tickets": tickets})
}

// CreateStudentTicket handles POST /student/support/tickets.
func (h *Handler) CreateStudentTicket(w http.ResponseWriter, r *http.Request) {
	if !h.requireStudent(w, r) {
		return
	}
	var in struct {
		Subject  string `json:"subject"`
		Category string `json:"category"`
		Message  string `json:"message"`
	}
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	in.Subject = strings.TrimSpace(in.Subject)
	in.Category = strings.TrimSpace(in.Category)
	in.Message = strings.TrimSpace(in.Message)
	if in.Subject == "" || len(in.Subject) > 200 {
		phttp.Error(w, http.StatusBadRequest, "subject must be 1 to 200 characters")
		return
	}
	if in.Category == "" {
		in.Category = "General"
	}
	if len(in.Category) > 80 || len(in.Message) > 4000 {
		phttp.Error(w, http.StatusBadRequest, "category or message too long")
		return
	}
	t, err := h.repo.CreateTicket(r.Context(), pmw.GetTx(r.Context()), pmw.GetEmail(r.Context()), in.Subject, in.Category, in.Message)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{"ticket": t})
}

// requireSupport verifies the caller is admin or support (same role gate as
// the admin handler).
func (h *Handler) requireSupport(w http.ResponseWriter, r *http.Request) bool {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return false
	}
	return phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin", "support")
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

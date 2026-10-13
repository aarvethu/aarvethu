// handler.go — HTTP handlers for the partner-request intake.
//
// Routes (mounted under /api):
//
//	POST   /partner-requests              public capture (unauthenticated)
//	GET    /admin/partner-requests        admin intake queue (kind/status filters)
//	PATCH  /admin/partner-requests/{id}   admin triage decision
//
// The public capture is CSRF-exempt and unauthenticated (see middleware
// IsIdentitySelfAuthPath) — bounded by the strict/IP rate limiter, a 4KB body
// cap and a honeypot. Every admin route is admin-only (enforced here and again
// by RLS — trust rule §3.4).
package partnerreq

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the partner-request HTTP handler dependencies.
type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// Routes registers the partner-request routes (mounted under /api).
func (h *Handler) Routes(r chi.Router) {
	r.Post("/partner-requests", h.Capture)
	r.Route("/admin/partner-requests", func(r chi.Router) {
		r.Get("/", h.AdminList)
		r.Patch("/{id}", h.Decide)
	})
}

// Capture handles POST /api/partner-requests — the public lightweight intake.
// The body is capped at 4KB; the service validates every field. The response
// carries only {id, created} — never PII.
func (h *Handler) Capture(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var in CreateInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	res, err := h.svc.Capture(r.Context(), tx, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, res)
}

// AdminList handles GET /api/admin/partner-requests?kind=&status=.
func (h *Handler) AdminList(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	requests, err := h.svc.List(r.Context(), pmw.GetTx(r.Context()),
		r.URL.Query().Get("kind"), r.URL.Query().Get("status"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"requests": requests, "count": len(requests)})
}

// Decide handles PATCH /api/admin/partner-requests/{id}.
func (h *Handler) Decide(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var in DecisionInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	updated, err := h.svc.Decide(r.Context(), pmw.GetTx(r.Context()), email, chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"request": updated, "message": "Partner request updated."})
}

// requireAdmin verifies the caller holds the admin role (support is not
// sufficient — partner intake is Super-Admin-managed).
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
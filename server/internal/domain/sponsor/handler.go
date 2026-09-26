// handler.go — HTTP handlers for sponsored college placement.
//
// Routes (mounted under /api):
//
//	GET  /college/sponsor         sponsor console payload (college role)
//	POST /college/sponsor/topup   sandbox credits top-up + enable placement
//
// College-role only; RLS scopes every read to the caller's college.
package sponsor

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Routes(r chi.Router) {
	r.Route("/college/sponsor", func(r chi.Router) {
		r.Get("/", h.Summary)
		r.Post("/topup", h.TopUp)
	})
}

// identity returns the request tx plus the caller's user id and college id,
// enforcing the college role.
func identity(w http.ResponseWriter, r *http.Request) (userID, collegeID string, ok bool) {
	if pmw.GetTx(r.Context()) == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return "", "", false
	}
	if pmw.GetRole(r.Context()) != "college" {
		phttp.Error(w, http.StatusForbidden, "college role required")
		return "", "", false
	}
	userID = pmw.GetUserID(r.Context())
	collegeID = pmw.GetCollegeID(r.Context())
	if userID == "" || collegeID == "" {
		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
		return "", "", false
	}
	return userID, collegeID, true
}

// Summary handles GET /api/college/sponsor.
func (h *Handler) Summary(w http.ResponseWriter, r *http.Request) {
	userID, collegeID, ok := identity(w, r)
	if !ok {
		return
	}
	v, err := h.svc.Summary(r.Context(), pmw.GetTx(r.Context()), collegeID, userID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, v)
}

// TopUp handles POST /api/college/sponsor/topup {credits}.
func (h *Handler) TopUp(w http.ResponseWriter, r *http.Request) {
	userID, collegeID, ok := identity(w, r)
	if !ok {
		return
	}
	var in TopUpRequest
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	v, err := h.svc.TopUp(r.Context(), pmw.GetTx(r.Context()), userID, collegeID, in.Credits)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"balance":        v.Balance,
		"txn_id":         v.TxnID,
		"sponsored":      v.Sponsored,
		"invoice_number": v.InvoiceNumber,
		"message":        "Sponsorship credits added. Placement is live.",
	})
}

// handler.go — HTTP handler for the college Billing & Credits console.
//
// Routes (mounted under /api):
//
//	GET /college/billing   billing + credits payload (college role)
//
// College-role only; RLS scopes every read to the caller's college/wallet.
package billing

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
	r.Get("/college/billing", h.Summary)
}

// Summary handles GET /api/college/billing.
func (h *Handler) Summary(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	if pmw.GetRole(r.Context()) != "college" {
		phttp.Error(w, http.StatusForbidden, "college role required")
		return
	}
	userID := pmw.GetUserID(r.Context())
	collegeID := pmw.GetCollegeID(r.Context())
	if userID == "" || collegeID == "" {
		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	v, err := h.svc.Summary(r.Context(), tx, collegeID, userID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, v)
}

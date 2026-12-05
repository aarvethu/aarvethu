// guides.go — Super-Admin guide verification console (migration 098).
//
//	GET  /admin/guide-verifications              verification queue
//	GET  /admin/guide-verifications/{id}         documents + verdict history
//	POST /admin/guide-verifications/{id}/decision
//	     {decision: approve|reject|in_review|suspend|restore, reason}
//
// Reads are admin/support; the decision is the AARVETHU leg of the three-way
// review loop and is super-admin only.
package admin

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/domain/guide"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// ListGuideVerifications handles GET /admin/guide-verifications.
func (h *Handler) ListGuideVerifications(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	if h.guides == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "guide verification is not configured")
		return
	}
	rows, err := h.guides.ListGuideVerifications(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"guides": rows, "count": len(rows)})
}

// GetGuideVerification handles GET /admin/guide-verifications/{id}.
func (h *Handler) GetGuideVerification(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	if h.guides == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "guide verification is not configured")
		return
	}
	d, err := h.guides.GuideVerificationDetail(r.Context(), pmw.GetTx(r.Context()), chi.URLParam(r, "id"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, d)
}

// DecideGuideVerification handles POST /admin/guide-verifications/{id}/decision.
func (h *Handler) DecideGuideVerification(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireSuperAdmin(w, r); !ok {
		return
	}
	if h.guides == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "guide verification is not configured")
		return
	}
	var in guide.GuideDecisionInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	d, err := h.guides.DecideGuideVerification(r.Context(), pmw.GetTx(r.Context()),
		pmw.GetUserID(r.Context()), chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, d)
}

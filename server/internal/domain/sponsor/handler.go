// handler.go — HTTP handlers for sponsored college placement and campaigns.
//
// Routes (mounted under /api):
//
//	GET  /college/sponsor                    sponsor console payload (college role)
//	POST /college/sponsor/topup              sandbox credits top-up + enable placement
//	GET  /college/sponsor/campaigns          the college's budget campaigns
//	POST /college/sponsor/campaigns          create a campaign + reserve budget
//	POST /college/sponsor/campaigns/{id}/pause|resume|cancel
//	GET  /admin/sponsor-campaigns            staff moderation queue
//	POST /admin/sponsor-campaigns/{id}/moderate
//
// College routes are college-role only; staff routes are admin/support. RLS
// scopes every read to the caller's college.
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
		r.Get("/campaigns", h.Campaigns)
		r.Post("/campaigns", h.CreateCampaign)
		r.Post("/campaigns/{id}/pause", h.CampaignAction("pause"))
		r.Post("/campaigns/{id}/resume", h.CampaignAction("resume"))
		r.Post("/campaigns/{id}/cancel", h.CampaignAction("cancel"))
	})
	// Admin and Support share one moderation queue and decision endpoint.
	r.Route("/admin/sponsor-campaigns", func(r chi.Router) {
		r.Get("/", h.StaffCampaigns)
		r.Post("/{id}/moderate", h.ModerateCampaign)
	})
}

// identity returns the request tx plus the caller's user id and college id,
// enforcing the college role.
func identity(w http.ResponseWriter, r *http.Request) (userID, collegeID string, ok bool) {
	if pmw.GetTx(r.Context()) == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return "", "", false
	}
	userID = pmw.GetUserID(r.Context())
	if !phttp.RequireRole(w, userID, pmw.GetRole(r.Context()), "college") {
		return "", "", false
	}
	collegeID = pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusForbidden, "college scope required")
		return "", "", false
	}
	return userID, collegeID, true
}

// staffIdentity enforces the admin/support role for the moderation queue.
func staffIdentity(w http.ResponseWriter, r *http.Request) bool {
	if pmw.GetTx(r.Context()) == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return false
	}
	return phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin", "support")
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

// Campaigns handles GET /api/college/sponsor/campaigns.
func (h *Handler) Campaigns(w http.ResponseWriter, r *http.Request) {
	_, collegeID, ok := identity(w, r)
	if !ok {
		return
	}
	list, err := h.svc.Campaigns(r.Context(), pmw.GetTx(r.Context()), collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"campaigns": list})
}

// CreateCampaign handles POST /api/college/sponsor/campaigns.
func (h *Handler) CreateCampaign(w http.ResponseWriter, r *http.Request) {
	userID, collegeID, ok := identity(w, r)
	if !ok {
		return
	}
	var in CreateCampaignRequest
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	c, err := h.svc.CreateCampaign(r.Context(), pmw.GetTx(r.Context()), userID, collegeID, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"campaign": c,
		"message":  "Campaign budget reserved and sent for moderation.",
	})
}

// CampaignAction builds the pause/resume/cancel handler.
func (h *Handler) CampaignAction(action string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		_, collegeID, ok := identity(w, r)
		if !ok {
			return
		}
		id := chi.URLParam(r, "id")
		if !phttp.ValidUUID(id) {
			phttp.Error(w, http.StatusBadRequest, "invalid campaign id")
			return
		}
		v, err := h.svc.CampaignAction(r.Context(), pmw.GetTx(r.Context()), collegeID, id, action)
		if err != nil {
			phttp.WriteError(w, err)
			return
		}
		phttp.JSON(w, http.StatusOK, map[string]any{
			"status":   v.Status,
			"released": v.Released,
		})
	}
}

// StaffCampaigns handles GET /api/admin/sponsor-campaigns?status=.
func (h *Handler) StaffCampaigns(w http.ResponseWriter, r *http.Request) {
	if !staffIdentity(w, r) {
		return
	}
	list, err := h.svc.StaffCampaigns(r.Context(), pmw.GetTx(r.Context()), r.URL.Query().Get("status"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"campaigns": list})
}

// ModerateCampaign handles POST /api/admin/sponsor-campaigns/{id}/moderate.
func (h *Handler) ModerateCampaign(w http.ResponseWriter, r *http.Request) {
	if !staffIdentity(w, r) {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid campaign id")
		return
	}
	var in ModerateCampaignRequest
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	v, err := h.svc.ModerateCampaign(r.Context(), pmw.GetTx(r.Context()), id, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"status":   v.Status,
		"released": v.Released,
	})
}

package student

import (
	"net/http"

	pmw "github.com/aarvethu/server/internal/platform/middleware"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// ListConsents handles GET /student/consents.
func (h *Handler) ListConsents(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	consents, scope, err := h.svc.ListConsents(r.Context(), tx, userID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"consents": consents,
		"scope":    scope,
	})
}

// GrantConsent handles POST /student/consents/grant.
func (h *Handler) GrantConsent(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	var body consentRequest
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	tx := pmw.GetTx(r.Context())
	res, err := h.svc.GrantConsent(r.Context(), tx, userID, pmw.GetEmail(r.Context()), body.GuideID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, res)
}

// RevokeConsent handles POST /student/consents/revoke.
func (h *Handler) RevokeConsent(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	var body consentRequest
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	tx := pmw.GetTx(r.Context())
	res, err := h.svc.RevokeConsent(r.Context(), tx, userID, pmw.GetEmail(r.Context()), body.GuideID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, res)
}

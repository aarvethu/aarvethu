// guide fee-concession handlers (migration 099, V4.0 §08/§09).
//
//	GET  /guide/offers                     guide's own offers
//	POST /guide/offers                     create a pending offer
//	POST /guide/offers/{id}/proof          multipart proof attachment
//	POST /guide/offers/{id}/withdraw       withdraw a pending offer
//	GET  /college/guide-offers             college queue (pending + decided)
//	POST /college/guide-offers/{id}/verdict approve | reject
package guide

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// GetGuideOffers handles GET /guide/offers.
func (h *Handler) GetGuideOffers(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	offers, err := h.svc.ListGuideOffers(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"offers": offers})
}

// CreateGuideOffer handles POST /guide/offers.
func (h *Handler) CreateGuideOffer(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in GuideOfferInput
	if !decode(w, r, &in) {
		return
	}
	offer, err := h.svc.CreateGuideOffer(r.Context(), tx, id, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, offer)
}

// UploadGuideOfferProof handles POST /guide/offers/{id}/proof (multipart).
func (h *Handler) UploadGuideOfferProof(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	if err := r.ParseMultipartForm(maxOfferProofSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 10MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()

	offer, err := h.svc.UploadGuideOfferProof(r.Context(), tx, id,
		chi.URLParam(r, "id"), header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, offer)
}

// WithdrawGuideOffer handles POST /guide/offers/{id}/withdraw.
func (h *Handler) WithdrawGuideOffer(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	offer, err := h.svc.WithdrawGuideOffer(r.Context(), tx, id, chi.URLParam(r, "id"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, offer)
}

// GetCollegeGuideOffers handles GET /college/guide-offers?status=pending|decided.
func (h *Handler) GetCollegeGuideOffers(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusForbidden, "college scope required")
		return
	}
	offers, err := h.svc.ListCollegeOffers(r.Context(), tx, collegeID,
		strings.TrimSpace(r.URL.Query().Get("status")))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"offers": offers})
}

// CollegeGuideOfferVerdict handles POST /college/guide-offers/{id}/verdict.
func (h *Handler) CollegeGuideOfferVerdict(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	userID, role := pmw.GetUserID(r.Context()), pmw.GetRole(r.Context())
	if !phttp.RequireRole(w, userID, role, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusForbidden, "college scope required")
		return
	}
	var in GuideOfferVerdictInput
	if !decode(w, r, &in) {
		return
	}
	offer, err := h.svc.DecideGuideOffer(r.Context(), tx, collegeID, userID,
		chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, offer)
}

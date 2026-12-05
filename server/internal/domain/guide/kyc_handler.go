// guide onboarding handlers (migration 098, V4.0 §02/§07).
//
//	GET  /guide/onboarding              verification screen
//	GET  /guide/kyc                     document history
//	POST /guide/kyc?document_type=...   multipart, field "file"
//	POST /guide/kyc/location            GPS office capture / home-based
//	POST /guide/kyc/location/photo      GPS-tagged office photo
//	POST /guide/agreement               accept the current agreement
//	POST /guide/verification/submit     move to in_review
//	POST /guide-reviews                 partner-college verdict
package guide

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// Onboarding handles GET /guide/onboarding.
func (h *Handler) Onboarding(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	o, err := h.svc.GuideOnboarding(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, o)
}

// GetGuideKYC handles GET /guide/kyc.
func (h *Handler) GetGuideKYC(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	docs, err := h.svc.repo.ListGuideKYCDocuments(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	hasCurrent := false
	for i := range docs {
		if docs[i].IsCurrent {
			hasCurrent = true
			break
		}
	}
	phttp.JSON(w, http.StatusOK, GuideKYCStatus{Documents: docs, HasCurrent: hasCurrent})
}

// UploadGuideKYC handles POST /guide/kyc?document_type=<type> (multipart).
func (h *Handler) UploadGuideKYC(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	if err := r.ParseMultipartForm(MaxGuideKYCSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 10MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()

	doc, err := h.svc.UploadGuideKYC(r.Context(), tx, id,
		r.URL.Query().Get("document_type"), header.Filename,
		header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{
		"document": doc,
		"message":  "KYC document saved.",
	})
}

// SaveGuideLocation handles POST /guide/kyc/location (JSON) — the GPS
// consultancy-office capture or the home-based declaration (migration 100).
func (h *Handler) SaveGuideLocation(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in GuideLocationInput
	if !decode(w, r, &in) {
		return
	}
	if err := h.svc.SaveGuideLocation(r.Context(), tx, id, in); err != nil {
		phttp.WriteError(w, err)
		return
	}
	o, err := h.svc.GuideOnboarding(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, o)
}

// UploadGuideLocationPhoto handles POST /guide/kyc/location/photo (multipart) —
// the GPS-tagged office photo with the owner present.
func (h *Handler) UploadGuideLocationPhoto(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	if err := r.ParseMultipartForm(MaxGuideKYCSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 10MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()

	doc, err := h.svc.UploadGuideLocationPhoto(r.Context(), tx, id,
		header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{"document": doc})
}

// AcceptGuideAgreement handles POST /guide/agreement.
func (h *Handler) AcceptGuideAgreement(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in GuideAgreementInput
	if !decode(w, r, &in) {
		return
	}
	o, err := h.svc.AcceptGuideAgreement(r.Context(), tx, id, in.Version, clientIP(r))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, o)
}

// SubmitGuideForReview handles POST /guide/verification/submit.
func (h *Handler) SubmitGuideForReview(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	o, err := h.svc.SubmitGuideForReview(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, o)
}

// CollegeGuideVerdict handles POST /guide-reviews — a partner college's verdict.
func (h *Handler) CollegeGuideVerdict(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "college")
	if !ok {
		return
	}
	var in GuideVerdictInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.SubmitGuideVerdict(r.Context(), tx, "college", id, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{"verdict": v})
}

// StudentGuideVerdict handles POST /student/guides/{id}/verdict.
func (h *Handler) StudentGuideVerdict(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	in := GuideVerdictInput{GuideID: chi.URLParam(r, "id")}
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.SubmitGuideVerdict(r.Context(), tx, "student", id, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{"verdict": v})
}

// clientIP returns the request's transport address. X-Forwarded-For is
// deliberately not trusted here (AGENTS.md §3.9 resolves it only in the
// rate-limit middleware).
func clientIP(r *http.Request) string {
	addr := r.RemoteAddr
	if i := strings.LastIndex(addr, ":"); i > 0 {
		addr = addr[:i]
	}
	return strings.Trim(addr, "[]")
}

 // Package student — HTTP handler.
 // Routes:
 //
 //	GET    /student/profile
 //	PATCH  /student/profile/personal
 //	PATCH  /student/profile/academic
 //	PATCH  /student/profile/preferences
 //	POST   /student/saved-colleges
 //	DELETE /student/saved-colleges/{id}
//	POST   /student/compare-list
//	DELETE /student/compare-list/{id}
//	GET    /student/important-dates
//	GET    /student/kyc
//	POST   /student/kyc?document_type=...   (multipart, field "file")
//
 // All routes require an authenticated student (RLS middleware scopes every
 // row to the current user). server-architecture.md §5.11.
 package student
 
 import (
 	"net/http"
 
 	"github.com/go-chi/chi/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	pmw "github.com/aarvethu/server/internal/platform/middleware"
 )
 
 // Handler holds the student HTTP handler dependencies.
 type Handler struct {
 	svc *Service
 }
 
 func NewHandler(svc *Service) *Handler {
 	return &Handler{svc: svc}
 }
 
 // Routes registers the student routes on the chi router (mounted under /api).
 func (h *Handler) Routes(r chi.Router) {
 	r.Route("/student", func(r chi.Router) {
 		r.Get("/profile", h.GetProfile)
 		r.Patch("/profile/personal", h.UpdatePersonal)
 		r.Patch("/profile/academic", h.UpdateAcademic)
 		r.Patch("/profile/preferences", h.UpdatePreferences)
 		r.Post("/saved-colleges", h.SaveCollege)
 		r.Delete("/saved-colleges/{id}", h.UnsaveCollege)
		r.Post("/compare-list", h.AddCompare)
		r.Delete("/compare-list/{id}", h.RemoveCompare)
		r.Get("/important-dates", h.ImportantDates)
		r.Get("/kyc", h.GetKYC)
		r.Post("/kyc", h.UploadKYC)
		r.Get("/consents", h.ListConsents)
		r.Post("/consents/grant", h.GrantConsent)
		r.Post("/consents/revoke", h.RevokeConsent)
	})
 }
 
 func (h *Handler) requireStudent(w http.ResponseWriter, r *http.Request) (string, bool) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return "", false
 	}
	userID := pmw.GetUserID(r.Context())
	if !phttp.RequireRole(w, userID, pmw.GetRole(r.Context()), "student") {
		return "", false
	}
	// Student mobile-verification gate (428): email-OTP login proves email, the
	// mobile must be verified before the student APIs unlock.
	if !phttp.RequireMobileVerified(w, userID, pmw.GetRole(r.Context()), pmw.GetMobileVerified(r.Context())) {
		return "", false
	}
	return userID, true
 }
 
 // GetProfile handles GET /student/profile.
 func (h *Handler) GetProfile(w http.ResponseWriter, r *http.Request) {
 	userID, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	prof, saved, compare, err := h.svc.GetProfile(r.Context(), tx, userID)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"profile":         prof,
 		"saved_colleges":  saved,
 		"compare_list":    compare,
 	})
 }
 
 // UpdatePersonal handles PATCH /student/profile/personal.
 func (h *Handler) UpdatePersonal(w http.ResponseWriter, r *http.Request) {
 	userID, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body PersonalInfo
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	if err := h.svc.UpdatePersonal(r.Context(), tx, userID, body); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"status": "ok"})
 }
 
 // UpdateAcademic handles PATCH /student/profile/academic.
 func (h *Handler) UpdateAcademic(w http.ResponseWriter, r *http.Request) {
 	userID, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body AcademicInfo
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	if err := h.svc.UpdateAcademic(r.Context(), tx, userID, body); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"status": "ok"})
 }
 
 // UpdatePreferences handles PATCH /student/profile/preferences.
 func (h *Handler) UpdatePreferences(w http.ResponseWriter, r *http.Request) {
 	userID, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body PreferenceInfo
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	if err := h.svc.UpdatePreferences(r.Context(), tx, userID, body); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"status": "ok"})
 }
 
 // SaveCollege handles POST /student/saved-colleges {college_id}.
 func (h *Handler) SaveCollege(w http.ResponseWriter, r *http.Request) {
 	userID, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body struct {
 		CollegeID string `json:"college_id"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	if err := h.svc.SaveCollege(r.Context(), tx, userID, body.CollegeID); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"status": "ok"})
 }
 
 // UnsaveCollege handles DELETE /student/saved-colleges/{id}.
 func (h *Handler) UnsaveCollege(w http.ResponseWriter, r *http.Request) {
 	userID, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	collegeID := chi.URLParam(r, "id")
 	if err := h.svc.UnsaveCollege(r.Context(), tx, userID, collegeID); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.NoContent(w)
 }
 
 // AddCompare handles POST /student/compare-list {college_id}.
 func (h *Handler) AddCompare(w http.ResponseWriter, r *http.Request) {
 	userID, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body struct {
 		CollegeID string `json:"college_id"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	if err := h.svc.AddCompare(r.Context(), tx, userID, body.CollegeID); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"status": "ok"})
 }
 
// RemoveCompare handles DELETE /student/compare-list/{id}.
func (h *Handler) RemoveCompare(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())

	collegeID := chi.URLParam(r, "id")
	if err := h.svc.RemoveCompare(r.Context(), tx, userID, collegeID); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.NoContent(w)
}

// ImportantDates handles GET /student/important-dates.
// Returns the admin-curated reference calendar for the dashboard panel.
func (h *Handler) ImportantDates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireStudent(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())

	dates, err := h.svc.ImportantDates(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"important_dates": dates,
		"count":           len(dates),
	})
}

// GetKYC handles GET /student/kyc — the student's document history (current
// first) plus a has_current flag for the offer-acceptance soft gate.
func (h *Handler) GetKYC(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())

	status, err := h.svc.ListKYC(r.Context(), tx, userID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, status)
}

// UploadKYC handles POST /student/kyc?document_type=<type> (multipart, field
// "file") — creates a new current document and soft-sets any previous one to
// non-current (preserved for audit). Returns the new document.
func (h *Handler) UploadKYC(w http.ResponseWriter, r *http.Request) {
	userID, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())

	// ParseMultipartForm's argument is the in-memory threshold; the hard body
	// cap is the router's path-scoped BodyLimit (12MB for this route).
	if err := r.ParseMultipartForm(MaxKYCDocumentSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 10MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()

	doc, err := h.svc.UploadKYC(r.Context(), tx, userID, r.URL.Query().Get("document_type"),
		header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{
		"document": doc,
		"message":  "KYC document saved.",
	})
}

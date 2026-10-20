// college_portal_handler.go — HTTP handlers for the college portal (M3).
//
// Routes (all college-role only, RLS-scoped to the caller's college):
//
//	GET    /college/portal                    full portal payload (detail +
//	                                           completion + ARV + analytics)
//	PATCH  /college/profile                   basic-details editor
//	PATCH  /college/scholarships              scholarship description editor
//	PATCH  /college/{section}                 section editors: legal,
//	                                           representative, bank, infra,
//	                                           admission, placement, hostel, food
//	PUT    /college/food-menu/{day}           weekly menu editor
//	POST   /college/submit-verification       submit for AARVETHU verification
//	POST   /college/growth/unlock             pay (mock) to skip to next tier
//	POST   /college/courses                   add course
//	PATCH  /college/courses/{id}              edit course
//	DELETE /college/courses/{id}             archive-or-delete (linked apps → archive)
//	POST   /college/courses/{id}/restore      un-archive
//	PATCH  /college/courses/{id}/seats        seats editor
//	POST   /college/reviews/{id}/reply        reply to a review
package catalog

import (
	"fmt"
	"net/http"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// PortalHandler holds the college portal HTTP handler dependencies.
type PortalHandler struct {
	svc *PortalService
}

// NewPortalHandler creates the portal handler.
func NewPortalHandler(svc *PortalService) *PortalHandler {
	return &PortalHandler{svc: svc}
}

// Routes registers the college portal routes (mounted under /api).
func (h *PortalHandler) Routes(r chi.Router) {
	r.Route("/college", func(r chi.Router) {
		r.Get("/portal", h.GetPortal)
		r.Get("/portal/motivation", h.GetMotivation)
		r.Patch("/profile", h.UpdateProfile)
		r.Patch("/scholarships", h.UpdateScholarships)
		r.Put("/categories", h.UpdateCategories)
		r.Post("/submit-verification", h.SubmitVerification)
		r.Post("/growth/unlock", h.UnlockGrowthLevel)
		r.Post("/media/image", h.UploadImage)
		r.Post("/media/logo", h.UploadLogo)
		r.Post("/media/photos", h.UploadPhoto)
		r.Patch("/media/photos/order", h.ReorderPhotos)
		r.Delete("/media/photos/{photoId}", h.DeletePhoto)

		for _, section := range []string{"legal", "representative", "bank", "infra", "admission", "placement", "hostel", "food", "startup", "career"} {
			r.Patch("/"+section, h.UpdateSection(section))
		}
		r.Put("/food-menu/{day}", h.UpdateFoodMenu)

		r.Post("/courses", h.AddCourse)
		r.Patch("/courses/{id}", h.UpdateCourse)
		r.Delete("/courses/{id}", h.RemoveCourse)
		r.Post("/courses/{id}/restore", h.RestoreCourse)
		r.Patch("/courses/{id}/seats", h.UpdateSeats)
		r.Post("/reviews/{id}/reply", h.ReplyReview)
	})
}

// AdminRoutes exposes the same service-backed editor against an explicit
// college id. Authentication/RLS still come from the request transaction;
// only admin/support callers are accepted by requireCollege.
func (h *PortalHandler) AdminRoutes(r chi.Router) {
	r.Route("/admin/colleges/{collegeId}", func(r chi.Router) {
		r.Get("/profile", h.GetPortal)
		r.Patch("/profile", h.UpdateProfile)
		r.Patch("/scholarships", h.UpdateScholarships)
		r.Put("/categories", h.UpdateCategories)
		r.Post("/media/image", h.UploadImage)
		r.Post("/media/logo", h.UploadLogo)
		r.Post("/media/photos", h.UploadPhoto)
		r.Patch("/media/photos/order", h.ReorderPhotos)
		r.Delete("/media/photos/{photoId}", h.DeletePhoto)
		for _, section := range []string{"legal", "representative", "bank", "infra", "admission", "placement", "hostel", "food", "startup", "career"} {
			r.Patch("/"+section, h.UpdateSection(section))
		}
		r.Put("/food-menu/{day}", h.UpdateFoodMenu)
		r.Post("/courses", h.AddCourse)
		r.Patch("/courses/{id}", h.UpdateCourse)
		r.Delete("/courses/{id}", h.RemoveCourse)
		r.Post("/courses/{id}/restore", h.RestoreCourse)
		r.Patch("/courses/{id}/seats", h.UpdateSeats)
	})
}

// UpdateScholarships handles PATCH /college/scholarships. Scholarships are a
// first-class public profile section in the reference UI, but are deliberately
// isolated from the broad basic-profile whitelist.
func (h *PortalHandler) UpdateScholarships(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	var body struct {
		Scholarships string `json:"scholarships"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.svc.UpdateScholarships(r.Context(), pmw.GetTx(r.Context()), collegeID, body.Scholarships); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Scholarships saved."})
}

func (h *PortalHandler) UploadLogo(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	if err := r.ParseMultipartForm(MaxCollegeLogoSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 2MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()
	url, err := h.svc.UploadCollegeLogo(r.Context(), pmw.GetTx(r.Context()), collegeID, header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"logo_url": url, "message": "Logo uploaded."})
}

func (h *PortalHandler) UploadPhoto(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	if err := r.ParseMultipartForm(MaxCollegeImageSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 5MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()
	photo, err := h.svc.UploadCollegePhoto(r.Context(), pmw.GetTx(r.Context()), collegeID, header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{"photo": photo, "message": "Photo uploaded."})
}

func (h *PortalHandler) DeletePhoto(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	photoID := chi.URLParam(r, "photoId")
	if !phttp.ValidUUID(photoID) {
		phttp.Error(w, http.StatusBadRequest, "invalid photo id")
		return
	}
	if err := h.svc.DeleteCollegePhoto(r.Context(), pmw.GetTx(r.Context()), collegeID, photoID); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Photo deleted."})
}

func (h *PortalHandler) ReorderPhotos(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	var request struct {
		PhotoIDs []string `json:"photo_ids"`
	}
	if err := phttp.Decode(r, &request); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	for _, id := range request.PhotoIDs {
		if !phttp.ValidUUID(id) {
			phttp.Error(w, http.StatusBadRequest, "invalid photo id")
			return
		}
	}
	if err := h.svc.ReorderCollegePhotos(r.Context(), pmw.GetTx(r.Context()), collegeID, request.PhotoIDs); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Gallery order updated."})
}

// requireCollege resolves either the college caller's own id or the explicit
// id on an admin/support editor route. RLS remains the final enforcement layer.
// College-role mutations are additionally rejected while the partner is
// suspended (trust rule §12); GET reads still render the suspended banner.
func (h *PortalHandler) requireCollege(w http.ResponseWriter, r *http.Request) (string, bool) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return "", false
	}
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "college", "admin", "support") {
		return "", false
	}
	role := pmw.GetRole(r.Context())
	if role == "admin" || role == "support" {
		collegeID := chi.URLParam(r, "collegeId")
		if !phttp.ValidUUID(collegeID) {
			phttp.Error(w, http.StatusBadRequest, "invalid college id")
			return "", false
		}
		return collegeID, true
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusForbidden, "college scope required")
		return "", false
	}
	// Suspended partners may read their portal but cannot mutate their listing
	// until a Super Admin restores them. Admin/support callers bypassed above.
	if r.Method != http.MethodGet {
		status, err := h.svc.PartnerStatus(r.Context(), tx, collegeID)
		if err != nil {
			phttp.WriteError(w, err)
			return "", false
		}
		if status == "suspended" {
			phttp.Error(w, http.StatusForbidden, "Your college account is suspended — contact support to restore it.")
			return "", false
		}
	}
	return collegeID, true
}

// GetPortal handles GET /college/portal.
func (h *PortalHandler) GetPortal(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	payload, err := h.svc.GetPortal(r.Context(), tx, collegeID, pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, payload)
}

// UnlockGrowthLevel handles POST /college/growth/unlock: pay the internal mock
// gateway to skip to the next growth tier and grant its credits immediately.
func (h *PortalHandler) UnlockGrowthLevel(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	result, err := h.svc.UnlockNextLevel(r.Context(), pmw.GetTx(r.Context()), collegeID, pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"level":           result.Level,
		"name":            result.Name,
		"credits_granted": result.CreditsGranted,
		"balance":         result.Balance,
		"txn_id":          result.TxnID,
		"message":         result.Name + " tier unlocked. " + fmt.Sprint(result.CreditsGranted) + " AARVETHU Credits added.",
	})
}

// GetMotivation handles GET /college/portal/motivation — the honest
// loss-aversion banner aggregates (Phase F). College role only.
func (h *PortalHandler) GetMotivation(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	m, err := h.svc.GetMotivation(r.Context(), tx, collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, m)
}

// extractEmailTokens pulls the reserved `emailVerificationTokens` map out of a
// profile/section patch body and removes it from the persisted fields. The map
// is field-key → proof-only token, verified server-side (user-directed
// 2026-10-13).
func extractEmailTokens(fields map[string]interface{}) map[string]string {
	raw, ok := fields["emailVerificationTokens"]
	if !ok {
		return nil
	}
	delete(fields, "emailVerificationTokens")
	out := map[string]string{}
	if m, ok := raw.(map[string]interface{}); ok {
		for k, v := range m {
			if s, ok := v.(string); ok && s != "" {
				out[k] = s
			}
		}
	}
	return out
}

// UpdateProfile handles PATCH /college/profile (basic details).
func (h *PortalHandler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	var fields map[string]interface{}
	if err := phttp.Decode(r, &fields); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	tokens := extractEmailTokens(fields)
	// Only the college's own role proves mailbox ownership; staff edits are
	// blur-shape-only by design (Option A).
	role := pmw.GetRole(r.Context())
	enforce := role == "college"
	// Ownership is verified identity data: only Super Admin may correct it.
	// Colleges and Support keep the read-only path even if they send the key.
	allowOwnership := role == "admin"
	if err := h.svc.UpdateBasicDetails(r.Context(), tx, collegeID, fields, tokens, enforce, allowOwnership); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Profile saved."})
}

// UpdateCategories handles PUT /college/categories {category_ids:[...]} — the
// college's category membership card (migration 074). The institution_type
// mirror is updated server-side in the same transaction.
func (h *PortalHandler) UpdateCategories(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	var body struct {
		CategoryIds []string `json:"category_ids"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.svc.UpdateCategories(r.Context(), tx, collegeID, body.CategoryIds); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Categories saved."})
}

// UploadImage handles POST /college/media/image (multipart) — the college
// uploads its building photo through the college media pipeline:
// ParseMultipartForm → read the file → service stores it in R2 + records the
// key. Returns the presigned image_url for immediate display.
func (h *PortalHandler) UploadImage(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())

	if err := r.ParseMultipartForm(MaxCollegeImageSize); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 5MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()

	imageURL, err := h.svc.UploadCollegeImage(r.Context(), tx, collegeID,
		header.Filename, header.Header.Get("Content-Type"), file)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"image_url": imageURL, "message": "Image uploaded."})
}

// UpdateSection returns a handler for PATCH /college/{section}.
func (h *PortalHandler) UpdateSection(section string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if section == "bank" && pmw.GetRole(r.Context()) == "support" {
			phttp.Error(w, http.StatusForbidden, "bank details require admin role")
			return
		}
		collegeID, ok := h.requireCollege(w, r)
		if !ok {
			return
		}
		tx := pmw.GetTx(r.Context())
		var fields map[string]interface{}
		if err := phttp.Decode(r, &fields); err != nil {
			phttp.Error(w, http.StatusBadRequest, "invalid request body")
			return
		}
		tokens := extractEmailTokens(fields)
		enforce := pmw.GetRole(r.Context()) == "college"
		if err := h.svc.UpdateSection(r.Context(), tx, collegeID, section, fields, tokens, enforce); err != nil {
			phttp.WriteError(w, err)
			return
		}
		phttp.JSON(w, http.StatusOK, map[string]string{"message": "Saved."})
	}
}

// UpdateFoodMenu handles PUT /college/food-menu/{day}.
func (h *PortalHandler) UpdateFoodMenu(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	day := chi.URLParam(r, "day")
	var meals map[string]interface{}
	if err := phttp.Decode(r, &meals); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.svc.UpdateFoodMenu(r.Context(), tx, collegeID, day, meals); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Save " + day + " menu."})
}

// SubmitVerification handles POST /college/submit-verification (reference
// L1249–1252: correction_required → under_verification, else → submitted).
func (h *PortalHandler) SubmitVerification(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	status, err := h.svc.SubmitForVerification(r.Context(), tx, collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{
		"status":  status,
		"message": "Submitted for AARVETHU verification.",
	})
}

// AddCourse handles POST /college/courses.
func (h *PortalHandler) AddCourse(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	var req AddCourseRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	course, err := h.svc.AddCourse(r.Context(), tx, collegeID, req)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{
		"course":  course,
		"message": "Course added.",
	})
}

// UpdateCourse handles PATCH /college/courses/{id}.
func (h *PortalHandler) UpdateCourse(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	if id := chi.URLParam(r, "id"); !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	var req UpdateCourseRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	id := chi.URLParam(r, "id")
	if err := h.svc.UpdateCourse(r.Context(), tx, collegeID, id, req); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Course updated."})
}

// RemoveCourse handles DELETE /college/courses/{id} (archive-or-delete,
// reference L1314–1328).
func (h *PortalHandler) RemoveCourse(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	outcome, err := h.svc.RemoveCourse(r.Context(), tx, collegeID, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	msg := "Course deleted."
	if outcome == "archived" {
		msg = "Course archived."
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"outcome": outcome, "message": msg})
}

// RestoreCourse handles POST /college/courses/{id}/restore.
func (h *PortalHandler) RestoreCourse(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	if err := h.svc.RestoreCourse(r.Context(), tx, collegeID, id); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Course restored."})
}

// UpdateSeats handles PATCH /college/courses/{id}/seats
// {seats_total?, seats_remaining?, seat_status?}.
func (h *PortalHandler) UpdateSeats(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	if id := chi.URLParam(r, "id"); !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	var body struct {
		SeatsTotal     *int    `json:"seats_total"`
		SeatsRemaining *int    `json:"seats_remaining"`
		SeatStatus     *string `json:"seat_status"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	id := chi.URLParam(r, "id")
	if err := h.svc.UpdateSeats(r.Context(), tx, collegeID, id, body.SeatsTotal, body.SeatsRemaining, body.SeatStatus); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Seats updated."})
}

// ReplyReview handles POST /college/reviews/{id}/reply.
func (h *PortalHandler) ReplyReview(w http.ResponseWriter, r *http.Request) {
	collegeID, ok := h.requireCollege(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	var body struct {
		Response string `json:"response"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid review id")
		return
	}
	if err := h.svc.ReplyReview(r.Context(), tx, collegeID, id, body.Response); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Reply posted."})
}

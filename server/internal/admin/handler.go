 // Package admin — HTTP handlers for Super Admin / Support operations (M5).
 //
 // Routes (mounted under /api/admin; admin/support role only):
 //
 //	GET  /admin/overview        total colleges/verified/apps/revenue
 //	GET  /admin/funnel          application funnel stages
 //	GET  /admin/applications/recent  5 most recent applications
 //	GET  /admin/colleges        all colleges (statuses)
 //	POST /admin/colleges/{id}/verify       submitted/under_verification → verified
 //	POST /admin/colleges/{id}/correct      → correction_required + note
 //	POST /admin/colleges/{id}/suspend      suspend/restore toggle + reason
 //	GET  /admin/students         all students
 //	POST /admin/students/{id}/suspend      suspend/restore student
 //	GET  /admin/search?q=        global search
 //	GET  /admin/reviews          review moderation list
 //	PATCH /admin/reviews/{id}    approve/hide/report
 //	GET  /admin/audit-log        append-only audit log
 package admin
 
 import (
 	"net/http"
 
 	"github.com/go-chi/chi/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	pmw "github.com/aarvethu/server/internal/platform/middleware"
 )
 
 // Handler holds the admin HTTP handler dependencies.
 type Handler struct {
 	svc *Service
 	repo *Repository
 }
 
 func NewHandler(svc *Service, repo *Repository) *Handler {
 	return &Handler{svc: svc, repo: repo}
 }
 
 // Routes registers the admin routes (mounted under /api).
 func (h *Handler) Routes(r chi.Router) {
 	r.Route("/admin", func(r chi.Router) {
 		r.Get("/overview", h.Overview)
 		r.Get("/funnel", h.Funnel)
 		r.Get("/applications/recent", h.Recent)
 		r.Get("/colleges", h.Colleges)
 		r.Post("/colleges/{id}/verify", h.VerifyCollege)
 		r.Post("/colleges/{id}/correct", h.CorrectCollege)
 		r.Post("/colleges/{id}/suspend", h.SuspendCollege)
 		r.Get("/students", h.Students)
 		r.Post("/students/{id}/suspend", h.SuspendStudent)
 		r.Get("/search", h.Search)
 		r.Get("/reviews", h.Reviews)
 		r.Patch("/reviews/{id}", h.ModReview)
 		r.Get("/audit-log", h.AuditLog)
 	})
 }
 
 // requireAdmin verifies the caller is admin or support and returns their email.
 func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) (string, bool) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return "", false
 	}
 	email := pmw.GetEmail(r.Context())
 	if email == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return "", false
 	}
 	role := pmw.GetRole(r.Context())
 	if role != "admin" && role != "support" {
 		phttp.Error(w, http.StatusForbidden, "admin role required")
 		return "", false
 	}
 	return email, true
 }
 
 func (h *Handler) Overview(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	stats, err := h.repo.OverviewStats(r.Context(), tx)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, stats)
 }
 
 func (h *Handler) Funnel(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	f, err := h.repo.Funnel(r.Context(), tx)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, f)
 }
 
 func (h *Handler) Recent(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	apps, err := h.repo.RecentApplications(r.Context(), tx, 5)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"applications": apps})
 }
 
 func (h *Handler) Colleges(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	cols, err := h.repo.ListColleges(r.Context(), tx)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"colleges": cols})
 }
 
 func (h *Handler) VerifyCollege(w http.ResponseWriter, r *http.Request) {
 	email, ok := h.requireAdmin(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid college id")
 		return
 	}
 	if err := h.svc.VerifyCollege(r.Context(), tx, email, id); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]string{"message": "College verified."})
 }
 
 func (h *Handler) CorrectCollege(w http.ResponseWriter, r *http.Request) {
 	email, ok := h.requireAdmin(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid college id")
 		return
 	}
 	var body struct {
 		Note string `json:"note"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	if err := h.svc.RequestCorrection(r.Context(), tx, email, id, body.Note); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Correction requested."})
 }
 
 func (h *Handler) SuspendCollege(w http.ResponseWriter, r *http.Request) {
 	email, ok := h.requireAdmin(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid college id")
 		return
 	}
 	var body struct {
 		Reason string `json:"reason"`
 	}
 	_ = phttp.Decode(r, &body)
 	if err := h.svc.SuspendCollege(r.Context(), tx, email, id, body.Reason); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]string{"message": "College status updated."})
 }
 
 func (h *Handler) Students(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	studs, err := h.repo.ListStudents(r.Context(), tx)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"students": studs})
 }
 
 func (h *Handler) SuspendStudent(w http.ResponseWriter, r *http.Request) {
 	email, ok := h.requireAdmin(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid user id")
 		return
 	}
 	var body struct {
 		Suspend bool   `json:"suspend"`
 		Reason  string `json:"reason"`
 	}
 	_ = phttp.Decode(r, &body)
 	if err := h.svc.SuspendStudent(r.Context(), tx, email, id, body.Suspend, body.Reason); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Student status updated."})
 }
 
 func (h *Handler) Search(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	q := r.URL.Query().Get("q")
 	if q == "" {
 		phttp.JSON(w, http.StatusOK, map[string]interface{}{
 			"students": []interface{}{}, "colleges": []interface{}{},
 			"applications": []interface{}{}, "courses": []interface{}{},
 		})
 		return
 	}
 	res, err := h.repo.GlobalSearch(r.Context(), tx, q)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, res)
 }
 
 func (h *Handler) Reviews(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	revs, err := h.repo.ListReviews(r.Context(), tx)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"reviews": revs})
 }
 
 func (h *Handler) ModReview(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid review id")
 		return
 	}
 	var body struct {
 		Status string `json:"status"` // approved | hidden | reported
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	if body.Status != "approved" && body.Status != "hidden" && body.Status != "reported" {
 		phttp.Error(w, http.StatusBadRequest, "status must be approved, hidden or reported")
 		return
 	}
 	if err := h.repo.SetReviewStatus(r.Context(), tx, id, body.Status); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Review " + body.Status + "."})
 }
 
 func (h *Handler) AuditLog(w http.ResponseWriter, r *http.Request) {
 	if _, ok := h.requireAdmin(w, r); !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	entries, err := h.repo.ListAuditLog(r.Context(), tx, 100)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"audit_log": entries})
 }

(End of file - total 304 lines)
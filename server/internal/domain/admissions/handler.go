 // Package admissions — HTTP handler.
 // Routes:
 //
 //	GET   /applications            list current student's applications
 //	POST  /applications            create an application
 //	GET   /applications/draft      get current user's draft (filter by college_id/course_id)
 //	POST  /applications/draft      upsert a draft
 //	DELETE /applications/draft     clear one draft (on submit)
 //	GET   /applications/drafts     list all the student's drafts (resume banner)
 //	GET   /applications/{id}       get one application (RLS-scoped)
 //	GET   /applications/{id}/timeline
 //	GET   /applications/{id}/payments   receipts per application
 //	PATCH  /applications/{id}/status        college status machine (M2)
 //	POST  /applications/{id}/accept-offer  student offer acceptance (M2)
 //	POST  /applications/{id}/withdraw       student withdraw + 60% refund (M2)
 //	GET   /applications/{id}/cancel-admission   window eligibility (M2)
 //	POST  /applications/{id}/cancel-admission  create the request (M2)
 //	POST  /payments                pay application/admission fee (M2)
 //	GET   /refunds                 student refund list (M2)
 //
 // All routes require authentication; RLS scopes every row to the caller.
 // server-architecture.md §5.3–5.5.
 package admissions
 
 import (
 	"encoding/json"
 	"net/http"
 
 	"github.com/go-chi/chi/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	pmw "github.com/aarvethu/server/internal/platform/middleware"
 )
 
 // Handler holds the admissions HTTP handler dependencies.
 type Handler struct {
 	svc    *Service
 	status *StatusService
 	pay    *PaymentService
 	life   *LifecycleService
 }
 
 // NewHandler creates the admissions handler. status/pay/life may be nil in
 // early phases; the corresponding routes 404-safe (registered only when
 // non-nil by Routes).
 func NewHandler(svc *Service, status *StatusService, pay *PaymentService, life *LifecycleService) *Handler {
 	return &Handler{svc: svc, status: status, pay: pay, life: life}
 }
 
 // Routes registers the admissions routes on the chi router (mounted under /api).
 func (h *Handler) Routes(r chi.Router) {
 	r.Route("/applications", func(r chi.Router) {
 		r.Get("/", h.ListApplications)
 		r.Post("/", h.CreateApplication)
 		r.Get("/draft", h.GetDraft)
 		r.Post("/draft", h.UpsertDraft)
 		r.Delete("/draft", h.DeleteDraft)
		r.Get("/drafts", h.ListDrafts)
		r.Post("/eligibility-check", h.CheckEligibility)
		r.Get("/{id}", h.GetApplication)
 		r.Get("/{id}/timeline", h.GetTimeline)
 		r.Get("/{id}/payments", h.GetPayments)
 		if h.status != nil {
 			r.Patch("/{id}/status", h.ChangeStatus)
 		}
 		if h.pay != nil {
 			r.Post("/{id}/accept-offer", h.AcceptOffer)
 		}
 		if h.life != nil {
 			r.Post("/{id}/withdraw", h.Withdraw)
 			r.Get("/{id}/cancel-admission", h.CheckCancelAdmission)
 			r.Post("/{id}/cancel-admission", h.RequestCancelAdmission)
 		}
 	})
 	if h.pay != nil {
 		r.Post("/payments", h.Pay)
 	}
 	if h.life != nil {
 		r.Get("/refunds", h.ListRefunds)
 		// Admin refund panel (reference RefundRequestsPanel in AdminArea).
 		r.Get("/admin/refunds", h.ListAllRefunds)
 		r.Patch("/admin/refunds/{id}", h.DecideRefund)
 	}
// College portal applications review tab (reference L1255–1260).
	r.Get("/college/applications", h.ListCollegeApplications)
	r.Post("/college/applications/{id}/reveal-contact", h.RevealCollegeContact)
	r.Get("/college/applications/{id}/student", h.GetCollegeApplicantProfile)
}
 
 // requireStudent resolves the RLS transaction and the current user's identity.
 func (h *Handler) requireStudent(w http.ResponseWriter, r *http.Request) (string, string, bool) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return "", "", false
 	}
 	email := pmw.GetEmail(r.Context())
 	if email == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return "", "", false
 	}
 	userID := pmw.GetUserID(r.Context())
 	// Student mobile-verification gate (428). No-op for any other role, so the
 	// college application routes are unaffected.
 	if !phttp.RequireMobileVerified(w, userID, pmw.GetRole(r.Context()), pmw.GetMobileVerified(r.Context())) {
 		return "", "", false
 	}
 	return userID, email, true
 }
 
 // ListApplications handles GET /applications.
 func (h *Handler) ListApplications(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	items, err := h.svc.ListApplications(r.Context(), tx, email)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"applications": items,
 		"count":        len(items),
 	})
 }
 
 // CreateApplication handles POST /applications {college_id, course_id}.
 func (h *Handler) CreateApplication(w http.ResponseWriter, r *http.Request) {
 	userID, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body struct {
 		CollegeID string `json:"college_id"`
 		CourseID  string `json:"course_id"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	app, err := h.svc.CreateApplication(r.Context(), tx, email, userID, body.CollegeID, body.CourseID)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusCreated, app)
 }
 
 // GetDraft handles GET /applications/draft?college_id=&course_id=.
 func (h *Handler) GetDraft(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	q := r.URL.Query()
 	d, err := h.svc.GetDraft(r.Context(), tx, email, q.Get("college_id"), q.Get("course_id"))
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, d)
 }
 
 // UpsertDraft handles POST /applications/draft {college_id, course_id, step, data}.
 func (h *Handler) UpsertDraft(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body struct {
 		CollegeID string          `json:"college_id"`
 		CourseID  string          `json:"course_id"`
 		Step      int             `json:"step"`
 		Data      json.RawMessage `json:"data"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	formData := []byte("{}")
 	if len(body.Data) > 0 {
 		formData = body.Data
 	}
 	d, err := h.svc.UpsertDraft(r.Context(), tx, email, body.CollegeID, body.CourseID, body.Step, formData)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, d)
 }
 
 // DeleteDraft handles DELETE /applications/draft?college_id=&course_id= —
 // clears one draft (called on submit, reference L1147).
 func (h *Handler) DeleteDraft(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	q := r.URL.Query()
 	if err := h.svc.DeleteDraft(r.Context(), tx, email, q.Get("college_id"), q.Get("course_id")); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"deleted": true})
 }
 
 // ListDrafts handles GET /applications/drafts — all the student's drafts
 // (dashboard resume banner, reference L744 draftKeys).
 func (h *Handler) ListDrafts(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	drafts, err := h.svc.repo.ListDrafts(r.Context(), tx, email)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"drafts": drafts,
 		"count":  len(drafts),
 	})
 }
 
 // CheckEligibility handles POST /applications/eligibility-check
// {college_id, course_id} → {eligible, reasons[], notes[]}. Evaluates the
// student's real academic record against the course's criteria — the
// apply-flow step-1 micro-commitment (never a checkbox decoration).
func (h *Handler) CheckEligibility(w http.ResponseWriter, r *http.Request) {
	userID, _, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())

	var body struct {
		CollegeID string `json:"college_id"`
		CourseID  string `json:"course_id"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	res, err := h.svc.CheckEligibility(r.Context(), tx, userID, body.CollegeID, body.CourseID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, res)
}

// GetTimeline handles GET /applications/{id}/timeline.
func (h *Handler) GetTimeline(w http.ResponseWriter, r *http.Request) {
	_, email, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid application id")
		return
	}
	entries, err := h.svc.GetTimeline(r.Context(), tx, id, email)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"application_id": id,
		"timeline":      entries,
		"count":         len(entries),
	})
}

// GetApplication handles GET /applications/{id}.
 // RLS scopes visibility: students see their own, colleges see their
 // applications, admin/support see all.
 func (h *Handler) GetApplication(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	if pmw.GetEmail(r.Context()) == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return
 	}
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	app, err := h.svc.repo.GetApplicationByID(r.Context(), tx, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	if app == nil {
 		phttp.WriteError(w, phttp.NewNotFound("application not found"))
 		return
 	}
 	// SLA info (college portal pill) — reference slaStatus L412–419.
 	resp := map[string]interface{}{
 		"application": app,
 	}
 	if sla := SLAStatus(app.Status, app.CreatedAt); sla != nil {
 		resp["sla"] = sla
 	}
 	phttp.JSON(w, http.StatusOK, resp)
 }
 
 // GetPayments handles GET /applications/{id}/payments — receipts per
 // application (reference ApplicationCard app.payments).
 func (h *Handler) GetPayments(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	if pmw.GetEmail(r.Context()) == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return
 	}
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	payments, err := h.svc.repo.ListPayments(r.Context(), tx, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"application_id": id,
 		"payments":       payments,
 		"count":          len(payments),
 	})
 }
 
 // ChangeStatus handles PATCH /applications/{id}/status {status}.
 // College-only status machine (reference transitions L1259–1260).
 func (h *Handler) ChangeStatus(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	email := pmw.GetEmail(r.Context())
 	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "college") {
 		return
 	}
 	collegeID := pmw.GetCollegeID(r.Context())
 	if collegeID == "" {
 		phttp.Error(w, http.StatusForbidden, "college scope required")
 		return
 	}
 
 	var body struct {
 		Status string `json:"status"`
		Note   string `json:"note"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	collegeName, err := h.status.repo.GetCollegeName(r.Context(), tx, collegeID)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
	app, err := h.status.ChangeStatus(r.Context(), tx, collegeID, collegeName, id, body.Status, email, body.Note)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"application": app,
 		"message":     "Application updated to " + StatusLabel(app.Status) + ".",
 	})
 }
 
 // AcceptOffer handles POST /applications/{id}/accept-offer.
 // Records offer acceptance metadata (reference L918 — no status change).
func (h *Handler) AcceptOffer(w http.ResponseWriter, r *http.Request) {
	userID, email, ok := h.requireStudent(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid application id")
		return
	}
	if err := h.pay.AcceptOffer(r.Context(), tx, email, id); err != nil {
		phttp.WriteError(w, err)
		return
	}
	// Soft gate: report whether the student still needs to upload KYC so the
	// client can prompt. A failed check must never fail acceptance.
	kycRequired := false
	if hasKYC, kerr := h.pay.HasCurrentKYC(r.Context(), tx, userID); kerr == nil {
		kycRequired = !hasKYC
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"accepted": true, "kyc_required": kycRequired})
}
 
 // Pay handles POST /payments {application_id, type, method, outcome, consent}.
 func (h *Handler) Pay(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var req PayRequest
 	if err := phttp.Decode(r, &req); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	result, err := h.pay.Pay(r.Context(), tx, email, req)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	status := http.StatusOK
 	if result.Status == "paid" {
 		status = http.StatusCreated
 	}
 	phttp.JSON(w, status, result)
 }
 
 // Withdraw handles POST /applications/{id}/withdraw (reference L893–905).
 func (h *Handler) Withdraw(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	app, err := h.life.Withdraw(r.Context(), tx, email, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"application": app,
 		"message":     "Application withdrawn.",
 	})
 }
 
 // CheckCancelAdmission handles GET /applications/{id}/cancel-admission —
 // window eligibility without side effects (reference slaCancelWindow L420–432).
 func (h *Handler) CheckCancelAdmission(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	el, err := h.life.CheckCancelAdmission(r.Context(), tx, email, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, el)
 }
 
 // RequestCancelAdmission handles POST /applications/{id}/cancel-admission
 // (reference L906–916).
 func (h *Handler) RequestCancelAdmission(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	rr, err := h.life.RequestCancelAdmission(r.Context(), tx, email, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusCreated, map[string]interface{}{
 		"refund_request": rr,
 		"message":        "Cancellation & refund request submitted.",
 	})
 }
 
 // ListRefunds handles GET /refunds — the student's refund requests.
 func (h *Handler) ListRefunds(w http.ResponseWriter, r *http.Request) {
 	_, email, ok := h.requireStudent(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	rrs, err := h.life.ListRefunds(r.Context(), tx, email)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"refund_requests": rrs,
 		"count":           len(rrs),
 	})
 }
 
 // requireAdmin resolves the transaction and verifies admin/support role.
 func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) bool {
 	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin", "support") {
 		return false
 	}
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return false
 	}
 	return true
 }

 // requireAdminOnly enforces the Super Admin role (support is refused).
 func (h *Handler) requireAdminOnly(w http.ResponseWriter, r *http.Request) bool {
 	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin") {
 		return false
 	}
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return false
 	}
 	return true
 }
 
 // ListAllRefunds handles GET /admin/refunds — every refund request with
 // college/app context (reference RefundRequestsPanel, AdminArea payments tab).
 func (h *Handler) ListAllRefunds(w http.ResponseWriter, r *http.Request) {
 	if !h.requireAdmin(w, r) {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	rrs, err := h.life.repo.ListAllRefunds(r.Context(), tx)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"refund_requests": rrs,
 		"count":           len(rrs),
 	})
 }
 
 // DecideRefund handles PATCH /admin/refunds/{id} {decision: approved|rejected}
 // (reference L1385–1395: only while requested; decided_by/at set; student
 // notified with the exact template).
 func (h *Handler) DecideRefund(w http.ResponseWriter, r *http.Request) {
 	if !h.requireAdminOnly(w, r) {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 
 	var body struct {
 		Decision string `json:"decision"`
 		Note     string `json:"note"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid refund id")
 		return
 	}
 	adminEmail := pmw.GetEmail(r.Context())
 	rr, err := h.life.DecideRefund(r.Context(), tx, id, body.Decision, adminEmail, "")
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"refund_request": rr,
 		"message":        "Refund request " + body.Decision + ".",
 	})
 }
 
 // ListCollegeApplications handles GET /college/applications — the college
 // portal applications review tab (reference L1255–1260), with SLA per
 // application. College role only.
 func (h *Handler) ListCollegeApplications(w http.ResponseWriter, r *http.Request) {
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
 	items, err := h.svc.ListApplicationsForCollege(r.Context(), tx, collegeID)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"applications": items,
 		"count":        len(items),
 	})
 }

 // RevealCollegeContact handles POST /college/applications/{id}/reveal-contact —
 // spends 100 AARVETHU Credits to reveal the applicant's phone once.
 func (h *Handler) RevealCollegeContact(w http.ResponseWriter, r *http.Request) {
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
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	mobile, err := h.svc.RevealCollegeContact(r.Context(), tx, collegeID, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"mobile":   mobile,
		"revealed": true,
	})
}

// GetCollegeApplicantProfile handles GET /college/applications/{id}/student —
// the full applicant profile for the review popup (owned by the calling college).
func (h *Handler) GetCollegeApplicantProfile(w http.ResponseWriter, r *http.Request) {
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
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid application id")
		return
	}
	profile, err := h.svc.CollegeApplicantProfile(r.Context(), tx, collegeID, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, profile)
}

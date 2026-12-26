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
//	GET  /admin/reviews          review moderation list
//	PATCH /admin/reviews/{id}    approve/hide/report
//	GET  /admin/audit-log        append-only audit log
//	GET  /admin/applications     all applications (student → college → course)
//	GET  /admin/payments         all payments (txnId · college · method)
//	GET  /admin/colleges/{id}    college detail + ARV + completion (Super Admin)
//	GET  /admin/questions        all admin/support questions
//	POST /admin/questions        raise a question to a student + notify
//
// The /admin/colleges/{id} family is registered on the parent router (see
// Routes) so it shares the portal editor's exact param node and is not
// shadowed by the admin subrouter's catch-all.
package admin

import (
	"context"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/catalog"
	"github.com/aarvethu/server/internal/domain/configschema"
	"github.com/aarvethu/server/internal/domain/guide"
	"github.com/aarvethu/server/internal/domain/incidents"
	"github.com/aarvethu/server/internal/domain/system"
	"github.com/aarvethu/server/internal/domain/trustscore"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the admin HTTP handler dependencies.
type Handler struct {
	svc        *Service
	repo       *Repository
	console    *ConsoleService
	cfg        *configschema.Repository
	legal      *system.Repository
	// courseDefs is the platform-owned course taxonomy (catalog.course_definitions,
	// migration 086). A separate repository from the config schema because it is
	// a catalog table read by the college course picker as well as this console.
	courseDefs  *catalog.Repository
	trustStore *trustscore.Store
	rescoreAll func(ctx context.Context, tx pgx.Tx) error
	incidents  *incidents.Service
	guides     *guide.Service
}

func NewHandler(svc *Service, repo *Repository, console *ConsoleService) *Handler {
	return &Handler{svc: svc, repo: repo, console: console, cfg: configschema.NewRepository(), legal: system.NewRepository(), courseDefs: catalog.NewRepository()}
}

// SetIncidents wires the incident console service (§5.18). Optional: when
// unset the incident routes are still registered but return 503-style errors;
// the composition root always sets it.
func (h *Handler) SetIncidents(s *incidents.Service) { h.incidents = s }

// SetTrustStore wires the score rule cache so rule edits apply immediately.
func (h *Handler) SetTrustStore(s *trustscore.Store) { h.trustStore = s }

// SetRescoreAll wires the immediate re-score pass run after a rule change so
// persisted scores reflect the new weights without waiting for the next scan.
func (h *Handler) SetRescoreAll(fn func(ctx context.Context, tx pgx.Tx) error) { h.rescoreAll = fn }

// SetGuideService wires the guide domain so this console can run the AARVETHU
// leg of the three-way guide review loop (migration 098).
func (h *Handler) SetGuideService(s *guide.Service) { h.guides = s }

// Routes registers the admin routes (mounted under /api).
func (h *Handler) Routes(r chi.Router) {
	r.Route("/admin", func(r chi.Router) {
		r.Get("/overview", h.Overview)
		r.Get("/funnel", h.Funnel)
		r.Get("/applications/recent", h.Recent)
		r.Get("/colleges", h.Colleges)
		r.Post("/colleges", h.CreateCollege)
		r.Get("/students", h.Students)
		r.Post("/students/{id}/suspend", h.SuspendStudent)
		r.Get("/reviews", h.Reviews)
		r.Patch("/reviews/{id}", h.ModReview)
		r.Get("/audit-log", h.AuditLog)
		r.Get("/applications", h.Applications)
		r.Get("/payments", h.Payments)
		// NOTE: the GET /admin/colleges/{id} family is deliberately NOT
		// registered inside this /admin subrouter. catalog.PortalHandler.
		// AdminRoutes mounts /admin/colleges/{collegeId} (the explicit-id
		// profile editor) on the same parent router; chi prefers a
		// static+param match over this subrouter's /admin/* catch-all, so the
		// {id} routes must sit on the very node the portal mount occupies.
		// See the registrations below and router/routes_test.go.
		r.Get("/questions", h.ListQuestions)
		r.Post("/questions", h.RaiseQuestion)
		// Staff user management + login-attempt feed (user-directed 2026-10-11).
		r.Get("/users", h.ListStaffUsers)
		r.Post("/users", h.CreateStaffUser)
		r.Patch("/users/{id}", h.UpdateStaffUser)
		r.Delete("/users/{id}", h.DeleteStaffUser)
		r.Get("/login-attempts", h.ListLoginAttempts)
		// Trust Rules console + payout settlement (WS2.5 / WS3).
		r.Get("/trust-rules", h.GetTrustRules)
		r.Put("/trust-rules", h.PutTrustRules)
		r.Get("/pricing-master", h.GetPricingMaster)
		r.Put("/pricing-master", h.PutPricingMaster)
		// Founding 100 partner contract terms (migration 119) — the agreed
		// money terms one college partner keeps. Read is admin/support; write
		// and clear are super admin only.
		r.Get("/partner-contracts", h.GetPartnerContracts)
		r.Put("/partner-contracts/{id}", h.PutPartnerContract)
		r.Delete("/partner-contracts/{id}", h.DeletePartnerContract)
		r.Get("/payouts", h.ListPayouts)
		r.Post("/payouts/{id}/approve", h.ApprovePayout)
		r.Post("/payouts/{id}/settle", h.SettlePayout)
		// Growth engine + Profile Form Builder (user-directed 2026-09-28).
		r.Get("/growth-levels", h.GetGrowthLevels)
		r.Put("/growth-levels", h.PutGrowthLevels)
		r.Get("/growth-metrics", h.GetGrowthMetrics)
		r.Put("/growth-metrics", h.PutGrowthMetrics)
		r.Get("/profile-schema", h.GetProfileSchema)
		r.Post("/profile-schema/sections", h.CreateSchemaSection)
		r.Patch("/profile-schema/sections/{id}", h.UpdateSchemaSection)
		r.Delete("/profile-schema/sections/{id}", h.DeleteSchemaSection)
		r.Post("/profile-schema/fields", h.CreateSchemaField)
		r.Patch("/profile-schema/fields/{id}", h.UpdateSchemaField)
		r.Delete("/profile-schema/fields/{id}", h.DeleteSchemaField)
		// College category taxonomy (migration 074).
		r.Get("/college-categories", h.GetCollegeCategories)
		r.Post("/college-categories", h.CreateCollegeCategory)
		r.Patch("/college-categories/{id}", h.UpdateCollegeCategory)
		r.Delete("/college-categories/{id}", h.DeleteCollegeCategory)
		// Course Catalog — the platform-owned course taxonomy (migration 086).
		// This is the only writer of the vocabulary colleges pick from; reads are
		// shared with support so the console shows what colleges can actually add.
		r.Get("/course-definitions", h.ListCourseDefinitions)
		r.Post("/course-definitions", h.CreateCourseDefinition)
		r.Patch("/course-definitions/{id}", h.UpdateCourseDefinition)
		r.Delete("/course-definitions/{id}", h.DeleteCourseDefinition)
		// Guide verification console (migration 098) — the AARVETHU leg of the
		// three-way review loop. Reads are admin/support; the decision is
		// super-admin only.
		r.Get("/guide-verifications", h.ListGuideVerifications)
		r.Get("/guide-verifications/{id}", h.GetGuideVerification)
		r.Post("/guide-verifications/{id}/decision", h.DecideGuideVerification)
		// Incident console (server-architecture.md §5.18). Static children are
		// registered before {id} so chi prefers them.
		r.Get("/incidents", h.ListIncidents)
		r.Get("/incidents/metrics", h.IncidentMetrics)
		r.Get("/incidents/{id}", h.IncidentDetail)
		r.Patch("/incidents/{id}", h.UpdateIncidentStatus)
		// Site Pages console (migrations 083/084) — DB-editable Contact page
		// plus the five statutory documents. Static children (publish,
		// company-profile) are registered before {key} so chi prefers them.
		r.Get("/site-pages", h.ListSitePages)
		r.Post("/site-pages/publish", h.PublishSitePage)
		r.Get("/site-pages/{key}", h.GetSitePage)
		r.Get("/site-pages/{key}/history", h.SitePageHistory)
		r.Get("/company-profile", h.GetCompanyProfile)
		r.Put("/company-profile", h.PutCompanyProfile)
	})

	// /admin/colleges/{id} family — deliberately registered on the parent
	// (/api) router, not inside the /admin subrouter above. The portal editor
	// (catalog.PortalHandler.AdminRoutes) mounts /admin/colleges/{collegeId}
	// on this same router; chi's static+param precedence means an exact param
	// node always beats the /admin/* catch-all feeding the subrouter. The
	// composition root registers portalHandler.AdminRoutes BEFORE
	// adminHandler.Routes, so these later handlers win the shared node's
	// GET/POST/DELETE endpoints while the portal's static children
	// (/profile, /legal, …) keep routing to the portal. Regression test:
	// internal/router/routes_test.go.
	r.Get("/admin/colleges/{id}", h.CollegeDetail)
	r.Post("/admin/colleges/{id}/verify", h.VerifyCollege)
	r.Post("/admin/colleges/{id}/publish", h.PublishCollege)
	r.Post("/admin/colleges/{id}/correct", h.CorrectCollege)
	r.Post("/admin/colleges/{id}/suspend", h.SuspendCollege)
	r.Post("/admin/colleges/{id}/reset-password", h.ResetCollegePassword)
	r.Delete("/admin/colleges/{id}", h.DeleteCollege)
}

func (h *Handler) CreateCollege(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var req CreateCollegeAccountRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	credentials, err := h.svc.CreateCollegeAccount(r.Context(), pmw.GetTx(r.Context()), email, pmw.GetRole(r.Context()), req)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, credentials)
}

func (h *Handler) ResetCollegePassword(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}
	credentials, err := h.svc.ResetCollegePassword(r.Context(), pmw.GetTx(r.Context()), email, pmw.GetRole(r.Context()), id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, credentials)
}

func (h *Handler) DeleteCollege(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.svc.DeleteCollege(r.Context(), pmw.GetTx(r.Context()), email, pmw.GetRole(r.Context()), id, body.Reason); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "College deleted."})
}

// requireAdmin verifies the caller is admin or support and returns their email.
func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) (string, bool) {
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin", "support") {
		return "", false
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return "", false
	}
	return pmw.GetEmail(r.Context()), true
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
	// Data-quality panel (reference L1460/L1465): verified colleges with
	// missing profile sections.
	dq, err := h.console.DataQuality(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	stats["data_quality"] = dq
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
	filter, err := ParseCollegeListFilter(r.URL.Query())
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	tx := pmw.GetTx(r.Context())
	cols, total, err := h.repo.ListColleges(r.Context(), tx, filter)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	ids := make([]string, len(cols))
	for i := range cols {
		ids[i] = cols[i].ID
	}
	completions, err := h.console.CollegeCompletions(r.Context(), tx, ids)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	for i := range cols {
		cols[i].Completion = completions[cols[i].ID]
	}
	if cols == nil {
		cols = []CollegeRow{}
	}
	phttp.JSON(w, http.StatusOK, CollegesResponse{Colleges: cols, Total: total})
}

func (h *Handler) VerifyCollege(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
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

func (h *Handler) PublishCollege(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}
	var in struct {
		Published *bool `json:"published"`
	}
	if err := phttp.Decode(r, &in); err != nil || in.Published == nil {
		phttp.Error(w, http.StatusBadRequest, "published must be provided")
		return
	}
	if err := h.svc.PublishCollege(r.Context(), tx, email, id, *in.Published); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"published": *in.Published})
}

func (h *Handler) CorrectCollege(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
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
	email, ok := h.requireSuperAdmin(w, r)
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
	email, ok := h.requireSuperAdmin(w, r)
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

// parsePositiveInt reads an optional non-negative query int, returning fallback
// when absent or malformed. Bounds are enforced in the repository, not here.
func parsePositiveInt(r *http.Request, key string, fallback int) int {
	v := r.URL.Query().Get(key)
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < 0 {
		return fallback
	}
	return n
}

func (h *Handler) AuditLog(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	q := r.URL.Query()
	filter := AuditFilter{
		Limit:  parsePositiveInt(r, "limit", 100),
		Offset: parsePositiveInt(r, "offset", 0),
		Q:      q.Get("q"),
		Role:   q.Get("role"),
		Result: q.Get("result"),
	}
	entries, total, err := h.repo.ListAuditLog(r.Context(), tx, filter)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"audit_log": entries, "total": total})
}

// Applications handles GET /admin/applications — all applications (reference
// AdminArea applications tab L1471–1478).
func (h *Handler) Applications(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	apps, err := h.console.ListApplications(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"applications": apps})
}

// Payments handles GET /admin/payments — all payments (reference AdminArea
// payments tab L1479).
func (h *Handler) Payments(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	pays, err := h.console.ListPayments(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"payments": pays})
}

// CollegeDetail handles GET /admin/colleges/{id} — college detail + ARV +
// completion (reference AdminArea college detail modal L1491–1497).
func (h *Handler) CollegeDetail(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}
	detail, err := h.console.CollegeDetail(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, detail)
}

// RaiseQuestion handles POST /admin/questions {to_user_email, message}
// (reference L1436–1445).
func (h *Handler) RaiseQuestion(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	var body ConsoleServiceRequest
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.console.RaiseQuestion(r.Context(), tx, email, RaiseQuestionRequest{
		ToUserEmail: body.ToUserEmail,
		Message:     body.Message,
	}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Question sent."})
}

// ListQuestions handles GET /admin/questions — all admin/support questions.
func (h *Handler) ListQuestions(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	qs, err := h.console.ListQuestions(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"questions": qs})
}

// ConsoleServiceRequest is the wire body for admin console mutations. Kept
// inline (not in console.go) so the handler and service stay decoupled.
type ConsoleServiceRequest struct {
	ToUserEmail string `json:"to_user_email"`
	Message     string `json:"message"`
}

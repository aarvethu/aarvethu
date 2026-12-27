package guide

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/emailverify"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

type Handler struct {
	svc *Service
	// otpEmailSecret verifies the proof-only email verificationToken presented
	// by the anonymous "Ask a Guide" capture (user-directed 2026-10-13). Shared
	// with the session-mint bridge (OTP_EMAIL_SECRET); empty disables the check.
	otpEmailSecret string
	// proofs stores guide-college mapping proof files (R2); set by router.
	proofs proofStore
}

func NewHandler(s *Service, otpEmailSecret string) *Handler {
	return &Handler{svc: s, otpEmailSecret: otpEmailSecret}
}

func (h *Handler) Routes(r chi.Router) {
	r.Post("/landing/guide-request", h.CaptureLandingRequest)
	r.Post("/student/guide-requests", h.CreateRequest)
	r.Post("/student/guides/{id}/review", h.ReviewGuide)
	r.Post("/student/guides/{id}/verdict", h.StudentGuideVerdict)
	r.Post("/student/guides/{id}/access", h.SetAccess)
	r.Get("/student/guide", h.StudentGuide)
	r.Get("/student/guide/wallet", h.StudentWallet)
	r.Post("/student/guide/requests/{id}/cancel", h.CancelRequest)
	r.Post("/student/guide/requests/{id}/switch", h.SwitchGuide)
	r.Get("/student/guide-requests", h.StudentRequests)
	r.Route("/guide", func(r chi.Router) {
		r.Post("/leads/events", h.FireLead)
		r.Get("/leads", h.ListLeads)
		r.Get("/leads/acquired", h.AcquiredLeads)
		r.Post("/leads/{id}/acquire", h.AcquireLead)
		r.Post("/leads/{id}/contact", h.Contact)
		r.Get("/wallet", h.Wallet)
		r.Post("/wallet/topup", h.TopUp)
		r.Get("/profile", h.Profile)
		r.Patch("/profile", h.PatchProfile)
		r.Get("/crm", h.CRM)
		r.Get("/crm/{id}", h.CRMStudent)
		r.Post("/crm/{id}/stage", h.Stage)
		r.Patch("/crm/{id}/follow-up", h.FollowUp)
		r.Get("/crm/{id}/timeline", h.CRMTimeline)
		r.Post("/crm/{id}/notes", h.Note)
		r.Get("/crm/{id}/profile", h.CRMProfile)
		r.Post("/crm/{id}/notify-payment", h.NotifyPayment)
		r.Post("/crm/{id}/complete", h.CompleteRequest)
		r.Patch("/act-as/{studentId}/profile", h.ActAsProfile)
		r.Post("/act-as/{studentId}/applications", h.ActAsApplication)
		r.Get("/act-as/{studentId}/applications/{id}", h.ActAsApplicationDraft)
		r.Post("/act-as/{studentId}/eligibility", h.ActAsEligibility)
		r.Post("/act-as/{studentId}/applications/submit", h.ActAsSubmit)
		// V4.0 guide onboarding (migration 098).
		r.Get("/onboarding", h.Onboarding)
		r.Get("/kyc", h.GetGuideKYC)
		r.Post("/kyc", h.UploadGuideKYC)
		r.Post("/kyc/location", h.SaveGuideLocation)
		r.Post("/kyc/location/photo", h.UploadGuideLocationPhoto)
		r.Post("/agreement", h.AcceptGuideAgreement)
		r.Post("/verification/submit", h.SubmitGuideForReview)
	})
	// Partner college vouches for a guide (three-way review, migration 098).
	// Registered outside the /college subrouter, which belongs to the college
	// portal mount; the handler enforces the college role itself.
	r.Post("/guide-reviews", h.CollegeGuideVerdict)
	// Guide fee-concession offers (migration 099, V4.0 §08/§09). The college
	// handlers resolve the caller's own college scope; both are mounted here
	// because /college/* is owned by the catalog portal mount.
	r.Get("/guide/offers", h.GetGuideOffers)
	r.Post("/guide/offers", h.CreateGuideOffer)
	r.Post("/guide/offers/{id}/proof", h.UploadGuideOfferProof)
	r.Post("/guide/offers/{id}/withdraw", h.WithdrawGuideOffer)
	r.Get("/college/guide-offers", h.GetCollegeGuideOffers)
	r.Post("/college/guide-offers/{id}/verdict", h.CollegeGuideOfferVerdict)

	// College mappings (migration 103, V4.0 §05/§08) and the public approved
	// offer table a college profile shows.
	r.Get("/guide/college-mappings", h.GetGuideMappings)
	r.Post("/guide/college-mappings", h.CreateGuideMapping)
	r.Get("/college/guide-mappings", h.GetCollegeGuideMappings)
	r.Post("/college/guide-mappings/{id}/verdict", h.CollegeGuideMappingVerdict)
	// Multi-stage mapping workflow + unlisted-college requests (migration 152).
	r.Post("/guide/college-mappings/requests", h.CreateMappingRequest)
	r.Post("/guide/college-mappings/{id}/proof", h.UploadMappingProof)
	r.Post("/guide/college-mappings/{id}/reply", h.ReplyMapping)
	r.Post("/support/guide-mappings/{id}/review", h.SupportReviewMapping)
	r.Post("/admin/guide-mappings/{id}/decide", h.AdminDecideMapping)
	r.Post("/guide/unlisted-college-requests", h.CreateUnlistedRequest)
	r.Get("/guide/unlisted-college-requests", h.ListUnlistedRequests)
	r.Post("/support/unlisted-college-requests/{id}/review", h.SupportReviewUnlisted)
	r.Post("/admin/unlisted-college-requests/{id}/decide", h.AdminDecideUnlisted)
	r.Get("/guide-offers", h.PublicGuideOffers)
}

func identity(w http.ResponseWriter, r *http.Request, role string) (pgx.Tx, string, string, string, bool) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, 500, "no transaction")
		return nil, "", "", "", false
	}
	id, email, actual := pmw.GetUserID(r.Context()), pmw.GetEmail(r.Context()), pmw.GetRole(r.Context())
	if role == "" {
		if id == "" {
			phttp.Error(w, 401, "unauthorized")
			return nil, "", "", "", false
		}
	} else if !phttp.RequireRole(w, id, actual, role) {
		return nil, "", "", "", false
	}
	return tx, id, email, actual, true
}
func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	if err := phttp.Decode(r, v); err != nil {
		phttp.Error(w, 400, "invalid request body")
		return false
	}
	return true
}
func write(w http.ResponseWriter, status int, v any, err error) {
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, status, v)
}

// CaptureLandingRequest handles POST /landing/guide-request — the unauthenticated
// "Ask a Guide" landing capture. The body is capped at 4KB; the service validates
// every field. The response carries only {request_id, created} — never PII.
func (h *Handler) CaptureLandingRequest(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var in LandingRequestInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	// The honeypot stays silent (the service returns a benign success), so a bot
	// that trips it never learns that an email proof was required. Only a real
	// submission is checked, and only when the verification secret is set.
	if in.Website == "" && h.otpEmailSecret != "" {
		if err := emailverify.Verify(h.otpEmailSecret, in.EmailVerificationToken, in.Email, emailverify.PurposeLanding); err != nil {
			phttp.Error(w, http.StatusBadRequest, "email verification is required")
			return
		}
	}
	v, err := h.svc.CaptureLandingRequest(r.Context(), tx, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"request_id": v.RequestID, "created": v.Created})
}

func (h *Handler) FireLead(w http.ResponseWriter, r *http.Request) {
	tx, id, email, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	var in LeadEventRequest
	if !decode(w, r, &in) {
		return
	}
	name := email
	if u := pmw.GetEmail(r.Context()); u != "" {
		name = u
	}
	var display string
	_ = tx.QueryRow(r.Context(), `SELECT name FROM platform.users WHERE id=$1`, id).Scan(&display)
	if display != "" {
		name = display
	}
	v, err := h.svc.FireLead(r.Context(), tx, id, email, name, in)
	write(w, 201, v, err)
}
func (h *Handler) ListLeads(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Leads(r.Context(), tx, id, false)
	h.writeLeadList(w, r, tx, id, v, err)
}
func (h *Handler) AcquiredLeads(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Leads(r.Context(), tx, id, true)
	h.writeLeadList(w, r, tx, id, v, err)
}

// writeLeadList returns the lead list plus the Pilot Programme state, so the
// console can show the free standard-lead allowance (10/month) and the window
// end instead of a hardcoded limit.
func (h *Handler) writeLeadList(w http.ResponseWriter, r *http.Request, tx pgx.Tx, guideID string, leads []Lead, err error) {
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	freeUsed, _ := h.svc.FreeLeadsUsed(r.Context(), tx, guideID)
	policy, policyErr := h.svc.PilotPolicy(r.Context(), tx)
	if policyErr != nil || policy == nil {
		policy = &PilotPolicy{FreeLeadsLimit: 10}
	}
	write(w, 200, map[string]any{
		"leads":            leads,
		"count":            len(leads),
		"free_leads_used":  freeUsed,
		"free_leads_limit": policy.FreeLeadsLimit,
		"pilot_active":     policy.Active,
		"pilot_ends_at":    policy.EndsAt,
	}, nil)
}
func (h *Handler) AcquireLead(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.AcquireLead(r.Context(), tx, id, chi.URLParam(r, "id"))
	write(w, 200, v, err)
}
func (h *Handler) Contact(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in ContactRequest
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.RevealContact(r.Context(), tx, id, chi.URLParam(r, "id"), in.Kind)
	write(w, 200, map[string]any{"mobile": v, "kind": in.Kind}, err)
}
func (h *Handler) Wallet(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Wallet(r.Context(), tx, id)
	write(w, 200, v, err)
}
func (h *Handler) TopUp(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in TopUpRequest
	if !decode(w, r, &in) {
		return
	}
	b, t, err := h.svc.TopUp(r.Context(), tx, id, in.Credits)
	write(w, 200, map[string]any{"balance": b, "txn_id": t}, err)
}
func (h *Handler) StudentWallet(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	v, err := h.svc.Wallet(r.Context(), tx, id)
	write(w, 200, v, err)
}
func (h *Handler) Profile(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Profile(r.Context(), tx, id)
	write(w, 200, map[string]any{"profile": v}, err)
}
func (h *Handler) PatchProfile(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in GuideProfilePatch
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.UpdateProfile(r.Context(), tx, id, in)
	write(w, 200, map[string]any{"profile": v}, err)
}
func (h *Handler) CreateRequest(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	var in GuidanceRequestInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.RequestGuidanceForStudent(r.Context(), tx, id, in)
	write(w, 201, v, err)
}
func (h *Handler) StudentRequests(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	v, err := h.svc.Requests(r.Context(), tx, id, false)
	write(w, 200, map[string]any{"requests": v, "count": len(v)}, err)
}
func (h *Handler) CancelRequest(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	v, err := h.svc.CancelRequest(r.Context(), tx, id, chi.URLParam(r, "id"))
	write(w, 200, v, err)
}
func (h *Handler) SwitchGuide(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	v, err := h.svc.SwitchGuide(r.Context(), tx, id, chi.URLParam(r, "id"))
	write(w, 200, v, err)
}
func (h *Handler) CompleteRequest(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.CompleteRequest(r.Context(), tx, id, chi.URLParam(r, "id"))
	write(w, 200, v, err)
}
func (h *Handler) ReviewGuide(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	var in ReviewInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.ReviewGuide(r.Context(), tx, id, chi.URLParam(r, "id"), in)
	write(w, 201, v, err)
}
func (h *Handler) CRM(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.CRM(r.Context(), tx, id)
	write(w, 200, map[string]any{"students": v, "count": len(v)}, err)
}
func (h *Handler) CRMStudent(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, n, err := h.svc.CRMStudent(r.Context(), tx, id, chi.URLParam(r, "id"))
	write(w, 200, map[string]any{"student": v, "notes": n}, err)
}
func (h *Handler) Stage(w http.ResponseWriter, r *http.Request) {
	tx, id, email, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in StageInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.MoveStage(r.Context(), tx, id, email, chi.URLParam(r, "id"), in.Stage, in.NextFollowUpAt, in.Reason)
	write(w, 200, v, err)
}
func (h *Handler) FollowUp(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in FollowUpInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.SetFollowUp(r.Context(), tx, id, chi.URLParam(r, "id"), in.NextFollowUpAt, in.Reason)
	write(w, 200, v, err)
}
func (h *Handler) CRMTimeline(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Timeline(r.Context(), tx, id, chi.URLParam(r, "id"))
	write(w, 200, map[string]any{"entries": v}, err)
}
func (h *Handler) Note(w http.ResponseWriter, r *http.Request) {
	tx, id, email, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in NoteInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.AddNote(r.Context(), tx, id, email, chi.URLParam(r, "id"), in.Kind, in.Text)
	write(w, 201, v, err)
}
func (h *Handler) CRMProfile(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	c, _, err := h.svc.CRMStudent(r.Context(), tx, id, chi.URLParam(r, "id"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	v, err := h.svc.StudentProfile(r.Context(), tx, c.StudentID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	var body any
	if json.Unmarshal(v, &body) != nil {
		body = map[string]any{}
	}
	phttp.JSON(w, 200, map[string]any{"profile": body})
}
func (h *Handler) ActAsProfile(w http.ResponseWriter, r *http.Request) {
	tx, _, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in ActAsProfileInput
	if !decode(w, r, &in) {
		return
	}
	err := h.svc.UpdateStudentProfile(r.Context(), tx, chi.URLParam(r, "studentId"), in)
	write(w, 200, map[string]any{"status": "ok"}, err)
}
func (h *Handler) ActAsApplication(w http.ResponseWriter, r *http.Request) {
	tx, _, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in ActAsDraftInput
	if !decode(w, r, &in) {
		return
	}
	id, err := h.svc.UpsertDraft(r.Context(), tx, chi.URLParam(r, "studentId"), in)
	write(w, 200, map[string]any{"id": id}, err)
}
func (h *Handler) ActAsApplicationDraft(w http.ResponseWriter, r *http.Request) {
	tx, _, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Draft(r.Context(), tx, chi.URLParam(r, "studentId"), chi.URLParam(r, "id"))
	write(w, 200, map[string]any{"application": v}, err)
}
func (h *Handler) ActAsEligibility(w http.ResponseWriter, r *http.Request) {
	tx, _, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in EligibilityInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.CheckActAsEligibility(r.Context(), tx, chi.URLParam(r, "studentId"), in)
	write(w, 200, v, err)
}
func (h *Handler) ActAsSubmit(w http.ResponseWriter, r *http.Request) {
	tx, guideID, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in ActAsSubmitInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.SubmitActAsApplication(r.Context(), tx, guideID, chi.URLParam(r, "studentId"), in)
	write(w, 201, v, err)
}
func (h *Handler) NotifyPayment(w http.ResponseWriter, r *http.Request) {
	tx, id, email, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in NotifyPaymentInput
	if !decode(w, r, &in) {
		return
	}
	err := h.svc.NotifyPayment(r.Context(), tx, id, email, chi.URLParam(r, "id"), in.ApplicationID)
	write(w, 200, map[string]any{"notified": true}, err)
}
func (h *Handler) StudentGuide(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	v, err := h.svc.StudentDashboard(r.Context(), tx, id)
	write(w, 200, v, err)
}
func (h *Handler) SetAccess(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	var in AccessInput
	if !decode(w, r, &in) {
		return
	}
	err := h.svc.SetAccess(r.Context(), tx, id, chi.URLParam(r, "id"), in.Grant)
	write(w, 200, map[string]any{"granted": in.Grant}, err)
}

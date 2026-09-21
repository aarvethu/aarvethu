package guide

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

type Handler struct{ svc *Service }

func NewHandler(s *Service) *Handler { return &Handler{svc: s} }

func (h *Handler) Routes(r chi.Router) {
	r.Get("/guides", h.ListGuides)
	r.Get("/guides/{id}", h.GetGuide)
	r.Post("/guides/{id}/requests", h.CreateRequest)
	r.Post("/student/guides/{id}/review", h.ReviewGuide)
	r.Post("/student/guides/{id}/access", h.SetAccess)
	r.Get("/student/guide", h.StudentGuide)
	r.Get("/student/guide/wallet", h.StudentWallet)
	r.Post("/student/guide/wallet/topup", h.StudentTopUp)
	r.Post("/student/guide/requests/{id}/cancel", h.CancelRequest)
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
		r.Get("/requests", h.GuideRequests)
		r.Post("/requests/{id}/accept", h.AcceptRequest)
		r.Post("/requests/{id}/reject", h.RejectRequest)
		r.Get("/crm", h.CRM)
		r.Get("/crm/{id}", h.CRMStudent)
		r.Post("/crm/{id}/stage", h.Stage)
		r.Post("/crm/{id}/notes", h.Note)
		r.Get("/crm/{id}/profile", h.CRMProfile)
		r.Post("/crm/{id}/notify-payment", h.NotifyPayment)
		r.Post("/crm/{id}/complete", h.CompleteRequest)
		r.Patch("/act-as/{studentId}/profile", h.ActAsProfile)
		r.Post("/act-as/{studentId}/applications", h.ActAsApplication)
		r.Get("/act-as/{studentId}/applications/{id}", h.ActAsApplicationDraft)
		r.Post("/act-as/{studentId}/eligibility", h.ActAsEligibility)
		r.Post("/act-as/{studentId}/applications/submit", h.ActAsSubmit)
	})
}

func identity(w http.ResponseWriter, r *http.Request, role string) (pgx.Tx, string, string, string, bool) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, 500, "no transaction")
		return nil, "", "", "", false
	}
	id, email, actual := pmw.GetUserID(r.Context()), pmw.GetEmail(r.Context()), pmw.GetRole(r.Context())
	if id == "" {
		phttp.Error(w, 401, "unauthorized")
		return nil, "", "", "", false
	}
	if role != "" && actual != role {
		phttp.Error(w, 403, role+" role required")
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
	write(w, 200, map[string]any{"leads": v, "count": len(v)}, err)
}
func (h *Handler) AcquiredLeads(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Leads(r.Context(), tx, id, true)
	write(w, 200, map[string]any{"leads": v, "count": len(v)}, err)
}
func (h *Handler) AcquireLead(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.AcquireLead(r.Context(), tx, id, chi.URLParam(r, "id"))
	write(w, 200, map[string]any{"balance": v}, err)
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
func (h *Handler) StudentTopUp(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	var in TopUpRequest
	if !decode(w, r, &in) {
		return
	}
	b, txn, err := h.svc.TopUp(r.Context(), tx, id, in.Credits)
	write(w, 200, map[string]any{"balance": b, "txn_id": txn}, err)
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
func (h *Handler) ListGuides(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, 500, "no transaction")
		return
	}
	v, err := h.svc.PublicGuides(r.Context(), tx)
	write(w, 200, map[string]any{"guides": v, "count": len(v)}, err)
}
func (h *Handler) GetGuide(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, 500, "no transaction")
		return
	}
	v, err := h.svc.Profile(r.Context(), tx, chi.URLParam(r, "id"))
	write(w, 200, map[string]any{"guide": v}, err)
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
	v, err := h.svc.RequestGuidance(r.Context(), tx, id, chi.URLParam(r, "id"), in)
	write(w, 201, v, err)
}
func (h *Handler) GuideRequests(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	v, err := h.svc.Requests(r.Context(), tx, id, true)
	write(w, 200, map[string]any{"requests": v, "count": len(v)}, err)
}
func (h *Handler) StudentRequests(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	v, err := h.svc.Requests(r.Context(), tx, id, false)
	write(w, 200, map[string]any{"requests": v, "count": len(v)}, err)
}
func (h *Handler) decide(w http.ResponseWriter, r *http.Request, d string) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in DecisionInput
	if !decode(w, r, &in) {
		return
	}
	v, err := h.svc.DecideRequest(r.Context(), tx, id, chi.URLParam(r, "id"), d, in.GuideNote)
	write(w, 200, v, err)
}
func (h *Handler) AcceptRequest(w http.ResponseWriter, r *http.Request) { h.decide(w, r, "accepted") }
func (h *Handler) RejectRequest(w http.ResponseWriter, r *http.Request) { h.decide(w, r, "rejected") }
func (h *Handler) CancelRequest(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "student")
	if !ok {
		return
	}
	v, err := h.svc.CancelRequest(r.Context(), tx, id, chi.URLParam(r, "id"))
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
	v, err := h.svc.MoveStage(r.Context(), tx, id, email, chi.URLParam(r, "id"), in.Stage)
	write(w, 200, v, err)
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
	v, err := h.svc.AddNote(r.Context(), tx, id, email, chi.URLParam(r, "id"), in.Text)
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

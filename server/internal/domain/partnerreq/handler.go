// handler.go — HTTP handlers for the partner-request intake.
//
// Routes (mounted under /api):
//
//	POST   /partner-requests              public capture (unauthenticated)
//	GET    /admin/partner-requests        admin intake queue (kind/status filters)
//	PATCH  /admin/partner-requests/{id}   admin triage decision
//
// The public capture is CSRF-exempt and unauthenticated (see middleware
// IsIdentitySelfAuthPath) — bounded by the strict/IP rate limiter, a 4KB body
// cap and a honeypot. Every admin route is admin-only (enforced here and again
// by RLS — trust rule §3.4).
package partnerreq

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/platform/emailverify"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the partner-request HTTP handler dependencies.
type Handler struct {
	svc *Service
	// otpEmailSecret authenticates the proof-only email verification token
	// (OTP_EMAIL_SECRET, shared with the Vercel verify handler). Empty disables
	// enforcement for local/dev setups.
	otpEmailSecret string
}

func NewHandler(svc *Service, otpEmailSecret string) *Handler {
	return &Handler{svc: svc, otpEmailSecret: otpEmailSecret}
}

// Routes registers the partner-request routes (mounted under /api).
func (h *Handler) Routes(r chi.Router) {
	r.Post("/partner-requests", h.Capture)
	r.Post("/partner-applications", h.Apply)
	r.Post("/partner-applications/resubmit", h.Resubmit)
	r.Post("/partner-invites/redeem", h.Redeem)
	r.Route("/admin/partner-requests", func(r chi.Router) {
		r.Get("/", h.AdminList)
		r.Patch("/{id}", h.Decide)
		r.Post("/{id}/request-correction", h.RequestCorrection)
		r.Post("/{id}/resend-invite", h.ResendInvite)
	})
	r.Route("/admin/partner-applications", func(r chi.Router) {
		r.Get("/", h.AdminListApplications)
		r.Get("/{id}", h.AdminGetApplication)
		r.Patch("/{id}", h.AdminDecideApplication)
		r.Post("/{id}/request-correction", h.AdminRequestApplicationCorrection)
	})
}

// Capture handles POST /api/partner-requests — the public lightweight intake.
// The body is capped at 4KB; the service validates every field. The response
// carries only {id, created} — never PII.
func (h *Handler) Capture(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var in CreateInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	// Mailbox proof (user-directed 2026-10-13): this is the only public capture
	// with a real, acted-on email, so the HMAC-signed token is required. The
	// honeypot stays silent — a bot that trips it gets the benign success before
	// any proof check, so it never learns an email proof was required. The check
	// is active only when the shared OTP_EMAIL_SECRET is configured.
	if strings.TrimSpace(in.Trap) == "" && h.otpEmailSecret != "" {
		if err := emailverify.Verify(h.otpEmailSecret, in.EmailVerificationToken, in.Email, emailverify.PurposePartnerRequest); err != nil {
			phttp.Error(w, http.StatusBadRequest, "email verification is required")
			return
		}
	}
	res, err := h.svc.Capture(r.Context(), tx, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, res)
}

// AdminList handles GET /api/admin/partner-requests?kind=&status=.
func (h *Handler) AdminList(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	requests, err := h.svc.List(r.Context(), pmw.GetTx(r.Context()),
		r.URL.Query().Get("kind"), r.URL.Query().Get("status"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"requests": requests, "count": len(requests)})
}

// Decide handles PATCH /api/admin/partner-requests/{id}.
func (h *Handler) Decide(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var in DecisionInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	updated, err := h.svc.Decide(r.Context(), pmw.GetTx(r.Context()), email, chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"request": updated, "message": "Partner request updated."})
}

// RequestCorrection handles POST /api/admin/partner-requests/{id}/request-correction.
func (h *Handler) RequestCorrection(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var in CorrectionInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	updated, err := h.svc.RequestCorrection(r.Context(), pmw.GetTx(r.Context()), email, chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"request": updated, "message": "Correction requested."})
}

// ResendInvite handles POST /api/admin/partner-requests/{id}/resend-invite.
func (h *Handler) ResendInvite(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	inv, _, err := h.svc.ResendInvite(r.Context(), pmw.GetTx(r.Context()), email, chi.URLParam(r, "id"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"invite": inv, "message": "Invitation queued for resend."})
}

// requireAdmin verifies the caller holds the admin role (support is not
// sufficient — partner intake is Super-Admin-managed).
func (h *Handler) requireAdmin(w http.ResponseWriter, r *http.Request) (string, bool) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return "", false
	}
	email := pmw.GetEmail(r.Context())
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "admin") {
		return "", false
	}
	return email, true
}
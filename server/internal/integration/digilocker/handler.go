// handler.go — HTTP handler for the DigiLocker placeholder endpoint.
//
// Route (mounted under /api):
//
//	POST /api/digilocker/connect   fetch simulated 10th/12th certificates
//
// This is the documented dev fallback (AGENTS.md §3.2): while
// DIGILOCKER_CLIENT_ID is empty, the service runs in mock mode and returns the
// same document shapes the reference prototype's sandbox DigiLocker button
// produces. When real credentials are provided, the real API path (TODO P4) is
// used instead — this handler is the single entry point for both, so the
// client never needs to know which mode is active.
//
// Traceability: ARCHITECTURE.md §14 admissions flow (DigiLocker auto-fill of
// 10th/12th marks) + server-architecture.md §9. No DB writes — the placeholder
// only returns simulated data; real OAuth + document fetch/storage lands in P4.
package digilocker

import (
	"net/http"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the DigiLocker HTTP handler dependencies.
type Handler struct {
	svc *Service
}

// NewHandler creates the DigiLocker handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// Routes registers the DigiLocker routes (called within the /api group).
func (h *Handler) Routes(r interface {
	Get(string, http.HandlerFunc)
	Post(string, http.HandlerFunc)
}) {
	r.Post("/digilocker/connect", h.Connect)
	r.Get("/digilocker/status", h.Status)
}

// Status handles GET /api/digilocker/status — the active integration mode
// (mock | sandbox | production) so the client can render the honest Demo
// Sandbox tag or the full trust badge without guessing. Authenticated only
// (any role); no DB access.
func (h *Handler) Status(w http.ResponseWriter, r *http.Request) {
	if pmw.GetEmail(r.Context()) == "" {
		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	mode := h.svc.Mode()
	label := "DigiLocker"
	switch mode {
	case "production":
		label = "Secured by DigiLocker · API Setu"
	case "sandbox":
		label = "DigiLocker Sandbox"
	default:
		label = "Demo DigiLocker Sandbox"
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"mode": mode, "label": label})
}

// Connect handles POST /api/digilocker/connect.
// Student-only. Fetches both the 10th and 12th certificates and returns them
// plus the active mode (mock | sandbox | production), so the client can render
// the reference's auto-fill behavior without knowing the underlying mode.
func (h *Handler) Connect(w http.ResponseWriter, r *http.Request) {
	role := pmw.GetRole(r.Context())
	email := pmw.GetEmail(r.Context())
	if email == "" {
		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	if role != "student" {
		phttp.Error(w, http.StatusForbidden, "student role required")
		return
	}

	ctx := r.Context()
	tenth, err := h.svc.FetchDocument(ctx, "tenth")
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	twelfth, err := h.svc.FetchDocument(ctx, "twelfth")
	if err != nil {
		phttp.WriteError(w, err)
		return
	}

	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"mode":   h.svc.Mode(),
		"tenth":  tenth,
		"twelfth": twelfth,
	})
}

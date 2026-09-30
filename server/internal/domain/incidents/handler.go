package incidents

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/platform/config"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler serves the public client-report endpoint. Admin console routes live
// in internal/admin (they need the admin role gate); this handler owns only
// POST /api/incidents, which is unauthenticated by design so an anonymous
// crash can still be reported.
type Handler struct {
	svc          *Service
	rateCfg      config.RateLimitConfig
	maxBodyBytes int
}

// NewHandler builds the public incident handler.
func NewHandler(svc *Service, rateCfg config.RateLimitConfig, maxBodyBytes int) *Handler {
	if maxBodyBytes <= 0 {
		maxBodyBytes = 8 * 1024
	}
	return &Handler{svc: svc, rateCfg: rateCfg, maxBodyBytes: maxBodyBytes}
}

// Routes registers POST /incidents (mounted under /api).
func (h *Handler) Routes(r chi.Router) {
	r.Post("/incidents", h.Report)
}

// Report handles POST /api/incidents — a bounded, sanitized, deduplicated
// client crash report. The endpoint is CSRF/Auth exempt (see IsIdentitySelfAuthPath)
// and strict-rate-limited, and the body is hard-capped before decode.
func (h *Handler) Report(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, int64(h.maxBodyBytes))
	var in ReportInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	code, err := h.svc.Report(r.Context(), in, ReportMeta{
		ClientIP:      pmw.ClientIP(r, h.rateCfg),
		UserAgent:     r.UserAgent(),
		UserID:        pmw.GetUserID(r.Context()),
		UserRole:      pmw.GetRole(r.Context()),
		CollegeID:     pmw.GetCollegeID(r.Context()),
		CorrelationID: pmw.GetRequestID(r.Context()),
	})
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusAccepted, map[string]string{
		"incident_id": code,
		"request_id":  pmw.GetRequestID(r.Context()),
	})
}

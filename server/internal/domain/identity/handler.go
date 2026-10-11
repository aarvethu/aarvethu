// Package identity — HTTP handler.
// Routes: POST /auth/register, /login, /email/check, /otp/request, /otp/verify,
// /refresh, /logout, GET /auth/me.
package identity

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/platform/config"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the identity HTTP handler dependencies.
type Handler struct {
	svc          *Service
	isProduction bool
	rateCfg      config.RateLimitConfig
}

func NewHandler(svc *Service, isProduction bool, rateCfg config.RateLimitConfig) *Handler {
	return &Handler{svc: svc, isProduction: isProduction, rateCfg: rateCfg}
}

// Register handles POST /auth/register.
func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	var req RegisterRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()

	user, access, refresh, err := h.svc.Register(r.Context(), tx, req, ip, ua)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}

	// Issue CSRF token for the new session
	pmw.IssueCSRFToken(w, h.isProduction)

	// Set auth cookies
	h.svc.SetAuthCookies(w, access, refresh, h.svc.cfg.RefreshTTL, h.isProduction)

	phttp.JSON(w, http.StatusCreated, AuthResponse{User: *user})
}

// Login handles POST /auth/login.
func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	var req LoginRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()

	user, access, refresh, err := h.svc.Login(r.Context(), tx, req, ip, ua)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}

	// Issue CSRF token
	pmw.IssueCSRFToken(w, h.isProduction)

	// Set auth cookies (refresh MaxAge matches the session's remember-me TTL)
	h.svc.SetAuthCookies(w, access, refresh, h.svc.loginRefreshTTL(req), h.isProduction)

	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// RequestOTP handles POST /auth/otp/request — student OTP-login initiation
// (dev-mock, non-production only; no SMS sent).
func (h *Handler) RequestOTP(w http.ResponseWriter, r *http.Request) {
	var req OTPRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	if err := h.svc.RequestOTP(r.Context(), req.Mobile); err != nil {
		phttp.WriteError(w, err)
		return
	}

	phttp.JSON(w, http.StatusOK, map[string]string{"status": "sent"})
}

// VerifyOTP handles POST /auth/otp/verify — exchanges a submitted mobile+OTP
// for a student session (dev-mock, non-production only).
func (h *Handler) VerifyOTP(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	var req OTPVerifyRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()

	user, access, refresh, err := h.svc.VerifyOTP(r.Context(), tx, req, ip, ua)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}

	// Issue CSRF token + auth cookies (refresh MaxAge matches the remember-me
	// TTL) — mirrors Login.
	pmw.IssueCSRFToken(w, h.isProduction)
	h.svc.SetAuthCookies(w, access, refresh, h.svc.otpLoginRefreshTTL(req), h.isProduction)

	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// Refresh handles POST /auth/refresh.
func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	// Read refresh token from cookie
	cookie, err := r.Cookie("aarvethu_rt")
	if err != nil || cookie.Value == "" {
		phttp.Error(w, http.StatusUnauthorized, "no refresh token")
		return
	}

	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()

	user, access, refresh, err := h.svc.Refresh(r.Context(), tx, cookie.Value, ip, ua)
	if err != nil {
		var apiErr *phttp.APIError
		if errors.As(err, &apiErr) && apiErr.Status == http.StatusUnauthorized {
			// A rotated, expired, or revoked refresh token cannot recover this
			// browser session. Remove both cookies so the client does not retry a
			// dead session forever.
			ClearAuthCookies(w, h.isProduction)
		}
		phttp.WriteError(w, err)
		return
	}

	// Re-issue CSRF token (keeps the csrf cookie alive as the session rolls) +
	// rotate cookies. Mirrors Login/VerifyOTP.
	pmw.IssueCSRFToken(w, h.isProduction)
	h.svc.SetAuthCookies(w, access, refresh, h.svc.cfg.RefreshTTL, h.isProduction)

	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// Logout handles POST /auth/logout.
func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	cookie, err := r.Cookie("aarvethu_rt")
	if err == nil && cookie.Value != "" {
		_ = h.svc.Logout(r.Context(), tx, cookie.Value)
	}

	ClearAuthCookies(w, h.isProduction)
	phttp.NoContent(w)
}

// Me handles GET /auth/me — returns the authenticated user's profile.
func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	userID := pmw.GetUserID(r.Context())
	if userID == "" {
		phttp.Error(w, http.StatusUnauthorized, "not authenticated")
		return
	}

	user, err := h.svc.repo.GetUserByID(r.Context(), tx, userID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			phttp.Error(w, http.StatusUnauthorized, "not authenticated")
			return
		}
		phttp.WriteError(w, err)
		return
	}

	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// CheckEmail handles POST /auth/email/check — the pre-login, pre-credential
// email existence probe used by the /login partner flow to branch between
// "reveal password box" (registered) and "open partner registration" (new).
// Mirrors VerifyOTP's pre-session tx usage.
func (h *Handler) CheckEmail(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	var req EmailCheckRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	registered, err := h.svc.CheckEmailRegistered(r.Context(), tx, req.Email, req.Role)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}

	phttp.JSON(w, http.StatusOK, EmailCheckResponse{Registered: registered})
}

// RequestEmailOTP handles POST /auth/email/otp/request.
func (h *Handler) RequestEmailOTP(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	var req EmailOTPRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.svc.RequestEmailOTP(r.Context(), tx, req); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "sent"})
}

// VerifyEmailOTP handles POST /auth/email/otp/verify.
func (h *Handler) VerifyEmailOTP(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	var req EmailOTPVerifyRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()
	user, access, refresh, err := h.svc.VerifyEmailOTP(r.Context(), tx, req, ip, ua)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	pmw.IssueCSRFToken(w, h.isProduction)
	h.svc.SetAuthCookies(w, access, refresh, h.svc.rememberTTL(req.RememberMe), h.isProduction)
	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// StaffLogin handles POST /auth/staff/login — the isolated staff portals.
func (h *Handler) StaffLogin(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	var req StaffLoginRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()
	user, access, refresh, err := h.svc.StaffLogin(r.Context(), tx, req, ip, ua)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	pmw.IssueCSRFToken(w, h.isProduction)
	h.svc.SetAuthCookies(w, access, refresh, h.svc.rememberTTL(req.RememberMe), h.isProduction)
	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// StudentMobileRequest handles POST /auth/student/mobile/request.
func (h *Handler) StudentMobileRequest(w http.ResponseWriter, r *http.Request) {
	var req StudentMobileVerifyRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.svc.RequestStudentMobile(r.Context(), req.Mobile); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "sent"})
}

// StudentMobileVerify handles POST /auth/student/mobile/verify — authenticated
// student only; records the mobile and rolls the tokens so the gate clears.
func (h *Handler) StudentMobileVerify(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "student") {
		return
	}
	var req StudentMobileVerifyRequest
	if err := phttp.Decode(r, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	user, access, refresh, ttl, err := h.svc.VerifyStudentMobile(
		r.Context(), tx, pmw.GetUserID(r.Context()), req.Mobile, req.OTP,
		pmw.ClientIP(r, h.rateCfg), r.UserAgent())
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	pmw.IssueCSRFToken(w, h.isProduction)
	h.svc.SetAuthCookies(w, access, refresh, ttl, h.isProduction)
	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// Routes registers the identity routes on the chi router.
func (h *Handler) Routes(r chi.Router) {
	r.Route("/auth", func(r chi.Router) {
		r.Post("/register", h.Register)
		r.Post("/login", h.Login)
		r.Post("/email/check", h.CheckEmail)
		r.Post("/email/otp/request", h.RequestEmailOTP)
		r.Post("/email/otp/verify", h.VerifyEmailOTP)
		r.Post("/staff/login", h.StaffLogin)
		r.Post("/otp/request", h.RequestOTP)
		r.Post("/otp/verify", h.VerifyOTP)
		r.Post("/refresh", h.Refresh)
		r.Post("/logout", h.Logout)
		r.Get("/me", h.Me)
	})
	// Student mobile verification — authenticated (not a self-auth path: the
	// caller already holds an email-OTP session) but registered here because it
	// re-issues identity tokens. Mounted under /auth to avoid colliding with the
	// student domain's /student subtree.
	r.Post("/auth/student/mobile/request", h.StudentMobileRequest)
	r.Post("/auth/student/mobile/verify", h.StudentMobileVerify)
}

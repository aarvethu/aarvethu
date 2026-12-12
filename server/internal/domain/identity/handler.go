// Package identity — HTTP handler.
// Routes: POST /auth/register, /email/check, /email/otp/mint,
// /google/mint, /student/mobile/{request,verify}, /refresh,
// /logout, GET /auth/me. Staff (admin/support) authenticate through the same
// /auth/email/otp/mint bridge as everyone else — there is no password route.
package identity

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/emailverify"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the identity HTTP handler dependencies.
type Handler struct {
	svc          *Service
	isProduction bool
	rateCfg      config.RateLimitConfig
	// otpEmailSecret authenticates the internal /auth/email/otp/mint bridge
	// (OTP_EMAIL_SECRET, shared with the Vercel OTP handler). Empty disables
	// the bridge with 503.
	otpEmailSecret string
}

func NewHandler(svc *Service, isProduction bool, rateCfg config.RateLimitConfig, otpEmailSecret string) *Handler {
	return &Handler{svc: svc, isProduction: isProduction, rateCfg: rateCfg, otpEmailSecret: otpEmailSecret}
}

// Register handles POST /auth/register. It creates the account + role profile
// stubs but mints NO session — the new user must complete the shared email-OTP
// (guide/college) or Google (student) sign-in. Registration stays an anonymous
// pre-session route, so it remains CSRF/Auth-exempt.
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

	if err := h.verifyProofTokens(req); err != nil {
		phttp.WriteError(w, err)
		return
	}

	user, err := h.svc.Register(r.Context(), tx, req)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}

	phttp.JSON(w, http.StatusCreated, AuthResponse{User: *user})
}

// verifyProofTokens enforces server-side mailbox proof for the roles whose
// registration email is a contact we will act on (user-directed 2026-10-13,
// trust rule §3.4). It closes the "the client said verified, trust me" hole: the
// client presents a short-lived HMAC token minted only after the OTP confirm
// route proved the mailbox, and the handler recomputes the HMAC here.
//
// Enforcement follows the shared OTP_EMAIL_SECRET (also the mint-bridge secret):
// when it is unset (some local/dev setups) the check is skipped.
func (h *Handler) verifyProofTokens(req RegisterRequest) error {
	if h.otpEmailSecret == "" {
		return nil
	}
	switch req.Role {
	case "guide":
		if err := emailverify.Verify(h.otpEmailSecret, req.EmailVerificationToken, req.Email, emailverify.PurposeGuideRegister); err != nil {
			return phttp.NewBadRequest("please verify your email before continuing")
		}
	case "college":
		if err := emailverify.Verify(h.otpEmailSecret, req.EmailVerificationToken, req.Email, emailverify.PurposeCollegeLogin); err != nil {
			return phttp.NewBadRequest("please verify your portal login email before continuing")
		}
		if err := emailverify.Verify(h.otpEmailSecret, req.OfficialEmailVerificationToken, req.OfficialEmail, emailverify.PurposeCollegeOfficial); err != nil {
			return phttp.NewBadRequest("please verify the official email before continuing")
		}
		// The representative email is optional; verify it only when supplied.
		if req.RepEmail != "" {
			if err := emailverify.Verify(h.otpEmailSecret, req.RepEmailVerificationToken, req.RepEmail, emailverify.PurposeCollegeRep); err != nil {
				return phttp.NewBadRequest("please verify the representative email before continuing")
			}
		}
	}
	return nil
}

// RequestOTP and VerifyOTP (legacy mobile+OTP_DEV_CODE student login) were
// removed with the email-OTP rework (user-directed, 2026-10-11).

// Refresh handles POST /auth/refresh.
//
// The refresh token arrives in the aarvethu_rt httpOnly cookie for the browser.
// The native mobile app presents it as Authorization: Bearer (it has no cookie
// jar) and needs the rotated tokens back in the JSON body, exactly like
// MintResponse, so the secure-store grant stays in sync. The browser cookie
// response is byte-identical to before.
func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	bearer := pmw.BearerToken(r)
	refreshToken := ""
	if bearer != "" {
		refreshToken = bearer
	} else if cookie, err := r.Cookie("aarvethu_rt"); err == nil && cookie.Value != "" {
		refreshToken = cookie.Value
	}
	if refreshToken == "" {
		phttp.Error(w, http.StatusUnauthorized, "no refresh token")
		return
	}

	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()

	user, access, refresh, err := h.svc.Refresh(r.Context(), tx, refreshToken, ip, ua)
	if err != nil {
		var apiErr *phttp.APIError
		if errors.As(err, &apiErr) && apiErr.Status == http.StatusUnauthorized {
			// A rotated, expired, or revoked refresh token cannot recover this
			// browser session. Clear the cookies so the browser does not retry a
			// dead session forever (a bearer client clears its own store on the
			// 401 and stops).
			if bearer == "" {
				ClearAuthCookies(w, h.isProduction)
			}
		}
		phttp.WriteError(w, err)
		return
	}

	// Bearer client: hand back the rotated grant in the body, no cookie churn.
	if bearer != "" {
		phttp.JSON(w, http.StatusOK, MintResponse{User: *user, AccessToken: access, RefreshToken: refresh})
		return
	}

	// Re-issue CSRF token (keeps the csrf cookie alive as the session rolls) +
	// rotate cookies. Mirrors EmailOTPMint/GoogleMint.
	pmw.IssueCSRFToken(w, h.isProduction, h.svc.cfg.RefreshTTL)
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

// EmailOTPMint handles POST /auth/email/otp/mint — the internal bridge the
// Vercel OTP verify handler calls after consuming a valid code. It is
// authenticated by an HMAC-SHA256 signature over the raw request body using the
// shared OTP_EMAIL_SECRET (header X-Internal-Signature) plus a fresh
// X-Internal-Timestamp. It is never a browser-callable route: the CSRF/Auth
// middleware bypasses it only because it carries its own cryptographic proof.
func (h *Handler) EmailOTPMint(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	body, ok := h.verifyBridgeSignature(w, r)
	if !ok {
		return
	}

	var req EmailOTPMintRequest
	if err := json.Unmarshal(body, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()
	// Sessions are always-long (user-directed 2026-10-13): rememberMe is
	// deprecated and ignored — every mint uses the full RefreshTTL.
	_ = req.RememberMe
	// The QA bypass is trusted only for the allowlisted accounts: the Vercel
	// handler proves the code, this bridge re-proves the account is one of the
	// five seeded QA identities and that the operator enabled the flag. The
	// refusal carries a code so the Vercel side logs QA_BYPASS_REFUSED instead
	// of a bare GO_BRIDGE_403 — a flag missing on Render (a different dashboard
	// from Vercel's) was indistinguishable from any other 403 (2026-12-08).
	if req.QATestBypass && !h.svc.QAAllowsEmail(req.Email) {
		phttp.JSON(w, http.StatusForbidden, map[string]any{
			"error": "qa test bypass not permitted for this account",
			"code":  "QA_BYPASS_REFUSED",
		})
		return
	}
	user, access, refresh, err := h.svc.MintEmailSession(r.Context(), tx, req.Email, req.Role, ip, ua)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	pmw.IssueCSRFToken(w, h.isProduction, h.svc.cfg.RefreshTTL)
	h.svc.SetAuthCookies(w, access, refresh, h.svc.cfg.RefreshTTL, h.isProduction)
	phttp.JSON(w, http.StatusOK, MintResponse{User: *user, AccessToken: access, RefreshToken: refresh})
}

// GoogleMint handles POST /auth/google/mint — the internal bridge the Vercel
// Google mint handler calls after verifying a Google ID token (user-directed,
// 2026-10-12). It shares the HMAC-SHA256 raw-body bridge authentication with
// EmailOTPMint (OTP_EMAIL_SECRET + X-Internal-Timestamp) and is student-only.
func (h *Handler) GoogleMint(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	body, ok := h.verifyBridgeSignature(w, r)
	if !ok {
		return
	}

	var req GoogleMintRequest
	if err := json.Unmarshal(body, &req); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	ip := pmw.ClientIP(r, h.rateCfg)
	ua := r.UserAgent()
	// Sessions are always-long (user-directed 2026-10-13): rememberMe is
	// deprecated and ignored — every mint uses the full RefreshTTL.
	_ = req.RememberMe
	user, access, refresh, err := h.svc.MintGoogleSession(r.Context(), tx, req.GoogleSub, req.Email, ip, ua)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	pmw.IssueCSRFToken(w, h.isProduction, h.svc.cfg.RefreshTTL)
	h.svc.SetAuthCookies(w, access, refresh, h.svc.cfg.RefreshTTL, h.isProduction)
	phttp.JSON(w, http.StatusOK, MintResponse{User: *user, AccessToken: access, RefreshToken: refresh})
}

// verifyBridgeSignature authenticates an internal server-to-server bridge call:
// a fresh X-Internal-Timestamp plus an HMAC-SHA256 over the raw (≤4KB) body
// using the shared OTP_EMAIL_SECRET. It writes the error response and returns
// ok=false on any failure. Both /auth/email/otp/mint and /auth/google/mint share
// this proof; the browser never holds the secret.
func (h *Handler) verifyBridgeSignature(w http.ResponseWriter, r *http.Request) ([]byte, bool) {
	if h.otpEmailSecret == "" {
		phttp.Error(w, http.StatusServiceUnavailable, "auth bridge is not configured")
		return nil, false
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, 4096))
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return nil, false
	}

	tsSecs, err := strconv.ParseInt(r.Header.Get("X-Internal-Timestamp"), 10, 64)
	if err != nil || time.Since(time.Unix(tsSecs, 0)) > 5*time.Minute || time.Until(time.Unix(tsSecs, 0)) > 5*time.Minute {
		phttp.Error(w, http.StatusUnauthorized, "stale or missing bridge signature")
		return nil, false
	}
	mac := hmac.New(sha256.New, []byte(h.otpEmailSecret))
	mac.Write(body)
	want := hex.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(r.Header.Get("X-Internal-Signature")), []byte(want)) {
		phttp.Error(w, http.StatusUnauthorized, "invalid bridge signature")
		return nil, false
	}
	return body, true
}

// StudentMobileRequest handles POST /auth/student/mobile/request.
func (h *Handler) StudentMobileRequest(w http.ResponseWriter, r *http.Request) {
	var req StudentMobileRequestInput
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
// student only; records the mobile and rolls the tokens so the gate clears. A
// native bearer caller gets the rolled grant in the JSON body (MintResponse);
// the browser keeps the cookie response.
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
		r.Context(), tx, pmw.GetUserID(r.Context()), req.Mobile, req.OTP, req.IDToken,
		pmw.ClientIP(r, h.rateCfg), r.UserAgent())
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if pmw.BearerToken(r) != "" {
		phttp.JSON(w, http.StatusOK, MintResponse{User: *user, AccessToken: access, RefreshToken: refresh})
		return
	}
	pmw.IssueCSRFToken(w, h.isProduction, ttl)
	h.svc.SetAuthCookies(w, access, refresh, ttl, h.isProduction)
	phttp.JSON(w, http.StatusOK, AuthResponse{User: *user})
}

// Routes registers the identity routes on the chi router.
func (h *Handler) Routes(r chi.Router) {
	r.Route("/auth", func(r chi.Router) {
		r.Post("/register", h.Register)
		r.Post("/email/check", h.CheckEmail)
		r.Post("/email/otp/mint", h.EmailOTPMint)
		r.Post("/google/mint", h.GoogleMint)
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

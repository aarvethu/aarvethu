// Package identity — service layer.
// Business logic: password hashing (argon2id), JWT issue/validate, session management.
// This is the single mutation path for identity — handler calls service, service calls repo.
package identity

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"math/big"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/argon2"
)

var (
	emailRegex  = regexp.MustCompile(`^[^@]+@[^@]+\.[^@]+$`)
	mobileRegex = regexp.MustCompile(`^[6-9]\d{9}$`)
	// aadhaarRegex removed (Aadhaar identity check disabled — AGENTS.md §3.2).
)

// shortSessionTTL is the refresh/session lifetime when "Remember me" is NOT
// checked on login — a single-day browser session (24h). Remembered logins use
// the full configured refresh TTL (default 720h / 30 days).
const shortSessionTTL = 24 * time.Hour

// signupCreditGrant is the free AARVETHU Credits opening grant for every new
// student account (guidance-as-lead marketplace, user-directed 2026-09-24).
const signupCreditGrant = 500

// Service holds the business logic for auth.
type Service struct {
	repo *Repository
	cfg  config.JWTConfig
	// otpDevCode + otpMockEnabled gate the dev-mock mobile+OTP register AND
	// student OTP-login checks (AGENTS.md §3.2, user-directed deviation
	// 2026-09-15: enabled in production too). isProduction still governs cookie
	// Secure/CSRF independently.
	otpDevCode     string
	otpMockEnabled bool
	isProduction   bool
	// emailCfg + mailer drive the production email+OTP flow (migration 075).
	// The mailer is an SMTP relay in production and a code-logging dev mailer
	// when SMTP is unconfigured.
	emailCfg config.EmailConfig
	mailer   OTPMailer
	// claimer binds anonymous landing guidance requests to a newly identified
	// user by mobile. Optional (nil in tests/other callers); implemented by the
	// guide domain so identity never imports crm.
	claimer Claimer
}

// Claimer binds unbound landing guidance requests for a mobile to a user. It is
// satisfied by *guide.Service and injected by the composition root (mirrors the
// optional ClickBiller pattern at guide/service.go).
type Claimer interface {
	ClaimLandingRequests(ctx context.Context, tx pgx.Tx, userID, mobile string) error
}

func NewService(repo *Repository, cfg config.JWTConfig, otpDevCode string, otpMockEnabled bool, emailCfg config.EmailConfig, isProduction bool) *Service {
	return &Service{
		repo:           repo,
		cfg:            cfg,
		otpDevCode:     otpDevCode,
		otpMockEnabled: otpMockEnabled,
		emailCfg:       emailCfg,
		mailer:         NewMailer(emailCfg),
		isProduction:   isProduction,
	}
}

// SetMailer overrides the OTP mailer (tests inject a capturing mailer).
func (s *Service) SetMailer(m OTPMailer) { s.mailer = m }

// EmailConfig exposes the loaded email/OTP config to handlers that need the
// mobile-mock flag (student mobile verification).
func (s *Service) EmailConfig() config.EmailConfig { return s.emailCfg }

// SetClaimer wires the landing-request claimer. Called by the composition root.
func (s *Service) SetClaimer(c Claimer) { s.claimer = c }

// claimLandingRequests is best-effort: a failure to bind an anonymous landing
// request must never block registration or login. The binding is retried on the
// next login with the same mobile.
func (s *Service) claimLandingRequests(ctx context.Context, tx pgx.Tx, userID, mobile string) {
	if s.claimer == nil || userID == "" || mobile == "" {
		return
	}
	if err := s.claimer.ClaimLandingRequests(ctx, tx, userID, mobile); err != nil {
		slog.Warn("landing claim failed", "error", err.Error())
	}
}

// Register creates a new user, hashes the password, generates JWT tokens, creates a session.
// Mirrors RegisterModal submit (ARCHITECTURE.md §14.3 S-1).
func (s *Service) Register(ctx context.Context, tx pgx.Tx, req RegisterRequest, ip, ua string) (*User, string, string, error) {
	// Validate role + login email first (shared by all roles).
	if req.Role != "student" && req.Role != "college" && req.Role != "guide" {
		return nil, "", "", phttp.NewBadRequest("role must be 'student', 'college' or 'guide'")
	}
	if req.Email == "" || !emailRegex.MatchString(req.Email) {
		return nil, "", "", phttp.NewBadRequest("valid email is required")
	}

	if req.Role == "college" {
		// Partner registration validation — mirrors the reference PartnerWithUs
		// submit() checks in exact order (aarvethu-app-v8.html:1168-1191).
		if len(req.CategoryIds) == 0 {
			return nil, "", "", phttp.NewBadRequest("Pick at least one category.")
		}
		if len(req.CategoryIds) > 8 {
			return nil, "", "", phttp.NewBadRequest("Pick at most 8 categories.")
		}
		if req.Ownership == "" {
			return nil, "", "", phttp.NewBadRequest("Select an ownership type.")
		}
		if req.Name == "" {
			return nil, "", "", phttp.NewBadRequest("Institution name is required.")
		}
		if req.OfficialEmail == "" || !emailRegex.MatchString(req.OfficialEmail) {
			return nil, "", "", phttp.NewBadRequest("Enter a valid official email.")
		}
		if req.RepName == "" {
			return nil, "", "", phttp.NewBadRequest("Official representative name is required.")
		}
		if req.State == "" || req.City == "" {
			return nil, "", "", phttp.NewBadRequest("State and city are required.")
		}
		if !hasLetterAndNumber(req.Password) || len(req.Password) < 8 {
			return nil, "", "", phttp.NewBadRequest("Portal password must be 8+ characters with a letter and a number.")
		}
	} else if req.Role == "guide" {
		// Minimal public guide registration (user-directed 2026-10-11): email +
		// password + name. A guide profile stub is created alongside the user.
		if req.Password == "" || len(req.Password) < 8 {
			return nil, "", "", phttp.NewBadRequest("password must be at least 8 characters")
		}
		if !hasLetterAndNumber(req.Password) {
			return nil, "", "", phttp.NewBadRequest("password must contain a letter and a number")
		}
		if req.Name == "" {
			return nil, "", "", phttp.NewBadRequest("name is required")
		}
	} else {
		// Student registration checks.
		if req.Password == "" || len(req.Password) < 8 {
			return nil, "", "", phttp.NewBadRequest("password must be at least 8 characters")
		}
		if !hasLetterAndNumber(req.Password) {
			return nil, "", "", phttp.NewBadRequest("password must contain a letter and a number")
		}
		// Mobile is the student's login identity (user-directed deviation,
		// 2026-09-15) — required + valid Indian mobile.
		if req.Mobile == "" || !mobileRegex.MatchString(req.Mobile) {
			return nil, "", "", phttp.NewBadRequest("a valid 10-digit mobile number is required")
		}
		if req.Name == "" {
			return nil, "", "", phttp.NewBadRequest("name is required")
		}
	}

	// Dev-mock mobile+OTP identity check (student only). The mobile must be
	// valid and the OTP must match the configured OTP_DEV_CODE. Gated by
	// otpMockEnabled, independent of environment (user-directed deviation
	// 2026-09-15: active in production too). Aadhaar is removed.
	if req.Role == "student" && s.otpMockEnabled {
		if req.OTP == "" || req.OTP != s.otpDevCode {
			return nil, "", "", phttp.NewBadRequest("invalid OTP")
		}
	}
	if !req.Consent {
		return nil, "", "", phttp.NewBadRequest("consent is required")
	}

	// Check if email already exists (reference: "That login email is already
	// registered." for college partners, L1187).
	existing, err := s.repo.GetUserByEmail(ctx, tx, req.Email)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return nil, "", "", fmt.Errorf("check email: %w", err)
	}
	if existing != nil {
		if req.Role == "college" {
			return nil, "", "", phttp.NewConflict("That login email is already registered.")
		}
		return nil, "", "", phttp.NewConflict("email already registered")
	}

	// Hash password with argon2id
	hash, err := hashPassword(req.Password)
	if err != nil {
		return nil, "", "", fmt.Errorf("hash password: %w", err)
	}

	// Build user. For a college partner the login user's display name is the
	// official representative name (reference L1205: newUser.name = repName),
	// which the portal header shows as "Logged in as {name}".
	user := &User{
		Email:        req.Email,
		PasswordHash: hash,
		Role:         req.Role,
		Name:         req.Name,
		Mobile:       req.Mobile,
	}
	if req.Role == "college" {
		user.Name = req.RepName
	}

	// Generate student ID for students
	if req.Role == "student" {
		user.StudentID = "ARV-STU-" + randomAlnum(8)
	}

	// Create draft college for a college partner (reference PartnerWithUs submit,
	// aarvethu-app-v8.html:1192-1207). Must run BEFORE CreateUser because
	// ck_users_role_college requires college_id NOT NULL for college-role users
	// (db-schema.md §4). The returned id is set on the user so CreateUser and the
	// access JWT both carry college_id for downstream RLS scoping.
	if req.Role == "college" {
		collegeID, _, err := s.repo.CreateCollege(ctx, tx, &CollegeSeed{
			Name:            req.Name,
			ShortName:       req.ShortName,
			CategoryIds:     req.CategoryIds,
			Ownership:       req.Ownership,
			State:           req.State,
			City:            req.City,
			District:        req.District,
			Locality:        req.Locality,
			Pin:             req.Pin,
			Address:         req.Address,
			Website:         req.Website,
			OfficialEmail:   req.OfficialEmail,
			OfficialPhone:   req.OfficialPhone,
			AltPhone:        req.AltPhone,
			EstablishedYear: req.EstablishedYear,
			RepName:         req.RepName,
			RepDesignation:  req.RepDesignation,
			RepEmail:        req.RepEmail,
			RepMobile:       req.RepMobile,
		})
		if err != nil {
			return nil, "", "", fmt.Errorf("create college: %w", err)
		}
		user.CollegeID = collegeID
	}

	// Insert user
	if err := s.repo.CreateUser(ctx, tx, user); err != nil {
		return nil, "", "", fmt.Errorf("create user: %w", err)
	}

	// Create student profile if student
	if req.Role == "student" {
		prefs := &StudentSeedPrefs{
			State:  req.State,
			City:   req.City,
			Course: req.Course,
		}
		if err := s.repo.CreateStudentProfile(ctx, tx, user.ID, prefs); err != nil {
			return nil, "", "", fmt.Errorf("create student profile: %w", err)
		}
		// 500 free AARVETHU Credits at account opening (guidance-as-lead
		// marketplace). Idempotent; students can never top up.
		if err := s.repo.GrantSignupCredits(ctx, tx, user.ID, signupCreditGrant); err != nil {
			return nil, "", "", fmt.Errorf("grant signup credits: %w", err)
		}
		// Bind any anonymous "Ask a Guide" landing request for this mobile.
		s.claimLandingRequests(ctx, tx, user.ID, req.Mobile)
	}
	if req.Role == "guide" {
		if err := s.repo.CreateGuideProfile(ctx, tx, user.ID, user.Name); err != nil {
			return nil, "", "", fmt.Errorf("create guide profile: %w", err)
		}
	}

	// Generate tokens
	accessToken, refreshToken, err := s.issueTokens(user)
	if err != nil {
		return nil, "", "", err
	}

	// Create session
	tokenHash := HashToken(refreshToken)
	expiresAt := time.Now().Add(s.cfg.RefreshTTL)
	if err := s.repo.CreateSession(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}

	// Audit
	_ = s.repo.InsertAuditLog(ctx, tx, user.Email, user.Role, "Registration", "user:"+user.Email)
	if req.Role == "college" {
		// Reference PartnerWithUs audit (aarvethu-app-v8.html:1210).
		_ = s.repo.InsertAuditLog(ctx, tx, user.Email, user.Role, "College partner registration", "college:"+user.CollegeID)
	}

	return user, accessToken, refreshToken, nil
}

// Login verifies credentials and issues tokens.
// Mirrors LoginModal (ARCHITECTURE.md §14.6 X-1).
func (s *Service) Login(ctx context.Context, tx pgx.Tx, req LoginRequest, ip, ua string) (*User, string, string, error) {
	// The login lookup is unauthenticated, so the RLS middleware sets no user
	// context. SetAuthEmailAndGetUserByEmail scopes app.auth_email to this
	// transaction and runs the users_auth_lookup-gated SELECT in the same
	// pipelined batch — one round trip, identical RLS semantics.
	user, err := s.repo.SetAuthEmailAndGetUserByEmail(ctx, tx, req.Email)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, "", "", phttp.NewUnauthorized("invalid email or password")
		}
		return nil, "", "", fmt.Errorf("get user: %w", err)
	}

	// Verify password
	if !verifyPassword(req.Password, user.PasswordHash) {
		return nil, "", "", phttp.NewUnauthorized("invalid email or password")
	}

	// Check suspension
	if user.Suspended {
		return nil, "", "", phttp.NewForbidden("account suspended")
	}

	// Generate tokens
	accessToken, refreshToken, err := s.issueTokens(user)
	if err != nil {
		return nil, "", "", err
	}

	// Create session + audit in one pipelined batch (single round trip).
	tokenHash := HashToken(refreshToken)
	expiresAt := time.Now().Add(s.loginRefreshTTL(req))
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "session"); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}

	return user, accessToken, refreshToken, nil
}

// CheckEmailRegistered reports whether any user account exists for email.
// Unauthenticated by design (the /login page needs it before credentials), so
// it follows the exact Login RLS pattern: scope app.auth_email to the tx first
// so the users_auth_lookup policy matches (db-schema.md §11). Returns only a
// boolean — never account metadata — keeping the enumeration surface minimal.
func (s *Service) CheckEmailRegistered(ctx context.Context, tx pgx.Tx, email, role string) (bool, error) {
	if email == "" || !emailRegex.MatchString(email) {
		return false, phttp.NewBadRequest("valid email is required")
	}
	// Scope app.auth_email and run the RLS-gated lookup in one pipelined batch.
	_, err := s.repo.SetAuthEmailAndGetUserByEmail(ctx, tx, email)
	if err == nil {
		return true, nil
	}
	if errors.Is(err, ErrNotFound) {
		if role == "college" || role == "guide" {
			if rerr := s.repo.RecordLoginAttempt(ctx, tx, email, role); rerr != nil {
				slog.Warn("record login attempt failed", "error", rerr.Error())
			}
		}
		return false, nil
	}
	return false, fmt.Errorf("check email: %w", err)
}

// loginRefreshTTL returns the session/refresh lifetime for a login request:
// the full configured refresh TTL (30d) when "Remember me" is checked, else a
// short 24h browser session. Both the session row and the refresh cookie use
// this same TTL so they stay in sync.
func (s *Service) loginRefreshTTL(req LoginRequest) time.Duration {
	if req.RememberMe {
		return s.cfg.RefreshTTL
	}
	return shortSessionTTL
}

// RequestOTP validates a student OTP-login request by mobile. This is a dev
// mock (AGENTS.md §3.2): no SMS is sent — the client shows the fixed demo OTP.
// Enabled via otpMockEnabled (defaults on, incl. production per user-directed
// deviation 2026-09-15).
func (s *Service) RequestOTP(ctx context.Context, mobile string) error {
	if !s.otpMockEnabled {
		return phttp.NewBadRequest("OTP login is disabled")
	}
	if mobile == "" || !mobileRegex.MatchString(mobile) {
		return phttp.NewBadRequest("a valid 10-digit mobile number is required")
	}
	// Dev mock: no SMS dispatched. The fixed OTP_DEV_CODE is returned in the
	// UI hint. Brute-force is bounded by the global rate limiter.
	return nil
}

// VerifyOTP exchanges a submitted mobile+OTP for a student session (dev mock).
// Mirrors Login: OTP must equal otpDevCode; looks the student up by mobile;
// rejects suspended accounts; creates a session + JWTs honoring rememberMe TTL.
func (s *Service) VerifyOTP(ctx context.Context, tx pgx.Tx, req OTPVerifyRequest, ip, ua string) (*User, string, string, error) {
	if !s.otpMockEnabled {
		return nil, "", "", phttp.NewBadRequest("OTP login is disabled")
	}
	if req.Mobile == "" || !mobileRegex.MatchString(req.Mobile) {
		return nil, "", "", phttp.NewBadRequest("a valid 10-digit mobile number is required")
	}
	if req.OTP == "" || req.OTP != s.otpDevCode {
		return nil, "", "", phttp.NewUnauthorized("invalid OTP")
	}

	// Scope the mobile lookup for the users_auth_lookup RLS policy and run the
	// lookup in one pipelined batch (parity with email login).
	user, err := s.repo.SetAuthMobileAndGetUserByMobile(ctx, tx, req.Mobile)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, "", "", phttp.NewUnauthorized("no student account found for this mobile")
		}
		return nil, "", "", fmt.Errorf("get user by mobile: %w", err)
	}

	if user.Suspended {
		return nil, "", "", phttp.NewForbidden("account suspended")
	}

	// Bind any anonymous "Ask a Guide" landing request for this mobile
	// (best-effort; retried on the next login).
	s.claimLandingRequests(ctx, tx, user.ID, user.Mobile)

	// Issue tokens + session (same path as Login).
	accessToken, refreshToken, err := s.issueTokens(user)
	if err != nil {
		return nil, "", "", err
	}
	tokenHash := HashToken(refreshToken)
	expiresAt := time.Now().Add(s.otpLoginRefreshTTL(req))
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "session"); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}

	return user, accessToken, refreshToken, nil
}

// otpLoginRefreshTTL mirrors loginRefreshTTL for the OTP flow.
func (s *Service) otpLoginRefreshTTL(req OTPVerifyRequest) time.Duration {
	if req.RememberMe {
		return s.cfg.RefreshTTL
	}
	return shortSessionTTL
}

// Refresh validates a refresh token and issues new tokens (rotation).
func (s *Service) Refresh(ctx context.Context, tx pgx.Tx, refreshToken string, ip, ua string) (*User, string, string, error) {
	tokenHash := HashToken(refreshToken)

	session, err := s.repo.GetSessionByHash(ctx, tx, tokenHash)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, "", "", phttp.NewUnauthorized("invalid refresh token")
		}
		return nil, "", "", fmt.Errorf("get session: %w", err)
	}

	if session.RevokedAt != nil {
		return nil, "", "", phttp.NewUnauthorized("session revoked")
	}

	// Check expiry
	expiresAt, err := time.Parse(time.RFC3339, session.ExpiresAt)
	if err != nil || time.Now().After(expiresAt) {
		return nil, "", "", phttp.NewUnauthorized("refresh token expired")
	}

	// Refresh runs after the access JWT has expired, so middleware cannot set
	// app.current_user_id. Establish the narrowly scoped RLS context only after
	// the one-time refresh-token hash has resolved to a live session.
	if err := s.repo.SetRefreshUserID(ctx, tx, session.UserID); err != nil {
		return nil, "", "", fmt.Errorf("set refresh user: %w", err)
	}

	user, err := s.repo.GetUserByID(ctx, tx, session.UserID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, "", "", phttp.NewUnauthorized("invalid refresh token")
		}
		return nil, "", "", fmt.Errorf("get user: %w", err)
	}

	if user.Suspended {
		return nil, "", "", phttp.NewForbidden("account suspended")
	}

	// Revoke old session
	if err := s.repo.RevokeSession(ctx, tx, tokenHash); err != nil {
		return nil, "", "", fmt.Errorf("revoke session: %w", err)
	}

	// Issue new tokens
	newAccess, newRefresh, err := s.issueTokens(user)
	if err != nil {
		return nil, "", "", err
	}

	newHash := HashToken(newRefresh)
	newExpiry := time.Now().Add(s.cfg.RefreshTTL)
	if err := s.repo.CreateSession(ctx, tx, user.ID, newHash, ip, ua, newExpiry); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}

	return user, newAccess, newRefresh, nil
}

// Logout revokes the current session.
func (s *Service) Logout(ctx context.Context, tx pgx.Tx, refreshToken string) error {
	if refreshToken == "" {
		return nil
	}
	tokenHash := HashToken(refreshToken)
	return s.repo.RevokeSession(ctx, tx, tokenHash)
}

// issueTokens generates the access JWT and a random refresh token.
func (s *Service) issueTokens(user *User) (string, string, error) {
	claims := jwtClaims{
		UserID:    user.ID,
		Email:     user.Email,
		Role:      user.Role,
		CollegeID: user.CollegeID,
		// Non-students are never gated; a student is verified only once
		// mobile_verified_at is set.
		MobileVerified: user.Role != "student" || user.MobileVerifiedAt != nil,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(s.cfg.AccessTTL)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Issuer:    "aarvethu",
			Subject:   user.ID,
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	accessStr, err := token.SignedString([]byte(s.cfg.Secret))
	if err != nil {
		return "", "", fmt.Errorf("sign access token: %w", err)
	}

	// Refresh token is a random 32-byte string (not a JWT)
	refreshBytes := make([]byte, 32)
	if _, err := rand.Read(refreshBytes); err != nil {
		return "", "", fmt.Errorf("generate refresh token: %w", err)
	}
	refreshStr := fmt.Sprintf("%x", refreshBytes)

	return accessStr, refreshStr, nil
}

// SetAuthCookies writes the access and refresh tokens as HttpOnly cookies.
// refreshTTL controls the refresh cookie MaxAge (and must match the session's
// expires_at so the cookie and server session stay in sync).
func (s *Service) SetAuthCookies(w http.ResponseWriter, access, refresh string, refreshTTL time.Duration, isProduction bool) {
	http.SetCookie(w, &http.Cookie{
		Name:     "aarvethu_at",
		Value:    access,
		Path:     "/",
		MaxAge:   int(s.cfg.AccessTTL.Seconds()),
		HttpOnly: true,
		Secure:   isProduction,
		SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(w, &http.Cookie{
		Name:     "aarvethu_rt",
		Value:    refresh,
		Path:     "/",
		MaxAge:   int(refreshTTL.Seconds()),
		HttpOnly: true,
		Secure:   isProduction,
		SameSite: http.SameSiteLaxMode,
	})
}

// ClearAuthCookies expires every session cookie, including the readable
// aarvethu_csrf session-presence heuristic. Clearing the CSRF cookie alongside
// the auth tokens makes the client bootstrap converge: once a session is
// terminally dead, the next visit no longer sees a stale CSRF cookie that would
// trigger another /auth/me → /auth/refresh failure cycle.
func ClearAuthCookies(w http.ResponseWriter, isProduction bool) {
	for _, c := range []struct {
		name     string
		httpOnly bool
	}{
		{"aarvethu_at", true},
		{"aarvethu_rt", true},
		{"aarvethu_csrf", false}, // JS-readable; must match the issued cookie
	} {
		http.SetCookie(w, &http.Cookie{
			Name:     c.name,
			Value:    "",
			Path:     "/",
			MaxAge:   -1,
			HttpOnly: c.httpOnly,
			Secure:   isProduction,
			SameSite: http.SameSiteLaxMode,
		})
	}
}

// hashPassword creates an argon2id hash of the password.
// HashPassword creates the platform's canonical argon2id password hash. It is
// exported so trusted account-provisioning services use the same credential
// format as public registration.
func HashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	hash := argon2.IDKey([]byte(password), salt, 3, 64*1024, 4, 32)
	return fmt.Sprintf("$argon2id$v=19$m=65536,t=3,p=4$%x$%x", salt, hash), nil
}

func hashPassword(password string) (string, error) { return HashPassword(password) }

// verifyPassword compares a plaintext password against an argon2id hash.
func verifyPassword(password, hash string) bool {
	// Parse the hash: $argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>
	parts := strings.Split(hash, "$")
	if len(parts) != 6 {
		return false
	}
	if parts[1] != "argon2id" {
		return false
	}

	salt, err := hex.DecodeString(parts[4])
	if err != nil || len(salt) != 16 {
		return false
	}

	otherHash, err := hex.DecodeString(parts[5])
	if err != nil || len(otherHash) != 32 {
		return false
	}

	// Use constant-time comparison
	computed := argon2.IDKey([]byte(password), salt, 3, 64*1024, 4, 32)
	if len(computed) != len(otherHash) {
		return false
	}
	for i := range computed {
		if computed[i] != otherHash[i] {
			return false
		}
	}
	return true
}

func hasLetterAndNumber(s string) bool {
	hasLetter := false
	hasNumber := false
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') {
			hasLetter = true
		}
		if r >= '0' && r <= '9' {
			hasNumber = true
		}
	}
	return hasLetter && hasNumber
}

// randomAlnum generates a random alphanumeric string of the given length.
func randomAlnum(n int) string {
	const charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	b := make([]byte, n)
	for i := range b {
		num, _ := rand.Int(rand.Reader, big.NewInt(int64(len(charset))))
		b[i] = charset[num.Int64()]
	}
	return string(b)
}

// jwtClaims is the JWT payload for access tokens.
type jwtClaims struct {
	UserID    string `json:"user_id"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	CollegeID string `json:"college_id"`
	// MobileVerified gates student routes. Set for non-students and for
	// students with mobile_verified_at; the student mobile-verify endpoint
	// re-issues tokens so the flag flips without a re-login.
	MobileVerified bool `json:"mv,omitempty"`
	jwt.RegisteredClaims
}

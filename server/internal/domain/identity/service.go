// Package identity — service layer.
// Business logic: password hashing (argon2id), JWT issue/validate, session management.
// This is the single mutation path for identity — handler calls service, service calls repo.
package identity

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log/slog"
	"math/big"
	"net/http"
	"regexp"
	"time"

	"github.com/aarvethu/server/internal/platform/collegeemail"
	"github.com/aarvethu/server/internal/platform/config"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"golang.org/x/crypto/argon2"
)

var (
	emailRegex  = regexp.MustCompile(`^[^@]+@[^@]+\.[^@]+$`)
	mobileRegex = regexp.MustCompile(`^[6-9]\d{9}$`)
	// aadhaarRegex removed (Aadhaar identity check disabled — AGENTS.md §3.2).
)

// Service holds the business logic for auth.
type Service struct {
	repo *Repository
	cfg  config.JWTConfig
	// otpDevCode + otpMockEnabled drive the dev-mock branch of the student
	// mobile gate (VerifyStudentMobile.resolveVerifiedMobile): when mock is
	// enabled (default) a supplied OTP must equal otpDevCode. The mandatory
	// student-registration OTP check was removed (user-directed 2026-10-29).
	// isProduction still governs cookie Secure/CSRF independently.
	otpDevCode     string
	otpMockEnabled bool
	isProduction   bool
	// qaTestAccountsEnabled is the visual-QA allowlist switch (user-directed
	// 2026-12-06). It is independent of otpMockEnabled: when true, the dev OTP
	// code is accepted for the five seeded QA accounts only (qaaccounts), even
	// in production. Every other account keeps the normal path.
	qaTestAccountsEnabled bool
	// firebase verifies the ID token produced by Firebase Phone Auth for the
	// student mobile-verification gate.
	firebase *FirebaseVerifier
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

func NewService(repo *Repository, cfg config.JWTConfig, otpDevCode string, otpMockEnabled, qaTestAccountsEnabled bool, firebase *FirebaseVerifier, isProduction bool) *Service {
	return &Service{
		repo:                  repo,
		cfg:                   cfg,
		otpDevCode:            otpDevCode,
		otpMockEnabled:        otpMockEnabled,
		qaTestAccountsEnabled: qaTestAccountsEnabled,
		firebase:              firebase,
		isProduction:          isProduction,
	}
}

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

// Register creates a new user account and its role profile stubs. It never
// mints a session or a password credential: the account is created with the
// unusable `!` password marker (the same marker the email-OTP/Google paths use)
// and the user authenticates through the shared email-OTP (guide/college) or
// Google (student) flow (user-directed 2026-10-12: registration must not mint a
// credential that login never accepts). Mirrors RegisterModal submit
// (ARCHITECTURE.md §14.3 S-1).
func (s *Service) Register(ctx context.Context, tx pgx.Tx, req RegisterRequest) (*User, error) {
	// Validate role + login email first (shared by all roles).
	if req.Role != "student" && req.Role != "college" && req.Role != "guide" {
		return nil, phttp.NewBadRequest("role must be 'student', 'college' or 'guide'")
	}
	if req.Email == "" || !emailRegex.MatchString(req.Email) {
		return nil, phttp.NewBadRequest("valid email is required")
	}

	if req.Role == "college" {
		// Partner registration validation — mirrors the reference PartnerWithUs
		// submit() checks in exact order (aarvethu-app-v8.html:1168-1191).
		if len(req.CategoryIds) == 0 {
			return nil, phttp.NewBadRequest("Pick at least one category.")
		}
		if len(req.CategoryIds) > 8 {
			return nil, phttp.NewBadRequest("Pick at most 8 categories.")
		}
		if req.Ownership == "" {
			return nil, phttp.NewBadRequest("Select an ownership type.")
		}
		if req.Name == "" {
			return nil, phttp.NewBadRequest("Institution name is required.")
		}
		if req.OfficialEmail == "" || !emailRegex.MatchString(req.OfficialEmail) {
			return nil, phttp.NewBadRequest("Enter a valid official email.")
		}
		// Institutional-email policy (user-directed 2026-10-16): a college's
		// portal login email AND official email must be on the institution's own
		// domain. The representative email is intentionally NOT checked — it
		// names a person and real colleges use a personal mailbox for it. The
		// check is unconditional (never gated on OTP_EMAIL_SECRET), so a direct
		// POST /auth/register cannot bypass it. Mirrors the web form gate and
		// the support CreateCollegeAccount path.
		if !collegeemail.IsInstitutional(req.Email) {
			return nil, phttp.NewBadRequest("Use the institution's official email domain.")
		}
		if !collegeemail.IsInstitutional(req.OfficialEmail) {
			return nil, phttp.NewBadRequest("Use the institution's official email domain.")
		}
		if req.RepName == "" {
			return nil, phttp.NewBadRequest("Official representative name is required.")
		}
		if req.State == "" || req.City == "" {
			return nil, phttp.NewBadRequest("State and city are required.")
		}
	} else if req.Role == "guide" {
		// Minimal public guide registration (user-directed 2026-10-11): email +
		// name. A guide profile stub is created alongside the user. There is no
		// password — the guide signs in by emailed one-time code.
		if req.Name == "" {
			return nil, phttp.NewBadRequest("name is required")
		}
	} else {
		// Student registration checks.
		// Mobile is the student's login identity (user-directed deviation,
		// 2026-09-15) — required + valid Indian mobile.
		if req.Mobile == "" || !mobileRegex.MatchString(req.Mobile) {
			return nil, phttp.NewBadRequest("a valid 10-digit mobile number is required")
		}
		if req.Name == "" {
			return nil, phttp.NewBadRequest("name is required")
		}
	}

	// Student mobile proof. The mandatory registration OTP has been removed
	// (user-directed 2026-10-29): a fresh student registers with a
	// format-validated mobile and no proof, so a token-less/OTP-less request is
	// accepted. When a Firebase ID token IS supplied (mobile app / legacy web) it
	// is still verified and, on success, stamps mobile_verified_at below so the
	// /verify-mobile gate is cleared immediately.
	//
	// The student is deliberately NOT marked mobile-verified without proof: the
	// Go server's 428 mobile gate is kept intact and the reactive /verify-mobile
	// flow (Firebase Phone Auth) completes verification later.
	//
	// The legacy OTP_DEV_CODE / otpMockEnabled registration check is retired
	// here; the fields are retained on the struct for config/back-compat.
	studentMobileVerified := false
	if req.Role == "student" && req.MobileFirebaseIDToken != "" {
		mobile, err := s.verifyRegistrationMobile(ctx, req.Mobile, req.MobileFirebaseIDToken)
		if err != nil {
			return nil, err
		}
		req.Mobile = mobile
		studentMobileVerified = true
	}
	if !req.Consent {
		return nil, phttp.NewBadRequest("consent is required")
	}

	// Check if email already exists (reference: "That login email is already
	// registered." for college partners, L1187).
	existing, err := s.repo.GetUserByEmail(ctx, tx, req.Email)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return nil, fmt.Errorf("check email: %w", err)
	}
	if existing != nil {
		if req.Role == "college" {
			return nil, phttp.NewConflict("That login email is already registered.")
		}
		return nil, phttp.NewConflict("email already registered")
	}

	// Build user. For a college partner the login user's display name is the
	// official representative name (reference L1205: newUser.name = repName),
	// which the portal header shows as "Logged in as {name}".
	//
	// PasswordHash is the unusable `!` marker: every role authenticates by email
	// OTP (student additionally by Google), so registration must not create a
	// password credential that login would reject.
	user := &User{
		Email:        req.Email,
		PasswordHash: "!", // unusable — email OTP / Google only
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
			return nil, fmt.Errorf("create college: %w", err)
		}
		user.CollegeID = collegeID
	}

	// Insert user
	if err := s.repo.CreateUser(ctx, tx, user); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			if pgErr.ConstraintName == "uq_users_active_mobile" {
				return nil, phttp.NewConflict("this mobile number is already linked to another account")
			}
			return nil, phttp.NewConflict("email already registered")
		}
		return nil, fmt.Errorf("create user: %w", err)
	}

	// A Firebase-verified mobile is stamped now so the /verify-mobile gate is
	// already cleared when the student first signs in (user-directed 2026-10-25).
	if req.Role == "student" && studentMobileVerified {
		if err := s.repo.SetMobileVerified(ctx, tx, user.ID, req.Mobile); err != nil {
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23505" {
				return nil, phttp.NewConflict("this mobile number is already linked to another account")
			}
			return nil, fmt.Errorf("set mobile verified: %w", err)
		}
		now := time.Now().Format(time.RFC3339)
		user.MobileVerifiedAt = &now
		user.NeedsMobileVerification = false
	}

	// Create student profile if student
	if req.Role == "student" {
		prefs := &StudentSeedPrefs{
			State:  req.State,
			City:   req.City,
			Course: req.Course,
		}
		if err := s.repo.CreateStudentProfile(ctx, tx, user.ID, prefs); err != nil {
			return nil, fmt.Errorf("create student profile: %w", err)
		}
		// V4.0: a new student starts at 0 AARVETHU Credits. Guidance is free,
		// so no opening grant exists (see AGENTS.md §0.0).
		// Bind any anonymous "Ask a Guide" landing request for this mobile.
		s.claimLandingRequests(ctx, tx, user.ID, req.Mobile)
	}
	if req.Role == "guide" {
		if err := s.repo.CreateGuideProfile(ctx, tx, user.ID, user.Name); err != nil {
			return nil, fmt.Errorf("create guide profile: %w", err)
		}
	}

	// No session is minted here: the new account must complete the email-OTP
	// (or Google) sign-in to obtain tokens. This mirrors the auto-provisioned
	// student flow, which also creates the row without a session.

	// Audit
	_ = s.repo.InsertAuditLog(ctx, tx, user.Email, user.Role, "Registration", "user:"+user.Email)
	if req.Role == "college" {
		// Reference PartnerWithUs audit (aarvethu-app-v8.html:1210).
		_ = s.repo.InsertAuditLog(ctx, tx, user.Email, user.Role, "College partner registration", "college:"+user.CollegeID)
	}

	return user, nil
}

// verifyRegistrationMobile proves the mobile submitted at student registration
// with a Firebase Phone Auth ID token. It mirrors VerifyStudentMobile's error
// mapping (503 unconfigured, 400 non-Indian, 401 invalid) and rejects a token
// whose proven number differs from the one the user typed, so registration can
// never bind an unproven (or different) number. Returns the normalized 10-digit
// mobile.
func (s *Service) verifyRegistrationMobile(ctx context.Context, claimedMobile, idToken string) (string, error) {
	if s.firebase == nil || !s.firebase.IsConfigured() {
		return "", &phttp.APIError{Status: http.StatusServiceUnavailable, Message: ErrFirebaseNotConfigured.Error()}
	}
	mobile, _, err := s.firebase.VerifyIDToken(ctx, idToken)
	if err != nil {
		switch {
		case errors.Is(err, ErrFirebaseNotConfigured):
			return "", &phttp.APIError{Status: http.StatusServiceUnavailable, Message: ErrFirebaseNotConfigured.Error()}
		case errors.Is(err, ErrFirebasePhoneNotIndian):
			return "", phttp.NewBadRequest("a valid Indian mobile number is required")
		case errors.Is(err, ErrFirebaseInvalidToken):
			return "", phttp.NewUnauthorized("mobile verification failed")
		default:
			return "", fmt.Errorf("verify firebase id token: %w", err)
		}
	}
	if claimedMobile != "" && claimedMobile != mobile {
		return "", phttp.NewBadRequest("the verified mobile does not match the number you entered")
	}
	return mobile, nil
}

// CheckEmailRegistered reports whether any user account exists for email.
// Unauthenticated by design (the /login page needs it before credentials), so
// it follows the same unauthenticated-lookup RLS pattern as the OTP mint:
// scope app.auth_email to the tx first so the users_auth_lookup policy matches
// (db-schema.md §11). Returns only a boolean — never account metadata — keeping
// the enumeration surface minimal.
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

// RequestOTP and VerifyOTP (the legacy mobile+OTP_DEV_CODE student login) were
// removed with the email-OTP rework (user-directed, 2026-10-11): the public
// login is email+OTP (Vercel-owned) and student mobile verification is a
// post-login gate (RequestStudentMobile / VerifyStudentMobile).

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

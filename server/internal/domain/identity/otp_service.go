// otp_service.go — production email+OTP auth (user-directed, 2026-10-11).
//
//	RequestEmailOTP  → generate + hash a code, store it, email it
//	VerifyEmailOTP   → validate the code, auto-create unknown students, session
//	StaffLogin       → isolated /superadmin | /supportadmin password login
//
// Student mobile verification lives in the student domain (the /student routes).
package identity

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
)

// emailOTPRoles are the roles that may drive the public email+OTP flow.
var emailOTPRoles = map[string]bool{"student": true, "guide": true, "college": true}

// RandomDigits returns n cryptographically-random decimal digits.
func RandomDigits(n int) string {
	var b strings.Builder
	for i := 0; i < n; i++ {
		num, err := rand.Int(rand.Reader, big.NewInt(10))
		if err != nil {
			return ""
		}
		b.WriteByte(byte('0' + num.Int64()))
	}
	return b.String()
}

// hashOTP returns the hex SHA-256 of a code (codes are short-lived + single-use;
// a plain digest is sufficient and keeps the SQL comparison cheap).
func hashOTP(code string) string {
	h := sha256.Sum256([]byte(code))
	return hex.EncodeToString(h[:])
}

// nameFromEmail derives a placeholder display name from an email local part.
func nameFromEmail(email string) string {
	local := email
	if i := strings.IndexByte(email, '@'); i >= 0 {
		local = email[:i]
	}
	local = strings.ReplaceAll(local, ".", " ")
	local = strings.TrimSpace(local)
	if local == "" {
		return "Student"
	}
	return strings.ToUpper(local[:1]) + local[1:]
}

// RequestEmailOTP generates and emails a fresh OTP for email+role.
func (s *Service) RequestEmailOTP(ctx context.Context, tx pgx.Tx, req EmailOTPRequest) error {
	if !s.emailCfg.OTPEnabled {
		return phttp.NewBadRequest("email login is disabled")
	}
	if req.Email == "" || !emailRegex.MatchString(req.Email) {
		return phttp.NewBadRequest("valid email is required")
	}
	if !emailOTPRoles[req.Role] {
		return phttp.NewBadRequest("invalid role")
	}

	code := RandomDigits(s.emailCfg.OTPLength)
	if code == "" {
		return fmt.Errorf("generate otp")
	}
	result, err := s.repo.EmailOTPStore(ctx, tx, req.Email, req.Role,
		hashOTP(code), s.emailCfg.OTPTTL, s.emailCfg.OTPResendCooldown)
	if err != nil {
		return fmt.Errorf("store otp: %w", err)
	}
	if result == "cooldown" {
		return phttp.NewBadRequest("please wait before requesting another code")
	}

	if err := s.mailer.SendOTP(ctx, req.Email, code); err != nil {
		return fmt.Errorf("send otp: %w", err)
	}
	return nil
}

// VerifyEmailOTP validates the code and issues a session. Unknown student
// emails are auto-provisioned (unusable password marker + 500 credits); unknown
// guide/college emails return 404 not_registered so the login page can offer
// the matching registration CTA. SetAudit/SetEmailVerified run on success.
func (s *Service) VerifyEmailOTP(ctx context.Context, tx pgx.Tx, req EmailOTPVerifyRequest, ip, ua string) (*User, string, string, error) {
	if !s.emailCfg.OTPEnabled {
		return nil, "", "", phttp.NewBadRequest("email login is disabled")
	}
	if req.Email == "" || !emailRegex.MatchString(req.Email) {
		return nil, "", "", phttp.NewBadRequest("valid email is required")
	}
	if !emailOTPRoles[req.Role] {
		return nil, "", "", phttp.NewBadRequest("invalid role")
	}
	if req.OTP == "" {
		return nil, "", "", phttp.NewBadRequest("OTP is required")
	}

	codes := map[string]string{
		"invalid":  "invalid OTP",
		"expired":  "this code has expired — request a new one",
		"too_many": "too many incorrect attempts — request a new code",
		"none":     "no code was requested for this email",
	}
	result, err := s.repo.EmailOTPConsume(ctx, tx, req.Email, req.Role, hashOTP(req.OTP), s.emailCfg.OTPMaxAttempts)
	if err != nil {
		return nil, "", "", fmt.Errorf("consume otp: %w", err)
	}
	if result != "ok" {
		if msg, ok := codes[result]; ok {
			return nil, "", "", phttp.NewUnauthorized(msg)
		}
		return nil, "", "", phttp.NewUnauthorized("invalid OTP")
	}

	user, err := s.repo.SetAuthEmailAndGetUserByEmail(ctx, tx, req.Email)
	if err != nil {
		if !errors.Is(err, ErrNotFound) {
			return nil, "", "", fmt.Errorf("get user: %w", err)
		}
		// Unknown email. Only a student is auto-provisioned; guide/college
		// accounts are provisioned deliberately (registration / support).
		if req.Role != "student" {
			return nil, "", "", phttp.NewNotFound("not_registered")
		}
		user, err = s.autoCreateStudent(ctx, tx, req.Email)
		if err != nil {
			return nil, "", "", err
		}
	} else if user.Role != req.Role {
		// A registered email used from the wrong tab: guide it to the correct
		// one without leaking which role it belongs to beyond "not registered
		// here".
		return nil, "", "", phttp.NewNotFound("not_registered")
	}

	if user.Suspended {
		return nil, "", "", phttp.NewForbidden("account suspended")
	}

	if err := s.repo.SetEmailVerified(ctx, tx, user.ID); err != nil {
		return nil, "", "", fmt.Errorf("set email verified: %w", err)
	}
	user.EmailVerifiedAt = ptrTime(time.Now())

	if user.Mobile != "" {
		s.claimLandingRequests(ctx, tx, user.ID, user.Mobile)
	}

	accessToken, refreshToken, err := s.issueTokens(user)
	if err != nil {
		return nil, "", "", err
	}
	tokenHash := HashToken(refreshToken)
	expiresAt := time.Now().Add(s.rememberTTL(req.RememberMe))
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "session"); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}
	return user, accessToken, refreshToken, nil
}

// StaffLogin authenticates an admin/support password credential for the
// isolated /superadmin | /supportadmin logins. A valid credential for the wrong
// portal is rejected with 403 (prevents cross-shell confusion); an unknown
// email or bad password is a generic 401 (no enumeration).
func (s *Service) StaffLogin(ctx context.Context, tx pgx.Tx, req StaffLoginRequest, ip, ua string) (*User, string, string, error) {
	if req.ExpectedRole != "admin" && req.ExpectedRole != "support" {
		return nil, "", "", phttp.NewBadRequest("invalid portal")
	}
	if req.Email == "" || req.Password == "" {
		return nil, "", "", phttp.NewUnauthorized("invalid email or password")
	}
	user, err := s.repo.SetAuthEmailAndGetUserByEmail(ctx, tx, req.Email)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, "", "", phttp.NewUnauthorized("invalid email or password")
		}
		return nil, "", "", fmt.Errorf("get user: %w", err)
	}
	if !verifyPassword(req.Password, user.PasswordHash) {
		return nil, "", "", phttp.NewUnauthorized("invalid email or password")
	}
	if user.Role != req.ExpectedRole {
		return nil, "", "", phttp.NewForbidden("this portal is not available for your account")
	}
	if user.Suspended {
		return nil, "", "", phttp.NewForbidden("account suspended")
	}

	accessToken, refreshToken, err := s.issueTokens(user)
	if err != nil {
		return nil, "", "", err
	}
	tokenHash := HashToken(refreshToken)
	expiresAt := time.Now().Add(s.rememberTTL(req.RememberMe))
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "session"); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}
	return user, accessToken, refreshToken, nil
}

// autoCreateStudent provisions an email-verified student with an unusable
// password marker (email OTP is the only login), a student id, a profile stub,
// and the 500-credit opening grant.
func (s *Service) autoCreateStudent(ctx context.Context, tx pgx.Tx, email string) (*User, error) {
	user := &User{
		Email:        email,
		PasswordHash: "!", // unusable — students authenticate by email OTP only
		Role:         "student",
		Name:         nameFromEmail(email),
		StudentID:    "ARV-STU-" + randomAlnum(8),
	}
	if err := s.repo.CreateUser(ctx, tx, user); err != nil {
		return nil, fmt.Errorf("create user: %w", err)
	}
	if err := s.repo.CreateStudentProfile(ctx, tx, user.ID, &StudentSeedPrefs{}); err != nil {
		return nil, fmt.Errorf("create student profile: %w", err)
	}
	if err := s.repo.GrantSignupCredits(ctx, tx, user.ID, signupCreditGrant); err != nil {
		return nil, fmt.Errorf("grant signup credits: %w", err)
	}
	return user, nil
}

// rememberTTL mirrors loginRefreshTTL for the OTP/staff flows.
func (s *Service) rememberTTL(remember bool) time.Duration {
	if remember {
		return s.cfg.RefreshTTL
	}
	return shortSessionTTL
}

// ptrTime formats a time as the RFC3339 string the User DTO carries.
func ptrTime(t time.Time) *string {
	s := t.Format(time.RFC3339)
	return &s
}

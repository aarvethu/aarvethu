// otp_service.go — passwordless email+OTP session mint (user-directed, 2026-10-11).
//
// The email OTP *lifecycle* (generate, store, mail, verify) now lives entirely
// in the web client on Vercel (Nodemailer + the shared platform.fn_email_otp_*
// primitives). The server keeps only the trusted session mint at the end of that
// flow:
//
//	MintEmailSession → the Vercel verify handler has already proven email
//	                   ownership; this issues the AARVETHU session.
//	StaffLogin       → isolated /superadmin | /supportadmin password login.
//
// Student mobile verification lives in the student domain (mobile_service.go).
package identity

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// emailOTPRoles are the roles that may drive the public email+OTP flow.
var emailOTPRoles = map[string]bool{"student": true, "guide": true, "college": true}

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

// MintEmailSession completes an email+OTP login. The caller (the Vercel verify
// handler, authenticated by a shared HMAC secret) has already consumed the OTP,
// so this only resolves/creates the account and issues the session. Unknown
// student emails are auto-provisioned (unusable password marker + 500 credits);
// unknown guide/college emails return 404 not_registered so the login page can
// offer the matching registration CTA. SetEmailVerified/audit run on success.
func (s *Service) MintEmailSession(ctx context.Context, tx pgx.Tx, email, role string, rememberMe bool, ip, ua string) (*User, string, string, error) {
	if email == "" || !emailRegex.MatchString(email) {
		return nil, "", "", phttp.NewBadRequest("valid email is required")
	}
	if !emailOTPRoles[role] {
		return nil, "", "", phttp.NewBadRequest("invalid role")
	}

	user, err := s.repo.SetAuthEmailAndGetUserByEmail(ctx, tx, email)
	if err != nil {
		if !errors.Is(err, ErrNotFound) {
			return nil, "", "", fmt.Errorf("get user: %w", err)
		}
		// Unknown email. Only a student is auto-provisioned; guide/college
		// accounts are provisioned deliberately (registration / support).
		if role != "student" {
			return nil, "", "", phttp.NewNotFound("not_registered")
		}
		user, err = s.autoCreateStudent(ctx, tx, email)
		if err != nil {
			return nil, "", "", err
		}
	} else if user.Role != role {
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
	expiresAt := time.Now().Add(s.rememberTTL(rememberMe))
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "session"); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}
	return user, accessToken, refreshToken, nil
}

// MintClerkSession completes a Clerk student login (user-directed, 2026-10-12).
// The caller (the Vercel Clerk mint handler, authenticated by a shared HMAC
// secret after it verified the Clerk session) has already proven the student
// owns the Clerk-verified email, so this only resolves/links/creates the
// platform account and issues the session. It is student-only: a Clerk email
// that resolves to a guide/college/staff account is rejected with 403 so the
// public student tab can never mint a privileged session.
//
// The account is resolved by the linked Clerk id first (so a changed email
// still signs in), then by the Clerk-verified email. An unknown email is
// auto-provisioned as a student (unusable password marker + 500 credits),
// exactly like the email-OTP path. Linking is idempotent and refuses to move a
// Clerk account onto a second platform user.
func (s *Service) MintClerkSession(ctx context.Context, tx pgx.Tx, clerkID, email string, rememberMe bool, ip, ua string) (*User, string, string, error) {
	if clerkID == "" {
		return nil, "", "", phttp.NewBadRequest("clerk id is required")
	}
	if email == "" || !emailRegex.MatchString(email) {
		return nil, "", "", phttp.NewBadRequest("valid email is required")
	}
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByClerkID(ctx, tx, clerkID)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return nil, "", "", fmt.Errorf("get user by clerk id: %w", err)
	}
	if errors.Is(err, ErrNotFound) {
		// First Clerk login for this account. Resolve by the verified email and
		// link the Clerk id, or auto-provision a fresh student.
		user, err = s.repo.SetAuthEmailAndGetUserByEmail(ctx, tx, email)
		if err != nil {
			if !errors.Is(err, ErrNotFound) {
				return nil, "", "", fmt.Errorf("get user: %w", err)
			}
			user, err = s.autoCreateStudent(ctx, tx, email)
			if err != nil {
				return nil, "", "", err
			}
		} else if user.Role != "student" {
			return nil, "", "", phttp.NewForbidden("this account is not a student account")
		}
		if err := s.repo.SetClerkID(ctx, tx, user.ID, clerkID); err != nil {
			if errors.Is(err, ErrClerkLinked) {
				return nil, "", "", phttp.NewForbidden("this account is already linked to a different sign-in method")
			}
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23505" {
				return nil, "", "", phttp.NewForbidden("this sign-in method is already linked to another account")
			}
			return nil, "", "", fmt.Errorf("link clerk id: %w", err)
		}
	} else if user.Role != "student" {
		return nil, "", "", phttp.NewForbidden("this account is not a student account")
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
	expiresAt := time.Now().Add(s.rememberTTL(rememberMe))
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "clerk"); err != nil {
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

// rememberTTL mirrors loginRefreshTTL for the email-OTP/staff flows.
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

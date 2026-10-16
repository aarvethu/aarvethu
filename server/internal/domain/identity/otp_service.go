// otp_service.go — passwordless email+OTP session mint (user-directed, 2026-10-11;
// staff moved onto OTP 2026-10-12).
//
// The email OTP *lifecycle* (generate, store, mail, verify) now lives entirely
// in the web client on Vercel (Nodemailer + the shared platform.fn_email_otp_*
// primitives). The server keeps only the trusted session mint at the end of that
// flow:
//
//	MintEmailSession → the Vercel verify handler has already proven email
//	                   ownership; this issues the AARVETHU session for
//	                   student/guide/college AND the isolated admin/support
//	                   portals. There is no staff password path.
//
// Student mobile verification lives in the student domain (mobile_service.go).
package identity

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/aarvethu/server/internal/platform/collegeemail"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// emailOTPRoles are the roles that may drive the public email+OTP flow. Staff
// (admin/support) ride the same flow for the isolated /superadmin and
// /supportadmin portals — they are never auto-provisioned.
var emailOTPRoles = map[string]bool{"student": true, "guide": true, "college": true, "admin": true, "support": true}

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
// unknown guide/college/staff emails return 404 not_registered so the login page
// can offer the matching registration CTA (staff are never auto-provisioned —
// only an existing admin/support row can mint a staff session). Because the OTP
// is already consumed, a registered email used from the wrong surface returns a
// 403 ROLE_MISMATCH carrying the actual role (2026-10-13) so the client can name
// it and route to the correct portal. SetEmailVerified/audit run on success.
func (s *Service) MintEmailSession(ctx context.Context, tx pgx.Tx, email, role string, ip, ua string) (*User, string, string, error) {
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
		// Unknown email. An unknown college address on a free-mail provider is
		// refused EARLIER and more precisely than the generic not_registered:
		// a new Gmail "college" can never mint a session (user-directed
		// 2026-10-16). Existing free-mail colleges keep working via the
		// grandfather branch below.
		if role == "college" && collegeemail.IsFreeMail(email) {
			return nil, "", "", phttp.NewInstitutionalEmailRequired(collegeemail.Message)
		}
		// Only a student is auto-provisioned; guide/college accounts are
		// provisioned deliberately (registration / support) and staff accounts
		// only by an existing superadmin.
		if role != "student" {
			return nil, "", "", phttp.NewNotFound("not_registered")
		}
		user, err = s.autoCreateStudent(ctx, tx, email)
		if err != nil {
			return nil, "", "", err
		}
	} else if user.Role != role {
		// A registered email used from the wrong surface. The OTP has already
		// been consumed by the caller, so mailbox ownership IS proven here: it is
		// safe (and user-directed, 2026-10-13) to reveal the actual role in a
		// machine-readable 403 {code: ROLE_MISMATCH, actualRole} so the login page
		// can name it and route the user to the right portal. This replaces the
		// former generic 404 + cross-staff-portal 403. Anonymous probing still
		// learns nothing because /auth/email/check stays boolean-only.
		return nil, "", "", phttp.NewRoleMismatch(user.Role)
	} else if role == "college" && collegeemail.IsFreeMail(email) {
		// Grandfathered legacy free-mail college (user-directed 2026-10-16):
		// the account already exists, so the institution is real and must not be
		// locked out. Allow the mint, but leave a support-visible breadcrumb so
		// these accounts can be migrated to an institutional domain. New Gmail
		// "colleges" are blocked above; this path only ever fires for an
		// existing row.
		slog.Warn("legacy freemail college login", "email_domain", collegeemail.Domain(email))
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
	expiresAt := time.Now().Add(s.cfg.RefreshTTL)
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "session"); err != nil {
		return nil, "", "", fmt.Errorf("create session: %w", err)
	}
	return user, accessToken, refreshToken, nil
}

// MintGoogleSession completes a Google (GIS) student login (user-directed,
// 2026-10-12). The caller (the Vercel Google mint handler, authenticated by a
// shared HMAC secret after it verified the Google ID token) has already proven
// the student owns the Google-verified email, so this only resolves/links/creates
// the platform account and issues the session. It is student-only: a Google
// email that resolves to a guide/college/staff account is rejected with a 403
// ROLE_MISMATCH carrying the actual role (2026-10-13) so the web Student tab can
// route the user to that role's portal rather than dead-end, and so the tab can
// never mint a privileged session.
//
// The account is resolved by the linked Google account id (ID-token `sub`) first
// (so a changed email still signs in), then by the Google-verified email. An
// unknown email is auto-provisioned as a student (unusable password marker + 500
// credits), exactly like the email-OTP path. Linking is idempotent and refuses to
// move a Google account onto a second platform user.
func (s *Service) MintGoogleSession(ctx context.Context, tx pgx.Tx, googleSub, email string, ip, ua string) (*User, string, string, error) {
	if googleSub == "" {
		return nil, "", "", phttp.NewBadRequest("google account is required")
	}
	if email == "" || !emailRegex.MatchString(email) {
		return nil, "", "", phttp.NewBadRequest("valid email is required")
	}
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByGoogleSub(ctx, tx, googleSub)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return nil, "", "", fmt.Errorf("get user by google account: %w", err)
	}
	if errors.Is(err, ErrNotFound) {
		// First Google login for this account. Resolve by the verified email and
		// link the Google account, or auto-provision a fresh student.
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
			// Google-verified mailbox, but the account belongs to another role.
			// Ownership is proven, so reveal the actual role (2026-10-13) and let
			// the client route to that role's portal rather than dead-end.
			return nil, "", "", phttp.NewRoleMismatch(user.Role)
		}
		if err := s.repo.SetGoogleSub(ctx, tx, user.ID, googleSub); err != nil {
			if errors.Is(err, ErrGoogleLinked) {
				return nil, "", "", phttp.NewForbidden("this account is already linked to a different sign-in method")
			}
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23505" {
				return nil, "", "", phttp.NewForbidden("this sign-in method is already linked to another account")
			}
			return nil, "", "", fmt.Errorf("link google account: %w", err)
		}
	} else if user.Role != "student" {
		// Already-linked Google account that is not a student: ownership proven,
		// reveal the role for correct portal routing (2026-10-13).
		return nil, "", "", phttp.NewRoleMismatch(user.Role)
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
	expiresAt := time.Now().Add(s.cfg.RefreshTTL)
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Login", "google"); err != nil {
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

// ptrTime formats a time as the RFC3339 string the User DTO carries.
func ptrTime(t time.Time) *string {
	s := t.Format(time.RFC3339)
	return &s
}

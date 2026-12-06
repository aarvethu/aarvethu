// mobile_service.go — student mobile verification (user-directed, 2026-10-11;
// dev-mock OTP restored 2026-10-29).
//
// The student email-OTP / Google flow proves identity; the mobile gate then
// requires the student to prove a mobile number before /dashboard and the
// student APIs unlock. The primary path is Firebase Phone Auth: SMS delivery
// and OTP confirmation are owned by Firebase on the client, and this service
// verifies the resulting Firebase ID token (Google JWKS) and stamps the proven
// number. When OTP_MOCK_ENABLED is true (the default) the gate ALSO accepts the
// configured OTP_DEV_CODE (default 123456) directly, so the dev/QA sandbox
// works without a real SMS — a user-directed deviation (2026-10-29).
package identity

import (
	"context"
	"errors"
	"fmt"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/qaaccounts"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// RequestStudentMobile validates a mobile before the client asks Firebase to
// send the SMS. It deliberately dispatches nothing itself.
func (s *Service) RequestStudentMobile(_ context.Context, mobile string) error {
	if mobile == "" || !mobileRegex.MatchString(mobile) {
		return phttp.NewBadRequest("a valid 10-digit mobile number is required")
	}
	// A visual-QA mobile needs no SMS: the client skips the Firebase send for
	// an allowlisted number when the QA flag is on (user-directed 2026-12-06).
	// Go itself still dispatches nothing on this route.
	return nil
}

// resolveVerifiedMobile returns the proven 10-digit mobile for a verify
// request. Two paths:
//
//   - Dev-mock (user-directed 2026-10-29): when OTP_MOCK_ENABLED is true, the
//     environment is NOT production and a non-empty OTP is supplied, the OTP
//     must equal OTP_DEV_CODE and the supplied mobile must be shape-valid. No
//     SMS is involved.
//   - Firebase: verify the Phone Auth ID token and use its proven number.
//
// It never touches the database, so it is unit-testable in isolation.
func (s *Service) resolveVerifiedMobile(ctx context.Context, mobile, otp, idToken string) (string, error) {
	// Visual-QA allowlist (user-directed 2026-12-06): with the flag on, the dev
	// code is accepted for the three seeded QA mobiles ONLY — in any
	// environment. The same code for any other mobile is rejected outright, so
	// a real user's number never gets the weaker path.
	if s.qaTestAccountsEnabled && otp != "" && otp == s.otpDevCode {
		if !qaaccounts.IsPhone(mobile) {
			return "", phttp.NewUnauthorized("mobile verification failed")
		}
		return qaaccounts.NormalizePhone(mobile), nil
	}

	if s.otpMockEnabled && !s.isProduction && otp != "" {
		if otp != s.otpDevCode {
			return "", phttp.NewUnauthorized("mobile verification failed")
		}
		if mobile == "" || !mobileRegex.MatchString(mobile) {
			return "", phttp.NewBadRequest("a valid 10-digit mobile number is required")
		}
		return mobile, nil
	}

	if s.firebase == nil || !s.firebase.IsConfigured() {
		return "", &phttp.APIError{Status: 503, Message: ErrFirebaseNotConfigured.Error()}
	}
	proven, _, err := s.firebase.VerifyIDToken(ctx, idToken)
	if err != nil {
		switch {
		case errors.Is(err, ErrFirebaseNotConfigured):
			return "", &phttp.APIError{Status: 503, Message: ErrFirebaseNotConfigured.Error()}
		case errors.Is(err, ErrFirebasePhoneNotIndian):
			return "", phttp.NewBadRequest("a valid Indian mobile number is required")
		case errors.Is(err, ErrFirebaseInvalidToken):
			return "", phttp.NewUnauthorized("mobile verification failed")
		default:
			return "", fmt.Errorf("verify firebase id token: %w", err)
		}
	}
	return proven, nil
}

// VerifyStudentMobile records the proven mobile and re-issues tokens whose
// mobile-verified claim unlocks the student gate. It accepts either the
// dev-mock OTP (when OTP_MOCK_ENABLED is true) or a Firebase Phone Auth ID
// token. Reuses the caller's session path (new session row + audit) so the
// rolled access token is legitimate.
func (s *Service) VerifyStudentMobile(ctx context.Context, tx pgx.Tx, userID, mobile, otp, idToken, ip, ua string) (*User, string, string, time.Duration, error) {
	mobile, err := s.resolveVerifiedMobile(ctx, mobile, otp, idToken)
	if err != nil {
		return nil, "", "", 0, err
	}

	user, err := s.repo.GetUserByID(ctx, tx, userID)
	if err != nil {
		return nil, "", "", 0, phttp.NewUnauthorized("not authenticated")
	}
	if user.Role != "student" {
		return nil, "", "", 0, phttp.NewForbidden("student role required")
	}
	if user.Suspended {
		return nil, "", "", 0, phttp.NewForbidden("account suspended")
	}

	if err := s.repo.SetMobileVerified(ctx, tx, user.ID, mobile); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, "", "", 0, phttp.NewConflict("this mobile number is already linked to another account")
		}
		return nil, "", "", 0, fmt.Errorf("set mobile verified: %w", err)
	}
	user.Mobile = mobile
	user.MobileVerifiedAt = ptrTime(time.Now())
	user.NeedsMobileVerification = false

	// Bind any anonymous "Ask a Guide" landing request for this mobile now that
	// it is proven.
	s.claimLandingRequests(ctx, tx, user.ID, mobile)

	accessToken, refreshToken, err := s.issueTokens(user)
	if err != nil {
		return nil, "", "", 0, err
	}
	tokenHash := HashToken(refreshToken)
	ttl := s.cfg.RefreshTTL
	expiresAt := time.Now().Add(ttl)
	if err := s.repo.CreateSessionAndAuditLog(ctx, tx, user.ID, tokenHash, ip, ua, expiresAt, user.Email, user.Role, "Mobile verified", "user:"+user.ID); err != nil {
		return nil, "", "", 0, fmt.Errorf("create session: %w", err)
	}
	return user, accessToken, refreshToken, ttl, nil
}

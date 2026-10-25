// mobile_service.go — student mobile verification (user-directed, 2026-10-11).
//
// The student email-OTP flow proves email ownership; the mobile gate then
// requires the student to prove a mobile number before /dashboard and the
// student APIs unlock. SMS delivery and OTP confirmation are owned by Firebase
// Phone Auth on the client; this service verifies the resulting Firebase ID
// token (Google JWKS) and stamps the proven number.
package identity

import (
	"context"
	"errors"
	"fmt"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// RequestStudentMobile validates a mobile before the client asks Firebase to
// send the SMS. It deliberately dispatches nothing itself.
func (s *Service) RequestStudentMobile(_ context.Context, mobile string) error {
	if mobile == "" || !mobileRegex.MatchString(mobile) {
		return phttp.NewBadRequest("a valid 10-digit mobile number is required")
	}
	return nil
}

// VerifyStudentMobile verifies the Firebase ID token, records the proven mobile
// and re-issues tokens whose mobile-verified claim unlocks the student gate.
// Reuses the caller's session path (new session row + audit) so the rolled
// access token is legitimate.
func (s *Service) VerifyStudentMobile(ctx context.Context, tx pgx.Tx, userID, idToken, ip, ua string) (*User, string, string, time.Duration, error) {
	if s.firebase == nil || !s.firebase.IsConfigured() {
		return nil, "", "", 0, &phttp.APIError{Status: 503, Message: ErrFirebaseNotConfigured.Error()}
	}
	mobile, _, err := s.firebase.VerifyIDToken(ctx, idToken)
	if err != nil {
		switch {
		case errors.Is(err, ErrFirebaseNotConfigured):
			return nil, "", "", 0, &phttp.APIError{Status: 503, Message: ErrFirebaseNotConfigured.Error()}
		case errors.Is(err, ErrFirebasePhoneNotIndian):
			return nil, "", "", 0, phttp.NewBadRequest("a valid Indian mobile number is required")
		case errors.Is(err, ErrFirebaseInvalidToken):
			return nil, "", "", 0, phttp.NewUnauthorized("mobile verification failed")
		default:
			return nil, "", "", 0, fmt.Errorf("verify firebase id token: %w", err)
		}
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

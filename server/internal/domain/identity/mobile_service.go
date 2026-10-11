// mobile_service.go — student mobile verification (user-directed, 2026-10-11).
//
// The student email-OTP flow proves email ownership; the mobile gate then
// requires the student to prove a mobile number before /dashboard and the
// student APIs unlock. The OTP is mocked for now (MOBILE_OTP_MOCK accepts any
// 6-digit code) — the flip is one env var once SMS delivery ships.
package identity

import (
	"context"
	"fmt"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
)

// RequestStudentMobile validates a mobile for verification. No SMS is
// dispatched yet; the client shows the mock hint. Non-mock mode still returns
// success so the UI is unchanged when SMS is wired later.
func (s *Service) RequestStudentMobile(_ context.Context, mobile string) error {
	if mobile == "" || !mobileRegex.MatchString(mobile) {
		return phttp.NewBadRequest("a valid 10-digit mobile number is required")
	}
	return nil
}

// VerifyStudentMobile records the verified mobile and re-issues tokens whose
// mobile-verified claim unlocks the student gate. Reuses the caller's session
// path (new session row + audit) so the rolled access token is legitimate.
func (s *Service) VerifyStudentMobile(ctx context.Context, tx pgx.Tx, userID, mobile, otp, ip, ua string) (*User, string, string, time.Duration, error) {
	if mobile == "" || !mobileRegex.MatchString(mobile) {
		return nil, "", "", 0, phttp.NewBadRequest("a valid 10-digit mobile number is required")
	}
	if s.emailCfg.MobileOTPMock {
		if len(otp) != 6 {
			return nil, "", "", 0, phttp.NewUnauthorized("invalid OTP")
		}
	} else if otp == "" || otp != s.otpDevCode {
		return nil, "", "", 0, phttp.NewUnauthorized("invalid OTP")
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

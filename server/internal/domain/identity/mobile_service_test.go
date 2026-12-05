package identity

import (
	"context"
	"errors"
	"net/http"
	"testing"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

func statusOf(t *testing.T, err error) int {
	t.Helper()
	var apiErr *phttp.APIError
	if !errors.As(err, &apiErr) {
		t.Fatalf("error = %v (%T); want *phttp.APIError", err, err)
	}
	return apiErr.Status
}

func TestResolveVerifiedMobileMockAcceptsConfiguredCode(t *testing.T) {
	svc := &Service{otpMockEnabled: true, otpDevCode: "123456"}
	mobile, err := svc.resolveVerifiedMobile(context.Background(), "9876543210", "123456", "")
	if err != nil {
		t.Fatalf("resolveVerifiedMobile returned %v", err)
	}
	if mobile != "9876543210" {
		t.Fatalf("mobile = %q; want 9876543210", mobile)
	}
}

func TestResolveVerifiedMobileMockRejectsWrongCode(t *testing.T) {
	svc := &Service{otpMockEnabled: true, otpDevCode: "123456"}
	_, err := svc.resolveVerifiedMobile(context.Background(), "9876543210", "000000", "")
	if got := statusOf(t, err); got != http.StatusUnauthorized {
		t.Fatalf("status = %d; want 401", got)
	}
}

func TestResolveVerifiedMobileMockRejectsBadMobileShape(t *testing.T) {
	svc := &Service{otpMockEnabled: true, otpDevCode: "123456"}
	_, err := svc.resolveVerifiedMobile(context.Background(), "12345", "123456", "")
	if got := statusOf(t, err); got != http.StatusBadRequest {
		t.Fatalf("status = %d; want 400", got)
	}
}

// With the mock disabled a supplied OTP must not be honored: the request falls
// through to the Firebase path, which is unconfigured here (503).
func TestResolveVerifiedMobileMockDisabledFallsBackToFirebase(t *testing.T) {
	svc := &Service{otpMockEnabled: false, otpDevCode: "123456", firebase: NewFirebaseVerifier("")}
	_, err := svc.resolveVerifiedMobile(context.Background(), "9876543210", "123456", "token")
	if got := statusOf(t, err); got != http.StatusServiceUnavailable {
		t.Fatalf("status = %d; want 503", got)
	}
}

// In production the dev-mock OTP is inert even when the flag is on, so the
// 123456 bypass can never mint a verified mobile on a production deployment.
func TestResolveVerifiedMobileMockInertInProduction(t *testing.T) {
	svc := &Service{otpMockEnabled: true, otpDevCode: "123456", isProduction: true, firebase: NewFirebaseVerifier("")}
	_, err := svc.resolveVerifiedMobile(context.Background(), "9876543210", "123456", "")
	if got := statusOf(t, err); got != http.StatusServiceUnavailable {
		t.Fatalf("status = %d; want 503 (mock must not run in production)", got)
	}
}

func TestResolveVerifiedMobileFirebasePath(t *testing.T) {
	svc, sign := newRegistrationTestService(t, "test-project")
	mobile, err := svc.resolveVerifiedMobile(context.Background(), "", "", sign())
	if err != nil {
		t.Fatalf("resolveVerifiedMobile returned %v", err)
	}
	if mobile != "9876543210" {
		t.Fatalf("mobile = %q; want 9876543210", mobile)
	}
}

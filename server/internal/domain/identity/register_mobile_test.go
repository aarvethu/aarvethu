package identity

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"fmt"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// newRegistrationTestService returns a Service wired to a Firebase verifier
// pointed at a local JWKS server, plus a function that signs a valid ID token.
func newRegistrationTestService(t *testing.T, projectID string) (*Service, func() string) {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	jwks := fmt.Sprintf(`{"keys":[{"kid":"test-kid","kty":"RSA","alg":"RS256","use":"sig","n":%q,"e":%q}]}`,
		base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
		base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()))
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(jwks))
	}))
	t.Cleanup(server.Close)

	v := NewFirebaseVerifier(projectID)
	v.jwksURL = server.URL
	v.client = server.Client()

	sign := func() string {
		token := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{
			"iss":          "https://securetoken.google.com/" + projectID,
			"aud":          projectID,
			"sub":          "firebase-uid",
			"iat":          time.Now().Add(-time.Minute).Unix(),
			"exp":          time.Now().Add(time.Hour).Unix(),
			"phone_number": "+919876543210",
			"firebase":     map[string]any{"sign_in_provider": "phone"},
		})
		token.Header["kid"] = "test-kid"
		signed, err := token.SignedString(key)
		if err != nil {
			t.Fatal(err)
		}
		return signed
	}
	return &Service{firebase: v}, sign
}

func TestVerifyRegistrationMobileMatchingNumber(t *testing.T) {
	svc, sign := newRegistrationTestService(t, "test-project")
	mobile, err := svc.verifyRegistrationMobile(context.Background(), "9876543210", sign())
	if err != nil {
		t.Fatalf("verifyRegistrationMobile returned %v", err)
	}
	if mobile != "9876543210" {
		t.Fatalf("mobile = %q; want 9876543210", mobile)
	}
}

func TestVerifyRegistrationMobileRejectsMismatch(t *testing.T) {
	svc, sign := newRegistrationTestService(t, "test-project")
	_, err := svc.verifyRegistrationMobile(context.Background(), "9123456789", sign())
	apiErr, ok := err.(*phttp.APIError)
	if !ok || apiErr.Status != http.StatusBadRequest {
		t.Fatalf("error = %v; want 400 APIError", err)
	}
}

func TestVerifyRegistrationMobileUnconfigured(t *testing.T) {
	svc := &Service{firebase: NewFirebaseVerifier("")}
	_, err := svc.verifyRegistrationMobile(context.Background(), "9876543210", "token")
	apiErr, ok := err.(*phttp.APIError)
	if !ok || apiErr.Status != http.StatusServiceUnavailable {
		t.Fatalf("error = %v; want 503 APIError", err)
	}
}

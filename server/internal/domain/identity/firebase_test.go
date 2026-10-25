package identity

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestNormalizeFirebasePhone(t *testing.T) {
	cases := []struct {
		in   string
		want string
		ok   bool
	}{
		{"+919876543210", "9876543210", true},
		{"9876543210", "9876543210", true},
		{"+91 98765 43210", "9876543210", true},
		{"09876543210", "9876543210", true},
		{"+15551234567", "", false},
		{"12345", "", false},
		{"", "", false},
	}
	for _, tc := range cases {
		got, err := normalizeFirebasePhone(tc.in)
		if tc.ok {
			if err != nil || got != tc.want {
				t.Fatalf("normalizeFirebasePhone(%q) = %q, %v; want %q", tc.in, got, err, tc.want)
			}
			continue
		}
		if !errors.Is(err, ErrFirebasePhoneNotIndian) {
			t.Fatalf("normalizeFirebasePhone(%q) error = %v; want ErrFirebasePhoneNotIndian", tc.in, err)
		}
	}
}

func TestFirebaseVerifierUnconfigured(t *testing.T) {
	v := NewFirebaseVerifier("  ")
	if v.IsConfigured() {
		t.Fatal("verifier with blank project id must be unconfigured")
	}
	if _, _, err := v.VerifyIDToken(context.Background(), "token"); !errors.Is(err, ErrFirebaseNotConfigured) {
		t.Fatalf("VerifyIDToken error = %v; want ErrFirebaseNotConfigured", err)
	}
}

func TestFirebaseVerifierValidToken(t *testing.T) {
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
	defer server.Close()

	v := NewFirebaseVerifier("test-project")
	v.jwksURL = server.URL
	v.client = server.Client()

	sign := func(provider, audience string) string {
		token := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{
			"iss":          "https://securetoken.google.com/test-project",
			"aud":          audience,
			"sub":          "firebase-uid",
			"iat":          time.Now().Add(-time.Minute).Unix(),
			"exp":          time.Now().Add(time.Hour).Unix(),
			"phone_number": "+919876543210",
			"firebase":     map[string]any{"sign_in_provider": provider},
		})
		token.Header["kid"] = "test-kid"
		signed, err := token.SignedString(key)
		if err != nil {
			t.Fatal(err)
		}
		return signed
	}

	mobile, uid, err := v.VerifyIDToken(context.Background(), sign("phone", "test-project"))
	if err != nil {
		t.Fatalf("VerifyIDToken returned %v", err)
	}
	if mobile != "9876543210" || uid != "firebase-uid" {
		t.Fatalf("VerifyIDToken = %q, %q; want 9876543210, firebase-uid", mobile, uid)
	}

	if _, _, err := v.VerifyIDToken(context.Background(), sign("password", "test-project")); !errors.Is(err, ErrFirebaseInvalidToken) {
		t.Fatalf("non-phone provider error = %v; want ErrFirebaseInvalidToken", err)
	}
	if _, _, err := v.VerifyIDToken(context.Background(), sign("phone", "other-project")); !errors.Is(err, ErrFirebaseInvalidToken) {
		t.Fatalf("wrong audience error = %v; want ErrFirebaseInvalidToken", err)
	}
}

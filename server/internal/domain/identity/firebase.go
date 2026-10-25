// firebase.go — Firebase ID-token verification for the student mobile gate.
//
// Firebase Phone Auth owns SMS delivery and OTP confirmation on the client. The
// client then presents the resulting Firebase ID token here; the server proves
// the token with Google's public JWKS and reads the verified phone number. Only
// FIREBASE_PROJECT_ID is required (no service-account key: ID-token
// verification never needs one).
package identity

import (
	"context"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	firebaseJWKSURL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
	firebaseIssuer  = "https://securetoken.google.com/"
)

// ErrFirebaseNotConfigured is returned when FIREBASE_PROJECT_ID is empty.
var ErrFirebaseNotConfigured = errors.New("firebase mobile verification is not configured")

// ErrFirebaseInvalidToken is returned for any token that fails verification.
var ErrFirebaseInvalidToken = errors.New("invalid firebase id token")

// ErrFirebasePhoneNotIndian is returned when the verified number is not an
// Indian mobile the platform can store.
var ErrFirebasePhoneNotIndian = errors.New("phone number is not a valid Indian mobile")

// FirebaseVerifier verifies Firebase ID tokens against Google's JWKS. Keys are
// cached briefly and refreshed when an unknown key id arrives (normal rotation).
type FirebaseVerifier struct {
	projectID string
	jwksURL   string
	client    *http.Client

	mu      sync.RWMutex
	keys    map[string]*rsa.PublicKey
	fetched time.Time
	ttl     time.Duration
}

// NewFirebaseVerifier builds a verifier for a Firebase project. Empty projectID
// keeps the verifier unconfigured (VerifyIDToken returns
// ErrFirebaseNotConfigured) so the server can boot before credentials exist.
func NewFirebaseVerifier(projectID string) *FirebaseVerifier {
	return &FirebaseVerifier{
		projectID: strings.TrimSpace(projectID),
		jwksURL:   firebaseJWKSURL,
		client:    &http.Client{Timeout: 5 * time.Second},
		keys:      map[string]*rsa.PublicKey{},
		ttl:       time.Hour,
	}
}

// IsConfigured reports whether a project id is set.
func (v *FirebaseVerifier) IsConfigured() bool {
	return v != nil && v.projectID != ""
}

type firebaseClaims struct {
	PhoneNumber string `json:"phone_number"`
	Firebase    struct {
		SignInProvider string `json:"sign_in_provider"`
	} `json:"firebase"`
	jwt.RegisteredClaims
}

type jwksDocument struct {
	Keys []struct {
		Kid string `json:"kid"`
		Kty string `json:"kty"`
		Alg string `json:"alg"`
		Use string `json:"use"`
		N   string `json:"n"`
		E   string `json:"e"`
	} `json:"keys"`
}

// VerifyIDToken checks the RS256 signature, issuer, audience, expiry and phone
// sign-in claims, then returns the normalized 10-digit Indian mobile and the
// Firebase subject (uid).
func (v *FirebaseVerifier) VerifyIDToken(ctx context.Context, idToken string) (string, string, error) {
	if !v.IsConfigured() {
		return "", "", ErrFirebaseNotConfigured
	}
	if strings.TrimSpace(idToken) == "" {
		return "", "", ErrFirebaseInvalidToken
	}

	claims := &firebaseClaims{}
	token, err := jwt.ParseWithClaims(
		idToken,
		claims,
		v.keyFunc(ctx),
		jwt.WithValidMethods([]string{"RS256"}),
		jwt.WithIssuer(firebaseIssuer+v.projectID),
		jwt.WithAudience(v.projectID),
		jwt.WithExpirationRequired(),
		jwt.WithLeeway(30*time.Second),
	)
	if err != nil || !token.Valid {
		return "", "", ErrFirebaseInvalidToken
	}
	if claims.Firebase.SignInProvider != "phone" || claims.Subject == "" {
		return "", "", ErrFirebaseInvalidToken
	}

	mobile, err := normalizeFirebasePhone(claims.PhoneNumber)
	if err != nil {
		return "", "", err
	}
	return mobile, claims.Subject, nil
}

func (v *FirebaseVerifier) keyFunc(ctx context.Context) jwt.Keyfunc {
	return func(token *jwt.Token) (interface{}, error) {
		kid, _ := token.Header["kid"].(string)
		if kid == "" {
			return nil, ErrFirebaseInvalidToken
		}
		return v.signingKey(ctx, kid)
	}
}

func (v *FirebaseVerifier) signingKey(ctx context.Context, kid string) (*rsa.PublicKey, error) {
	v.mu.RLock()
	key := v.keys[kid]
	fresh := time.Since(v.fetched) < v.ttl
	v.mu.RUnlock()
	if key != nil && fresh {
		return key, nil
	}

	if err := v.refreshKeys(ctx); err != nil && key == nil {
		return nil, err
	}

	v.mu.RLock()
	key = v.keys[kid]
	v.mu.RUnlock()
	if key == nil {
		return nil, ErrFirebaseInvalidToken
	}
	return key, nil
}

func (v *FirebaseVerifier) refreshKeys(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, v.jwksURL, nil)
	if err != nil {
		return fmt.Errorf("firebase jwks request: %w", err)
	}
	resp, err := v.client.Do(req)
	if err != nil {
		return fmt.Errorf("firebase jwks fetch: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("firebase jwks status %d", resp.StatusCode)
	}

	var doc jwksDocument
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&doc); err != nil {
		return fmt.Errorf("firebase jwks decode: %w", err)
	}

	keys := make(map[string]*rsa.PublicKey, len(doc.Keys))
	for _, item := range doc.Keys {
		if item.Kid == "" || item.Kty != "RSA" || (item.Use != "" && item.Use != "sig") {
			continue
		}
		key, err := parseJWK(item.N, item.E)
		if err != nil {
			continue
		}
		keys[item.Kid] = key
	}
	if len(keys) == 0 {
		return errors.New("firebase jwks contained no usable keys")
	}

	v.mu.Lock()
	v.keys = keys
	v.fetched = time.Now()
	v.mu.Unlock()
	return nil
}

func parseJWK(n, e string) (*rsa.PublicKey, error) {
	modulus, err := base64.RawURLEncoding.DecodeString(n)
	if err != nil {
		return nil, err
	}
	exponent, err := base64.RawURLEncoding.DecodeString(e)
	if err != nil {
		return nil, err
	}
	if len(modulus) == 0 || len(exponent) == 0 {
		return nil, errors.New("empty jwk component")
	}
	return &rsa.PublicKey{
		N: new(big.Int).SetBytes(modulus),
		E: int(new(big.Int).SetBytes(exponent).Int64()),
	}, nil
}

// normalizeFirebasePhone converts an E.164 number (e.g. +919876543210) to the
// 10-digit Indian form platform.fn_stamp_mobile_verified accepts.
func normalizeFirebasePhone(raw string) (string, error) {
	var digits strings.Builder
	for _, r := range strings.TrimSpace(raw) {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		}
	}
	s := digits.String()
	switch {
	case len(s) == 12 && strings.HasPrefix(s, "91"):
		s = s[2:]
	case len(s) == 11 && strings.HasPrefix(s, "0"):
		s = s[1:]
	}
	if !mobileRegex.MatchString(s) {
		return "", ErrFirebasePhoneNotIndian
	}
	return s, nil
}

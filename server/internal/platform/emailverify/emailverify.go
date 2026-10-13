// Package emailverify verifies the short-lived, signed `verificationToken`
// minted by the web client after it proved mailbox ownership via the
// /api/auth/email/verify/* routes (user-directed 2026-10-13).
//
// The token is `<exp>.<hex hmac>` where the HMAC-SHA256 covers
// `email|purpose|exp`, keyed by the shared OTP_EMAIL_SECRET. The same secret
// authenticates the session-mint bridge, so no new secret is introduced. A token
// issued for one purpose can never be replayed against another, and it expires.
package emailverify

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strconv"
	"strings"
	"time"
)

// ErrInvalid is returned for any malformed/tampered/mismatched token.
var ErrInvalid = errors.New("invalid email verification token")

// ErrExpired is returned when the token's signature is valid but it has expired.
var ErrExpired = errors.New("expired email verification token")

// Verify checks a token against the expected email + purpose. An empty secret or
// token is invalid. The email is normalized (trim + lower-case) exactly as the
// web client does before signing.
func Verify(secret, token, email, purpose string) error {
	if secret == "" || token == "" {
		return ErrInvalid
	}
	parts := strings.SplitN(token, ".", 2)
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return ErrInvalid
	}
	exp, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil {
		return ErrInvalid
	}
	if time.Now().Unix() > exp {
		return ErrExpired
	}
	payload := strings.ToLower(strings.TrimSpace(email)) + "|" + purpose + "|" + parts[0]
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	want := hex.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(parts[1]), []byte(want)) {
		return ErrInvalid
	}
	return nil
}

// Purposes enforced server-side. Keep in lockstep with the web client's
// lib/otp/purposes.ts.
const (
	PurposeGuideRegister      = "verify:guide-register"
	PurposeCollegeLogin       = "verify:college-login"
	PurposeCollegeOfficial    = "verify:college-official"
	PurposeCollegeRep         = "verify:college-rep"
	PurposeLanding            = "verify:landing"
	PurposeStaffCreate        = "verify:staff-create"
	PurposePartnerRequest     = "verify:partner-request"
	PurposeCollegeProfileEdit = "verify:college-profile-edit"
)
package emailverify

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"testing"
	"time"
)

// mint mirrors the web client's signVerificationToken so the test exercises the
// exact wire format the server must accept.
func mint(secret, email, purpose string, ttlSeconds int64) string {
	exp := time.Now().Unix() + ttlSeconds
	payload := email + "|" + purpose + "|" + strconv.FormatInt(exp, 10)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return strconv.FormatInt(exp, 10) + "." + hex.EncodeToString(mac.Sum(nil))
}

func TestVerifyAcceptsValidToken(t *testing.T) {
	const secret = "s3cr3t"
	tok := mint(secret, "faizal@gmail.com", PurposeGuideRegister, 900)
	if err := Verify(secret, tok, "faizal@gmail.com", PurposeGuideRegister); err != nil {
		t.Fatalf("expected valid token, got %v", err)
	}
	// Email is normalized (mixed case + surrounding spaces) exactly as the web
	// client signs it.
	if err := Verify(secret, tok, "  Faizal@Gmail.com ", PurposeGuideRegister); err != nil {
		t.Fatalf("expected normalized email to verify, got %v", err)
	}
}

func TestVerifyRejectsWrongPurpose(t *testing.T) {
	const secret = "s3cr3t"
	tok := mint(secret, "a@b.co", PurposeCollegeLogin, 900)
	if err := Verify(secret, tok, "a@b.co", PurposeCollegeOfficial); err == nil {
		t.Fatal("expected purpose mismatch to fail")
	}
}

func TestVerifyRejectsTamperedEmail(t *testing.T) {
	const secret = "s3cr3t"
	tok := mint(secret, "a@b.co", PurposeLanding, 900)
	if err := Verify(secret, tok, "evil@b.co", PurposeLanding); err == nil {
		t.Fatal("expected tampered email to fail")
	}
}

func TestVerifyRejectsExpiredAndMalformed(t *testing.T) {
	const secret = "s3cr3t"
	expired := mint(secret, "a@b.co", PurposeLanding, -10)
	if err := Verify(secret, expired, "a@b.co", PurposeLanding); err != ErrExpired {
		t.Fatalf("expected ErrExpired, got %v", err)
	}
	for _, bad := range []string{"", "nonsense", "123", "123.", ".abc", "notanint.deadbeef"} {
		if err := Verify(secret, bad, "a@b.co", PurposeLanding); err == nil {
			t.Fatalf("expected malformed token %q to fail", bad)
		}
	}
	if err := Verify("", mint(secret, "a@b.co", PurposeLanding, 900), "a@b.co", PurposeLanding); err == nil {
		t.Fatal("expected empty secret to fail")
	}
}
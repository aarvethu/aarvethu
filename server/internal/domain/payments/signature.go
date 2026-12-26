package payments

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"strings"
)

// ComputeCheckoutSignature returns the lowercase hex HMAC-SHA256 of
// "<order_id>|<payment_id>" keyed with the Razorpay key secret.
func ComputeCheckoutSignature(orderID, paymentID, keySecret string) string {
	mac := hmac.New(sha256.New, []byte(keySecret))
	mac.Write([]byte(orderID))
	mac.Write([]byte("|"))
	mac.Write([]byte(paymentID))
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyCheckoutSignature checks the checkout callback signature in constant
// time. Tampered or missing values are rejected.
func VerifyCheckoutSignature(orderID, paymentID, signature, keySecret string) bool {
	if orderID == "" || paymentID == "" || signature == "" || keySecret == "" {
		return false
	}
	expected := ComputeCheckoutSignature(orderID, paymentID, keySecret)
	return hmac.Equal([]byte(strings.ToLower(signature)), []byte(expected))
}

// ComputeWebhookSignature returns the lowercase hex HMAC-SHA256 of the RAW
// request body bytes keyed with the webhook secret. The body must be hashed
// before any JSON decode/re-marshal.
func ComputeWebhookSignature(rawBody []byte, webhookSecret string) string {
	mac := hmac.New(sha256.New, []byte(webhookSecret))
	mac.Write(rawBody)
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyWebhookSignature checks X-Razorpay-Signature against the current
// webhook secret, and optionally the previous secret during a rotation window.
func VerifyWebhookSignature(rawBody []byte, signature, currentSecret, previousSecret string) bool {
	if len(rawBody) == 0 || signature == "" {
		return false
	}
	sig := []byte(strings.ToLower(strings.TrimSpace(signature)))
	if currentSecret != "" {
		expected := ComputeWebhookSignature(rawBody, currentSecret)
		if hmac.Equal(sig, []byte(expected)) {
			return true
		}
	}
	if previousSecret != "" {
		expected := ComputeWebhookSignature(rawBody, previousSecret)
		if hmac.Equal(sig, []byte(expected)) {
			return true
		}
	}
	return false
}

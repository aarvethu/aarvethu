package payments

import "testing"

func TestCheckoutSignature(t *testing.T) {
	secret := "rzp_test_secret"
	sig := ComputeCheckoutSignature("order_abc", "pay_xyz", secret)
	if !VerifyCheckoutSignature("order_abc", "pay_xyz", sig, secret) {
		t.Fatal("valid checkout signature rejected")
	}
	if VerifyCheckoutSignature("order_abc", "pay_xyz", sig+"0", secret) {
		t.Fatal("tampered checkout signature accepted")
	}
	if VerifyCheckoutSignature("order_other", "pay_xyz", sig, secret) {
		t.Fatal("signature accepted for a different order")
	}
	if VerifyCheckoutSignature("order_abc", "pay_xyz", "", secret) {
		t.Fatal("empty signature accepted")
	}
	if VerifyCheckoutSignature("order_abc", "pay_xyz", sig, "wrong_secret") {
		t.Fatal("signature accepted under wrong secret")
	}
}

func TestWebhookSignatureAndRotation(t *testing.T) {
	body := []byte(`{"event":"payment.captured","payload":{}}`)
	current := "whsec_current"
	previous := "whsec_previous"
	sig := ComputeWebhookSignature(body, current)
	if !VerifyWebhookSignature(body, sig, current, "") {
		t.Fatal("valid webhook signature rejected")
	}
	if VerifyWebhookSignature([]byte(`{"event":"payment.captured","payload":{}} `), sig, current, "") {
		t.Fatal("1-byte tampered body accepted")
	}
	if VerifyWebhookSignature(body, sig, "other_secret", "") {
		t.Fatal("signature accepted under wrong secret")
	}
	prevSig := ComputeWebhookSignature(body, previous)
	if !VerifyWebhookSignature(body, prevSig, current, previous) {
		t.Fatal("previous secret fallback rejected during rotation")
	}
	if VerifyWebhookSignature(body, prevSig, current, "") {
		t.Fatal("previous signature accepted after rotation window closed")
	}
	if VerifyWebhookSignature(body, "", current, previous) {
		t.Fatal("empty signature accepted")
	}
}

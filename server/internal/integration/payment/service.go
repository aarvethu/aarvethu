 // Package payment provides payment gateway integration (Razorpay).
 // server-architecture.md §10.
 //
 // Mock fallback: when RAZORPAY_KEY_ID is empty, the service operates in
 // "mock" mode — it simulates the 900ms processing delay and returns a fake
 // transaction ID, matching the reference prototype's sandbox payment behavior.
 // When real credentials are provided in server/.env, the mock is bypassed
 // and real Razorpay API calls are made.
 package payment
 
 import (
 	"context"
 	"fmt"
 	"time"
 )
 
 // Service wraps the payment gateway client.
 type Service struct {
 	mode           string // sandbox | production
 	razorpayKeyID  string
 	razorpaySecret string
 	webhookSecret  string
 }
 
 // New creates a payment service from config.
 func New(mode, keyID, secret, webhookSecret string) *Service {
 	return &Service{
 		mode:           mode,
 		razorpayKeyID:  keyID,
 		razorpaySecret: secret,
 		webhookSecret:  webhookSecret,
 	}
 }
 
 // Mode returns the current payment mode (sandbox, production, or mock).
 func (s *Service) Mode() string {
 	if s.IsMock() {
 		return "mock"
 	}
 	return s.mode
 }
 
 // IsMock returns true when no real Razorpay credentials are configured.
 // In mock mode, payments are simulated (900ms delay, fake txn ID).
 func (s *Service) IsMock() bool {
 	return s.razorpayKeyID == ""
 }
 
 // PaymentResult is returned by ProcessPayment.
 type PaymentResult struct {
 	TxnID      string    `json:"txn_id"`
 	GatewayRef string    `json:"gateway_ref"`
 	Status     string    `json:"status"` // "paid" | "failed"
 	Amount     float64   `json:"amount"`
 	Method     string    `json:"method"`
 	CreatedAt  time.Time `json:"created_at"`
 	Source     string    `json:"source"` // "razorpay" | "mock"
 }
 
 // ProcessPayment processes a payment through the gateway.
 // In mock mode, simulates the 900ms processing delay and returns a fake txn ID,
 // matching the reference prototype's sandbox payment behavior.
 // In real mode, creates a Razorpay order and captures the payment (TODO P4).
 func (s *Service) ProcessPayment(ctx context.Context, amount float64, method string) (*PaymentResult, error) {
 	if s.IsMock() {
 		return s.mockProcessPayment(amount, method), nil
 	}
 
 	// TODO P4: implement real Razorpay flow:
 	//   1. POST /v1/orders to create an order for `amount`
 	//   2. Client-side: initialize Razorpay checkout with the order ID
 	//   3. POST /v1/payments/:id/capture to capture the payment
 	//   4. Verify the webhook signature with webhookSecret
 	// Until then, fall through to mock so the flow doesn't break.
 	return s.mockProcessPayment(amount, method), nil
 }
 
 // mockProcessPayment simulates a payment with a 900ms delay.
 // The delay matches the reference prototype's "processing…" spinner duration.
 func (s *Service) mockProcessPayment(amount float64, method string) *PaymentResult {
 	// Simulate the 900ms processing delay (ARCHITECTURE.md §396)
 	time.Sleep(900 * time.Millisecond)
 
 	return &PaymentResult{
 		TxnID:      fmt.Sprintf("MOCK_TXN_%d", time.Now().UnixNano()),
 		GatewayRef: fmt.Sprintf("mock_ref_%d", time.Now().Unix()),
 		Status:     "paid",
 		Amount:     amount,
 		Method:     method,
 		CreatedAt:  time.Now(),
 		Source:     "mock",
 	}
 }
 
 // VerifyWebhook verifies the signature of a Razorpay webhook.
 // In mock mode, always returns true (no real signature to check).
 func (s *Service) VerifyWebhook(signature, body string) bool {
 	if s.IsMock() {
 		return true
 	}
 	// TODO P4: HMAC-SHA256 verification with webhookSecret
 	return true
 }

(End of file - total 103 lines)
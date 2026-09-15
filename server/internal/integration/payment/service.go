 // Package payment provides the internal payment gateway used by the
 // admissions payment flow.
 // server-architecture.md §10.
 //
 // Razorpay gateway is DISABLED (user-directed deviation, 2026-09-15, AGENTS.md
 // §3.2): the real-Razorpay config fields, env reads and API path are commented
 // out. The service is ALWAYS in mock mode — it simulates the 900ms processing
 // delay and returns a fake transaction ID, matching the reference prototype's
 // sandbox payment behavior. The payment *step* (application fee → status
 // machine → receipts → admin Payments tab) stays fully functional through this
 // internal mock gateway; no real money is involved.
 //
 // Re-enable real Razorpay by uncommenting the fields + constructor params and
 // restoring the real API path (TODO P4).
 package payment

 import (
 	"context"
 	"fmt"
 	"time"
 )

 // Service wraps the payment gateway client.
 type Service struct {
 	// Razorpay gateway disabled (AGENTS.md §3.2). Fields removed.
 	// mode           string // sandbox | production
 	// razorpayKeyID  string
 	// razorpaySecret string
 	// webhookSecret  string
 }

 // New creates a mock-only payment service.
 func New() *Service {
 	return &Service{}
 }

 // Mode returns the current payment mode. Always "mock" (Razorpay disabled).
 func (s *Service) Mode() string {
 	return "mock"
 }

 // IsMock always returns true — the Razorpay gateway is disabled.
 func (s *Service) IsMock() bool {
 	return true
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
 // Always mock: simulates the 900ms processing delay and returns a fake txn ID,
 // matching the reference prototype's sandbox payment behavior. The real
 // Razorpay flow is disabled (AGENTS.md §3.2); re-enable by uncommenting the
 // TODO P4 path in a future build.
 func (s *Service) ProcessPayment(ctx context.Context, amount float64, method string) (*PaymentResult, error) {
 	// Razorpay gateway disabled (AGENTS.md §3.2) — always mock.
 	// if !s.IsMock() {
 	// 	// TODO P4: implement real Razorpay flow:
 	// 	//   1. POST /v1/orders to create an order for `amount`
 	// 	//   2. Client-side: initialize Razorpay checkout with the order ID
 	// 	//   3. POST /v1/payments/:id/capture to capture the payment
 	// 	//   4. Verify the webhook signature with webhookSecret
 	// }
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
 // Always returns true — the Razorpay gateway (and its webhook) is disabled.
 func (s *Service) VerifyWebhook(signature, body string) bool {
 	// Razorpay disabled — no real signature to check.
 	// if !s.IsMock() {
 	// 	// TODO P4: HMAC-SHA256 verification with webhookSecret
 	// }
 	return true
 }

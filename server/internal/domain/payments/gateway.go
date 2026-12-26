package payments

import (
	"context"
	"fmt"
	"net/http"
)

// Order is the safe subset of a Razorpay order.
type Order struct {
	ID         string `json:"id"`
	Amount     int64  `json:"amount"`
	AmountPaid int64  `json:"amount_paid"`
	AmountDue  int64  `json:"amount_due"`
	Currency   string `json:"currency"`
	Receipt    string `json:"receipt"`
	Status     string `json:"status"`
	Attempts   int    `json:"attempts"`
}

// Payment is the safe subset of a Razorpay payment.
type Payment struct {
	ID             string `json:"id"`
	OrderID        string `json:"order_id"`
	Status         string `json:"status"`
	Currency       string `json:"currency"`
	Amount         int64  `json:"amount"`
	AmountRefunded int64  `json:"amount_refunded"`
	Captured       bool   `json:"captured"`
	Method         string `json:"method"`
}

// Refund is the safe subset of a Razorpay refund.
type Refund struct {
	ID             string `json:"id"`
	PaymentID      string `json:"payment_id"`
	Amount         int64  `json:"amount"`
	Currency       string `json:"currency"`
	Status         string `json:"status"`
	SpeedRequested string `json:"speed_requested"`
	SpeedProcessed string `json:"speed_processed"`
	CreatedAt      int64  `json:"created_at"`
}

// CreateOrderRequest is the server-built order payload. AmountPaise is always
// computed server-side; clients never send it.
type CreateOrderRequest struct {
	AmountPaise int64
	Currency    string
	Receipt     string
	Notes       map[string]string
}

// CreateRefundRequest asks Razorpay to refund a captured payment. AmountPaise
// <= 0 performs a full refund (field omitted from the wire payload).
type CreateRefundRequest struct {
	PaymentID   string
	AmountPaise int64
	Speed       string
}

// GatewayError is Razorpay's structured error envelope. Callers branch on
// Code / Reason / Source and must never branch on Description.
type GatewayError struct {
	HTTPStatus  int
	Code        string
	Reason      string
	Source      string
	Step        string
	Description string
	Field       string
}

func (e *GatewayError) Error() string {
	code := e.Code
	if code == "" {
		code = fmt.Sprintf("HTTP_%d", e.HTTPStatus)
	}
	return fmt.Sprintf("razorpay error %s (%s): %s", code, e.reasonOrCode(), e.Description)
}

func (e *GatewayError) reasonOrCode() string {
	if e.Reason != "" {
		return e.Reason
	}
	return e.Source
}

// Retryable reports whether the same request may be retried safely. Bad
// requests, auth failures and other 4xx are never retryable.
func (e *GatewayError) Retryable() bool {
	switch e.Code {
	case "BAD_REQUEST_ERROR", "AUTHENTICATION_ERROR", "INVALID_REQUEST_ERROR":
		return false
	}
	if e.HTTPStatus >= 500 || e.HTTPStatus == http.StatusTooManyRequests {
		return true
	}
	switch e.Reason {
	case "gateway_error", "server_error", "timeout":
		return true
	}
	switch e.Code {
	case "GATEWAY_ERROR", "SERVER_ERROR":
		return true
	}
	return false
}

// PaymentGateway is the provider-facing contract implemented by the Razorpay
// HTTP client (and exercised with httptest servers in unit tests).
type PaymentGateway interface {
	CreateOrder(ctx context.Context, req CreateOrderRequest) (*Order, error)
	FetchOrder(ctx context.Context, orderID string) (*Order, error)
	FetchOrderPayments(ctx context.Context, orderID string) ([]Payment, error)
	CreateRefund(ctx context.Context, req CreateRefundRequest) (*Refund, error)
	VerifyCheckoutSignature(orderID, paymentID, signature string) bool
	VerifyWebhookSignature(rawBody []byte, signature string) bool
}

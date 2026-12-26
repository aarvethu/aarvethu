package payments

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	maxResponseBytes = 1 << 20 // 1 MiB
	maxAttempts      = 3
)

// Client is the real stdlib HTTP client for Razorpay API v1 (and the local
// rzpmock server, which implements the same contract).
type Client struct {
	cfg        Config
	httpClient *http.Client
}

// NewClient builds a Razorpay client from a validated Config.
func NewClient(cfg Config) (*Client, error) {
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	return &Client{
		cfg: cfg,
		httpClient: &http.Client{
			Timeout: cfg.Timeout,
		},
	}, nil
}

// Config returns the client's runtime config (used by the service).
func (c *Client) Config() Config { return c.cfg }

// CreateOrder POST /v1/orders.
func (c *Client) CreateOrder(ctx context.Context, req CreateOrderRequest) (*Order, error) {
	if req.AmountPaise < 100 {
		return nil, &GatewayError{HTTPStatus: http.StatusBadRequest, Code: "BAD_REQUEST_ERROR", Reason: "input_validation_failed", Description: "amount must be at least 100 paise"}
	}
	currency := req.Currency
	if currency == "" {
		currency = "INR"
	}
	body := map[string]any{
		"amount":   req.AmountPaise,
		"currency": currency,
		"receipt":  req.Receipt,
	}
	if len(req.Notes) > 0 {
		body["notes"] = req.Notes
	}
	var out Order
	if err := c.doJSON(ctx, http.MethodPost, "/orders", body, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// FetchOrder GET /v1/orders/:id.
func (c *Client) FetchOrder(ctx context.Context, orderID string) (*Order, error) {
	if strings.TrimSpace(orderID) == "" {
		return nil, &GatewayError{HTTPStatus: http.StatusBadRequest, Code: "BAD_REQUEST_ERROR", Reason: "input_validation_failed", Description: "order id required"}
	}
	var out Order
	if err := c.doJSON(ctx, http.MethodGet, "/orders/"+url.PathEscape(orderID), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// FetchOrderPayments GET /v1/orders/:id/payments.
func (c *Client) FetchOrderPayments(ctx context.Context, orderID string) ([]Payment, error) {
	if strings.TrimSpace(orderID) == "" {
		return nil, &GatewayError{HTTPStatus: http.StatusBadRequest, Code: "BAD_REQUEST_ERROR", Reason: "input_validation_failed", Description: "order id required"}
	}
	var out struct {
		Entity string    `json:"entity"`
		Count  int       `json:"count"`
		Items  []Payment `json:"items"`
	}
	if err := c.doJSON(ctx, http.MethodGet, "/orders/"+url.PathEscape(orderID)+"/payments", nil, &out); err != nil {
		return nil, err
	}
	if out.Items == nil {
		return []Payment{}, nil
	}
	return out.Items, nil
}

// CreateRefund POST /v1/payments/:id/refund.
func (c *Client) CreateRefund(ctx context.Context, req CreateRefundRequest) (*Refund, error) {
	if strings.TrimSpace(req.PaymentID) == "" {
		return nil, &GatewayError{HTTPStatus: http.StatusBadRequest, Code: "BAD_REQUEST_ERROR", Reason: "input_validation_failed", Description: "payment id required"}
	}
	if req.AmountPaise < 0 {
		return nil, &GatewayError{HTTPStatus: http.StatusBadRequest, Code: "BAD_REQUEST_ERROR", Reason: "input_validation_failed", Description: "refund amount must be positive"}
	}
	body := map[string]any{}
	if req.AmountPaise > 0 {
		body["amount"] = req.AmountPaise
	}
	if req.Speed != "" {
		body["speed"] = req.Speed
	}
	var out Refund
	if err := c.doJSON(ctx, http.MethodPost, "/payments/"+url.PathEscape(req.PaymentID)+"/refund", body, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) VerifyCheckoutSignature(orderID, paymentID, signature string) bool {
	return VerifyCheckoutSignature(orderID, paymentID, signature, c.cfg.KeySecret)
}

func (c *Client) VerifyWebhookSignature(rawBody []byte, signature string) bool {
	return VerifyWebhookSignature(rawBody, signature, c.cfg.WebhookSecret, c.cfg.WebhookSecretPrevious)
}

// doJSON performs the request with bounded retries ONLY for retryable errors
// (5xx, GATEWAY_ERROR, SERVER_ERROR, timeout/network). 4xx, BAD_REQUEST_ERROR
// and AUTHENTICATION_ERROR fail immediately without retrying.
func (c *Client) doJSON(ctx context.Context, method, path string, body any, out any) error {
	var payload []byte
	if body != nil {
		var err error
		payload, err = json.Marshal(body)
		if err != nil {
			return fmt.Errorf("marshal request: %w", err)
		}
	}
	backoff := 50 * time.Millisecond
	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		err := c.doOnce(ctx, method, path, payload, out)
		if err == nil {
			return nil
		}
		lastErr = err
		if !isRetryable(err) || attempt == maxAttempts {
			break
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(backoff):
		}
		backoff *= 3
	}
	return lastErr
}

func isRetryable(err error) bool {
	var gwErr *GatewayError
	if errors.As(err, &gwErr) {
		return gwErr.Retryable()
	}
	// Network errors and client timeouts are retryable.
	if errors.Is(err, context.DeadlineExceeded) {
		return true
	}
	var netErr net.Error
	if errors.As(err, &netErr) {
		return true
	}
	return false
}

func (c *Client) doOnce(ctx context.Context, method, path string, payload []byte, out any) error {
	var reader io.Reader
	if payload != nil {
		reader = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.cfg.BaseURL+path, reader)
	if err != nil {
		return err
	}
	req.SetBasicAuth(c.cfg.KeyID, c.cfg.KeySecret)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "aarvethu-server/1.0")
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.httpClient.Do(req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			return &GatewayError{HTTPStatus: http.StatusGatewayTimeout, Code: "GATEWAY_ERROR", Reason: "timeout", Source: "gateway", Description: "razorpay request timed out"}
		}
		var netErr net.Error
		if errors.As(err, &netErr) && netErr.Timeout() {
			return &GatewayError{HTTPStatus: http.StatusGatewayTimeout, Code: "GATEWAY_ERROR", Reason: "timeout", Source: "gateway", Description: "razorpay request timed out"}
		}
		return &GatewayError{HTTPStatus: http.StatusBadGateway, Code: "GATEWAY_ERROR", Reason: "gateway_error", Source: "gateway", Description: err.Error()}
	}
	defer resp.Body.Close()
	raw, readErr := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes+1))
	if readErr != nil {
		return &GatewayError{HTTPStatus: http.StatusBadGateway, Code: "GATEWAY_ERROR", Reason: "gateway_error", Source: "gateway", Description: "failed reading response"}
	}
	if len(raw) > maxResponseBytes {
		return &GatewayError{HTTPStatus: http.StatusBadGateway, Code: "GATEWAY_ERROR", Reason: "gateway_error", Source: "gateway", Description: "response too large"}
	}
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		if out == nil || len(bytes.TrimSpace(raw)) == 0 {
			return nil
		}
		if err := json.Unmarshal(raw, out); err != nil {
			return &GatewayError{HTTPStatus: http.StatusBadGateway, Code: "GATEWAY_ERROR", Reason: "invalid_response", Source: "gateway", Description: "malformed razorpay response"}
		}
		return nil
	}
	return parseGatewayError(resp.StatusCode, raw)
}

func parseGatewayError(status int, raw []byte) *GatewayError {
	var envelope struct {
		Error struct {
			Code        string `json:"code"`
			Description string `json:"description"`
			Source      string `json:"source"`
			Step        string `json:"step"`
			Reason      string `json:"reason"`
			Field       string `json:"field"`
		} `json:"error"`
	}
	gwErr := &GatewayError{HTTPStatus: status}
	if err := json.Unmarshal(raw, &envelope); err == nil && (envelope.Error.Code != "" || envelope.Error.Description != "") {
		gwErr.Code = envelope.Error.Code
		gwErr.Description = envelope.Error.Description
		gwErr.Source = envelope.Error.Source
		gwErr.Step = envelope.Error.Step
		gwErr.Reason = envelope.Error.Reason
		gwErr.Field = envelope.Error.Field
	} else {
		gwErr.Description = strings.TrimSpace(string(raw))
		if gwErr.Description == "" {
			gwErr.Description = http.StatusText(status)
		}
	}
	if gwErr.HTTPStatus >= 500 && gwErr.Code == "" {
		gwErr.Code = "SERVER_ERROR"
	}
	return gwErr
}

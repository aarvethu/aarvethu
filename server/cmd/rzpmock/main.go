// Command rzpmock is a local-only Razorpay API v1 mock server for development
// and zero-internet E2E tests. It listens on 127.0.0.1 ONLY and implements the
// subset of the Razorpay contract Aarvethu uses:
//
//	POST /v1/orders                 (receipt idempotency)
//	GET  /v1/orders/{id}
//	GET  /v1/orders/{id}/payments
//	GET  /v1/payments/{id}
//	POST /v1/payments/{id}/refund   (full when amount omitted; captured only)
//
// Deterministic error injection via X-Mock-Scenario header (highest priority)
// or magic paise amounts: 99900 gateway_error (502), 99800 server_error (500),
// 99700 timeout, 99600 bad_request (400), 99500 auth_error (401), 99400
// flaky_once (fail first request per receipt, succeed the retry).
//
// Local helper endpoints (loopback callers only):
//
//	GET  /_mock/health
//	POST /_mock/reset
//	GET  /_mock/requests
//	POST /_mock/mark-paid     {order_id, payment_id?, method?}
//	POST /_mock/mark-failed   {order_id, payment_id?, reason?}
//	POST /_mock/fire-webhook  {target_url, event, event_id?, entities?}
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/aarvethu/server/internal/domain/payments"
)

type mockOrder struct {
	ID         string            `json:"id"`
	Entity     string            `json:"entity"`
	Amount     int64             `json:"amount"`
	AmountPaid int64             `json:"amount_paid"`
	AmountDue  int64             `json:"amount_due"`
	Currency   string            `json:"currency"`
	Receipt    string            `json:"receipt"`
	Status     string            `json:"status"`
	Attempts   int               `json:"attempts"`
	Notes      map[string]string `json:"notes,omitempty"`
	CreatedAt  int64             `json:"created_at"`
}

type mockPayment struct {
	ID             string `json:"id"`
	Entity         string `json:"entity"`
	OrderID        string `json:"order_id"`
	Status         string `json:"status"`
	Currency       string `json:"currency"`
	Amount         int64  `json:"amount"`
	AmountRefunded int64  `json:"amount_refunded"`
	Captured       bool   `json:"captured"`
	Method         string `json:"method"`
	ErrorCode      string `json:"error_code,omitempty"`
	ErrorReason    string `json:"error_reason,omitempty"`
	ErrorSource    string `json:"error_source,omitempty"`
	ErrorDesc      string `json:"error_description,omitempty"`
	CreatedAt      int64  `json:"created_at"`
}

type mockRefund struct {
	ID             string `json:"id"`
	Entity         string `json:"entity"`
	PaymentID      string `json:"payment_id"`
	Amount         int64  `json:"amount"`
	Currency       string `json:"currency"`
	Status         string `json:"status"`
	SpeedRequested string `json:"speed_requested"`
	SpeedProcessed string `json:"speed_processed"`
	CreatedAt      int64  `json:"created_at"`
}

type requestRecord struct {
	Method   string `json:"method"`
	Path     string `json:"path"`
	Scenario string `json:"scenario,omitempty"`
	Status   int    `json:"status"`
	Receipt  string `json:"receipt,omitempty"`
	Amount   int64  `json:"amount,omitempty"`
}

type mockState struct {
	mu             sync.Mutex
	keyID          string
	keySecret      string
	webhookSecret  string
	timeoutSleep   time.Duration
	orders         map[string]*mockOrder
	orderByReceipt map[string]string
	payments       map[string]*mockPayment
	refunds        map[string]*mockRefund
	flakySeen      map[string]bool
	requests       []requestRecord
	seq            int
}

func newMockState() *mockState {
	keyID := envOr("RAZORPAY_KEY_ID", "rzp_test_mock_key")
	keySecret := envOr("RAZORPAY_KEY_SECRET", "mock_secret")
	webhookSecret := envOr("RAZORPAY_WEBHOOK_SECRET", "whsec_mock_local")
	sleepMS := 1500
	if raw := os.Getenv("RZPMOCK_TIMEOUT_MS"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			sleepMS = n
		}
	}
	return &mockState{
		keyID:          keyID,
		keySecret:      keySecret,
		webhookSecret:  webhookSecret,
		timeoutSleep:   time.Duration(sleepMS) * time.Millisecond,
		orders:         map[string]*mockOrder{},
		orderByReceipt: map[string]string{},
		payments:       map[string]*mockPayment{},
		refunds:        map[string]*mockRefund{},
		flakySeen:      map[string]bool{},
	}
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func hashID(prefix, input string) string {
	sum := sha256.Sum256([]byte(input))
	return prefix + hex.EncodeToString(sum[:])[:14]
}

func (s *mockState) reset() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.orders = map[string]*mockOrder{}
	s.orderByReceipt = map[string]string{}
	s.payments = map[string]*mockPayment{}
	s.refunds = map[string]*mockRefund{}
	s.flakySeen = map[string]bool{}
	s.requests = nil
	s.seq = 0
}

func (s *mockState) record(rec requestRecord) {
	s.requests = append(s.requests, rec)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeGatewayError(w http.ResponseWriter, status int, code, reason, source, step, desc string) {
	writeJSON(w, status, map[string]any{
		"error": map[string]any{
			"code":        code,
			"description": desc,
			"source":      source,
			"step":        step,
			"reason":      reason,
			"metadata":    map[string]any{},
		},
	})
}

func scenarioFor(r *http.Request, amount int64) string {
	if sc := strings.TrimSpace(r.Header.Get("X-Mock-Scenario")); sc != "" {
		return sc
	}
	switch amount {
	case 99900:
		return "gateway_error"
	case 99800:
		return "server_error"
	case 99700:
		return "timeout"
	case 99600:
		return "bad_request"
	case 99500:
		return "auth_error"
	case 99400:
		return "flaky_once"
	}
	return ""
}

func newHandler(s *mockState) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/_mock/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "service": "rzpmock"})
	})
	mux.HandleFunc("/_mock/reset", func(w http.ResponseWriter, r *http.Request) {
		if !requireLoopback(w, r) || r.Method != http.MethodPost {
			return
		}
		s.reset()
		writeJSON(w, http.StatusOK, map[string]any{"reset": true})
	})
	mux.HandleFunc("/_mock/requests", func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		defer s.mu.Unlock()
		out := append([]requestRecord{}, s.requests...)
		writeJSON(w, http.StatusOK, map[string]any{"requests": out})
	})
	mux.HandleFunc("/_mock/mark-paid", s.handleMarkPaid)
	mux.HandleFunc("/_mock/mark-failed", s.handleMarkFailed)
	mux.HandleFunc("/_mock/fire-webhook", s.handleFireWebhook)

	mux.HandleFunc("/v1/orders", s.handleOrders)
	mux.HandleFunc("/v1/orders/", s.handleOrderByID)
	mux.HandleFunc("/v1/payments/", s.handlePaymentByID)
	return mux
}

func requireLoopback(w http.ResponseWriter, r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(host)
	if ip == nil || !ip.IsLoopback() {
		writeGatewayError(w, http.StatusForbidden, "FORBIDDEN", "loopback_only", "mock", "helper", "helper endpoints are loopback only")
		return false
	}
	return true
}

func isLoopbackURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil {
		return false
	}
	host := u.Hostname()
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func (s *mockState) authorize(w http.ResponseWriter, r *http.Request) bool {
	user, pass, ok := r.BasicAuth()
	if !ok || user != s.keyID || pass != s.keySecret {
		writeGatewayError(w, http.StatusUnauthorized, "AUTHENTICATION_ERROR", "authentication_failed", "auth", "authorize", "invalid credentials")
		return false
	}
	return true
}

// applyScenario injects deterministic failures. Returns true when a response
// has already been written.
func (s *mockState) applyScenario(w http.ResponseWriter, r *http.Request, scenario, key string) bool {
	switch scenario {
	case "gateway_error":
		writeGatewayError(w, http.StatusBadGateway, "GATEWAY_ERROR", "gateway_error", "gateway", "order", "mock gateway error")
		return true
	case "server_error":
		writeGatewayError(w, http.StatusInternalServerError, "SERVER_ERROR", "server_error", "gateway", "order", "mock server error")
		return true
	case "timeout":
		select {
		case <-time.After(s.timeoutSleep):
		case <-r.Context().Done():
			return true
		}
		return false
	case "bad_request":
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "order", "mock bad request")
		return true
	case "auth_error":
		writeGatewayError(w, http.StatusUnauthorized, "AUTHENTICATION_ERROR", "authentication_failed", "auth", "authorize", "mock auth error")
		return true
	case "flaky_once":
		if !s.flakySeen[key] {
			s.flakySeen[key] = true
			writeGatewayError(w, http.StatusBadGateway, "GATEWAY_ERROR", "gateway_error", "gateway", "order", "mock flaky gateway error")
			return true
		}
		return false
	}
	return false
}

type createOrderBody struct {
	Amount   int64             `json:"amount"`
	Currency string            `json:"currency"`
	Receipt  string            `json:"receipt"`
	Notes    map[string]string `json:"notes"`
}

func (s *mockState) handleOrders(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeGatewayError(w, http.StatusMethodNotAllowed, "BAD_REQUEST_ERROR", "method_not_allowed", "business", "order", "POST only")
		return
	}
	if !s.authorize(w, r) {
		return
	}
	var body createOrderBody
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "order", "invalid JSON body")
		return
	}
	scenario := scenarioFor(r, body.Amount)

	s.mu.Lock()
	defer s.mu.Unlock()

	rec := requestRecord{Method: r.Method, Path: r.URL.Path, Scenario: scenario, Receipt: body.Receipt, Amount: body.Amount}
	if body.Amount < 100 || body.Receipt == "" || len(body.Receipt) > 40 {
		rec.Status = http.StatusBadRequest
		s.record(rec)
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "order", "amount must be >= 100 paise and receipt is required (<= 40 chars)")
		return
	}
	// Receipt idempotency is checked before scenario injection so a retry of a
	// flaky request returns the same order rather than creating a second one.
	if existingID, ok := s.orderByReceipt[body.Receipt]; ok {
		rec.Status = http.StatusOK
		s.record(rec)
		writeJSON(w, http.StatusOK, s.orders[existingID])
		return
	}
	if s.applyScenario(w, r, scenario, "order:"+body.Receipt) {
		rec.Status = scenarioStatus(scenario)
		s.record(rec)
		return
	}
	currency := body.Currency
	if currency == "" {
		currency = "INR"
	}
	if currency != "INR" {
		rec.Status = http.StatusBadRequest
		s.record(rec)
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "order", "only INR is supported")
		return
	}
	order := &mockOrder{
		ID:        hashID("order_test_", body.Receipt),
		Entity:    "order",
		Amount:    body.Amount,
		AmountDue: body.Amount,
		Currency:  currency,
		Receipt:   body.Receipt,
		Status:    "created",
		Notes:     body.Notes,
		CreatedAt: time.Now().Unix(),
	}
	s.orders[order.ID] = order
	s.orderByReceipt[body.Receipt] = order.ID
	rec.Status = http.StatusOK
	s.record(rec)
	writeJSON(w, http.StatusOK, order)
}

func scenarioStatus(scenario string) int {
	switch scenario {
	case "gateway_error":
		return http.StatusBadGateway
	case "server_error":
		return http.StatusInternalServerError
	case "timeout":
		return http.StatusRequestTimeout
	case "bad_request":
		return http.StatusBadRequest
	case "auth_error":
		return http.StatusUnauthorized
	case "flaky_once":
		return http.StatusBadGateway
	}
	return http.StatusOK
}

func (s *mockState) handleOrderByID(w http.ResponseWriter, r *http.Request) {
	if !s.authorize(w, r) {
		return
	}
	rest := strings.TrimPrefix(r.URL.Path, "/v1/orders/")
	parts := strings.Split(rest, "/")
	orderID := parts[0]
	if orderID == "" {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "order", "order id required")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(parts) == 2 && parts[1] == "payments" && r.Method == http.MethodGet {
		items := make([]*mockPayment, 0)
		for _, p := range s.payments {
			if p.OrderID == orderID {
				items = append(items, p)
			}
		}
		writeJSON(w, http.StatusOK, map[string]any{"entity": "collection", "count": len(items), "items": items})
		return
	}
	if r.Method != http.MethodGet {
		writeGatewayError(w, http.StatusMethodNotAllowed, "BAD_REQUEST_ERROR", "method_not_allowed", "business", "order", "GET only")
		return
	}
	order, ok := s.orders[orderID]
	if !ok {
		writeGatewayError(w, http.StatusNotFound, "BAD_REQUEST_ERROR", "order_not_found", "business", "order", "order not found")
		return
	}
	writeJSON(w, http.StatusOK, order)
}

func (s *mockState) handlePaymentByID(w http.ResponseWriter, r *http.Request) {
	if !s.authorize(w, r) {
		return
	}
	rest := strings.TrimPrefix(r.URL.Path, "/v1/payments/")
	parts := strings.Split(rest, "/")
	paymentID := parts[0]
	if paymentID == "" {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "payment", "payment id required")
		return
	}
	if len(parts) == 2 && parts[1] == "refund" && r.Method == http.MethodPost {
		s.handleRefund(w, r, paymentID)
		return
	}
	if r.Method != http.MethodGet {
		writeGatewayError(w, http.StatusMethodNotAllowed, "BAD_REQUEST_ERROR", "method_not_allowed", "business", "payment", "GET only")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	p, ok := s.payments[paymentID]
	if !ok {
		writeGatewayError(w, http.StatusNotFound, "BAD_REQUEST_ERROR", "payment_not_found", "business", "payment", "payment not found")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func (s *mockState) handleRefund(w http.ResponseWriter, r *http.Request, paymentID string) {
	var body struct {
		Amount *int64 `json:"amount"`
		Speed  string `json:"speed"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "refund", "invalid JSON body")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	p, ok := s.payments[paymentID]
	if !ok {
		writeGatewayError(w, http.StatusNotFound, "BAD_REQUEST_ERROR", "payment_not_found", "business", "refund", "payment not found")
		return
	}
	if !p.Captured {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "payment_not_captured", "business", "refund", "only captured payments are refundable")
		return
	}
	remaining := p.Amount - p.AmountRefunded
	amount := remaining
	if body.Amount != nil {
		amount = *body.Amount
	}
	if amount <= 0 || amount > remaining {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "refund", "refund amount must be positive and at most the remaining captured amount")
		return
	}
	speed := body.Speed
	if speed == "" {
		speed = "normal"
	}
	if speed != "normal" && speed != "optimum" {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "business", "refund", "speed must be normal or optimum")
		return
	}
	p.AmountRefunded += amount
	if p.AmountRefunded >= p.Amount {
		p.Status = "refunded"
	}
	s.seq++
	refund := &mockRefund{
		ID:             hashID("rfnd_test_", fmt.Sprintf("%s:%d:%d", paymentID, amount, s.seq)),
		Entity:         "refund",
		PaymentID:      paymentID,
		Amount:         amount,
		Currency:       p.Currency,
		Status:         "processed",
		SpeedRequested: speed,
		SpeedProcessed: speed,
		CreatedAt:      time.Now().Unix(),
	}
	s.refunds[refund.ID] = refund
	s.record(requestRecord{Method: r.Method, Path: r.URL.Path, Status: http.StatusOK, Amount: amount})
	writeJSON(w, http.StatusOK, refund)
}

func (s *mockState) handleMarkPaid(w http.ResponseWriter, r *http.Request) {
	if !requireLoopback(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		writeGatewayError(w, http.StatusMethodNotAllowed, "BAD_REQUEST_ERROR", "method_not_allowed", "mock", "helper", "POST only")
		return
	}
	var body struct {
		OrderID   string `json:"order_id"`
		PaymentID string `json:"payment_id"`
		Method    string `json:"method"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "mock", "helper", "invalid JSON body")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	order, ok := s.orders[body.OrderID]
	if !ok {
		writeGatewayError(w, http.StatusNotFound, "BAD_REQUEST_ERROR", "order_not_found", "mock", "helper", "order not found")
		return
	}
	paymentID := body.PaymentID
	if paymentID == "" {
		paymentID = hashID("pay_test_", order.ID)
	}
	if existing, ok := s.payments[paymentID]; ok {
		writeJSON(w, http.StatusOK, map[string]any{"order": order, "payment": existing})
		return
	}
	method := body.Method
	if method == "" {
		method = "upi"
	}
	payment := &mockPayment{
		ID:        paymentID,
		Entity:    "payment",
		OrderID:   order.ID,
		Status:    "captured",
		Currency:  order.Currency,
		Amount:    order.Amount,
		Captured:  true,
		Method:    method,
		CreatedAt: time.Now().Unix(),
	}
	s.payments[paymentID] = payment
	order.Status = "paid"
	order.AmountPaid = order.Amount
	order.AmountDue = 0
	order.Attempts++
	writeJSON(w, http.StatusOK, map[string]any{"order": order, "payment": payment})
}

func (s *mockState) handleMarkFailed(w http.ResponseWriter, r *http.Request) {
	if !requireLoopback(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		writeGatewayError(w, http.StatusMethodNotAllowed, "BAD_REQUEST_ERROR", "method_not_allowed", "mock", "helper", "POST only")
		return
	}
	var body struct {
		OrderID   string `json:"order_id"`
		PaymentID string `json:"payment_id"`
		Reason    string `json:"reason"`
		Code      string `json:"code"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "mock", "helper", "invalid JSON body")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	order, ok := s.orders[body.OrderID]
	if !ok {
		writeGatewayError(w, http.StatusNotFound, "BAD_REQUEST_ERROR", "order_not_found", "mock", "helper", "order not found")
		return
	}
	s.seq++
	paymentID := body.PaymentID
	if paymentID == "" {
		paymentID = hashID("pay_fail_", fmt.Sprintf("%s:%d", order.ID, s.seq))
	}
	reason := body.Reason
	if reason == "" {
		reason = "payment_failed"
	}
	code := body.Code
	if code == "" {
		code = "BAD_REQUEST_ERROR"
	}
	payment := &mockPayment{
		ID:          paymentID,
		Entity:      "payment",
		OrderID:     order.ID,
		Status:      "failed",
		Currency:    order.Currency,
		Amount:      order.Amount,
		Captured:    false,
		Method:      "upi",
		ErrorCode:   code,
		ErrorReason: reason,
		ErrorSource: "customer",
		ErrorDesc:   "mock failed payment",
		CreatedAt:   time.Now().Unix(),
	}
	s.payments[paymentID] = payment
	order.Attempts++
	if order.Status == "created" {
		order.Status = "attempted"
	}
	writeJSON(w, http.StatusOK, map[string]any{"order": order, "payment": payment})
}

func (s *mockState) handleFireWebhook(w http.ResponseWriter, r *http.Request) {
	if !requireLoopback(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		writeGatewayError(w, http.StatusMethodNotAllowed, "BAD_REQUEST_ERROR", "method_not_allowed", "mock", "helper", "POST only")
		return
	}
	var body struct {
		TargetURL string                     `json:"target_url"`
		Event     string                     `json:"event"`
		EventID   string                     `json:"event_id"`
		Entities  map[string]json.RawMessage `json:"entities"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&body); err != nil {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "mock", "helper", "invalid JSON body")
		return
	}
	if body.TargetURL == "" || body.Event == "" {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "input_validation_failed", "mock", "helper", "target_url and event are required")
		return
	}
	if !isLoopbackURL(body.TargetURL) {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "non_loopback_target", "mock", "helper", "target_url must be loopback")
		return
	}
	entities := make(map[string]any, len(body.Entities))
	for key, raw := range body.Entities {
		entities[key] = raw
	}
	payload, err := payments.CanonicalEventPayload(body.Event, entities)
	if err != nil {
		writeGatewayError(w, http.StatusInternalServerError, "SERVER_ERROR", "payload_failed", "mock", "helper", "failed building payload")
		return
	}
	eventID := body.EventID
	if eventID == "" {
		eventID = hashID("evt_mock_", fmt.Sprintf("%s:%d", body.Event, time.Now().UnixNano()))
	}
	signature := payments.ComputeWebhookSignature(payload, s.webhookSecret)
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, body.TargetURL, bytes.NewReader(payload))
	if err != nil {
		writeGatewayError(w, http.StatusBadRequest, "BAD_REQUEST_ERROR", "invalid_target", "mock", "helper", err.Error())
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Razorpay-Signature", signature)
	req.Header.Set("X-Razorpay-Event-Id", eventID)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		writeGatewayError(w, http.StatusBadGateway, "GATEWAY_ERROR", "target_unreachable", "mock", "helper", err.Error())
		return
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	writeJSON(w, http.StatusOK, map[string]any{
		"event_id":  eventID,
		"signature": signature,
		"status":    resp.StatusCode,
		"body":      string(respBody),
	})
}

func main() {
	addr := envOr("RZPMOCK_ADDR", "127.0.0.1:8089")
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		log.Fatalf("rzpmock: invalid RZPMOCK_ADDR %q: %v", addr, err)
	}
	if host != "localhost" {
		ip := net.ParseIP(host)
		if ip == nil || !ip.IsLoopback() {
			log.Fatalf("rzpmock: RZPMOCK_ADDR must be a loopback address (got %q)", addr)
		}
	}
	state := newMockState()
	srv := &http.Server{
		Addr:              addr,
		Handler:           newHandler(state),
		ReadHeaderTimeout: 5 * time.Second,
	}
	go func() {
		log.Printf("rzpmock listening on http://%s", addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("rzpmock: %v", err)
		}
	}()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}

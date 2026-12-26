package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/domain/payments"
)

func newMockServer(t *testing.T) (*httptest.Server, *mockState) {
	t.Helper()
	state := newMockState()
	srv := httptest.NewServer(newHandler(state))
	t.Cleanup(srv.Close)
	return srv, state
}

func doJSONReq(t *testing.T, state *mockState, method, url string, body any, headers map[string]string) (int, map[string]any) {
	t.Helper()
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal: %v", err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, url, reader)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.SetBasicAuth(state.keyID, state.keySecret)
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, url, err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	out := map[string]any{}
	_ = json.Unmarshal(raw, &out)
	return resp.StatusCode, out
}

func TestAuthFailureReturns401Envelope(t *testing.T) {
	srv, state := newMockServer(t)
	req, _ := http.NewRequest(http.MethodPost, srv.URL+"/v1/orders", strings.NewReader(`{"amount":50000,"receipt":"rcpt_auth_1"}`))
	req.SetBasicAuth(state.keyID, "not-the-secret")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("do: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", resp.StatusCode)
	}
	var env struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&env)
	if env.Error.Code != "AUTHENTICATION_ERROR" {
		t.Fatalf("code = %q, want AUTHENTICATION_ERROR", env.Error.Code)
	}
}

func TestCreateOrderIsIdempotentByReceipt(t *testing.T) {
	srv, state := newMockServer(t)
	status, first := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 50000, "currency": "INR", "receipt": "rcpt_idem_1"}, nil)
	if status != 200 || first["id"] == "" || first["status"] != "created" {
		t.Fatalf("first create = %d %v", status, first)
	}
	status, second := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 50000, "currency": "INR", "receipt": "rcpt_idem_1"}, nil)
	if status != 200 || second["id"] != first["id"] {
		t.Fatalf("retry = %d %v, want same id %v", status, second, first["id"])
	}
	orderID := first["id"].(string)
	status, fetched := doJSONReq(t, state, http.MethodGet, srv.URL+"/v1/orders/"+orderID, nil, nil)
	if status != 200 || fetched["receipt"] != "rcpt_idem_1" {
		t.Fatalf("fetch = %d %v", status, fetched)
	}
	status, list := doJSONReq(t, state, http.MethodGet, srv.URL+"/v1/orders/"+orderID+"/payments", nil, nil)
	if status != 200 || list["count"].(float64) != 0 {
		t.Fatalf("payments before mark-paid = %d %v", status, list)
	}
}

func TestMagicAmountsAndScenarioHeader(t *testing.T) {
	srv, state := newMockServer(t)
	cases := []struct {
		amount     int64
		wantStatus int
		wantCode   string
	}{
		{99900, http.StatusBadGateway, "GATEWAY_ERROR"},
		{99800, http.StatusInternalServerError, "SERVER_ERROR"},
		{99600, http.StatusBadRequest, "BAD_REQUEST_ERROR"},
		{99500, http.StatusUnauthorized, "AUTHENTICATION_ERROR"},
	}
	receipts := []string{"rcpt_magic_a", "rcpt_magic_b", "rcpt_magic_c", "rcpt_magic_d"}
	for i, tc := range cases {
		status, body := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": tc.amount, "receipt": receipts[i]}, nil)
		errObj, _ := body["error"].(map[string]any)
		if status != tc.wantStatus || errObj["code"] != tc.wantCode {
			t.Fatalf("amount %d = %d %v, want %d %s", tc.amount, status, body, tc.wantStatus, tc.wantCode)
		}
	}
	status, body := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 50000, "receipt": "rcpt_header_1"}, map[string]string{"X-Mock-Scenario": "bad_request"})
	errObj, _ := body["error"].(map[string]any)
	if status != http.StatusBadRequest || errObj["code"] != "BAD_REQUEST_ERROR" {
		t.Fatalf("header override = %d %v", status, body)
	}
}

func TestFlakyOnceFailsThenSucceedsWithSameOrder(t *testing.T) {
	srv, state := newMockServer(t)
	status, body := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 99400, "receipt": "rcpt_flaky_1"}, nil)
	if status != http.StatusBadGateway {
		t.Fatalf("first flaky call = %d %v, want 502", status, body)
	}
	status, body = doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 99400, "receipt": "rcpt_flaky_1"}, nil)
	if status != 200 || body["id"] == "" {
		t.Fatalf("second flaky call = %d %v, want 200 order", status, body)
	}
	firstID := body["id"].(string)
	status, body = doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 99400, "receipt": "rcpt_flaky_1"}, nil)
	if status != 200 || body["id"] != firstID {
		t.Fatalf("third call = %d %v, want idempotent %s", status, body, firstID)
	}
}

func TestTimeoutScenarioSleeps(t *testing.T) {
	state := newMockState()
	state.timeoutSleep = 80 * time.Millisecond
	srv := httptest.NewServer(newHandler(state))
	defer srv.Close()
	start := time.Now()
	status, body := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 99700, "receipt": "rcpt_slow_1"}, nil)
	if elapsed := time.Since(start); elapsed < 70*time.Millisecond {
		t.Fatalf("elapsed = %v, want >= 70ms sleep", elapsed)
	}
	if status != 200 || body["id"] == "" {
		t.Fatalf("timeout scenario after sleep = %d %v, want 200 order", status, body)
	}
}

func TestMarkPaidAndRefundFlow(t *testing.T) {
	srv, state := newMockServer(t)
	_, order := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/orders", map[string]any{"amount": 50000, "receipt": "rcpt_refund_1"}, nil)
	orderID := order["id"].(string)
	status, _ := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/payments/pay_missing/refund", map[string]any{"amount": 10000}, nil)
	if status != http.StatusNotFound {
		t.Fatalf("refund missing payment status = %d, want 404", status)
	}
	status, paid := doJSONReq(t, state, http.MethodPost, srv.URL+"/_mock/mark-paid", map[string]any{"order_id": orderID}, nil)
	if status != 200 {
		t.Fatalf("mark-paid = %d %v", status, paid)
	}
	payment := paid["payment"].(map[string]any)
	paymentID := payment["id"].(string)
	if payment["captured"] != true {
		t.Fatalf("payment not captured: %v", payment)
	}
	status, refund := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/payments/"+paymentID+"/refund", map[string]any{"amount": 10000, "speed": "normal"}, nil)
	if status != 200 || refund["amount"].(float64) != 10000 || refund["id"] == "" {
		t.Fatalf("partial refund = %d %v", status, refund)
	}
	status, body := doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/payments/"+paymentID+"/refund", map[string]any{"amount": 50000}, nil)
	if status != http.StatusBadRequest {
		t.Fatalf("over-refund = %d %v, want 400", status, body)
	}
	status, refund = doJSONReq(t, state, http.MethodPost, srv.URL+"/v1/payments/"+paymentID+"/refund", map[string]any{}, nil)
	if status != 200 || refund["amount"].(float64) != 40000 {
		t.Fatalf("remaining refund = %d %v, want 40000", status, refund)
	}
	status, fetched := doJSONReq(t, state, http.MethodGet, srv.URL+"/v1/payments/"+paymentID, nil, nil)
	if status != 200 || fetched["amount_refunded"].(float64) != 50000 {
		t.Fatalf("payment after refunds = %d %v", status, fetched)
	}
}

func TestFireWebhookSignsAndRefusesNonLoopback(t *testing.T) {
	received := make(chan *http.Request, 1)
	var receivedBody []byte
	receiver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		receivedBody, _ = io.ReadAll(r.Body)
		received <- r
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer receiver.Close()
	srv, state := newMockServer(t)
	status, body := doJSONReq(t, state, http.MethodPost, srv.URL+"/_mock/fire-webhook", map[string]any{
		"target_url": receiver.URL + "/api/webhooks/razorpay",
		"event":      "payment.captured",
		"event_id":   "evt_fire_1",
		"entities": map[string]any{
			"payment": map[string]any{"id": "pay_1", "order_id": "order_1", "amount": 50000, "currency": "INR", "status": "captured", "captured": true},
		},
	}, nil)
	if status != 200 || body["status"].(float64) != 200 {
		t.Fatalf("fire-webhook = %d %v", status, body)
	}
	req := <-received
	if req.Header.Get("X-Razorpay-Event-Id") != "evt_fire_1" {
		t.Fatalf("event id header = %q", req.Header.Get("X-Razorpay-Event-Id"))
	}
	sig := req.Header.Get("X-Razorpay-Signature")
	if !payments.VerifyWebhookSignature(receivedBody, sig, state.webhookSecret, "") {
		t.Fatalf("webhook signature %q did not verify", sig)
	}
	status, _ = doJSONReq(t, state, http.MethodPost, srv.URL+"/_mock/fire-webhook", map[string]any{
		"target_url": "https://example.com/hook", "event": "payment.captured",
	}, nil)
	if status != http.StatusBadRequest {
		t.Fatalf("non-loopback fire-webhook status = %d, want 400", status)
	}
}

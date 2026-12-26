package payments

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func newTestClient(t *testing.T, handler http.HandlerFunc) (*Client, *httptest.Server) {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	client, err := NewClient(Config{
		Mode:          ModeMock,
		BaseURL:       srv.URL,
		KeyID:         "rzp_test_key",
		KeySecret:     "test_secret",
		WebhookSecret: "whsec_test",
		Timeout:       150 * time.Millisecond,
	})
	if err != nil {
		t.Fatalf("NewClient: %v", err)
	}
	return client, srv
}

func TestCreateOrderSuccessSendsBasicAuthAndBody(t *testing.T) {
	client, _ := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/orders" {
			t.Errorf("unexpected request %s %s", r.Method, r.URL.Path)
		}
		user, pass, ok := r.BasicAuth()
		if !ok || user != "rzp_test_key" || pass != "test_secret" {
			t.Errorf("bad basic auth: %q %q", user, pass)
		}
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("decode body: %v", err)
		}
		if body["amount"].(float64) != 50000 || body["currency"] != "INR" || body["receipt"] != "rcpt_12345" {
			t.Errorf("unexpected order body: %v", body)
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(Order{ID: "order_1", Amount: 50000, Currency: "INR", Receipt: "rcpt_12345", Status: "created"})
	})
	order, err := client.CreateOrder(context.Background(), CreateOrderRequest{AmountPaise: 50000, Receipt: "rcpt_12345"})
	if err != nil {
		t.Fatalf("CreateOrder: %v", err)
	}
	if order.ID != "order_1" || order.Amount != 50000 {
		t.Fatalf("unexpected order: %+v", order)
	}
}

func TestBadRequestIsNeverRetried(t *testing.T) {
	var calls int32
	client, _ := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`{"error":{"code":"BAD_REQUEST_ERROR","description":"bad amount","source":"business","step":"order","reason":"input_validation_failed"}}`))
	})
	_, err := client.CreateOrder(context.Background(), CreateOrderRequest{AmountPaise: 100, Receipt: "rcpt_bad_1"})
	var gwErr *GatewayError
	if !errors.As(err, &gwErr) {
		t.Fatalf("want GatewayError, got %v", err)
	}
	if gwErr.Code != "BAD_REQUEST_ERROR" || gwErr.Retryable() || atomic.LoadInt32(&calls) != 1 {
		t.Fatalf("code=%s retryable=%v calls=%d, want BAD_REQUEST_ERROR non-retryable, 1 call", gwErr.Code, gwErr.Retryable(), calls)
	}
}

func TestAuthErrorIsNeverRetried(t *testing.T) {
	var calls int32
	client, _ := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"error":{"code":"AUTHENTICATION_ERROR","description":"auth failed","source":"auth","step":"order"}}`))
	})
	_, err := client.FetchOrder(context.Background(), "order_x")
	var gwErr *GatewayError
	if !errors.As(err, &gwErr) || gwErr.Code != "AUTHENTICATION_ERROR" || atomic.LoadInt32(&calls) != 1 {
		t.Fatalf("err=%v calls=%d, want AUTHENTICATION_ERROR with 1 call", err, calls)
	}
}

func TestGatewayErrorRetriesAndRecovers(t *testing.T) {
	var calls int32
	client, _ := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		if atomic.AddInt32(&calls, 1) == 1 {
			w.WriteHeader(http.StatusBadGateway)
			_, _ = w.Write([]byte(`{"error":{"code":"GATEWAY_ERROR","description":"flaky","source":"gateway","reason":"gateway_error"}}`))
			return
		}
		_, _ = w.Write([]byte(`{"id":"order_2","amount":10000,"currency":"INR","receipt":"rcpt_retry","status":"created"}`))
	})
	order, err := client.CreateOrder(context.Background(), CreateOrderRequest{AmountPaise: 10000, Receipt: "rcpt_retry"})
	if err != nil {
		t.Fatalf("CreateOrder: %v", err)
	}
	if order.ID != "order_2" || atomic.LoadInt32(&calls) != 2 {
		t.Fatalf("order=%+v calls=%d, want recovered on 2nd call", order, calls)
	}
}

func TestServerErrorExhaustsBoundedRetries(t *testing.T) {
	var calls int32
	client, _ := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte(`{"error":{"code":"SERVER_ERROR","description":"boom","source":"gateway"}}`))
	})
	_, err := client.CreateOrder(context.Background(), CreateOrderRequest{AmountPaise: 10000, Receipt: "rcpt_500"})
	var gwErr *GatewayError
	if !errors.As(err, &gwErr) || gwErr.Code != "SERVER_ERROR" || !gwErr.Retryable() {
		t.Fatalf("err=%v, want retryable SERVER_ERROR", err)
	}
	if atomic.LoadInt32(&calls) != maxAttempts {
		t.Fatalf("calls=%d, want %d", calls, maxAttempts)
	}
}

func TestTimeoutReturnsRetryableGatewayError(t *testing.T) {
	var calls int32
	client, _ := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		time.Sleep(400 * time.Millisecond)
		_, _ = w.Write([]byte(`{"id":"late"}`))
	})
	_, err := client.FetchOrder(context.Background(), "order_slow")
	var gwErr *GatewayError
	if !errors.As(err, &gwErr) || gwErr.Reason != "timeout" || !gwErr.Retryable() {
		t.Fatalf("err=%v, want retryable timeout GatewayError", err)
	}
	if atomic.LoadInt32(&calls) != maxAttempts {
		t.Fatalf("calls=%d, want bounded %d", calls, maxAttempts)
	}
}

func TestMalformedJSONAndPaymentsListAndFullRefund(t *testing.T) {
	if _, err := NewClient(Config{Mode: ModeMock, BaseURL: MockBaseURL, KeyID: "k", KeySecret: "s", WebhookSecret: "w", Timeout: 5 * time.Millisecond}); err == nil {
		t.Fatal("NewClient accepted timeout below 100ms")
	}
	client, _ := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodGet && strings.HasSuffix(r.URL.Path, "/payments"):
			_, _ = w.Write([]byte(`{"entity":"collection","count":1,"items":[{"id":"pay_1","order_id":"order_1","status":"captured","currency":"INR","amount":50000,"captured":true}]}`))
		case r.Method == http.MethodPost && strings.HasSuffix(r.URL.Path, "/refund"):
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			if _, hasAmount := body["amount"]; hasAmount {
				t.Errorf("full refund must omit amount, got %v", body)
			}
			_, _ = w.Write([]byte(`{"id":"rfnd_1","payment_id":"pay_1","amount":50000,"currency":"INR","status":"created"}`))
		default:
			_, _ = w.Write([]byte(`not-json`))
		}
	})
	paymentsList, err := client.FetchOrderPayments(context.Background(), "order_1")
	if err != nil || len(paymentsList) != 1 || paymentsList[0].ID != "pay_1" {
		t.Fatalf("FetchOrderPayments = %+v, %v", paymentsList, err)
	}
	refund, err := client.CreateRefund(context.Background(), CreateRefundRequest{PaymentID: "pay_1"})
	if err != nil || refund.ID != "rfnd_1" {
		t.Fatalf("CreateRefund = %+v, %v", refund, err)
	}
	_, err = client.FetchOrder(context.Background(), "order_badjson")
	var gwErr *GatewayError
	if !errors.As(err, &gwErr) || gwErr.Code != "GATEWAY_ERROR" {
		t.Fatalf("malformed JSON err = %v, want GATEWAY_ERROR", err)
	}
}

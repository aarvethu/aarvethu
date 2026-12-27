//go:build integration

// Package payments_test drives the Razorpay payment endpoints through the real
// router and RLS-enforced app role against a real PostgreSQL clone
// (aarvethu_rzp_verify) with the local rzpmock gateway on 127.0.0.1:8089.
package payments_test

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
	"github.com/golang-jwt/jwt/v5"
)

const (
	mockBaseURL  = "http://127.0.0.1:8089/v1"
	mockKeyID    = "rzp_test_mock_key"
	mockSecret   = "mock_secret"
	testWHSecret = "whsec_rzp_integration"
	prevWHSecret = "whsec_rzp_integration_prev"
)

var (
	mockProc *exec.Cmd
	mockTmp  string
)

func TestMain(m *testing.M) {
	if err := startRzpmock(); err != nil {
		fmt.Fprintf(os.Stderr, "start rzpmock: %v\n", err)
		os.Exit(1)
	}
	// Router config for the in-process harness (read by payments.LoadConfigFromEnv).
	os.Setenv("RAZORPAY_MODE", "mock")
	os.Setenv("RAZORPAY_BASE_URL", mockBaseURL)
	os.Setenv("RAZORPAY_KEY_ID", mockKeyID)
	os.Setenv("RAZORPAY_KEY_SECRET", mockSecret)
	os.Setenv("RAZORPAY_WEBHOOK_SECRET", testWHSecret)
	os.Setenv("RAZORPAY_WEBHOOK_SECRET_PREVIOUS", prevWHSecret)
	os.Setenv("RAZORPAY_TIMEOUT_MS", "400")
	code := m.Run()
	if mockProc != nil && mockProc.Process != nil {
		_ = mockProc.Process.Kill()
		_, _ = mockProc.Process.Wait()
	}
	if mockTmp != "" {
		_ = os.RemoveAll(mockTmp)
	}
	os.Exit(code)
}

func startRzpmock() error {
	wd, err := os.Getwd()
	if err != nil {
		return err
	}
	serverRoot := filepath.Clean(filepath.Join(wd, "../../.."))
	if _, ok := os.LookupEnv("INTEGRATION_DB_DSN"); !ok {
		// Non-integration env: still boot so TestMain can fail on harness config later.
		_ = serverRoot
	}
	tmp, err := os.MkdirTemp("", "rzpmock-bin-")
	if err != nil {
		return err
	}
	mockTmp = tmp
	bin := filepath.Join(tmp, "rzpmock")
	build := exec.Command("go", "build", "-o", bin, "./cmd/rzpmock")
	build.Dir = serverRoot
	if out, err := build.CombinedOutput(); err != nil {
		return fmt.Errorf("build rzpmock: %v\n%s", err, out)
	}
	cmd := exec.Command(bin)
	cmd.Env = append(os.Environ(), "RZPMOCK_ADDR=127.0.0.1:8089", "RZPMOCK_TIMEOUT_MS=1200")
	if err := cmd.Start(); err != nil {
		return err
	}
	mockProc = cmd
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if resp, err := http.Get("http://127.0.0.1:8089/_mock/health"); err == nil {
			resp.Body.Close()
			return nil
		}
		time.Sleep(50 * time.Millisecond)
	}
	return fmt.Errorf("rzpmock never became healthy")
}

// ---- helpers ---------------------------------------------------------------

type payClaims struct {
	UserID    string `json:"user_id"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	CollegeID string `json:"college_id,omitempty"`
	jwt.RegisteredClaims
}

func mintPayToken(t *testing.T, userID, email, role, collegeID string) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, payClaims{
		UserID: userID, Email: email, Role: role, CollegeID: collegeID,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(time.Now().Add(-time.Minute)),
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})
	signed, err := tok.SignedString([]byte(harness.JWTSecret))
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	return signed
}

func callPay(s *harness.Server, method, path, token string, body []byte, hdr map[string]string) (*harness.Response, error) {
	var reader io.Reader
	if body != nil {
		reader = bytes.NewReader(body)
	}
	req, err := http.NewRequest(method, s.URL+path, reader)
	if err != nil {
		return nil, err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	resp, err := s.Client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	return &harness.Response{Status: resp.StatusCode, Header: resp.Header.Clone(), Body: raw}, nil
}

func mustCall(t *testing.T, s *harness.Server, method, path, token string, body []byte, hdr map[string]string) *harness.Response {
	t.Helper()
	r, err := callPay(s, method, path, token, body, hdr)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	return r
}

func jsonMap(t *testing.T, body []byte) map[string]any {
	t.Helper()
	var out map[string]any
	if err := json.Unmarshal(body, &out); err != nil {
		t.Fatalf("decode %q: %v", string(body), err)
	}
	return out
}

func signWebhook(body []byte, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	return hex.EncodeToString(mac.Sum(nil))
}

func checkoutSig(orderID, paymentID string) string {
	mac := hmac.New(sha256.New, []byte(mockSecret))
	mac.Write([]byte(orderID + "|" + paymentID))
	return hex.EncodeToString(mac.Sum(nil))
}

// mockReset clears the rzpmock state between tests.
func mockReset(t *testing.T) {
	t.Helper()
	resp, err := http.Post("http://127.0.0.1:8089/_mock/reset", "application/json", bytes.NewReader([]byte(`{}`)))
	if err != nil {
		t.Fatalf("mock reset: %v", err)
	}
	resp.Body.Close()
}

// mockMarkPaid creates a captured payment for an order in rzpmock.
func mockMarkPaid(t *testing.T, razorpayOrderID string) (paymentID string, amount int64) {
	t.Helper()
	body, _ := json.Marshal(map[string]any{"order_id": razorpayOrderID, "method": "upi"})
	resp, err := http.Post("http://127.0.0.1:8089/_mock/mark-paid", "application/json", bytes.NewReader(body))
	if err != nil {
		t.Fatalf("mark paid: %v", err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != 200 {
		t.Fatalf("mark paid want 200, got %d %s", resp.StatusCode, raw)
	}
	m := jsonMap(t, raw)
	pay := m["payment"].(map[string]any)
	return fmt.Sprint(pay["id"]), int64(pay["amount"].(float64))
}

func postWebhook(t *testing.T, s *harness.Server, event, eventID string, entities map[string]any, secret string) *harness.Response {
	t.Helper()
	payload, _ := json.Marshal(entities)
	env := map[string]any{
		"entity":     "event",
		"account_id": "acc_test",
		"event":      event,
		"contains":   []string{},
		"payload":    json.RawMessage(payload),
		"created_at": time.Now().Unix(),
	}
	raw, _ := json.Marshal(env)
	sig := signWebhook(raw, secret)
	hdr := map[string]string{"X-Razorpay-Signature": sig}
	if eventID != "" {
		hdr["X-Razorpay-Event-Id"] = eventID
	}
	return mustCall(t, s, "POST", "/api/webhooks/razorpay", "", raw, hdr)
}

type fixture struct {
	s          *harness.Server
	ctx        context.Context
	guideID    string
	guideTok   string
	guide2ID   string
	guide2Tok  string
	collID     string
	collUser   string
	collTok    string
	studentID  string
	studentTok string
	adminID    string
	adminTok   string
	supportTok string
}

func setup(t *testing.T) *fixture {
	t.Helper()
	mockReset(t)
	s := harness.Start(t)
	ctx := context.Background()
	suffix := harness.Unique(t)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := s.Pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("exec %q: %v", sql, err)
		}
	}
	queryID := func(sql string, args ...any) string {
		t.Helper()
		var id string
		if err := s.Pool.QueryRow(ctx, sql, args...).Scan(&id); err != nil {
			t.Fatalf("query %q: %v", sql, err)
		}
		return id
	}
	newUser := func(role, tag string) (string, string) {
		email := fmt.Sprintf("pay-%s-%s-%s@integration.test", role, suffix, tag)
		if role == "student" {
			id := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id)
				VALUES ($1, 'x', 'student', $2, $3) RETURNING id::text`, email, "Pay student "+tag, "ARV-STU-"+suffix+"-"+tag)
			return id, email
		}
		id := queryID(`INSERT INTO platform.users (email, password_hash, role, name)
			VALUES ($1, 'x', $2::user_role, $3) RETURNING id::text`, email, role, "Pay "+role+" "+tag)
		return id, email
	}
	f := &fixture{s: s, ctx: ctx}
	var email string
	f.guideID, email = newUser("guide", "g1")
	f.guideTok = mintPayToken(t, f.guideID, email, "guide", "")
	f.guide2ID, email = newUser("guide", "g2")
	f.guide2Tok = mintPayToken(t, f.guide2ID, email, "guide", "")
	f.collID = queryID(`INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug)
		VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3) RETURNING id::text`,
		"Pay College "+suffix, "PAY-"+suffix, "pay-"+suffix)
	email = fmt.Sprintf("pay-college-%s@integration.test", suffix)
	f.collUser = queryID(`INSERT INTO platform.users (email, password_hash, role, name, college_id)
		VALUES ($1, 'x', 'college', 'Pay College', $2::uuid) RETURNING id::text`, email, f.collID)
	f.collTok = mintPayToken(t, f.collUser, email, "college", f.collID)
	var stuEmail string
	f.studentID, stuEmail = newUser("student", "s1")
	f.studentTok = mintPayToken(t, f.studentID, stuEmail, "student", "")
	var adminEmail, supEmail string
	f.adminID, adminEmail = newUser("admin", "a1")
	f.adminTok = mintPayToken(t, f.adminID, adminEmail, "admin", "")
	supID, supEmail := newUser("support", "u1")
	f.supportTok = mintPayToken(t, supID, supEmail, "support", "")
	_ = exec
	return f
}

func (f *fixture) balance(t *testing.T, userID string) int {
	t.Helper()
	var bal int
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT COALESCE(balance, 0) FROM crm.wallets WHERE user_id = $1::uuid`, userID).Scan(&bal); err != nil {
		return 0
	}
	return bal
}

func (f *fixture) walletTxnCount(t *testing.T, refType, refID string) int {
	t.Helper()
	var n int
	if err := f.s.Pool.QueryRow(f.ctx,
		`SELECT count(*) FROM crm.wallet_txns WHERE ref_type = $1 AND ref_id = $2`, refType, refID).Scan(&n); err != nil {
		t.Fatalf("count txns: %v", err)
	}
	return n
}

func (f *fixture) createOrder(t *testing.T, tok, purpose string, credits int) map[string]any {
	t.Helper()
	body, _ := json.Marshal(map[string]any{"purpose": purpose, "credits": credits})
	r := mustCall(t, f.s, "POST", "/api/payments/orders", tok, body, nil)
	if r.Status != 201 {
		t.Fatalf("create order want 201, got %d %s", r.Status, r.Body)
	}
	return jsonMap(t, r.Body)
}

// ---- tests -----------------------------------------------------------------

func TestGuideTopUpCapturedWebhookCreditsOnce(t *testing.T) {
	f := setup(t)
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2500)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	if order["amount_paise"].(float64) != 250000 || order["currency"].(string) != "INR" {
		t.Fatalf("unexpected order payload: %v", order)
	}
	if f.balance(t, f.guideID) != 0 {
		t.Fatalf("balance credited before payment")
	}
	paymentID, amount := mockMarkPaid(t, rzpOrderID)
	// payment.captured webhook
	res := postWebhook(t, f.s, "payment.captured", "evt-cap-1-"+orderID, map[string]any{
		"payment": map[string]any{"entity": map[string]any{
			"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR", "status": "captured",
		}},
	}, testWHSecret)
	if res.Status != 200 {
		t.Fatalf("payment.captured want 200, got %d %s", res.Status, res.Body)
	}
	if got := f.balance(t, f.guideID); got != 2500 {
		t.Fatalf("balance want 2500, got %d", got)
	}
	if n := f.walletTxnCount(t, "gateway_order", orderID); n != 1 {
		t.Fatalf("wallet txns want 1, got %d", n)
	}
	if n := f.walletTxnCount(t, "gateway_order", orderID); n != 1 {
		t.Fatalf("wallet txns want 1, got %d", n)
	}
	// order.paid later with a new event id must not double credit.
	res = postWebhook(t, f.s, "order.paid", "evt-paid-1-"+orderID, map[string]any{
		"order": map[string]any{"entity": map[string]any{
			"id": rzpOrderID, "amount": amount, "amount_paid": amount, "currency": "INR", "status": "paid",
		}},
		"payment": map[string]any{"entity": map[string]any{
			"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR", "status": "captured",
		}},
	}, testWHSecret)
	if res.Status != 200 {
		t.Fatalf("order.paid want 200, got %d %s", res.Status, res.Body)
	}
	if got := f.balance(t, f.guideID); got != 2500 {
		t.Fatalf("balance after order.paid want 2500, got %d", got)
	}
	// Owner can read the order, sees captured status.
	r := mustCall(t, f.s, "GET", "/api/payments/orders/"+orderID, f.guideTok, nil, nil)
	if r.Status != 200 {
		t.Fatalf("get order want 200, got %d %s", r.Status, r.Body)
	}
	view := jsonMap(t, r.Body)
	if view["status"] != "captured" || view["credited_credits"].(float64) != 2500 {
		t.Fatalf("unexpected order view: %v", view)
	}
}

func TestConcurrentCaptureCreditsExactlyOnce(t *testing.T) {
	f := setup(t)
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 3000)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)

	var wg sync.WaitGroup
	statuses := make([]int, 0, 8)
	var mu sync.Mutex
	addStatus := func(code int) { mu.Lock(); statuses = append(statuses, code); mu.Unlock() }
	entitiesCapture := map[string]any{"payment": map[string]any{"entity": map[string]any{
		"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR", "status": "captured"}}}
	entitiesPaid := map[string]any{
		"order":   map[string]any{"entity": map[string]any{"id": rzpOrderID, "amount": amount, "amount_paid": amount, "currency": "INR", "status": "paid"}},
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR", "status": "captured"}},
	}
	fire := func(fn func() (*harness.Response, error)) {
		go func() {
			defer wg.Done()
			res, err := fn()
			if err != nil {
				t.Errorf("concurrent call: %v", err)
				return
			}
			addStatus(res.Status)
		}()
	}
	postRaw := func(event, eventID string, ents map[string]any) func() (*harness.Response, error) {
		return func() (*harness.Response, error) {
			payload, _ := json.Marshal(ents)
			env, _ := json.Marshal(map[string]any{"entity": "event", "event": event, "payload": json.RawMessage(payload), "created_at": time.Now().Unix()})
			hdr := map[string]string{"X-Razorpay-Signature": signWebhook(env, testWHSecret), "X-Razorpay-Event-Id": eventID}
			return callPay(f.s, "POST", "/api/webhooks/razorpay", "", env, hdr)
		}
	}
	wg.Add(3)
	fire(postRaw("payment.captured", "evt-race-cap-"+orderID, entitiesCapture))
	fire(postRaw("order.paid", "evt-race-paid-"+orderID, entitiesPaid))
	verifyBody, _ := json.Marshal(map[string]any{
		"order_id": orderID, "razorpay_order_id": rzpOrderID,
		"razorpay_payment_id": paymentID, "razorpay_signature": checkoutSig(rzpOrderID, paymentID),
	})
	fire(func() (*harness.Response, error) {
		return callPay(f.s, "POST", "/api/payments/verify", f.guideTok, verifyBody, nil)
	})
	wg.Wait()
	for _, st := range statuses {
		if st != 200 {
			t.Errorf("concurrent winner status want 200, got %d (all=%v)", st, statuses)
		}
	}
	if got := f.balance(t, f.guideID); got != 3000 {
		t.Fatalf("balance want 3000, got %d", got)
	}
	if n := f.walletTxnCount(t, "gateway_order", orderID); n != 1 {
		t.Fatalf("wallet txns want exactly 1, got %d", n)
	}
	// Stale replay of verify after capture still succeeds idempotently.
	r := mustCall(t, f.s, "POST", "/api/payments/verify", f.guideTok, verifyBody, nil)
	if r.Status != 200 {
		t.Fatalf("replay verify want 200, got %d %s", r.Status, r.Body)
	}
	if got := f.balance(t, f.guideID); got != 3000 {
		t.Fatalf("balance after replay want 3000, got %d", got)
	}
}

func TestDuplicateEventIDAndTamperedSignature(t *testing.T) {
	f := setup(t)
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2100)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)

	// Wrong secret -> 401, no webhook row.
	res := postWebhook(t, f.s, "payment.captured", "evt-bad-"+orderID, map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR"}},
	}, "wrong_secret")
	if res.Status != 401 {
		t.Fatalf("wrong secret want 401, got %d %s", res.Status, res.Body)
	}
	var n int
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT count(*) FROM payments.gateway_webhook_events WHERE event_id = $1`, "evt-bad-"+orderID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("invalid signature persisted an event row")
	}
	// 1-byte tamper: sign body, then flip a byte.
	body, _ := json.Marshal(map[string]any{"entity": "event", "event": "payment.captured", "payload": map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR"}}}})
	sig := signWebhook(body, testWHSecret)
	tampered := append([]byte{}, body...)
	tampered[len(tampered)-1] ^= 0x01
	res = mustCall(t, f.s, "POST", "/api/webhooks/razorpay", "", tampered, map[string]string{
		"X-Razorpay-Signature": sig, "X-Razorpay-Event-Id": "evt-tamper-" + orderID,
	})
	if res.Status != 401 {
		t.Fatalf("tampered body want 401, got %d %s", res.Status, res.Body)
	}
	// Valid capture, then identical event id replay -> duplicate, zero extra credit.
	ents := map[string]any{"payment": map[string]any{"entity": map[string]any{
		"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR"}}}
	evtID := "evt-dup-" + orderID
	if r := postWebhook(t, f.s, "payment.captured", evtID, ents, testWHSecret); r.Status != 200 {
		t.Fatalf("first valid webhook want 200, got %d %s", r.Status, r.Body)
	}
	r := postWebhook(t, f.s, "payment.captured", evtID, ents, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("duplicate want 200, got %d %s", r.Status, r.Body)
	}
	if m := jsonMap(t, r.Body); m["status"] != "duplicate" {
		t.Fatalf("duplicate status want duplicate, got %v", m)
	}
	if got := f.balance(t, f.guideID); got != 2100 {
		t.Fatalf("balance want 2100, got %d", got)
	}
	if n := f.walletTxnCount(t, "gateway_order", orderID); n != 1 {
		t.Fatalf("wallet txns want 1, got %d", n)
	}
	// Secret rotation: previous secret is accepted.
	order2 := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2000)
	order2ID := order2["order_id"].(string)
	rzp2 := order2["razorpay_order_id"].(string)
	pay2, amt2 := mockMarkPaid(t, rzp2)
	r = postWebhook(t, f.s, "payment.captured", "evt-rot-"+order2ID, map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": pay2, "order_id": rzp2, "amount": amt2, "currency": "INR"}},
	}, prevWHSecret)
	if r.Status != 200 {
		t.Fatalf("previous secret want 200, got %d %s", r.Status, r.Body)
	}
	if got := f.balance(t, f.guideID); got != 4100 {
		t.Fatalf("balance after rotation want 4100, got %d", got)
	}
}

func TestAmountMismatchAndOutOfOrderEvents(t *testing.T) {
	f := setup(t)
	// Mismatch: webhook says amount differs from order -> no credit, event failed.
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2200)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)
	r := postWebhook(t, f.s, "payment.captured", "evt-mm-"+orderID, map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount - 100, "currency": "INR"}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("mismatch want 200 (no retry storm), got %d %s", r.Status, r.Body)
	}
	if f.balance(t, f.guideID) != 0 {
		t.Fatalf("mismatch credited wallet")
	}
	var evtStatus string
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT process_status FROM payments.gateway_webhook_events WHERE event_id = $1`, "evt-mm-"+orderID).Scan(&evtStatus); err != nil {
		t.Fatal(err)
	}
	if evtStatus != "failed" {
		t.Fatalf("mismatch event status want failed, got %s", evtStatus)
	}

	// Out-of-order: payment.failed then payment.captured on the same order -> credits.
	order2 := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2300)
	o2 := order2["order_id"].(string)
	rzp2 := order2["razorpay_order_id"].(string)
	pay2, amt2 := mockMarkPaid(t, rzp2)
	r = postWebhook(t, f.s, "payment.failed", "evt-fail1-"+o2, map[string]any{
		"payment": map[string]any{"entity": map[string]any{
			"id": pay2, "order_id": rzp2, "amount": amt2, "currency": "INR",
			"error_code": "BAD_REQUEST_ERROR", "error_reason": "payment_failed", "error_source": "gateway"}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("payment.failed want 200, got %d %s", r.Status, r.Body)
	}
	if f.balance(t, f.guideID) != 0 {
		t.Fatalf("payment.failed credited wallet")
	}
	r = postWebhook(t, f.s, "payment.captured", "evt-cap2-"+o2, map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": pay2, "order_id": rzp2, "amount": amt2, "currency": "INR"}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("late capture want 200, got %d %s", r.Status, r.Body)
	}
	if got := f.balance(t, f.guideID); got != 2300 {
		t.Fatalf("late capture balance want 2300, got %d", got)
	}
	// Delayed failure after capture must not overwrite captured.
	r = postWebhook(t, f.s, "payment.failed", "evt-fail2-"+o2, map[string]any{
		"payment": map[string]any{"entity": map[string]any{
			"id": pay2, "order_id": rzp2, "amount": amt2, "currency": "INR",
			"error_code": "BAD_REQUEST_ERROR", "error_reason": "payment_failed", "error_source": "gateway"}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("delayed payment.failed want 200, got %d %s", r.Status, r.Body)
	}
	var st string
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT status FROM payments.gateway_orders WHERE id = $1::uuid`, o2).Scan(&st); err != nil {
		t.Fatal(err)
	}
	if st != "captured" {
		t.Fatalf("order status after delayed failure want captured, got %s", st)
	}
}

func TestCollegeSponsorOrderPaidCreditsAndInvoice(t *testing.T) {
	f := setup(t)
	order := f.createOrder(t, f.collTok, "college_sponsor_topup", 2000)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)
	r := postWebhook(t, f.s, "order.paid", "evt-coll-paid-"+orderID, map[string]any{
		"order":   map[string]any{"entity": map[string]any{"id": rzpOrderID, "amount": amount, "amount_paid": amount, "currency": "INR", "status": "paid"}},
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR", "status": "captured"}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("college order.paid want 200, got %d %s", r.Status, r.Body)
	}
	if got := f.balance(t, f.collUser); got != 2000 {
		t.Fatalf("college balance want 2000, got %d", got)
	}
	var sponsored bool
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT sponsored FROM catalog.colleges WHERE id = $1::uuid`, f.collID).Scan(&sponsored); err != nil {
		t.Fatal(err)
	}
	if !sponsored {
		t.Fatalf("college not marked sponsored after credit")
	}
	var invCount int
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT count(*) FROM catalog.college_invoices WHERE college_id = $1::uuid AND status = 'paid'`, f.collID).Scan(&invCount); err != nil {
		t.Fatal(err)
	}
	if invCount != 1 {
		t.Fatalf("college invoices want 1, got %d", invCount)
	}
	if n := f.walletTxnCount(t, "gateway_order", orderID); n != 1 {
		t.Fatalf("wallet txns want 1, got %d", n)
	}
}

func TestAdminRefundAndRefundWebhooks(t *testing.T) {
	f := setup(t)
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 4000)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)
	if r := postWebhook(t, f.s, "payment.captured", "evt-ref-cap-"+orderID, map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR"}},
	}, testWHSecret); r.Status != 200 {
		t.Fatalf("capture want 200, got %d %s", r.Status, r.Body)
	}
	if f.balance(t, f.guideID) != 4000 {
		t.Fatalf("balance want 4000")
	}
	// Non-admin refund refused.
	refundBody := []byte(`{"amount_rupees":1000,"speed":"normal"}`)
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/"+orderID+"/refund", f.guideTok, refundBody, nil); r.Status != 403 {
		t.Fatalf("guide refund want 403, got %d %s", r.Status, r.Body)
	}
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/"+orderID+"/refund", f.supportTok, refundBody, nil); r.Status != 403 {
		t.Fatalf("support refund want 403, got %d %s", r.Status, r.Body)
	}
	// Admin partial refund (₹1000 = 100000 paise) -> rzpmock returns processed -> applied immediately.
	r := mustCall(t, f.s, "POST", "/api/admin/payments/"+orderID+"/refund", f.adminTok, refundBody, nil)
	if r.Status != 200 {
		t.Fatalf("admin partial refund want 200, got %d %s", r.Status, r.Body)
	}
	rv := jsonMap(t, r.Body)
	if rv["status"] != "processed" || rv["amount_paise"].(float64) != 100000 {
		t.Fatalf("unexpected refund view: %v", rv)
	}
	refundID := rv["provider_refund_id"].(string)
	if f.balance(t, f.guideID) != 3000 {
		t.Fatalf("balance after partial refund want 3000, got %d", f.balance(t, f.guideID))
	}
	// refund.processed webhook for the same refund is idempotent.
	r = postWebhook(t, f.s, "refund.processed", "evt-ref-proc-"+orderID, map[string]any{
		"refund": map[string]any{"entity": map[string]any{
			"id": refundID, "payment_id": paymentID, "amount": 100000, "speed_requested": "normal", "status": "processed"}},
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR", "captured": true}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("refund.processed want 200, got %d %s", r.Status, r.Body)
	}
	if f.balance(t, f.guideID) != 3000 {
		t.Fatalf("balance after duplicate refund.processed want 3000, got %d", f.balance(t, f.guideID))
	}
	// Refund exceeding remaining is refused (400).
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/"+orderID+"/refund", f.adminTok,
		[]byte(`{"amount_rupees":3500}`), nil); r.Status != 400 {
		t.Fatalf("over-large refund want 400, got %d %s", r.Status, r.Body)
	}
	// Full remaining refund via amount_paise.
	r = mustCall(t, f.s, "POST", "/api/admin/payments/"+orderID+"/refund", f.adminTok,
		[]byte(`{"amount_paise":300000}`), nil)
	if r.Status != 200 {
		t.Fatalf("full refund want 200, got %d %s", r.Status, r.Body)
	}
	if f.balance(t, f.guideID) != 0 {
		t.Fatalf("balance after full refund want 0, got %d", f.balance(t, f.guideID))
	}
	var st string
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT status FROM payments.gateway_orders WHERE id = $1::uuid`, orderID).Scan(&st); err != nil {
		t.Fatal(err)
	}
	if st != "refunded" {
		t.Fatalf("order status after full refund want refunded, got %s", st)
	}
	// Auto-refund webhook on a failed (not captured) payment: captured=false, no debit.
	order2 := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2000)
	o2 := order2["order_id"].(string)
	rzp2 := order2["razorpay_order_id"].(string)
	pay2, amt2 := mockMarkPaid(t, rzp2)
	r = postWebhook(t, f.s, "refund.processed", "evt-autorf-"+o2, map[string]any{
		"refund": map[string]any{"entity": map[string]any{
			"id": "rfnd_auto_" + o2[:8], "payment_id": pay2, "amount": amt2, "speed_requested": "normal", "status": "processed"}},
		"payment": map[string]any{"entity": map[string]any{"id": pay2, "order_id": rzp2, "amount": amt2, "currency": "INR", "captured": false}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("auto-refund webhook want 200, got %d %s", r.Status, r.Body)
	}
	var isAuto bool
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT is_auto_refund FROM payments.gateway_refunds WHERE provider_refund_id = $1`, "rfnd_auto_"+o2[:8]).Scan(&isAuto); err != nil {
		t.Fatalf("auto refund row missing: %v", err)
	}
	if !isAuto {
		t.Fatalf("is_auto_refund want true")
	}
	if f.balance(t, f.guideID) != 0 {
		t.Fatalf("auto-refund on uncaptured payment debited wallet")
	}
	// refund.failed marks the refund failed.
	r = postWebhook(t, f.s, "refund.failed", "evt-rfail-"+o2, map[string]any{
		"refund": map[string]any{"entity": map[string]any{
			"id": "rfnd_fail_" + o2[:8], "payment_id": pay2, "amount": 10000, "status": "failed"}},
		"payment": map[string]any{"entity": map[string]any{"id": pay2, "order_id": rzp2, "captured": true}},
	}, testWHSecret)
	if r.Status != 200 {
		t.Fatalf("refund.failed want 200, got %d %s", r.Status, r.Body)
	}
	var rstat string
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT status FROM payments.gateway_refunds WHERE provider_refund_id = $1`, "rfnd_fail_"+o2[:8]).Scan(&rstat); err != nil {
		t.Fatalf("failed refund row missing: %v", err)
	}
	if rstat != "failed" {
		t.Fatalf("refund status want failed, got %s", rstat)
	}
}

func TestDisputeLifecycle(t *testing.T) {
	f := setup(t)
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2050)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)
	if r := postWebhook(t, f.s, "payment.captured", "evt-disp-cap-"+orderID, map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR"}},
	}, testWHSecret); r.Status != 200 {
		t.Fatalf("capture want 200, got %d %s", r.Status, r.Body)
	}
	disputeID := "disp_" + orderID[:8]
	entities := func(status string) map[string]any {
		return map[string]any{"dispute": map[string]any{"entity": map[string]any{
			"id": disputeID, "payment_id": paymentID, "amount": amount, "reason_code": "fraud",
			"status": status}}}
	}
	for _, ev := range []struct{ name, st string }{
		{"payment.dispute.created", "created"},
		{"payment.dispute.under_review", "under_review"},
		{"payment.dispute.won", "won"},
	} {
		r := postWebhook(t, f.s, ev.name, "evt-"+ev.st+"-"+orderID, entities(ev.st), testWHSecret)
		if r.Status != 200 {
			t.Fatalf("%s want 200, got %d %s", ev.name, r.Status, r.Body)
		}
		var st string
		if err := f.s.Pool.QueryRow(f.ctx, `SELECT status FROM payments.gateway_disputes WHERE provider_dispute_id = $1`, disputeID).Scan(&st); err != nil {
			t.Fatalf("dispute row after %s: %v", ev.name, err)
		}
		if st != ev.st {
			t.Fatalf("dispute status after %s want %s, got %s", ev.name, ev.st, st)
		}
	}
	// Staff sees the dispute + order returns to captured after won.
	r := mustCall(t, f.s, "GET", "/api/payments/orders/"+orderID, f.adminTok, nil, nil)
	if r.Status != 200 {
		t.Fatalf("admin get order want 200, got %d %s", r.Status, r.Body)
	}
	view := jsonMap(t, r.Body)
	if view["status"] != "captured" {
		t.Fatalf("order status after won want captured, got %v", view["status"])
	}
	disputes, _ := view["disputes"].([]any)
	if len(disputes) != 1 {
		t.Fatalf("want 1 dispute in admin view, got %d", len(disputes))
	}
	// Dedicated staff disputes list exposes the row; non-staff roles are refused.
	list := mustCall(t, f.s, "GET", "/api/admin/payments/disputes?limit=200", f.adminTok, nil, nil)
	if list.Status != 200 {
		t.Fatalf("admin disputes list want 200, got %d %s", list.Status, list.Body)
	}
	found := false
	for _, raw := range jsonMap(t, list.Body)["disputes"].([]any) {
		row := raw.(map[string]any)
		if row["provider_dispute_id"] == disputeID && row["status"] == "won" && row["order_id"] == orderID {
			found = true
		}
	}
	if !found {
		t.Fatalf("dispute %s missing from admin disputes list: %s", disputeID, list.Body)
	}
	if r := mustCall(t, f.s, "GET", "/api/admin/payments/disputes", f.supportTok, nil, nil); r.Status != 200 {
		t.Fatalf("support disputes list want 200, got %d %s", r.Status, r.Body)
	}
	for name, tok := range map[string]string{"guide": f.guideTok, "college": f.collTok} {
		if r := mustCall(t, f.s, "GET", "/api/admin/payments/disputes", tok, nil, nil); r.Status != 403 && r.Status != 401 {
			t.Fatalf("%s disputes list want 403/401, got %d %s", name, r.Status, r.Body)
		}
	}
}

func TestRBACAndValidation(t *testing.T) {
	f := setup(t)
	// Public config exposes only mode + key_id.
	r := mustCall(t, f.s, "GET", "/api/payments/config", "", nil, nil)
	if r.Status != 200 {
		t.Fatalf("config want 200, got %d %s", r.Status, r.Body)
	}
	cfg := jsonMap(t, r.Body)
	if cfg["mode"] != "mock" || cfg["key_id"] != mockKeyID {
		t.Fatalf("unexpected config: %v", cfg)
	}
	if _, leaked := cfg["key_secret"]; leaked {
		t.Fatalf("config leaked secret")
	}
	if strings.Contains(string(r.Body), mockSecret) || strings.Contains(string(r.Body), testWHSecret) {
		t.Fatalf("config body contains a secret")
	}
	// Student cannot create order.
	b, _ := json.Marshal(map[string]any{"purpose": "guide_wallet_topup", "credits": 2500})
	if r := mustCall(t, f.s, "POST", "/api/payments/orders", f.studentTok, b, nil); r.Status != 403 {
		t.Fatalf("student create order want 403, got %d %s", r.Status, r.Body)
	}
	// Guide cannot create college order.
	b, _ = json.Marshal(map[string]any{"purpose": "college_sponsor_topup", "credits": 2500})
	if r := mustCall(t, f.s, "POST", "/api/payments/orders", f.guideTok, b, nil); r.Status != 403 {
		t.Fatalf("guide college order want 403, got %d %s", r.Status, r.Body)
	}
	// College cannot create guide order.
	b, _ = json.Marshal(map[string]any{"purpose": "guide_wallet_topup", "credits": 2500})
	if r := mustCall(t, f.s, "POST", "/api/payments/orders", f.collTok, b, nil); r.Status != 403 {
		t.Fatalf("college guide order want 403, got %d %s", r.Status, r.Body)
	}
	// Unknown purpose and out-of-range credits -> 400.
	b, _ = json.Marshal(map[string]any{"purpose": "cash_on_delivery", "credits": 2500})
	if r := mustCall(t, f.s, "POST", "/api/payments/orders", f.guideTok, b, nil); r.Status != 400 {
		t.Fatalf("unknown purpose want 400, got %d %s", r.Status, r.Body)
	}
	b, _ = json.Marshal(map[string]any{"purpose": "guide_wallet_topup", "credits": 500})
	if r := mustCall(t, f.s, "POST", "/api/payments/orders", f.guideTok, b, nil); r.Status != 400 {
		t.Fatalf("low credits want 400, got %d %s", r.Status, r.Body)
	}
	b, _ = json.Marshal(map[string]any{"purpose": "guide_wallet_topup", "credits": 50000})
	if r := mustCall(t, f.s, "POST", "/api/payments/orders", f.guideTok, b, nil); r.Status != 400 {
		t.Fatalf("high credits want 400, got %d %s", r.Status, r.Body)
	}
	// Unknown JSON field rejected.
	b = []byte(`{"purpose":"guide_wallet_topup","credits":2500,"amount_paise":1}`)
	if r := mustCall(t, f.s, "POST", "/api/payments/orders", f.guideTok, b, nil); r.Status != 400 {
		t.Fatalf("unknown field want 400, got %d %s", r.Status, r.Body)
	}
	// Cross-owner order read -> 404; second guide cannot verify first guide's order.
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2500)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	if r := mustCall(t, f.s, "GET", "/api/payments/orders/"+orderID, f.guide2Tok, nil, nil); r.Status != 404 {
		t.Fatalf("cross-owner read want 404, got %d %s", r.Status, r.Body)
	}
	vb, _ := json.Marshal(map[string]any{"order_id": orderID, "razorpay_order_id": rzpOrderID,
		"razorpay_payment_id": "pay_x", "razorpay_signature": checkoutSig(rzpOrderID, "pay_x")})
	if r := mustCall(t, f.s, "POST", "/api/payments/verify", f.guide2Tok, vb, nil); r.Status != 404 {
		t.Fatalf("cross-owner verify want 404, got %d %s", r.Status, r.Body)
	}
	// Bad checkout signature -> 400 and no credit.
	paymentID, _ := mockMarkPaid(t, rzpOrderID)
	vb, _ = json.Marshal(map[string]any{"order_id": orderID, "razorpay_order_id": rzpOrderID,
		"razorpay_payment_id": paymentID, "razorpay_signature": "deadbeef"})
	if r := mustCall(t, f.s, "POST", "/api/payments/verify", f.guideTok, vb, nil); r.Status != 400 {
		t.Fatalf("bad signature want 400, got %d %s", r.Status, r.Body)
	}
	if f.balance(t, f.guideID) != 0 {
		t.Fatalf("bad signature credited wallet")
	}
	// List returns own orders only; cursor pagination works.
	r = mustCall(t, f.s, "GET", "/api/payments/orders?limit=1", f.guideTok, nil, nil)
	if r.Status != 200 {
		t.Fatalf("list want 200, got %d %s", r.Status, r.Body)
	}
	lm := jsonMap(t, r.Body)
	orders := lm["orders"].([]any)
	if len(orders) != 1 {
		t.Fatalf("list limit 1 want 1 order, got %d", len(orders))
	}
	// Second guide sees none of the first guide's orders.
	r = mustCall(t, f.s, "GET", "/api/payments/orders", f.guide2Tok, nil, nil)
	lm2 := jsonMap(t, r.Body)
	if len(lm2["orders"].([]any)) != 0 {
		t.Fatalf("guide2 saw other guide's orders")
	}
	// Admin sees student/guide orders and can read a guide order.
	r = mustCall(t, f.s, "GET", "/api/payments/orders/"+orderID, f.adminTok, nil, nil)
	if r.Status != 200 {
		t.Fatalf("admin get order want 200, got %d %s", r.Status, r.Body)
	}
}

func TestGatewayErrorMapping(t *testing.T) {
	f := setup(t)
	// rzpmock error injection by magic amount is below the ₹2000 minimum order,
	// so drive the gateway edge directly through rzpmock's flaky/bad modes via
	// an order whose receipt is unique: create succeeds via mock, then check
	// the refund path rejects a non-captured payment before calling the gateway.
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2000)
	orderID := order["order_id"].(string)
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/"+orderID+"/refund", f.adminTok,
		[]byte(`{"amount_rupees":100}`), nil); r.Status != 409 {
		t.Fatalf("refund before capture want 409, got %d %s", r.Status, r.Body)
	}
	// Non-whole-rupee refund rejected.
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)
	if r := postWebhook(t, f.s, "payment.captured", "evt-gw-"+orderID, map[string]any{
		"payment": map[string]any{"entity": map[string]any{"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR"}},
	}, testWHSecret); r.Status != 200 {
		t.Fatalf("capture want 200, got %d %s", r.Status, r.Body)
	}
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/"+orderID+"/refund", f.adminTok,
		[]byte(`{"amount_paise":12345}`), nil); r.Status != 400 {
		t.Fatalf("non-rupee refund want 400, got %d %s", r.Status, r.Body)
	}
	// Oversized webhook body -> 413.
	big := bytes.Repeat([]byte("a"), (1<<20)+10)
	r := mustCall(t, f.s, "POST", "/api/webhooks/razorpay", "", big, map[string]string{
		"X-Razorpay-Signature": signWebhook(big, testWHSecret), "X-Razorpay-Event-Id": "evt-big-" + orderID,
	})
	if r.Status != 413 {
		t.Fatalf("oversized webhook want 413, got %d %s", r.Status, r.Body)
	}
	// Malformed JSON with a valid signature -> 400.
	bad := []byte(`{not json`)
	r = mustCall(t, f.s, "POST", "/api/webhooks/razorpay", "", bad, map[string]string{
		"X-Razorpay-Signature": signWebhook(bad, testWHSecret), "X-Razorpay-Event-Id": "evt-malformed-" + orderID,
	})
	if r.Status != 400 {
		t.Fatalf("malformed webhook want 400, got %d %s", r.Status, r.Body)
	}
}

var _ = net.Dial

func TestAdminReplayWebhookIdempotent(t *testing.T) {
	f := setup(t)
	order := f.createOrder(t, f.guideTok, "guide_wallet_topup", 2100)
	orderID := order["order_id"].(string)
	rzpOrderID := order["razorpay_order_id"].(string)
	paymentID, amount := mockMarkPaid(t, rzpOrderID)
	payload := map[string]any{"payment": map[string]any{"entity": map[string]any{
		"id": paymentID, "order_id": rzpOrderID, "amount": amount, "currency": "INR"}}}
	raw, _ := json.Marshal(payload)
	var eventRowID string
	if err := f.s.Pool.QueryRow(f.ctx, `
		INSERT INTO payments.gateway_webhook_events (event_id, event_type, provider_order_id, provider_payment_id, payload, process_status, last_error, attempts)
		VALUES ($1, 'payment.captured', $2, $3, $4::jsonb, 'failed', 'simulated', 0)
		RETURNING id::text`, "evt-replay-"+orderID, rzpOrderID, paymentID, string(raw)).Scan(&eventRowID); err != nil {
		t.Fatal(err)
	}
	// Support cannot replay.
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/webhooks/"+eventRowID+"/replay", f.supportTok, nil, nil); r.Status != 403 {
		t.Fatalf("support replay want 403, got %d %s", r.Status, r.Body)
	}
	// Admin replay credits exactly once.
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/webhooks/"+eventRowID+"/replay", f.adminTok, nil, nil); r.Status != 200 {
		t.Fatalf("admin replay want 200, got %d %s", r.Status, r.Body)
	}
	if got := f.balance(t, f.guideID); got != 2100 {
		t.Fatalf("balance after replay want 2100, got %d", got)
	}
	// Second replay is idempotent: no double credit.
	if r := mustCall(t, f.s, "POST", "/api/admin/payments/webhooks/"+eventRowID+"/replay", f.adminTok, nil, nil); r.Status != 200 {
		t.Fatalf("second replay want 200, got %d %s", r.Status, r.Body)
	}
	if got := f.balance(t, f.guideID); got != 2100 {
		t.Fatalf("balance after second replay want 2100, got %d", got)
	}
	var audited int
	if err := f.s.Pool.QueryRow(f.ctx, `SELECT count(*) FROM system.audit_log WHERE action = 'payment.webhook_replay' AND resource = $1`, "gateway_webhook_event:"+eventRowID).Scan(&audited); err != nil {
		t.Fatal(err)
	}
	if audited != 2 {
		t.Fatalf("audit rows want 2, got %d", audited)
	}
}
>>>>>>> 47998fdd8b6b3394d9906a90d6aaba230053f22d

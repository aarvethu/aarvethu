//go:build e2e

// commercial_model_e2e_test.go — end-to-end test of the AARVETHU College
// Partner Commercial Model 2027–28 through the real HTTP API and a migrated,
// seeded database (run only from .github/workflows/model-e2e.yml).
//
// What it proves, as the seeded student, college and super admin:
//
//  1. A paid application fee charges the college's listed fee and settles it
//     less the ₹250 AARVETHU service charge; a paid admission fee settles
//     ₹10,000 less the ₹750 confirmed admission charge.
//  2. The college billing console reports the real earnings and the monthly
//     consolidated statement reports the same month.
//  3. The sponsor console serves the five-product click price card and the
//     ₹2,000 minimum credit purchase; a top-up below the floor and a campaign
//     below the budget floor are refused; a campaign reserves, prices and
//     releases its budget.
//  4. A Founding 100 contract changes the NEXT transaction only: the agreed
//     charge, click price and minimum purchase apply, and clearing the contract
//     returns the college to the platform price.
package e2e

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/router"
)

// seededAccounts are the demo accounts the seed creates (server/seed/seed.sql).
const (
	studentEmail = "student@demo.aarvethu.com"
	collegeEmail = "admin@demo.college.com"
	adminEmail   = "superadmin@aarvethu.com"
)

type stack struct {
	t      *testing.T
	base   string
	client *http.Client
	secret string
	maint  *pgxpool.Pool

	collegeID  string
	courseID   string
	studentID  string
	collegeUID string
	adminID    string
}

func (s *stack) token(role, userID, email, collegeID string) string {
	claims := jwt.MapClaims{
		"user_id":    userID,
		"email":      email,
		"role":       role,
		"college_id": collegeID,
		"mv":         true,
		"exp":        time.Now().Add(time.Hour).Unix(),
		"iat":        time.Now().Unix(),
		"iss":        "aarvethu",
		"sub":        userID,
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := tok.SignedString([]byte(s.secret))
	if err != nil {
		s.t.Fatalf("sign token: %v", err)
	}
	return signed
}

// call performs one API request and returns the status plus the decoded JSON
// body (nil when the body is not JSON).
func (s *stack) call(method, path, token string, body any) (int, map[string]any) {
	s.t.Helper()
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			s.t.Fatalf("encode %s body: %v", path, err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, s.base+path, reader)
	if err != nil {
		s.t.Fatalf("build %s %s: %v", method, path, err)
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := s.client.Do(req)
	if err != nil {
		s.t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var out map[string]any
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	if testing.Verbose() {
		s.t.Logf("%s %s → %d %s", method, path, res.StatusCode, truncate(string(raw), 300))
	}
	return res.StatusCode, out
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

func (s *stack) expectStatus(got, want int, body map[string]any, what string) {
	s.t.Helper()
	if got != want {
		s.t.Fatalf("%s: status %d, want %d (body %v)", what, got, want, body)
	}
}

func (s *stack) number(body map[string]any, key string) float64 {
	s.t.Helper()
	v, ok := body[key]
	if !ok {
		s.t.Fatalf("response has no %q field: %v", key, body)
	}
	f, ok := v.(float64)
	if !ok {
		s.t.Fatalf("%s = %v, want a number", key, v)
	}
	return f
}

func (s *stack) str(body map[string]any, key string) string {
	s.t.Helper()
	v, ok := body[key].(string)
	if !ok {
		s.t.Fatalf("%s = %v, want a string", key, body[key])
	}
	return v
}

func (s *stack) expectNumber(body map[string]any, key string, want float64, what string) {
	s.t.Helper()
	got := s.number(body, key)
	if got != want {
		s.t.Fatalf("%s: %s = %v, want %v", what, key, got, want)
	}
}

// newApplication creates a fresh application for the seeded student at the
// seeded college in the given status and returns its id. uq_apps_active allows
// one live row per student, college and course, so any earlier live fixture
// (or the seed's application) is withdrawn first.
func (s *stack) newApplication(status string) string {
	s.t.Helper()
	id := uuid.NewString()
	appNumber := "E2E-" + id[:8]
	if _, err := s.maint.Exec(context.Background(), `
		UPDATE admissions.applications
		   SET status = 'withdrawn', cancelled_by = COALESCE(cancelled_by, 'student')
		 WHERE student_email = $1
		   AND college_id = $2::uuid
		   AND course_id = $3::uuid
		   AND status NOT IN ('rejected', 'withdrawn', 'offer_unavailable')`,
		studentEmail, s.collegeID, s.courseID); err != nil {
		s.t.Fatalf("withdraw the previous live application: %v", err)
	}
	_, err := s.maint.Exec(context.Background(), `
		INSERT INTO admissions.applications
			(id, app_number, student_id, student_email, college_id, course_id, status, created_at)
		VALUES ($1::uuid, $2, $3::uuid, $4, $5::uuid, $6::uuid, $7, now())`,
		id, appNumber, s.studentID, studentEmail, s.collegeID, s.courseID, status)
	if err != nil {
		s.t.Fatalf("insert application fixture: %v", err)
	}
	return id
}

// pay runs POST /api/payments for one application and returns the body.
func (s *stack) pay(token, appID, payType string) map[string]any {
	s.t.Helper()
	status, body := s.call(http.MethodPost, "/api/payments", token, map[string]any{
		"application_id": appID,
		"type":           payType,
		"method":         "UPI",
		"outcome":        "success",
		"consent":        true,
	})
	s.expectStatus(status, http.StatusOK, body, "pay "+payType)
	if got := s.str(body, "status"); got != "paid" {
		s.t.Fatalf("pay %s: status = %q, want paid (body %v)", payType, got, body)
	}
	return body
}

func TestCommercialModelEndToEnd(t *testing.T) {
	if os.Getenv("AARVETHU_E2E") != "1" {
		t.Skip("AARVETHU_E2E=1 is not set — run through .github/workflows/model-e2e.yml")
	}

	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	pool, err := db.NewPostgres(ctx, cfg.DB)
	if err != nil {
		t.Fatalf("connect app pool: %v", err)
	}
	defer pool.Close()

	maintCfg := cfg.DB
	maintCfg.DSN = cfg.DB.MaintDSN
	maint, err := db.NewPostgres(ctx, maintCfg)
	if err != nil {
		t.Fatalf("connect maintenance pool: %v", err)
	}
	defer maint.Close()

	vclient, err := db.NewValkey(ctx, cfg.Valkey)
	if err != nil {
		t.Fatalf("connect valkey: %v", err)
	}
	defer vclient.Close()

	handler, closeRealtime := router.New(cfg, pool, vclient)
	defer closeRealtime()
	srv := httptest.NewServer(handler)
	defer srv.Close()

	s := &stack{
		t:      t,
		base:   srv.URL,
		client: &http.Client{Timeout: 30 * time.Second},
		secret: cfg.JWT.Secret,
		maint:  maint,
	}

	// Resolve the seeded accounts instead of hardcoding ids, so the test keeps
	// working if the seed's id scheme changes and fails loudly if it is absent.
	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1`, studentEmail).Scan(&s.studentID); err != nil {
		t.Fatalf("seeded student %s missing — did the seed run? %v", studentEmail, err)
	}
	if err := maint.QueryRow(ctx, `SELECT id::text, COALESCE(college_id::text, '') FROM platform.users WHERE email = $1`, collegeEmail).
		Scan(&s.collegeUID, &s.collegeID); err != nil {
		t.Fatalf("seeded college owner %s missing — did the seed run? %v", collegeEmail, err)
	}
	if s.collegeID == "" {
		t.Fatalf("seeded college owner has no college_id")
	}
	if err := maint.QueryRow(ctx, `SELECT id::text FROM platform.users WHERE email = $1 AND role = 'admin'`, adminEmail).Scan(&s.adminID); err != nil {
		t.Fatalf("seeded super admin %s missing — did the seed run? %v", adminEmail, err)
	}
	if err := maint.QueryRow(ctx, `SELECT id::text FROM catalog.courses WHERE college_id = $1::uuid AND NOT archived ORDER BY created_at LIMIT 1`, s.collegeID).Scan(&s.courseID); err != nil {
		t.Fatalf("seeded college has no course: %v", err)
	}

	// The college's listed fees are the whole amount the student pays; pin
	// them so the assertions below are about the split, not the seed's values.
	res, err := maint.Exec(ctx, `
		UPDATE catalog.college_admission
		   SET application_fee = 500, admission_fee = 10000
		 WHERE college_id = $1::uuid`, s.collegeID)
	if err != nil {
		t.Fatalf("set college fees: %v", err)
	}
	if res.RowsAffected() != 1 {
		t.Fatalf("the seeded college has no admission row to price")
	}

	studentTok := s.token("student", s.studentID, studentEmail, "")
	collegeTok := s.token("college", s.collegeUID, collegeEmail, s.collegeID)
	adminTok := s.token("admin", s.adminID, adminEmail, "")

	// ── 1. Platform deduction model ─────────────────────────────────────────
	app1 := s.newApplication("offer")

	// TEMP diag: what the student session can see for app1
	{
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatalf("diag begin: %v", err)
		}
		if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'student', true), set_config('app.current_user_email', $1, true)`, studentEmail); err != nil {
			t.Fatalf("diag config: %v", err)
		}
		var role, email, cu string
		var n int
		var vis bool
		_ = tx.QueryRow(ctx, `SELECT current_user, current_setting('app.current_user_role', true), current_setting('app.current_user_email', true), (SELECT count(*) FROM admissions.applications), EXISTS (SELECT 1 FROM admissions.applications a WHERE a.id = $1::uuid AND a.student_email = NULLIF(current_setting('app.current_user_email', true), '')::citext)`, app1).Scan(&cu, &role, &email, &n, &vis)
		t.Logf("DIAG user=%q role=%q email=%q visible_apps=%d app1_visible=%v", cu, role, email, n, vis)
		_ = tx.Rollback(ctx)
	}

	feePay := s.pay(studentTok, app1, "application_fee")
	s.expectNumber(feePay, "amount", 500, "application fee")
	s.expectNumber(feePay, "college_fee", 250, "application fee")
	s.expectNumber(feePay, "platform_fee", 250, "application fee")

	admissionPay := s.pay(studentTok, app1, "admission_fee")
	s.expectNumber(admissionPay, "amount", 10000, "admission fee")
	s.expectNumber(admissionPay, "college_fee", 9250, "admission fee")
	s.expectNumber(admissionPay, "platform_fee", 750, "admission fee")
	if admNo := s.str(admissionPay, "admission_number"); admNo == "" {
		t.Fatalf("admission confirmed without an admission number")
	}

	// ── 2. Billing console + monthly consolidated statement ────────────────
	status, billing := s.call(http.MethodGet, "/api/college/billing", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, billing, "GET /api/college/billing")
	earnings, ok := billing["earnings"].(map[string]any)
	if !ok {
		t.Fatalf("billing has no earnings block: %v", billing)
	}
	if got := s.number(earnings, "collected_total"); got < 9500 {
		t.Fatalf("collected_total = %v, want at least the 9500 settled from this run", got)
	}

	month := time.Now().UTC().Format("2006-01")
	status, monthly := s.call(http.MethodGet, "/api/college/billing/monthly?month="+month, collegeTok, nil)
	s.expectStatus(status, http.StatusOK, monthly, "GET /api/college/billing/monthly")
	if got := s.number(monthly, "college_earned"); got < 9500 {
		t.Fatalf("monthly college_earned = %v, want at least 9500", got)
	}
	if got := s.number(monthly, "platform_charges"); got < 1000 {
		t.Fatalf("monthly platform_charges = %v, want at least 1000 (250 + 750)", got)
	}
	if got := s.number(monthly, "application_charge"); got < 250 {
		t.Fatalf("monthly application_charge = %v, want at least 250", got)
	}
	if got := s.number(monthly, "admission_charge"); got < 750 {
		t.Fatalf("monthly admission_charge = %v, want at least 750", got)
	}

	status, badMonth := s.call(http.MethodGet, "/api/college/billing/monthly?month=2027-13", collegeTok, nil)
	s.expectStatus(status, http.StatusBadRequest, badMonth, "invalid month")

	// ── 3. Sponsor price card, minimum purchase, campaign lifecycle ────────
	status, sponsor := s.call(http.MethodGet, "/api/college/sponsor", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, sponsor, "GET /api/college/sponsor")
	s.expectNumber(sponsor, "min_credit_purchase", 2000, "sponsor console")
	if ref, _ := sponsor["contract_ref"].(string); ref != "" {
		t.Fatalf("platform college unexpectedly has a contract: %q", ref)
	}
	placements, ok := sponsor["placements"].([]any)
	if !ok || len(placements) < 5 {
		t.Fatalf("sponsor placements = %v, want the five ad products", sponsor["placements"])
	}
	wantPrices := map[string]float64{
		"sponsored_search": 25, "course_promotion": 40, "regional_promotion": 50,
		"homepage_featured": 75, "premium_homepage_banner": 100,
	}
	for _, raw := range placements {
		p, _ := raw.(map[string]any)
		if legacy, _ := p["legacy"].(bool); legacy {
			continue
		}
		id, _ := p["placement"].(string)
		if want, ok := wantPrices[id]; ok {
			if got := s.number(p, "click_price"); got != want {
				t.Fatalf("placement %s click_price = %v, want %v", id, got, want)
			}
		}
	}

	status, lowTopUp := s.call(http.MethodPost, "/api/college/sponsor/topup", collegeTok, map[string]any{"credits": 100})
	s.expectStatus(status, http.StatusBadRequest, lowTopUp, "top-up below the ₹2,000 floor")

	status, topUp := s.call(http.MethodPost, "/api/college/sponsor/topup", collegeTok, map[string]any{"credits": 2000})
	s.expectStatus(status, http.StatusOK, topUp, "top-up at the ₹2,000 floor")
	if inv, _ := topUp["invoice_number"].(string); len(inv) < len("ARV-INV-") || inv[:len("ARV-INV-")] != "ARV-INV-" {
		t.Fatalf("top-up invoice number = %q, want an ARV-INV- invoice", inv)
	}

	today := time.Now().UTC().Format("2006-01-02")
	ends := time.Now().UTC().AddDate(0, 0, 10).Format("2006-01-02")

	status, tooSmall := s.call(http.MethodPost, "/api/college/sponsor/campaigns", collegeTok, map[string]any{
		"name": "E2E below floor", "placement": "sponsored_search", "budget_credits": 10,
		"start_date": today, "end_date": ends,
	})
	s.expectStatus(status, http.StatusBadRequest, tooSmall, "campaign below the budget floor")

	status, badPlacement := s.call(http.MethodPost, "/api/college/sponsor/campaigns", collegeTok, map[string]any{
		"name": "E2E legacy placement", "placement": "search_top", "budget_credits": 2000,
		"start_date": today, "end_date": ends,
	})
	s.expectStatus(status, http.StatusBadRequest, badPlacement, "legacy placement must not be creatable")

	status, created := s.call(http.MethodPost, "/api/college/sponsor/campaigns", collegeTok, map[string]any{
		"name": "E2E platform campaign", "placement": "sponsored_search", "budget_credits": 2000,
		"start_date": today, "end_date": ends,
	})
	s.expectStatus(status, http.StatusCreated, created, "create campaign")
	campaign, ok := created["campaign"].(map[string]any)
	if !ok {
		t.Fatalf("campaign response has no campaign block: %v", created)
	}
	s.expectNumber(campaign, "click_price", 25, "campaign")
	campaignID := s.str(campaign, "id")

	status, cancelled := s.call(http.MethodPost, "/api/college/sponsor/campaigns/"+campaignID+"/cancel", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, cancelled, "cancel campaign")
	s.expectNumber(cancelled, "released", 2000, "cancel campaign")

	// ── 4. Founding 100 contract terms (grandfathering) ─────────────────────
	status, pricing := s.call(http.MethodGet, "/api/admin/pricing-master", adminTok, nil)
	s.expectStatus(status, http.StatusOK, pricing, "GET /api/admin/pricing-master")
	pm, ok := pricing["pricing"].(map[string]any)
	if !ok {
		t.Fatalf("pricing master has no pricing block: %v", pricing)
	}
	s.expectNumber(pm, "application_service_charge", 250, "pricing master")
	s.expectNumber(pm, "confirmed_admission_charge", 750, "pricing master")
	s.expectNumber(pm, "min_credit_purchase", 2000, "pricing master")
	days, ok := pm["settlement_days"].(map[string]any)
	if !ok {
		t.Fatalf("pricing master has no settlement_days: %v", pm["settlement_days"])
	}
	s.expectNumber(days, "application", 5, "pricing master settlement_days")
	s.expectNumber(days, "admission", 3, "pricing master settlement_days")

	status, contract := s.call(http.MethodPut, "/api/admin/partner-contracts/"+s.collegeID, adminTok, map[string]any{
		"contract_ref":               "FOUNDING-100",
		"application_service_charge": 150,
		"min_credit_purchase":        1000,
		"ad_click_prices":            map[string]any{"sponsored_search": 15},
		"settlement_days":            map[string]any{"application": 3},
		"note":                       "E2E Founding 100 terms",
	})
	s.expectStatus(status, http.StatusOK, contract, "PUT partner contract")

	status, listed := s.call(http.MethodGet, "/api/admin/partner-contracts", adminTok, nil)
	s.expectStatus(status, http.StatusOK, listed, "GET /api/admin/partner-contracts")
	rows, _ := listed["contracts"].([]any)
	found := false
	for _, raw := range rows {
		c, _ := raw.(map[string]any)
		if id, _ := c["college_id"].(string); id != s.collegeID {
			continue
		}
		found = true
		s.expectNumber(c, "application_service_charge", 150, "listed contract")
		if ref, _ := c["contract_ref"].(string); ref != "FOUNDING-100" {
			t.Fatalf("listed contract ref = %q, want FOUNDING-100", ref)
		}
	}
	if !found {
		t.Fatalf("the saved contract is not in GET /api/admin/partner-contracts")
	}

	status, sponsor2 := s.call(http.MethodGet, "/api/college/sponsor", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, sponsor2, "GET /api/college/sponsor (contract)")
	s.expectNumber(sponsor2, "min_credit_purchase", 1000, "contract sponsor console")
	if ref, _ := sponsor2["contract_ref"].(string); ref != "FOUNDING-100" {
		t.Fatalf("sponsor console contract_ref = %q, want FOUNDING-100", ref)
	}
	for _, raw := range sponsor2["placements"].([]any) {
		p, _ := raw.(map[string]any)
		if id, _ := p["placement"].(string); id == "sponsored_search" {
			s.expectNumber(p, "click_price", 15, "contract price card")
		}
	}

	// The next application is priced on the contract: ₹150 to AARVETHU,
	// ₹350 settled to the college out of the ₹500 fee.
	app3 := s.newApplication("offer")
	feePay3 := s.pay(studentTok, app3, "application_fee")
	s.expectNumber(feePay3, "amount", 500, "contract application fee")
	s.expectNumber(feePay3, "college_fee", 350, "contract application fee")
	s.expectNumber(feePay3, "platform_fee", 150, "contract application fee")

	status, lowTopUp2 := s.call(http.MethodPost, "/api/college/sponsor/topup", collegeTok, map[string]any{"credits": 500})
	s.expectStatus(status, http.StatusBadRequest, lowTopUp2, "top-up below the contract floor")

	status, contractCampaign := s.call(http.MethodPost, "/api/college/sponsor/campaigns", collegeTok, map[string]any{
		"name": "E2E contract campaign", "placement": "sponsored_search", "budget_credits": 1000,
		"start_date": today, "end_date": ends,
	})
	s.expectStatus(status, http.StatusCreated, contractCampaign, "create contract campaign")
	campaign2, _ := contractCampaign["campaign"].(map[string]any)
	s.expectNumber(campaign2, "click_price", 15, "contract campaign")
	status, cancelled2 := s.call(http.MethodPost, "/api/college/sponsor/campaigns/"+s.str(campaign2, "id")+"/cancel", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, cancelled2, "cancel contract campaign")
	s.expectNumber(cancelled2, "released", 1000, "cancel contract campaign")

	// ── 5. Clearing the contract returns the college to the platform price ──
	status, cleared := s.call(http.MethodDelete, "/api/admin/partner-contracts/"+s.collegeID, adminTok, nil)
	s.expectStatus(status, http.StatusOK, cleared, "DELETE partner contract")

	app4 := s.newApplication("offer")
	feePay4 := s.pay(studentTok, app4, "application_fee")
	s.expectNumber(feePay4, "amount", 500, "post-contract application fee")
	s.expectNumber(feePay4, "college_fee", 250, "post-contract application fee")
	s.expectNumber(feePay4, "platform_fee", 250, "post-contract application fee")

	status, sponsor3 := s.call(http.MethodGet, "/api/college/sponsor", collegeTok, nil)
	s.expectStatus(status, http.StatusOK, sponsor3, "GET /api/college/sponsor (cleared)")
	s.expectNumber(sponsor3, "min_credit_purchase", 2000, "cleared sponsor console")
	if ref, _ := sponsor3["contract_ref"].(string); ref != "" {
		t.Fatalf("cleared contract still reported: %q", ref)
	}

	// A support (non-super-admin) session must not be able to write a contract.
	supportTok := s.token("support", s.adminID, adminEmail, "")
	status, denied := s.call(http.MethodPut, "/api/admin/partner-contracts/"+s.collegeID, supportTok, map[string]any{
		"contract_ref": "FOUNDING-100",
	})
	s.expectStatus(status, http.StatusForbidden, denied, "support role cannot write a contract")

	t.Logf("commercial model e2e: OK (%s)", fmt.Sprintf("college %s", s.collegeID))
}

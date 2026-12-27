package payments

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// Top-up bounds in credits (1 Credit = ₹1). Mirrors guide/sponsor top-up policy;
// the live floor is pricing_master (crm.fn_min_credit_purchase).
const (
	MinTopUpCredits = 2000
	MaxTopUpCredits = 10000
)

// MaxCreditsPerOrder must agree with the CHECK on payments.gateway_orders
// (amount_paise <= 100000000).
const MaxPaisePerOrder = 100000000

// Error codes surfaced on the payment error envelope.
const (
	CodeGatewayRejected   = "PAYMENT_GATEWAY_REJECTED"
	CodeGatewayError      = "PAYMENT_GATEWAY_ERROR"
	CodeSignatureInvalid  = "PAYMENT_SIGNATURE_INVALID"
	CodeOrderNotFound     = "PAYMENT_ORDER_NOT_FOUND"
	CodeAmountMismatch    = "PAYMENT_AMOUNT_MISMATCH"
	CodeRefundNotAllowed  = "PAYMENT_REFUND_NOT_ALLOWED"
	CodeInvalidWebhook    = "PAYMENT_WEBHOOK_INVALID"
	CodeWebhookSignature  = "PAYMENT_WEBHOOK_SIGNATURE_INVALID"
	CodeWebhookPayloadBad = "PAYMENT_WEBHOOK_PAYLOAD_INVALID"
)

// Actor is the authenticated caller, resolved by middleware.
type Actor struct {
	UserID    string
	Role      string
	CollegeID string
}

func (a Actor) isStaff() bool { return a.Role == "admin" || a.Role == "support" }

// Service orchestrates orders, checkout verification, refunds and webhooks on
// top of the PaymentGateway and the SECURITY DEFINER SQL in migration 151.
type Service struct {
	gw  PaymentGateway
	cfg Config
}

func NewService(gw PaymentGateway, cfg Config) *Service {
	return &Service{gw: gw, cfg: cfg}
}

func (s *Service) Config() Config { return s.cfg }

// OrderView is the API representation of a gateway order.
type OrderView struct {
	ID                string        `json:"id"`
	Purpose           string        `json:"purpose"`
	AmountPaise       int64         `json:"amount_paise"`
	AmountRupees      int64         `json:"amount_rupees"`
	Currency          string        `json:"currency"`
	Status            string        `json:"status"`
	Receipt           string        `json:"receipt"`
	RazorpayOrderID   string        `json:"razorpay_order_id,omitempty"`
	RazorpayPaymentID string        `json:"razorpay_payment_id,omitempty"`
	CreditedCredits   int           `json:"credited_credits"`
	ErrorCode         string        `json:"error_code,omitempty"`
	ErrorReason       string        `json:"error_reason,omitempty"`
	CreatedAt         time.Time     `json:"created_at"`
	UpdatedAt         time.Time     `json:"updated_at"`
	CreditedAt        *time.Time    `json:"credited_at,omitempty"`
	Refunds           []RefundView  `json:"refunds,omitempty"`
	Disputes          []DisputeView `json:"disputes,omitempty"`
}

type RefundView struct {
	ID               string     `json:"id"`
	OrderID          string     `json:"order_id"`
	ProviderRefundID string     `json:"provider_refund_id,omitempty"`
	ProviderPayment  string     `json:"provider_payment_id,omitempty"`
	AmountPaise      int64      `json:"amount_paise"`
	AmountRupees     int64      `json:"amount_rupees"`
	Speed            string     `json:"speed"`
	Status           string     `json:"status"`
	IsAutoRefund     bool       `json:"is_auto_refund"`
	ErrorMessage     string     `json:"error_message,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
	ProcessedAt      *time.Time `json:"processed_at,omitempty"`
}

type DisputeView struct {
	ID              string    `json:"id"`
	OrderID         string    `json:"order_id"`
	ProviderDispute string    `json:"provider_dispute_id"`
	ProviderPayment string    `json:"provider_payment_id,omitempty"`
	AmountPaise     int64     `json:"amount_paise"`
	AmountRupees    int64     `json:"amount_rupees"`
	Status          string    `json:"status"`
	ReasonCode      string    `json:"reason_code,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

type CreateOrderInput struct {
	Purpose   string `json:"purpose"`
	Credits   int    `json:"credits"`
	CollegeID string `json:"college_id,omitempty"`
}

type CreateOrderResult struct {
	OrderID         string `json:"order_id"`
	RazorpayOrderID string `json:"razorpay_order_id"`
	AmountPaise     int64  `json:"amount_paise"`
	AmountRupees    int64  `json:"amount_rupees"`
	Currency        string `json:"currency"`
	Receipt         string `json:"receipt"`
	KeyID           string `json:"key_id"`
	Mode            string `json:"mode"`
}

type VerifyInput struct {
	OrderID           string `json:"order_id"`
	RazorpayOrderID   string `json:"razorpay_order_id"`
	RazorpayPaymentID string `json:"razorpay_payment_id"`
	RazorpaySignature string `json:"razorpay_signature"`
}

type RefundInput struct {
	AmountPaise  *int64 `json:"amount_paise,omitempty"`
	AmountRupees *int64 `json:"amount_rupees,omitempty"`
	Speed        string `json:"speed,omitempty"`
}

func apiErr(status int, code, msg string) *phttp.APIError {
	return &phttp.APIError{Status: status, Code: code, Message: msg}
}

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%x", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

// mapPGError maps SQLSTATE raised by the payments functions to HTTP errors.
func mapPGError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "42501":
			return phttp.NewForbidden(pgErr.Message)
		case "22023", "22P02":
			return phttp.NewBadRequest(pgErr.Message)
		case "23505":
			return phttp.NewConflict(pgErr.Message)
		case "P0002":
			return phttp.NewNotFound(pgErr.Message)
		}
	}
	return err
}

// mapGatewayError turns a Razorpay GatewayError into the API error envelope.
func mapGatewayError(err error) error {
	var gwErr *GatewayError
	if errors.As(err, &gwErr) {
		if gwErr.Retryable() || gwErr.HTTPStatus >= 500 || gwErr.HTTPStatus == 0 {
			return apiErr(http.StatusBadGateway, CodeGatewayError, "payment gateway temporarily unavailable, please retry")
		}
		return apiErr(http.StatusBadRequest, CodeGatewayRejected, "payment gateway rejected the request: "+gwErr.Code)
	}
	return err
}

const orderColumns = `id::text, purpose, amount_paise, currency, status, receipt,
	COALESCE(provider_order_id, ''), COALESCE(provider_payment_id, ''),
	COALESCE(credited_credits, 0), COALESCE(error_code, ''), COALESCE(error_reason, ''),
	created_at, updated_at, credited_at, owner_user_id::text, college_id::text`

func scanOrder(row pgx.Row) (*OrderView, string, string, error) {
	var o OrderView
	var ownerUser, collegeID *string
	err := row.Scan(&o.ID, &o.Purpose, &o.AmountPaise, &o.Currency, &o.Status, &o.Receipt,
		&o.RazorpayOrderID, &o.RazorpayPaymentID, &o.CreditedCredits, &o.ErrorCode, &o.ErrorReason,
		&o.CreatedAt, &o.UpdatedAt, &o.CreditedAt, &ownerUser, &collegeID)
	if err != nil {
		return nil, "", "", err
	}
	o.AmountRupees = o.AmountPaise / 100
	owner := ""
	if ownerUser != nil {
		owner = *ownerUser
	}
	col := ""
	if collegeID != nil {
		col = *collegeID
	}
	return &o, owner, col, nil
}

// CreateOrder validates the caller's role and credit bounds, creates the
// internal order row, then creates the provider order. The amount is always
// computed server-side from whole credits (1 credit = ₹1 = 100 paise).
func (s *Service) CreateOrder(ctx context.Context, tx pgx.Tx, actor Actor, in CreateOrderInput) (*CreateOrderResult, error) {
	if tx == nil {
		return nil, errors.New("payments: no transaction")
	}
	var collegeID *string
	switch in.Purpose {
	case "guide_wallet_topup":
		if actor.Role != "guide" {
			return nil, apiErr(http.StatusForbidden, "ROLE_FORBIDDEN", "guide role required")
		}
		if in.CollegeID != "" {
			return nil, phttp.NewBadRequest("college_id must be empty for guide wallet top-up")
		}
	case "college_sponsor_topup":
		if actor.Role != "college" {
			return nil, apiErr(http.StatusForbidden, "ROLE_FORBIDDEN", "college role required")
		}
		if actor.CollegeID == "" || (in.CollegeID != "" && in.CollegeID != actor.CollegeID) {
			return nil, phttp.NewForbidden("college scope required")
		}
		cid := actor.CollegeID
		collegeID = &cid
	default:
		return nil, phttp.NewBadRequest("purpose must be guide_wallet_topup or college_sponsor_topup")
	}
	if in.Credits <= 0 {
		return nil, phttp.NewBadRequest("credits must be a positive whole number")
	}
	minCredits := MinTopUpCredits
	var configured int
	if err := tx.QueryRow(ctx,
		`SELECT COALESCE(NULLIF(system.fn_get_app_config('pricing_master')->>'min_credit_purchase', '')::int, 0)`,
	).Scan(&configured); err == nil && configured > 0 {
		minCredits = configured
	}
	if in.Credits < minCredits || in.Credits > MaxTopUpCredits {
		return nil, phttp.NewBadRequest(fmt.Sprintf("credits must be between %d and %d", minCredits, MaxTopUpCredits))
	}
	amountPaise := int64(in.Credits) * 100
	if amountPaise > MaxPaisePerOrder {
		return nil, phttp.NewBadRequest("amount exceeds the per-order maximum")
	}
	prefix := "ARV-GW-"
	if in.Purpose == "college_sponsor_topup" {
		prefix = "ARV-SP-"
	}
	receipt := prefix + strings.ToUpper(randomHex(8)) // 23 chars, <= 40
	var orderID string
	err := tx.QueryRow(ctx,
		`SELECT payments.fn_create_order($1, $2::uuid, $3, $4, '{}'::jsonb)::text`,
		in.Purpose, collegeID, amountPaise, receipt).Scan(&orderID)
	if err != nil {
		return nil, mapPGError(err)
	}
	gwOrder, err := s.gw.CreateOrder(ctx, CreateOrderRequest{
		AmountPaise: amountPaise,
		Currency:    "INR",
		Receipt:     receipt,
		Notes:       map[string]string{"order_id": orderID, "purpose": in.Purpose},
	})
	if err != nil {
		// Record the failure for audit without failing the response mapping.
		if _, logErr := tx.Exec(ctx,
			`SELECT payments.fn_order_mark_create_failed($1::uuid, $2, $3, $4)`,
			orderID, gatewayErrField(err, "code"), gatewayErrField(err, "reason"), gatewayErrField(err, "source")); logErr != nil {
			slog.Error("payments: mark create failed", "order_id", orderID, "error", logErr.Error())
		}
		return nil, mapGatewayError(err)
	}
	if _, err := tx.Exec(ctx,
		`SELECT payments.fn_order_mark_created($1::uuid, $2)`, orderID, gwOrder.ID); err != nil {
		return nil, mapPGError(err)
	}
	currency := gwOrder.Currency
	if currency == "" {
		currency = "INR"
	}
	return &CreateOrderResult{
		OrderID:         orderID,
		RazorpayOrderID: gwOrder.ID,
		AmountPaise:     amountPaise,
		AmountRupees:    int64(in.Credits),
		Currency:        currency,
		Receipt:         receipt,
		KeyID:           s.cfg.KeyID,
		Mode:            s.cfg.Mode,
	}, nil
}

func gatewayErrField(err error, field string) string {
	var gwErr *GatewayError
	if errors.As(err, &gwErr) {
		switch field {
		case "code":
			return gwErr.Code
		case "reason":
			return gwErr.Reason
		case "source":
			return gwErr.Source
		}
	}
	return field
}

// loadOrder loads an order visible to the actor (RLS already restricts rows to
// the owner or staff) and enforces ownership for non-staff.
func (s *Service) loadOrder(ctx context.Context, tx pgx.Tx, actor Actor, orderID string) (*OrderView, error) {
	if !phttp.ValidUUID(orderID) {
		return nil, phttp.NewNotFound("order not found")
	}
	row := tx.QueryRow(ctx, `SELECT `+orderColumns+` FROM payments.gateway_orders WHERE id = $1::uuid`, orderID)
	o, owner, _, err := scanOrder(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, apiErr(http.StatusNotFound, CodeOrderNotFound, "order not found")
	}
	if err != nil {
		return nil, err
	}
	if !actor.isStaff() && owner != actor.UserID {
		return nil, apiErr(http.StatusNotFound, CodeOrderNotFound, "order not found")
	}
	return o, nil
}

// Verify checks the checkout callback signature and credits the order
// atomically via the same idempotent SQL path as the webhook.
func (s *Service) Verify(ctx context.Context, tx pgx.Tx, actor Actor, in VerifyInput) (*OrderView, error) {
	if tx == nil {
		return nil, errors.New("payments: no transaction")
	}
	if in.OrderID == "" || in.RazorpayOrderID == "" || in.RazorpayPaymentID == "" || in.RazorpaySignature == "" {
		return nil, phttp.NewBadRequest("order_id, razorpay_order_id, razorpay_payment_id and razorpay_signature are required")
	}
	order, err := s.loadOrder(ctx, tx, actor, in.OrderID)
	if err != nil {
		return nil, err
	}
	if order.RazorpayOrderID == "" || order.RazorpayOrderID != in.RazorpayOrderID {
		return nil, phttp.NewBadRequest("razorpay_order_id does not match the order")
	}
	if !s.gw.VerifyCheckoutSignature(in.RazorpayOrderID, in.RazorpayPaymentID, in.RazorpaySignature) {
		slog.Warn("security audit: invalid payment checkout signature",
			"order_id", in.OrderID, "user_id", actor.UserID, "request", "payments.verify")
		return nil, apiErr(http.StatusBadRequest, CodeSignatureInvalid, "invalid payment signature")
	}
	if _, err := tx.Exec(ctx,
		`SELECT payments.fn_order_mark_attempted($1::uuid, $2)`, in.OrderID, in.RazorpayPaymentID); err != nil {
		return nil, mapPGError(err)
	}
	var outcome string
	err = tx.QueryRow(ctx,
		`SELECT payments.fn_credit_order($1::uuid, $2, $3, $4, 'callback')`,
		in.OrderID, in.RazorpayPaymentID, order.AmountPaise, order.Currency).Scan(&outcome)
	if err != nil {
		return nil, mapPGError(err)
	}
	switch outcome {
	case "credited", "already_credited":
	case "amount_mismatch":
		return nil, apiErr(http.StatusConflict, CodeAmountMismatch, "verified payment amount does not match the order")
	case "already_refunded":
		return nil, apiErr(http.StatusConflict, CodeRefundNotAllowed, "order was already refunded")
	case "order_not_found":
		return nil, apiErr(http.StatusNotFound, CodeOrderNotFound, "order not found")
	default:
		return nil, errors.New("payments: unexpected credit outcome " + outcome)
	}
	return s.loadOrder(ctx, tx, actor, in.OrderID)
}

// ListOrders returns the actor's orders (all orders for staff) newest first
// with a keyset cursor (created_at|id).
func (s *Service) ListOrders(ctx context.Context, tx pgx.Tx, actor Actor, cursor string, limit int) ([]*OrderView, string, error) {
	if tx == nil {
		return nil, "", errors.New("payments: no transaction")
	}
	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}
	var curTime *time.Time
	var curID *string
	if cursor != "" {
		raw, err := base64.RawURLEncoding.DecodeString(cursor)
		if err != nil {
			return nil, "", phttp.NewBadRequest("invalid cursor")
		}
		parts := strings.SplitN(string(raw), "|", 2)
		if len(parts) != 2 || !phttp.ValidUUID(parts[1]) {
			return nil, "", phttp.NewBadRequest("invalid cursor")
		}
		t, err := time.Parse(time.RFC3339Nano, parts[0])
		if err != nil {
			return nil, "", phttp.NewBadRequest("invalid cursor")
		}
		curTime, curID = &t, &parts[1]
	}
	query := `SELECT ` + orderColumns + ` FROM payments.gateway_orders
		WHERE ($1 = '' OR owner_user_id::text = $1)
		  AND ($2::timestamptz IS NULL OR (created_at, id) < ($2, $3::uuid))
		ORDER BY created_at DESC, id DESC LIMIT $4`
	ownerFilter := actor.UserID
	if actor.isStaff() {
		ownerFilter = ""
	}
	rows, err := tx.Query(ctx, query, ownerFilter, curTime, curID, limit+1)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()
	out := make([]*OrderView, 0, limit)
	var nextCursor string
	for rows.Next() {
		o, _, _, err := scanOrder(rows)
		if err != nil {
			return nil, "", err
		}
		if len(out) == limit {
			last := out[limit-1]
			nextCursor = base64.RawURLEncoding.EncodeToString(
				[]byte(last.CreatedAt.UTC().Format(time.RFC3339Nano) + "|" + last.ID))
			break
		}
		out = append(out, o)
	}
	if err := rows.Err(); err != nil {
		return nil, "", err
	}
	return out, nextCursor, nil
}

// GetOrder returns one order; staff also receive its refunds and disputes.
func (s *Service) GetOrder(ctx context.Context, tx pgx.Tx, actor Actor, orderID string) (*OrderView, error) {
	if tx == nil {
		return nil, errors.New("payments: no transaction")
	}
	o, err := s.loadOrder(ctx, tx, actor, orderID)
	if err != nil {
		return nil, err
	}
	if actor.isStaff() {
		refunds, err := s.listRefunds(ctx, tx, orderID)
		if err != nil {
			return nil, err
		}
		disputes, err := s.listDisputes(ctx, tx, orderID)
		if err != nil {
			return nil, err
		}
		o.Refunds = refunds
		o.Disputes = disputes
	}
	return o, nil
}

func (s *Service) listRefunds(ctx context.Context, tx pgx.Tx, orderID string) ([]RefundView, error) {
	rows, err := tx.Query(ctx, `SELECT id::text, order_id::text, COALESCE(provider_refund_id,''),
		COALESCE(provider_payment_id,''), amount_paise, speed, status, is_auto_refund,
		COALESCE(error_message,''), created_at, processed_at
		FROM payments.gateway_refunds WHERE order_id = $1::uuid ORDER BY created_at DESC`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []RefundView{}
	for rows.Next() {
		var r RefundView
		if err := rows.Scan(&r.ID, &r.OrderID, &r.ProviderRefundID, &r.ProviderPayment,
			&r.AmountPaise, &r.Speed, &r.Status, &r.IsAutoRefund, &r.ErrorMessage, &r.CreatedAt, &r.ProcessedAt); err != nil {
			return nil, err
		}
		r.AmountRupees = r.AmountPaise / 100
		out = append(out, r)
	}
	return out, rows.Err()
}

// ListDisputes returns gateway disputes newest-first for staff consoles.
func (s *Service) ListDisputes(ctx context.Context, tx pgx.Tx, actor Actor, limit int) ([]DisputeView, error) {
	if tx == nil {
		return nil, errors.New("payments: no transaction")
	}
	if !actor.isStaff() {
		return nil, apiErr(http.StatusForbidden, "PAYMENT_FORBIDDEN", "staff role required")
	}
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}
	rows, err := tx.Query(ctx, `SELECT id::text, order_id::text, provider_dispute_id,
		COALESCE(provider_payment_id,''), amount_paise, status, COALESCE(reason_code,''),
		created_at, updated_at
		FROM payments.gateway_disputes ORDER BY created_at DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []DisputeView{}
	for rows.Next() {
		var d DisputeView
		if err := rows.Scan(&d.ID, &d.OrderID, &d.ProviderDispute, &d.ProviderPayment,
			&d.AmountPaise, &d.Status, &d.ReasonCode, &d.CreatedAt, &d.UpdatedAt); err != nil {
			return nil, err
		}
		d.AmountRupees = d.AmountPaise / 100
		out = append(out, d)
	}
	return out, rows.Err()
}

func (s *Service) listDisputes(ctx context.Context, tx pgx.Tx, orderID string) ([]DisputeView, error) {
	rows, err := tx.Query(ctx, `SELECT id::text, order_id::text, provider_dispute_id,
		COALESCE(provider_payment_id,''), amount_paise, status, COALESCE(reason_code,''),
		created_at, updated_at
		FROM payments.gateway_disputes WHERE order_id = $1::uuid ORDER BY created_at DESC`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []DisputeView{}
	for rows.Next() {
		var d DisputeView
		if err := rows.Scan(&d.ID, &d.OrderID, &d.ProviderDispute, &d.ProviderPayment,
			&d.AmountPaise, &d.Status, &d.ReasonCode, &d.CreatedAt, &d.UpdatedAt); err != nil {
			return nil, err
		}
		d.AmountRupees = d.AmountPaise / 100
		out = append(out, d)
	}
	return out, rows.Err()
}

// AdminRefund begins a refund on a captured payment (admin only; enforced by
// the handler and again inside payments.fn_begin_refund) and forwards it to
// the gateway. A processed synchronous result is applied immediately.
func (s *Service) AdminRefund(ctx context.Context, tx pgx.Tx, actor Actor, orderID string, in RefundInput) (*RefundView, error) {
	if tx == nil {
		return nil, errors.New("payments: no transaction")
	}
	if (in.AmountPaise == nil) == (in.AmountRupees == nil) {
		return nil, phttp.NewBadRequest("provide exactly one of amount_paise or amount_rupees")
	}
	var paise int64
	if in.AmountPaise != nil {
		paise = *in.AmountPaise
	} else {
		paise = *in.AmountRupees * 100
	}
	if paise <= 0 {
		return nil, phttp.NewBadRequest("refund amount must be greater than zero")
	}
	if paise%100 != 0 {
		return nil, phttp.NewBadRequest("refund amount must be a whole number of rupees (wallet credits are whole rupees)")
	}
	speed := in.Speed
	if speed == "" {
		speed = "normal"
	}
	if speed != "normal" && speed != "optimum" {
		return nil, phttp.NewBadRequest("speed must be normal or optimum")
	}
	order, err := s.loadOrder(ctx, tx, actor, orderID)
	if err != nil {
		return nil, err
	}
	if order.RazorpayPaymentID == "" {
		return nil, apiErr(http.StatusConflict, CodeRefundNotAllowed, "order has no captured payment to refund")
	}
	var refundID string
	if err := tx.QueryRow(ctx,
		`SELECT payments.fn_begin_refund($1::uuid, $2, $3)::text`, orderID, paise, speed).Scan(&refundID); err != nil {
		return nil, mapPGError(err)
	}
	gwRefund, err := s.gw.CreateRefund(ctx, CreateRefundRequest{
		PaymentID:   order.RazorpayPaymentID,
		AmountPaise: paise,
		Speed:       speed,
	})
	if err != nil {
		if _, logErr := tx.Exec(ctx,
			`SELECT payments.fn_refund_result($1::uuid, '', 'failed', $2)`, refundID, err.Error()); logErr != nil {
			slog.Error("payments: mark refund failed", "refund_id", refundID, "error", logErr.Error())
		}
		return nil, mapGatewayError(err)
	}
	status := "pending"
	if gwRefund.Status == "processed" {
		status = "processed"
	}
	if _, err := tx.Exec(ctx,
		`SELECT payments.fn_refund_result($1::uuid, $2, $3, '')`, refundID, gwRefund.ID, status); err != nil {
		return nil, mapPGError(err)
	}
	if status == "processed" {
		payload, _ := json.Marshal(map[string]any{"source": "admin_api", "refund_id": gwRefund.ID})
		if _, err := tx.Exec(ctx,
			`SELECT payments.fn_apply_refund($1, $2::uuid, $3, $4, $5, 'processed', false, $6::jsonb)`,
			gwRefund.ID, orderID, order.RazorpayPaymentID, gwRefund.Amount, speed, string(payload)); err != nil {
			return nil, mapPGError(err)
		}
	}
	refunds, err := s.listRefunds(ctx, tx, orderID)
	if err != nil {
		return nil, err
	}
	for i := range refunds {
		if refunds[i].ID == refundID {
			return &refunds[i], nil
		}
	}
	return nil, errors.New("payments: refund row missing after create")
}

// WebhookResult is the HTTP status and JSON body returned by the webhook.
type WebhookResult struct {
	Status int
	Body   map[string]any
}

func webhookErr(status int, code, msg string) WebhookResult {
	return WebhookResult{Status: status, Body: map[string]any{"error": msg, "code": code, "message": msg}}
}

// ProcessWebhook verifies the raw-body HMAC signature, deduplicates by event
// id and applies the event atomically inside the request transaction (so a
// failure rolls back the inbox row and Razorpay's retry re-processes it).
func (s *Service) ProcessWebhook(ctx context.Context, tx pgx.Tx, rawBody []byte, signature, eventID string) WebhookResult {
	if tx == nil {
		return webhookErr(http.StatusInternalServerError, "INTERNAL", "no transaction")
	}
	if signature == "" || !s.gw.VerifyWebhookSignature(rawBody, signature) {
		slog.Warn("security audit: invalid razorpay webhook signature",
			"event_id", eventID, "request", "webhooks.razorpay", "body_bytes", len(rawBody))
		return webhookErr(http.StatusUnauthorized, CodeWebhookSignature, "invalid webhook signature")
	}
	if eventID == "" {
		sum := sha256.Sum256(rawBody)
		eventID = "evt_body_" + hex.EncodeToString(sum[:16])
	}
	if len(eventID) > 190 {
		eventID = eventID[:190]
	}
	var env WebhookEnvelope
	if err := json.Unmarshal(rawBody, &env); err != nil || env.Event == "" {
		return webhookErr(http.StatusBadRequest, CodeWebhookPayloadBad, "malformed webhook payload")
	}
	entities, err := DecodeWebhookEntities(env.Payload)
	if err != nil {
		return webhookErr(http.StatusBadRequest, CodeWebhookPayloadBad, "malformed webhook payload entities")
	}
	orderRef, payRef := "", ""
	if entities.Order != nil {
		orderRef = entities.Order.ID
	}
	if entities.Payment != nil {
		if payRef == "" {
			payRef = entities.Payment.ID
		}
		if orderRef == "" {
			orderRef = entities.Payment.OrderID
		}
	}
	if entities.Refund != nil && payRef == "" {
		payRef = entities.Refund.PaymentID
	}
	if entities.Dispute != nil && payRef == "" {
		payRef = entities.Dispute.PaymentID
	}
	var eventRowID *string
	if err := tx.QueryRow(ctx,
		`SELECT payments.fn_ingest_webhook_event($1, $2, $3, $4, $5::jsonb, true)::text`,
		eventID, env.Event, orderRef, payRef, string(env.Payload)).Scan(&eventRowID); err != nil {
		slog.Error("payments: ingest webhook event failed", "event_id", eventID, "error", err.Error())
		return webhookErr(http.StatusInternalServerError, "INTERNAL", "webhook processing failed")
	}
	if eventRowID == nil {
		return WebhookResult{Status: http.StatusOK, Body: map[string]any{"status": "duplicate", "event_id": eventID}}
	}
	rowID := *eventRowID

	processStatus := "processed"
	statusDetail := "processed"
	var procErr error
	var processErrMsg string

	resolveOrder := func(orderID, paymentID string) (string, error) {
		var id *string
		err := tx.QueryRow(ctx,
			`SELECT payments.fn_resolve_order_id($1, NULL::uuid, $2)::text`, orderID, paymentID).Scan(&id)
		if err != nil {
			return "", err
		}
		if id == nil {
			return "", nil
		}
		return *id, nil
	}

	switch env.Event {
	case "order.paid":
		ent := entities
		paidPaise := int64(0)
		currency := "INR"
		if ent.Payment != nil {
			paidPaise = ent.Payment.Amount
			if ent.Payment.Currency != "" {
				currency = ent.Payment.Currency
			}
		} else if ent.Order != nil {
			paidPaise = ent.Order.AmountPaid
			if paidPaise == 0 {
				paidPaise = ent.Order.Amount
			}
			if ent.Order.Currency != "" {
				currency = ent.Order.Currency
			}
		}
		paymentID := ""
		orderRef := ""
		if ent.Payment != nil {
			paymentID = ent.Payment.ID
			orderRef = ent.Payment.OrderID
		}
		if ent.Order != nil && ent.Order.ID != "" {
			orderRef = ent.Order.ID
		}
		procErr = s.applyCapture(ctx, tx, resolveOrder, env.Event, orderRef, paymentID, paidPaise, currency, &processStatus, &statusDetail, &processErrMsg)

	case "payment.captured":
		if entities.Payment == nil {
			processStatus, statusDetail = "failed", "missing_payment_entity"
			processErrMsg = "payment.captured without payment entity"
		} else {
			p := entities.Payment
			procErr = s.applyCapture(ctx, tx, resolveOrder, env.Event, p.OrderID, p.ID, p.Amount, p.Currency, &processStatus, &statusDetail, &processErrMsg)
		}

	case "payment.authorized":
		if entities.Payment == nil {
			processStatus, statusDetail = "failed", "missing_payment_entity"
			processErrMsg = "payment.authorized without payment entity"
		} else {
			p := entities.Payment
			orderID, rerr := resolveOrder(p.OrderID, p.ID)
			if rerr != nil {
				procErr = rerr
			} else if orderID == "" {
				processStatus, statusDetail = "ignored", "order_not_found"
			} else {
				var outcome string
				if err := tx.QueryRow(ctx,
					`SELECT payments.fn_mark_payment_authorized($1::uuid, $2)`, orderID, p.ID).Scan(&outcome); err != nil {
					procErr = err
				} else {
					statusDetail = outcome
				}
			}
		}

	case "payment.failed":
		if entities.Payment == nil {
			processStatus, statusDetail = "failed", "missing_payment_entity"
			processErrMsg = "payment.failed without payment entity"
		} else {
			p := entities.Payment
			orderID, rerr := resolveOrder(p.OrderID, p.ID)
			if rerr != nil {
				procErr = rerr
			} else if orderID == "" {
				processStatus, statusDetail = "ignored", "order_not_found"
			} else {
				var outcome string
				if err := tx.QueryRow(ctx,
					`SELECT payments.fn_mark_payment_failed($1::uuid, $2, $3, $4, $5)`,
					orderID, p.ID, p.ErrorCode, p.ErrorReason, p.ErrorSource).Scan(&outcome); err != nil {
					procErr = err
				} else {
					statusDetail = outcome
				}
			}
		}

	case "refund.created", "refund.processed", "refund.failed":
		if entities.Refund == nil {
			processStatus, statusDetail = "failed", "missing_refund_entity"
			processErrMsg = env.Event + " without refund entity"
		} else {
			r := entities.Refund
			refundStatus := "created"
			switch env.Event {
			case "refund.processed":
				refundStatus = "processed"
			case "refund.failed":
				refundStatus = "failed"
			}
			isAuto := false
			if entities.Payment != nil && !entities.Payment.Captured {
				isAuto = true
			}
			speed := r.SpeedRequested
			if speed == "" {
				speed = "normal"
			}
			var outcome string
			if err := tx.QueryRow(ctx,
				`SELECT payments.fn_apply_refund($1, NULL::uuid, $2, $3, $4, $5, $6, $7::jsonb)`,
				r.ID, r.PaymentID, r.Amount, speed, refundStatus, isAuto, string(env.Payload)).Scan(&outcome); err != nil {
				procErr = err
			} else {
				statusDetail = outcome
				switch outcome {
				case "invalid_refund", "invalid_status", "order_not_found":
					if refundStatus == "processed" {
						processStatus = "failed"
						processErrMsg = "refund outcome " + outcome
					}
				}
			}
		}

	case "payment.dispute.created", "payment.dispute.action_required", "payment.dispute.under_review",
		"payment.dispute.won", "payment.dispute.lost", "payment.dispute.closed":
		if entities.Dispute == nil {
			processStatus, statusDetail = "failed", "missing_dispute_entity"
			processErrMsg = env.Event + " without dispute entity"
		} else {
			d := entities.Dispute
			disputeStatus := strings.TrimPrefix(env.Event, "payment.dispute.")
			var outcome string
			if err := tx.QueryRow(ctx,
				`SELECT payments.fn_upsert_dispute($1, $2, $3, $4, $5, $6::jsonb)`,
				d.ID, d.PaymentID, d.Amount, disputeStatus, d.ReasonCode, string(env.Payload)).Scan(&outcome); err != nil {
				procErr = err
			} else {
				statusDetail = outcome
				if outcome == "invalid_status" {
					processStatus, processErrMsg = "failed", "invalid dispute status"
				}
				slog.Warn("payments: dispute event", "event", env.Event, "dispute_id", d.ID,
					"payment_id", d.PaymentID, "amount_paise", d.Amount)
			}
		}

	default:
		processStatus = "ignored"
		statusDetail = "unhandled_event"
	}

	if procErr != nil {
		slog.Error("payments: webhook processing failed",
			"event", env.Event, "event_id", eventID, "error", procErr.Error())
		// Return 500: the RLS middleware rolls back the transaction so the
		// event row is not recorded and the provider retry re-processes it.
		return webhookErr(http.StatusInternalServerError, "INTERNAL", "webhook processing failed")
	}
	if _, err := tx.Exec(ctx,
		`SELECT payments.fn_finish_webhook_event($1::uuid, $2, $3)`, rowID, processStatus, processErrMsg); err != nil {
		slog.Error("payments: finish webhook event failed", "event_id", eventID, "error", err.Error())
		return webhookErr(http.StatusInternalServerError, "INTERNAL", "webhook processing failed")
	}
	return WebhookResult{Status: http.StatusOK, Body: map[string]any{
		"status": processStatus, "detail": statusDetail, "event": env.Event, "event_id": eventID,
	}}
}

type orderResolver func(orderID, paymentID string) (string, error)

func (s *Service) applyCapture(ctx context.Context, tx pgx.Tx, resolve orderResolver, event, orderRef, paymentID string,
	paidPaise int64, currency string, status *string, detail *string, errMsg *string) error {
	if currency == "" {
		currency = "INR"
	}
	orderID, err := resolve(orderRef, paymentID)
	if err != nil {
		return err
	}
	if orderID == "" {
		*status, *detail = "ignored", "order_not_found"
		slog.Warn("payments: webhook for unknown order", "event", event, "order_ref", orderRef, "payment_id", paymentID)
		return nil
	}
	var outcome string
	if err := tx.QueryRow(ctx,
		`SELECT payments.fn_credit_order($1::uuid, $2, $3, $4, $5)`,
		orderID, paymentID, paidPaise, currency, "webhook:"+event).Scan(&outcome); err != nil {
		return err
	}
	*detail = outcome
	switch outcome {
	case "credited", "already_credited":
		return nil
	case "amount_mismatch":
		// Never credit; record the failure on the event and alert loudly. 200
		// is returned so Razorpay does not retry a payload that cannot match.
		*status = "failed"
		*errMsg = "amount or currency mismatch"
		slog.Error("payments: webhook amount/currency mismatch — NOT credited",
			"event", event, "order_id", orderID, "payment_id", paymentID,
			"paid_paise", paidPaise, "currency", currency)
		return nil
	case "order_not_found":
		*status, *detail = "ignored", "order_not_found"
		return nil
	case "already_refunded":
		*status, *detail = "ignored", "already_refunded"
		return nil
	default:
		*status = "failed"
		*errMsg = "unexpected outcome " + outcome
		return nil
	}
}

// MockPayInput drives the dev/QA checkout simulator. Only available when
// RAZORPAY_MODE=mock against a loopback mock gateway; refused otherwise.
type MockPayInput struct {
	Outcome string `json:"outcome"` // success (default) | failure | dismiss
}

type MockPayResult struct {
	Outcome           string `json:"outcome"`
	RazorpayOrderID   string `json:"razorpay_order_id,omitempty"`
	RazorpayPaymentID string `json:"razorpay_payment_id,omitempty"`
	RazorpaySignature string `json:"razorpay_signature,omitempty"`
	Message           string `json:"message,omitempty"`
}

func (s *Service) mockEndpoint(path string) (string, bool) {
	if s.cfg.Mode != ModeMock {
		return "", false
	}
	base := strings.TrimRight(s.cfg.BaseURL, "/")
	base = strings.TrimSuffix(base, "/v1")
	if !strings.HasPrefix(base, "http://127.0.0.1:") && !strings.HasPrefix(base, "http://localhost:") {
		return "", false
	}
	return base + path, true
}

func postMockJSON(url string, payload any, out any) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Post(url, "application/json", strings.NewReader(string(raw)))
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return err
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("mock helper %s returned %d", url, resp.StatusCode)
	}
	return json.Unmarshal(body, out)
}

// MockPay simulates a Razorpay Checkout result in mock mode: it asks rzpmock
// to create the payment and feeds the canonical signed webhook through the
// same ProcessWebhook path real webhooks use. The frontend then calls the real
// /api/payments/verify with the returned checkout signature.
func (s *Service) MockPay(ctx context.Context, tx pgx.Tx, actor Actor, orderID string, in MockPayInput) (*MockPayResult, error) {
	if _, ok := s.mockEndpoint("/_mock/health"); !ok {
		return nil, apiErr(http.StatusNotFound, CodeOrderNotFound, "not found")
	}
	order, err := s.loadOrder(ctx, tx, actor, orderID)
	if err != nil {
		return nil, err
	}
	if order.RazorpayOrderID == "" {
		return nil, apiErr(http.StatusConflict, CodeRefundNotAllowed, "order has no gateway order id")
	}
	switch in.Outcome {
	case "", "success", "failure", "dismiss":
	default:
		return nil, phttp.NewBadRequest("outcome must be success, failure or dismiss")
	}
	if in.Outcome == "dismiss" {
		return &MockPayResult{Outcome: "dismissed", Message: "Payment cancelled"}, nil
	}
	if in.Outcome == "failure" {
		url, _ := s.mockEndpoint("/_mock/mark-failed")
		var resp struct {
			Payment struct {
				ID     string `json:"id"`
				Amount int64  `json:"amount"`
			} `json:"payment"`
		}
		if err := postMockJSON(url, map[string]any{"order_id": order.RazorpayOrderID, "reason": "payment_failed", "code": "BAD_REQUEST_ERROR"}, &resp); err != nil {
			return nil, apiErr(http.StatusBadGateway, CodeGatewayError, "mock gateway unavailable")
		}
		env, _ := json.Marshal(map[string]any{
			"entity": "event", "event": "payment.failed",
			"payload": map[string]any{"payment": map[string]any{"entity": map[string]any{
				"id": resp.Payment.ID, "order_id": order.RazorpayOrderID, "amount": order.AmountPaise,
				"currency": order.Currency, "status": "failed",
				"error_code": "BAD_REQUEST_ERROR", "error_reason": "payment_failed", "error_source": "gateway",
			}}},
		})
		sig := ComputeWebhookSignature(env, s.cfg.WebhookSecret)
		res := s.ProcessWebhook(ctx, tx, env, sig, "mock_fail_"+order.ID+"_"+resp.Payment.ID)
		if res.Status != http.StatusOK {
			return nil, apiErr(http.StatusBadGateway, CodeGatewayError, "mock webhook failed")
		}
		return &MockPayResult{Outcome: "failed", Message: "Payment failed at the bank. You can retry."}, nil
	}
	url, _ := s.mockEndpoint("/_mock/mark-paid")
	var resp struct {
		Payment struct {
			ID     string `json:"id"`
			Amount int64  `json:"amount"`
			Status string `json:"status"`
		} `json:"payment"`
	}
	if err := postMockJSON(url, map[string]any{"order_id": order.RazorpayOrderID, "method": "upi"}, &resp); err != nil {
		return nil, apiErr(http.StatusBadGateway, CodeGatewayError, "mock gateway unavailable")
	}
	if resp.Payment.ID == "" || resp.Payment.Amount != order.AmountPaise {
		return nil, apiErr(http.StatusBadGateway, CodeGatewayError, "mock gateway returned an unexpected payment")
	}
	env, _ := json.Marshal(map[string]any{
		"entity": "event", "event": "payment.captured",
		"payload": map[string]any{"payment": map[string]any{"entity": map[string]any{
			"id": resp.Payment.ID, "order_id": order.RazorpayOrderID, "amount": resp.Payment.Amount,
			"currency": order.Currency, "status": "captured", "captured": true,
		}}},
	})
	sig := ComputeWebhookSignature(env, s.cfg.WebhookSecret)
	res := s.ProcessWebhook(ctx, tx, env, sig, "mock_cap_"+order.ID+"_"+resp.Payment.ID)
	if res.Status != http.StatusOK {
		return nil, apiErr(http.StatusBadGateway, CodeGatewayError, "mock webhook failed")
	}
	return &MockPayResult{
		Outcome:           "success",
		RazorpayOrderID:   order.RazorpayOrderID,
		RazorpayPaymentID: resp.Payment.ID,
		RazorpaySignature: ComputeCheckoutSignature(order.RazorpayOrderID, resp.Payment.ID, s.cfg.KeySecret),
	}, nil
}

// WebhookEventView is the admin-safe view of a raw webhook inbox row (payload
// is summarised, never echoed wholesale with PII).
type WebhookEventView struct {
	ID            string     `json:"id"`
	EventID       string     `json:"event_id"`
	EventType     string     `json:"event_type"`
	OrderRef      string     `json:"provider_order_id,omitempty"`
	PaymentRef    string     `json:"provider_payment_id,omitempty"`
	SignatureOK   bool       `json:"signature_valid"`
	ProcessStatus string     `json:"process_status"`
	Attempts      int        `json:"attempts"`
	LastError     string     `json:"last_error,omitempty"`
	ReceivedAt    time.Time  `json:"received_at"`
	ProcessedAt   *time.Time `json:"processed_at,omitempty"`
}

// ListWebhookEvents returns the newest raw webhook events (staff only; RLS
// grants staff SELECT on payments.gateway_webhook_events).
// ReplayWebhook re-processes a stored inbox event. Idempotent: the replay uses a
// derived event id so the original row stays the dedup record, while the order
// /refund state transitions remain guarded and never double-apply.
func (s *Service) ReplayWebhook(ctx context.Context, tx pgx.Tx, actor Actor, id string) (WebhookResult, error) {
	if tx == nil {
		return WebhookResult{}, errors.New("payments: no transaction")
	}
	if actor.Role != "admin" {
		return WebhookResult{}, phttp.NewForbidden("admin role required")
	}
	var eventID, eventType, payload string
	var attempts int
	err := tx.QueryRow(ctx, `
		SELECT event_id, event_type, payload::text, attempts
		FROM payments.gateway_webhook_events WHERE id = $1`, id).Scan(&eventID, &eventType, &payload, &attempts)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return WebhookResult{}, phttp.NewNotFound("webhook event not found")
		}
		return WebhookResult{}, err
	}
	envelope := fmt.Sprintf(`{"event":%q,"payload":%s}`, eventType, payload)
	raw := []byte(envelope)
	sig := ComputeWebhookSignature(raw, s.cfg.WebhookSecret)
	replayID := fmt.Sprintf("replay:%s:%d", id, attempts+1)
	res := s.ProcessWebhook(ctx, tx, raw, sig, replayID)
	if _, aerr := tx.Exec(ctx, `
		INSERT INTO system.audit_log (user_email, role, action, resource, result, metadata)
		VALUES (NULL, 'admin'::user_role, 'payment.webhook_replay', $1, 'success', $2::jsonb)`,
		"gateway_webhook_event:"+id, fmt.Sprintf(`{"event_id":%q,"replay_id":%q,"status":%d}`, eventID, replayID, res.Status)); aerr != nil {
		return WebhookResult{}, aerr
	}
	return res, nil
}

func (s *Service) ListWebhookEvents(ctx context.Context, tx pgx.Tx, actor Actor, limit int) ([]WebhookEventView, error) {
	if tx == nil {
		return nil, errors.New("payments: no transaction")
	}
	if !actor.isStaff() {
		return nil, phttp.NewForbidden("staff role required")
	}
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}
	rows, err := tx.Query(ctx, `SELECT id::text, event_id, event_type,
		COALESCE(provider_order_id,''), COALESCE(provider_payment_id,''),
		signature_valid, process_status, attempts, COALESCE(last_error,''), received_at, processed_at
		FROM payments.gateway_webhook_events ORDER BY received_at DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []WebhookEventView{}
	for rows.Next() {
		var e WebhookEventView
		if err := rows.Scan(&e.ID, &e.EventID, &e.EventType, &e.OrderRef, &e.PaymentRef,
			&e.SignatureOK, &e.ProcessStatus, &e.Attempts, &e.LastError, &e.ReceivedAt, &e.ProcessedAt); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

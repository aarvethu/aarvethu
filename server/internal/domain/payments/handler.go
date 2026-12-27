// handler.go — HTTP handlers for the Razorpay payment gateway.
//
// Routes (mounted under /api):
//
//	GET  /payments/config                  public runtime config (mode + key_id only)
//	POST /payments/orders                  create an order for the caller's wallet/sponsor top-up
//	POST /payments/verify                  verify the checkout callback signature and credit
//	GET  /payments/orders                  list the caller's orders (staff: all)
//	GET  /payments/orders/{id}             one order (+ refunds/disputes for staff)
//	POST /admin/payments/{id}/refund       admin refund on a captured payment
//	POST /webhooks/razorpay                unauthenticated webhook, authenticated by HMAC
package payments

import (
	"errors"
	"io"
	"net"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

const maxWebhookBodyBytes = 1 << 20 // 1 MiB

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Routes(r chi.Router) {
	r.Get("/payments/config", h.Config)
	r.Route("/payments", func(r chi.Router) {
		r.Post("/orders", h.CreateOrder)
		r.Post("/verify", h.Verify)
		r.Get("/orders", h.ListOrders)
		r.Get("/orders/{id}", h.GetOrder)
		r.Post("/orders/{id}/mock-pay", h.MockPay)
	})
	r.Post("/admin/payments/{id}/refund", h.AdminRefund)
	r.Get("/admin/payments/webhooks", h.AdminWebhooks)
	r.Post("/admin/payments/webhooks/{id}/replay", h.AdminReplayWebhook)
	r.Get("/admin/payments/disputes", h.AdminDisputes)
	r.Post("/webhooks/razorpay", h.Webhook)
}

func (h *Handler) Config(w http.ResponseWriter, r *http.Request) {
	phttp.JSON(w, http.StatusOK, h.svc.Config().PublicConfig())
}

func actorFrom(r *http.Request) Actor {
	ctx := r.Context()
	return Actor{
		UserID:    pmw.GetUserID(ctx),
		Role:      pmw.GetRole(ctx),
		CollegeID: pmw.GetCollegeID(ctx),
	}
}

func (h *Handler) CreateOrder(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if actor.UserID == "" {
		phttp.Error(w, http.StatusUnauthorized, "authentication required")
		return
	}
	if actor.Role != "guide" && actor.Role != "college" {
		phttp.Error(w, http.StatusForbidden, "guide or college role required")
		return
	}
	var in CreateOrderInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, phttp.DecodeErrorMessage(err))
		return
	}
	out, err := h.svc.CreateOrder(r.Context(), tx, actor, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, out)
}

func (h *Handler) Verify(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if actor.UserID == "" {
		phttp.Error(w, http.StatusUnauthorized, "authentication required")
		return
	}
	var in VerifyInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, phttp.DecodeErrorMessage(err))
		return
	}
	out, err := h.svc.Verify(r.Context(), tx, actor, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, out)
}

func (h *Handler) ListOrders(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if actor.UserID == "" {
		phttp.Error(w, http.StatusUnauthorized, "authentication required")
		return
	}
	limit := 20
	if raw := r.URL.Query().Get("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n <= 0 || n > 100 {
			phttp.Error(w, http.StatusBadRequest, "limit must be between 1 and 100")
			return
		}
		limit = n
	}
	orders, nextCursor, err := h.svc.ListOrders(r.Context(), tx, actor, r.URL.Query().Get("cursor"), limit)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	body := map[string]any{"orders": orders}
	if nextCursor != "" {
		body["next_cursor"] = nextCursor
	}
	phttp.JSON(w, http.StatusOK, body)
}

func (h *Handler) GetOrder(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if actor.UserID == "" {
		phttp.Error(w, http.StatusUnauthorized, "authentication required")
		return
	}
	out, err := h.svc.GetOrder(r.Context(), tx, actor, chi.URLParam(r, "id"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, out)
}

func (h *Handler) AdminRefund(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if !phttp.RequireRole(w, actor.UserID, actor.Role, "admin") {
		return
	}
	var in RefundInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, phttp.DecodeErrorMessage(err))
		return
	}
	out, err := h.svc.AdminRefund(r.Context(), tx, actor, chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, out)
}

func (h *Handler) AdminWebhooks(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if !phttp.RequireRole(w, actor.UserID, actor.Role, "admin", "support") {
		return
	}
	limit := 50
	if raw := r.URL.Query().Get("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n <= 0 || n > 200 {
			phttp.Error(w, http.StatusBadRequest, "limit must be between 1 and 200")
			return
		}
		limit = n
	}
	events, err := h.svc.ListWebhookEvents(r.Context(), tx, actor, limit)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"events": events})
}

// AdminReplayWebhook re-processes one stored webhook inbox row (admin only).
func (h *Handler) AdminReplayWebhook(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if !phttp.RequireRole(w, actor.UserID, actor.Role, "admin") {
		return
	}
	res, err := h.svc.ReplayWebhook(r.Context(), tx, actor, chi.URLParam(r, "id"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, res.Status, res.Body)
}

// AdminDisputes lists gateway disputes newest-first for admin and support.
func (h *Handler) AdminDisputes(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if !phttp.RequireRole(w, actor.UserID, actor.Role, "admin", "support") {
		return
	}
	limit := 50
	if raw := r.URL.Query().Get("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n <= 0 || n > 200 {
			phttp.Error(w, http.StatusBadRequest, "limit must be between 1 and 200")
			return
		}
		limit = n
	}
	disputes, err := h.svc.ListDisputes(r.Context(), tx, actor, limit)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"disputes": disputes})
}

// MockPay is the dev/QA checkout simulator. It only exists when the server
// runs RAZORPAY_MODE=mock outside production AND the real TCP peer
// (r.RemoteAddr, never X-Forwarded-For) is loopback; every other case 404s.
func (h *Handler) MockPay(w http.ResponseWriter, r *http.Request) {
	cfg := h.svc.Config()
	if cfg.Mode != ModeMock || cfg.AppEnv == "production" {
		phttp.Error(w, http.StatusNotFound, "not found")
		return
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	if ip := net.ParseIP(host); ip == nil || !ip.IsLoopback() {
		phttp.Error(w, http.StatusNotFound, "not found")
		return
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	actor := actorFrom(r)
	if actor.UserID == "" {
		phttp.Error(w, http.StatusUnauthorized, "authentication required")
		return
	}
	var in MockPayInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, phttp.DecodeErrorMessage(err))
		return
	}
	out, err := h.svc.MockPay(r.Context(), tx, actor, chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, out)
}

func (h *Handler) Webhook(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxWebhookBodyBytes)
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			phttp.JSON(w, http.StatusRequestEntityTooLarge, map[string]any{
				"error": "webhook body too large", "code": CodeWebhookPayloadBad, "message": "webhook body too large",
			})
			return
		}
		phttp.Error(w, http.StatusBadRequest, "could not read webhook body")
		return
	}
	res := h.svc.ProcessWebhook(r.Context(), tx, raw,
		r.Header.Get("X-Razorpay-Signature"), r.Header.Get("X-Razorpay-Event-Id"))
	phttp.JSON(w, res.Status, res.Body)
}

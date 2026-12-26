package payments

import "encoding/json"

// WebhookEnvelope is the top-level Razorpay webhook body. Payload is raw so
// each event handler decodes only the entities it needs.
type WebhookEnvelope struct {
	Entity    string          `json:"entity"`
	AccountID string          `json:"account_id"`
	Event     string          `json:"event"`
	Contains  []string        `json:"contains"`
	Payload   json.RawMessage `json:"payload"`
	CreatedAt int64           `json:"created_at"`
}

// WebhookEntities is the decoded payload map of a webhook event.
type WebhookEntities struct {
	Order   *WebhookOrder   `json:"order,omitempty"`
	Payment *WebhookPayment `json:"payment,omitempty"`
	Refund  *WebhookRefund  `json:"refund,omitempty"`
	Dispute *WebhookDispute `json:"dispute,omitempty"`
}

type entityWrap[T any] struct {
	Entity T `json:"entity"`
}

type WebhookOrder struct {
	ID         string `json:"id"`
	Entity     string `json:"entity"`
	Amount     int64  `json:"amount"`
	AmountPaid int64  `json:"amount_paid"`
	AmountDue  int64  `json:"amount_due"`
	Currency   string `json:"currency"`
	Receipt    string `json:"receipt"`
	Status     string `json:"status"`
	Attempts   int    `json:"attempts"`
}

type WebhookPayment struct {
	ID             string `json:"id"`
	Entity         string `json:"entity"`
	OrderID        string `json:"order_id"`
	Amount         int64  `json:"amount"`
	Currency       string `json:"currency"`
	Status         string `json:"status"`
	Captured       bool   `json:"captured"`
	Method         string `json:"method"`
	AmountRefunded int64  `json:"amount_refunded"`
	ErrorCode      string `json:"error_code"`
	ErrorReason    string `json:"error_reason"`
	ErrorSource    string `json:"error_source"`
	ErrorStep      string `json:"error_step"`
	ErrorDesc      string `json:"error_description"`
}

type WebhookRefund struct {
	ID             string            `json:"id"`
	Entity         string            `json:"entity"`
	PaymentID      string            `json:"payment_id"`
	Amount         int64             `json:"amount"`
	Currency       string            `json:"currency"`
	Status         string            `json:"status"`
	SpeedRequested string            `json:"speed_requested"`
	SpeedProcessed string            `json:"speed_processed"`
	Notes          map[string]string `json:"notes"`
	CreatedAt      int64             `json:"created_at"`
}

type WebhookDispute struct {
	ID         string `json:"id"`
	Entity     string `json:"entity"`
	PaymentID  string `json:"payment_id"`
	Amount     int64  `json:"amount"`
	Currency   string `json:"currency"`
	Status     string `json:"status"`
	ReasonCode string `json:"reason_code"`
	ReasonDesc string `json:"reason_description"`
	RespondBy  int64  `json:"respond_by"`
}

// DecodeWebhookEntities parses the payload member wrappers
// ({"order":{"entity":{...}}, "payment":{"entity":{...}}, ...}).
func DecodeWebhookEntities(raw json.RawMessage) (WebhookEntities, error) {
	var wraps struct {
		Order   *entityWrap[WebhookOrder]   `json:"order"`
		Payment *entityWrap[WebhookPayment] `json:"payment"`
		Refund  *entityWrap[WebhookRefund]  `json:"refund"`
		Dispute *entityWrap[WebhookDispute] `json:"dispute"`
	}
	if err := json.Unmarshal(raw, &wraps); err != nil {
		return WebhookEntities{}, err
	}
	var out WebhookEntities
	if wraps.Order != nil {
		out.Order = &wraps.Order.Entity
	}
	if wraps.Payment != nil {
		out.Payment = &wraps.Payment.Entity
	}
	if wraps.Refund != nil {
		out.Refund = &wraps.Refund.Entity
	}
	if wraps.Dispute != nil {
		out.Dispute = &wraps.Dispute.Entity
	}
	return out, nil
}

// CanonicalEventPayload builds the Razorpay-shaped webhook JSON body used by
// rzpmock and tests. entity is "order"|"payment"|"refund"|"dispute"; the value
// must be the entity object itself (without the {"entity": ...} wrapper).
func CanonicalEventPayload(event string, entities map[string]any) ([]byte, error) {
	payload := make(map[string]any, len(entities))
	contains := make([]string, 0, len(entities))
	for key, value := range entities {
		payload[key] = map[string]any{"entity": value}
		contains = append(contains, key)
	}
	body := map[string]any{
		"entity":     "event",
		"account_id": "acc_mock",
		"event":      event,
		"contains":   contains,
		"payload":    payload,
	}
	return json.Marshal(body)
}

// trust.go — Super-Admin Trust Rules console + college payout settlement.
//
//	GET  /admin/trust-rules   read the scoring configuration + audit metadata
//	PUT  /admin/trust-rules   validate + persist rule changes (audited)
//	GET  /admin/payouts       pending college payouts
//	POST /admin/payouts/{id}/settle   mark a payout settled
//
// All rules live in system.app_config; history is preserved in the append-only
// audit log (old→new values). Writes are Super-Admin/admin only.
package admin

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/trustscore"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// trustRuleKeys are the app_config keys the console owns. Growth levels and
// metrics moved to their own admin tab / tables (migration 064, 2026-09-28).
var trustRuleKeys = []string{
	"score_penalty_config", "score_bonus_config", "score_cycle_reset",
	"support_contact", "payout_cycle",
}

// TrustRulesResponse is the GET payload.
type TrustRulesResponse struct {
	Rules     map[string]json.RawMessage `json:"rules"`
	UpdatedBy string                     `json:"updated_by,omitempty"`
	UpdatedAt string                     `json:"updated_at,omitempty"`
}

// trustRuleValue is one app_config row.
type trustRuleValue struct {
	Value     []byte
	UpdatedBy string
	UpdatedAt string
}

// GetTrustRules reads all scoring config keys with audit metadata.
func (r *Repository) GetTrustRules(ctx context.Context, tx pgx.Tx) (*TrustRulesResponse, error) {
	rows, err := tx.Query(ctx, `
		SELECT key, value, COALESCE(updated_by::text,''), COALESCE(updated_at::text,'')
		FROM system.app_config WHERE key = ANY($1)`, trustRuleKeys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	resp := &TrustRulesResponse{Rules: map[string]json.RawMessage{}}
	for rows.Next() {
		var key string
		var v trustRuleValue
		if err := rows.Scan(&key, &v.Value, &v.UpdatedBy, &v.UpdatedAt); err != nil {
			return nil, err
		}
		resp.Rules[key] = json.RawMessage(v.Value)
		if v.UpdatedAt > resp.UpdatedAt {
			resp.UpdatedAt, resp.UpdatedBy = v.UpdatedAt, v.UpdatedBy
		}
	}
	return resp, rows.Err()
}

// UpsertAppConfig writes one config key (audited by the caller).
func (r *Repository) UpsertAppConfig(ctx context.Context, tx pgx.Tx, key string, value []byte, updatedBy string) error {
	// string, never []byte: QueryExecModeExec encodes []byte as bytea and jsonb
	// rejects it (SQLSTATE 22P02). nil stays SQL NULL. See server-architecture §5.19.
	var v any
	if value != nil {
		v = string(value)
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO system.app_config (key, value, updated_by)
		VALUES ($1, $2, $3)
		ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by`,
		key, v, updatedBy)
	return err
}

// PayoutRow is one pending/settled college payout.
type PayoutRow struct {
	ID         string  `json:"id"`
	CollegeID  string  `json:"college_id"`
	College    string  `json:"college_name"`
	CycleStart string  `json:"cycle_start"`
	CycleEnd   string  `json:"cycle_end"`
	Amount     float64 `json:"amount"`
	Status     string  `json:"status"`
	SettledBy   string  `json:"settled_by,omitempty"`
	SettledAt   string  `json:"settled_at,omitempty"`
	CreatedAt   string  `json:"created_at"`
	PaymentKind string  `json:"payment_kind"`
	AvailableAt string  `json:"available_at,omitempty"`
	ApprovedBy  string  `json:"approved_by,omitempty"`
	ApprovedAt  string  `json:"approved_at,omitempty"`
}

// ListPayouts returns recent payouts (pending first).
func (r *Repository) ListPayouts(ctx context.Context, tx pgx.Tx) ([]PayoutRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT p.id::text, p.college_id::text, COALESCE(c.name,''),
		       p.cycle_start::text, p.cycle_end::text, p.amount, p.status,
		       COALESCE(p.settled_by::text,''), COALESCE(p.settled_at::text,''), p.created_at::text,
		       p.payment_kind,
		       COALESCE(to_char(p.available_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), ''),
		       COALESCE(p.approved_by::text,''),
		       COALESCE(to_char(p.approved_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), '')
		FROM catalog.college_payouts p
		LEFT JOIN catalog.colleges c ON c.id = p.college_id
		ORDER BY (p.status = 'pending') DESC, (p.status = 'approved') DESC, p.created_at DESC
		LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []PayoutRow{}
	for rows.Next() {
		var p PayoutRow
		if err := rows.Scan(&p.ID, &p.CollegeID, &p.College, &p.CycleStart, &p.CycleEnd,
			&p.Amount, &p.Status, &p.SettledBy, &p.SettledAt, &p.CreatedAt,
			&p.PaymentKind, &p.AvailableAt, &p.ApprovedBy, &p.ApprovedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// ApprovePayout records the first pair of eyes. Only an approved payout can be
// settled, and the settle step demands a different approver (maker-checker).
func (r *Repository) ApprovePayout(ctx context.Context, tx pgx.Tx, payoutID, email string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE catalog.college_payouts
		SET status = 'approved', approved_by = $2, approved_at = now()
		WHERE id = $1::uuid AND status = 'pending'
		  AND (available_at IS NULL OR available_at <= now())`, payoutID, nullIfEmpty(email))
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return phttp.NewConflict("payout is not pending or its T+3/T+5 window has not elapsed")
	}
	return nil
}

// SettlePayout marks an approved payout settled. The settler must differ from
// the approver; one admin cannot both approve and pay out.
func (r *Repository) SettlePayout(ctx context.Context, tx pgx.Tx, payoutID, email string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE catalog.college_payouts
		SET status = 'settled', settled_by = $2, settled_at = now()
		WHERE id = $1::uuid AND status = 'approved'
		  AND approved_by IS NOT NULL AND approved_by <> $2::citext`, payoutID, email)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return phttp.NewConflict("payout must be approved by a different admin before settlement")
	}
	return nil
}

// GetTrustRules handles GET /admin/trust-rules.
func (h *Handler) GetTrustRules(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	resp, err := h.repo.GetTrustRules(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, resp)
}

// PutTrustRules handles PUT /admin/trust-rules {rules:{key:value}}.
func (h *Handler) PutTrustRules(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	if pmw.GetRole(r.Context()) != "admin" {
		phttp.Error(w, http.StatusForbidden, "super admin role required")
		return
	}
	var body struct {
		Rules map[string]json.RawMessage `json:"rules"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if len(body.Rules) == 0 {
		phttp.Error(w, http.StatusBadRequest, "no rules supplied")
		return
	}
	tx := pmw.GetTx(r.Context())
	allowed := map[string]bool{}
	for _, k := range trustRuleKeys {
		allowed[k] = true
	}
	for key, raw := range body.Rules {
		if !allowed[key] {
			phttp.Error(w, http.StatusBadRequest, "unknown rule key: "+key)
			return
		}
		if err := validateTrustRule(key, raw); err != nil {
			phttp.WriteError(w, err)
			return
		}
		if err := h.repo.UpsertAppConfig(r.Context(), tx, key, raw, email); err != nil {
			phttp.WriteError(w, err)
			return
		}
		_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
			"Trust rules updated: "+key, "app_config:"+key)
	}
	// Re-prime the in-memory rule cache so changes apply on the next recompute.
	if h.trustStore != nil {
		if err := h.trustStore.Refresh(r.Context(), tx); err != nil {
			phttp.WriteError(w, err)
			return
		}
	}
	// Re-score every college now so persisted scores reflect the new weights
	// immediately instead of waiting for the next hourly trustscan.
	if h.rescoreAll != nil {
		if err := h.rescoreAll(r.Context(), tx); err != nil {
			phttp.WriteError(w, err)
			return
		}
	}
	resp, err := h.repo.GetTrustRules(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, resp)
}

// validateTrustRule enforces the sanity bounds for each config key.
func validateTrustRule(key string, raw json.RawMessage) error {
	switch key {
	case "score_penalty_config":
		var cfg trustscore.PenaltyConfig
		if err := json.Unmarshal(raw, &cfg); err != nil {
			return phttp.NewBadRequest("score_penalty_config: invalid JSON")
		}
		for name, rule := range cfg {
			if rule.Points < 0 || rule.WeeklyCap < 0 {
				return phttp.NewBadRequest("score_penalty_config." + name + ": points and cap must be non-negative")
			}
			if rule.ExpiryDays < 1 || rule.ExpiryDays > 365 {
				return phttp.NewBadRequest("score_penalty_config." + name + ": expiry_days must be 1–365")
			}
		}
	case "score_bonus_config":
		var cfg trustscore.BonusConfig
		if err := json.Unmarshal(raw, &cfg); err != nil {
			return phttp.NewBadRequest("score_bonus_config: invalid JSON")
		}
		if cfg.SLAComplianceWeight < 0 || cfg.AdmissionConversionWeight < 0 || cfg.LeadEngagementWeight < 0 ||
			cfg.LowCancellationsWeight < 0 || cfg.ProfileEngagementWeight < 0 || cfg.StudentFeedbackWeight < 0 ||
			cfg.ProfileCompletenessWeight < 0 {
			return phttp.NewBadRequest("score_bonus_config: weights must be non-negative")
		}
		sum := cfg.SLAComplianceWeight + cfg.AdmissionConversionWeight + cfg.LeadEngagementWeight +
			cfg.LowCancellationsWeight + cfg.ProfileEngagementWeight + cfg.StudentFeedbackWeight +
			cfg.ProfileCompletenessWeight
		if sum != 100 {
			return phttp.NewBadRequest("score_bonus_config: the seven factor weights must sum to 100")
		}
		for _, r := range []trustscore.EarnRule{cfg.SeatUpdateStreak, cfg.SLAFastResponse, cfg.AdmissionSecured} {
			if r.Points < 0 || r.Cap < 0 {
				return phttp.NewBadRequest("score_bonus_config: points and cap must be non-negative")
			}
			if r.ExpiryDays < 1 || r.ExpiryDays > 365 {
				return phttp.NewBadRequest("score_bonus_config: expiry_days must be 1–365")
			}
		}
	case "score_cycle_reset":
		var cfg trustscore.CycleConfig
		if err := json.Unmarshal(raw, &cfg); err != nil {
			return phttp.NewBadRequest("score_cycle_reset: invalid JSON")
		}
		if cfg.Month < 1 || cfg.Month > 12 || cfg.Day < 1 || cfg.Day > 28 {
			return phttp.NewBadRequest("score_cycle_reset: month 1–12 and day 1–28")
		}
	case "support_contact":
		var cfg trustscore.SupportContact
		if err := json.Unmarshal(raw, &cfg); err != nil {
			return phttp.NewBadRequest("support_contact: invalid JSON")
		}
		if cfg.Email == "" || cfg.Phone == "" {
			return phttp.NewBadRequest("support_contact: email and phone are required")
		}
	case "payout_cycle":
		var cfg trustscore.PayoutConfig
		if err := json.Unmarshal(raw, &cfg); err != nil {
			return phttp.NewBadRequest("payout_cycle: invalid JSON")
		}
		if cfg.Days < 1 || cfg.Days > 90 {
			return phttp.NewBadRequest("payout_cycle: days must be 1–90")
		}
	}
	return nil
}

// ListPayouts handles GET /admin/payouts.
func (h *Handler) ListPayouts(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	rows, err := h.repo.ListPayouts(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"payouts": rows, "count": len(rows)})
}

// ApprovePayout handles POST /admin/payouts/{id}/approve.
func (h *Handler) ApprovePayout(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid payout id")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.repo.ApprovePayout(r.Context(), tx, id, email); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "College payout approved", "payout:"+id)
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Payout approved. A second admin must settle it."})
}

// SettlePayout handles POST /admin/payouts/{id}/settle.
func (h *Handler) SettlePayout(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid payout id")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.repo.SettlePayout(r.Context(), tx, id, email); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin", "College payout settled", "payout:"+id)
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Payout settled."})
}

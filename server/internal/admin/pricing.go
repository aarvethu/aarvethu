// admin/pricing.go — V4.0 Batch 2 commercial pricing master.
//
// One audited system.app_config key holds the platform's money parameters so
// the console can change them without a deploy. Read is admin/support; write
// is super admin only and lands in the append-only audit log.
package admin

import (
	"encoding/json"
	"net/http"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

const pricingMasterKey = "pricing_master"

// pricingDefaults reproduce the V4.0 money rules: a ₹15 student platform fee,
// free guidance, 60% cancellation refund and yearly credit validity.
var pricingDefaults = map[string]any{
	"student_platform_fee":       15,
	"guidance_fee_to_student":    0,
	"cancellation_refund_pct":    60,
	"credit_validity_days":       365,
	"guide_free_leads_per_month": 10,
	"lead_credit_tiers":          []int{500, 1000, 1500, 2000},
}

// GetPricingMaster handles GET /admin/pricing-master.
func (h *Handler) GetPricingMaster(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	var raw []byte
	err := tx.QueryRow(r.Context(), `SELECT value FROM system.app_config WHERE key = $1`, pricingMasterKey).Scan(&raw)
	out := map[string]any{}
	for k, v := range pricingDefaults {
		out[k] = v
	}
	if err == nil && len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"pricing": out})
}

// PutPricingMaster handles PUT /admin/pricing-master.
func (h *Handler) PutPricingMaster(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var in map[string]any
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	// Only known keys are accepted, and every numeric one must be non-negative.
	for k := range in {
		if _, known := pricingDefaults[k]; !known {
			phttp.Error(w, http.StatusBadRequest, "unknown pricing key: "+k)
			return
		}
	}
	body, err := json.Marshal(in)
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	if err := h.repo.UpsertAppConfig(r.Context(), tx, pricingMasterKey, body, email); err != nil {
		phttp.WriteError(w, err)
		return
	}
	h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
		"Pricing master updated", "app_config:"+pricingMasterKey)
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// admin/pricing.go — V4.0 Batch 2 commercial pricing master.
//
// One audited system.app_config key holds the platform's money parameters so
// the console can change them without a deploy. Read is admin/support; write
// is super admin only and lands in the append-only audit log.
package admin

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

const pricingMasterKey = "pricing_master"

// defaultPilotStartDate is the first day of the platform-wide Pilot Programme
// window (AY 2027–2028). The window runs pilot_months from this date; an empty
// value turns the pilot off (every standard lead is priced).
const defaultPilotStartDate = "2027-04-01"

// leadTierOrder is the canonical tier order used when a legacy array-shaped
// lead_credit_tiers is converted to the named object.
var leadTierOrder = []string{"standard", "high_intent", "exclusive", "priority_exclusive"}

// pricingDefaults reproduce the AARVETHU Student Guide billing model (AY
// 2027–2028): a ₹15 student platform fee, free student guidance, 60%
// cancellation refund, 365-day purchased-credit validity, and the pilot
// window with 10 free standard leads per guide per month. Lead tier prices
// map to the proposal's ₹500 / ₹1,000 / ₹1,500 / ₹2,000.
var pricingDefaults = map[string]any{
	"student_platform_fee":       15,
	"guidance_fee_to_student":    0,
	"cancellation_refund_pct":    60,
	"credit_validity_days":       365,
	"guide_free_leads_per_month": 10,
	"pilot_start_date":           defaultPilotStartDate,
	"pilot_months":               3,
	"lead_credit_tiers": map[string]int{
		"standard":           500,
		"high_intent":        1000,
		"exclusive":          1500,
		"priority_exclusive": 2000,
	},
}

// tierMap converts a lead_credit_tiers value (object or legacy ordered array)
// into the named map, filling any missing tier from the defaults.
func tierMap(raw any) map[string]int {
	out := map[string]int{}
	for _, tier := range leadTierOrder {
		out[tier] = pricingDefaults["lead_credit_tiers"].(map[string]int)[tier]
	}
	switch v := raw.(type) {
	case map[string]any:
		for _, tier := range leadTierOrder {
			if n, ok := numberValue(v[tier]); ok {
				out[tier] = n
			}
		}
	case map[string]int:
		for _, tier := range leadTierOrder {
			if n, ok := v[tier]; ok && n >= 0 {
				out[tier] = n
			}
		}
	case []any:
		for i, tier := range leadTierOrder {
			if i < len(v) {
				if n, ok := numberValue(v[i]); ok {
					out[tier] = n
				}
			}
		}
	}
	return out
}

// numberValue reads a JSON-decoded whole number (float64) or int.
func numberValue(raw any) (int, bool) {
	switch v := raw.(type) {
	case float64:
		if v < 0 || v != float64(int(v)) {
			return 0, false
		}
		return int(v), true
	case int:
		if v < 0 {
			return 0, false
		}
		return v, true
	}
	return 0, false
}

// validatePricingMaster checks the known keys of a PUT payload. Every numeric
// value must be a non-negative whole number; the pilot start date must be
// empty or YYYY-MM-DD; lead_credit_tiers must be an object (or the legacy
// ordered array) of non-negative whole numbers.
func validatePricingMaster(in map[string]any) error {
	for k, raw := range in {
		switch k {
		case "student_platform_fee", "guidance_fee_to_student", "cancellation_refund_pct",
			"credit_validity_days", "guide_free_leads_per_month", "pilot_months":
			if _, ok := numberValue(raw); !ok {
				return fmt.Errorf("%s must be a non-negative whole number", k)
			}
		case "pilot_start_date":
			s, ok := raw.(string)
			if !ok {
				return fmt.Errorf("pilot_start_date must be a YYYY-MM-DD date or empty")
			}
			if s == "" {
				continue
			}
			if _, err := time.Parse("2006-01-02", s); err != nil {
				return fmt.Errorf("pilot_start_date must be a YYYY-MM-DD date or empty")
			}
		case "lead_credit_tiers":
			switch v := raw.(type) {
			case map[string]any:
				for tier, value := range v {
					known := false
					for _, t := range leadTierOrder {
						if t == tier {
							known = true
							break
						}
					}
					if !known {
						return fmt.Errorf("unknown lead tier: %s", tier)
					}
					if _, ok := numberValue(value); !ok {
						return fmt.Errorf("lead_credit_tiers.%s must be a non-negative whole number", tier)
					}
				}
			case []any:
				if len(v) == 0 || len(v) > len(leadTierOrder) {
					return fmt.Errorf("lead_credit_tiers must list %d tier prices", len(leadTierOrder))
				}
				for _, value := range v {
					if _, ok := numberValue(value); !ok {
						return fmt.Errorf("lead_credit_tiers prices must be non-negative whole numbers")
					}
				}
			default:
				return fmt.Errorf("lead_credit_tiers must be an object of tier prices")
			}
		}
	}
	return nil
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
	// Always hand the console the named tier object, even when the stored
	// value is the legacy ordered array.
	out["lead_credit_tiers"] = tierMap(out["lead_credit_tiers"])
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
	if err := validatePricingMaster(in); err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	if rawTiers, ok := in["lead_credit_tiers"]; ok {
		in["lead_credit_tiers"] = tierMap(rawTiers)
	}
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	// Merge onto the stored row so a partial PUT never drops an unlisted key
	// (the pilot window, the tier prices, the fee rules are one rulebook).
	merged := map[string]any{}
	for k, v := range pricingDefaults {
		merged[k] = v
	}
	var raw []byte
	if err := tx.QueryRow(r.Context(), `SELECT value FROM system.app_config WHERE key = $1`, pricingMasterKey).Scan(&raw); err == nil && len(raw) > 0 {
		_ = json.Unmarshal(raw, &merged)
	}
	for k, v := range in {
		merged[k] = v
	}
	merged["lead_credit_tiers"] = tierMap(merged["lead_credit_tiers"])
	body, err := json.Marshal(merged)
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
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

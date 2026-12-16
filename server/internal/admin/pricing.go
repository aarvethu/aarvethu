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

// adPlacementOrder is the canonical AY 2027–28 advertisement product order
// (College Partner Commercial Model §4).
var adPlacementOrder = []string{
	"sponsored_search", "course_promotion", "regional_promotion",
	"homepage_featured", "premium_homepage_banner",
}

// settlementFeeOrder is the canonical settlement window order (§5): an
// application fee settles in 5 days, an admission fee reserves 3 days.
var settlementFeeOrder = []string{"application", "admission"}

// pricingDefaults reproduce the AARVETHU College Partner Commercial Model (AY
// 2027–2028, deduction model): the student pays the college's listed fee
// only, AARVETHU deducts ₹250 from a paid application fee and ₹750 from a
// paid admission fee, the minimum credit purchase / recharge is ₹2,000, a
// valid click costs its placement's price card (₹25–₹100), an application
// fee settles in 5 days and an admission fee reserves for 3 days. The guide
// rules (365-day credit validity, 60% refund, pilot window, ₹500 / ₹1,000 /
// ₹1,500 / ₹2,000 lead tiers) are unchanged from 115.
//
// student_platform_fee is retired: the old flat ₹15 student surcharge has no
// place in the deduction model ("Additional Student Charges – NIL"), so it
// stays in the row at 0 and no payment path reads it.
var pricingDefaults = map[string]any{
	"student_platform_fee":        0,
	"guidance_fee_to_student":     0,
	"cancellation_refund_pct":     60,
	"credit_validity_days":        365,
	"min_credit_purchase":         2000,
	"application_service_charge":  250,
	"confirmed_admission_charge":  750,
	"guide_free_leads_per_month":  10,
	"pilot_start_date":            defaultPilotStartDate,
	"pilot_months":                3,
	"settlement_days": map[string]int{
		"application": 5,
		"admission":   3,
	},
	"ad_click_prices": map[string]int{
		"sponsored_search":        25,
		"course_promotion":        40,
		"regional_promotion":      50,
		"homepage_featured":       75,
		"premium_homepage_banner": 100,
	},
	"lead_credit_tiers": map[string]int{
		"standard":           500,
		"high_intent":        1000,
		"exclusive":          1500,
		"priority_exclusive": 2000,
	},
}

// namedIntMap converts a stored named map (or a legacy ordered array, for the
// lead tiers) into the canonical named map, filling any missing key from the
// defaults.
func namedIntMap(raw any, order []string, fallback map[string]int) map[string]int {
	out := map[string]int{}
	for _, key := range order {
		out[key] = fallback[key]
	}
	switch v := raw.(type) {
	case map[string]any:
		for _, key := range order {
			if n, ok := numberValue(v[key]); ok {
				out[key] = n
			}
		}
	case map[string]int:
		for _, key := range order {
			if n, ok := v[key]; ok && n >= 0 {
				out[key] = n
			}
		}
	case []any:
		for i, key := range order {
			if i < len(v) {
				if n, ok := numberValue(v[i]); ok {
					out[key] = n
				}
			}
		}
	}
	return out
}

// tierMap converts a lead_credit_tiers value (object or legacy ordered array)
// into the named map, filling any missing tier from the defaults.
func tierMap(raw any) map[string]int {
	return namedIntMap(raw, leadTierOrder, pricingDefaults["lead_credit_tiers"].(map[string]int))
}

// adClickPrices normalizes the 2027–28 per-click price card.
func adClickPrices(raw any) map[string]int {
	return namedIntMap(raw, adPlacementOrder, pricingDefaults["ad_click_prices"].(map[string]int))
}

// settlementDays normalizes the settlement window map.
func settlementDays(raw any) map[string]int {
	return namedIntMap(raw, settlementFeeOrder, pricingDefaults["settlement_days"].(map[string]int))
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

// validateNamedMap checks a named money map: every key must be in the known
// order and every value a non-negative whole number.
func validateNamedMap(field string, raw any, order []string) error {
	m, ok := raw.(map[string]any)
	if !ok {
		return fmt.Errorf("%s must be an object of prices", field)
	}
	for key, value := range m {
		known := false
		for _, k := range order {
			if k == key {
				known = true
				break
			}
		}
		if !known {
			return fmt.Errorf("unknown %s key: %s", field, key)
		}
		if _, ok := numberValue(value); !ok {
			return fmt.Errorf("%s.%s must be a non-negative whole number", field, key)
		}
	}
	return nil
}

// validatePricingMaster checks the known keys of a PUT payload. Every numeric
// value must be a non-negative whole number; the pilot start date must be
// empty or YYYY-MM-DD; lead_credit_tiers must be an object (or the legacy
// ordered array) of non-negative whole numbers; ad_click_prices and
// settlement_days must be objects keyed by their known placements / windows.
func validatePricingMaster(in map[string]any) error {
	for k, raw := range in {
		switch k {
		case "student_platform_fee", "guidance_fee_to_student", "cancellation_refund_pct",
			"credit_validity_days", "guide_free_leads_per_month", "pilot_months",
			"min_credit_purchase", "application_service_charge", "confirmed_admission_charge":
			if _, ok := numberValue(raw); !ok {
				return fmt.Errorf("%s must be a non-negative whole number", k)
			}
		case "ad_click_prices":
			if err := validateNamedMap("ad_click_prices", raw, adPlacementOrder); err != nil {
				return err
			}
		case "settlement_days":
			if err := validateNamedMap("settlement_days", raw, settlementFeeOrder); err != nil {
				return err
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
	// Always hand the console the named maps, even when a stored value is a
	// legacy ordered array.
	out["lead_credit_tiers"] = tierMap(out["lead_credit_tiers"])
	out["ad_click_prices"] = adClickPrices(out["ad_click_prices"])
	out["settlement_days"] = settlementDays(out["settlement_days"])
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
	if rawPrices, ok := in["ad_click_prices"]; ok {
		in["ad_click_prices"] = adClickPrices(rawPrices)
	}
	if rawDays, ok := in["settlement_days"]; ok {
		in["settlement_days"] = settlementDays(rawDays)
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
	merged["ad_click_prices"] = adClickPrices(merged["ad_click_prices"])
	merged["settlement_days"] = settlementDays(merged["settlement_days"])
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

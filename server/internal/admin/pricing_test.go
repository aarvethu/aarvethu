package admin

import "testing"

// TestTierMapObjectAndLegacyArray pins the pricing_master lead_credit_tiers
// shape: the named object wins and a legacy ordered array converts in the
// canonical tier order.
func TestTierMapObjectAndLegacyArray(t *testing.T) {
	obj := tierMap(map[string]any{"standard": float64(600), "high_intent": float64(1100)})
	want := map[string]int{"standard": 600, "high_intent": 1100, "exclusive": 1500, "priority_exclusive": 2000}
	for tier, price := range want {
		if obj[tier] != price {
			t.Errorf("object tierMap[%s] = %d, want %d", tier, obj[tier], price)
		}
	}

	arr := tierMap([]any{float64(501), float64(1001), float64(1501), float64(2001)})
	for tier, price := range map[string]int{"standard": 501, "high_intent": 1001, "exclusive": 1501, "priority_exclusive": 2001} {
		if arr[tier] != price {
			t.Errorf("array tierMap[%s] = %d, want %d", tier, arr[tier], price)
		}
	}
}

// TestValidatePricingMaster pins the PUT validation: non-negative whole
// numbers, an empty or YYYY-MM-DD pilot start date, and tier prices keyed by
// known tier names.
func TestValidatePricingMaster(t *testing.T) {
	ok := map[string]any{
		"guide_free_leads_per_month": float64(10),
		"pilot_months":               float64(3),
		"pilot_start_date":           "2027-04-01",
		"lead_credit_tiers": map[string]any{
			"standard": float64(500), "high_intent": float64(1000),
			"exclusive": float64(1500), "priority_exclusive": float64(2000),
		},
	}
	if err := validatePricingMaster(ok); err != nil {
		t.Fatalf("expected valid pricing master, got %v", err)
	}
	if err := validatePricingMaster(map[string]any{"pilot_start_date": ""}); err != nil {
		t.Fatalf("empty pilot_start_date must disable the pilot, got %v", err)
	}

	bad := []map[string]any{
		{"pilot_months": float64(-1)},
		{"credit_validity_days": 1.5},
		{"pilot_start_date": "01-04-2027"},
		{"lead_credit_tiers": map[string]any{"standard": float64(-500)}},
		{"lead_credit_tiers": map[string]any{"bogus": float64(500)}},
		{"lead_credit_tiers": "not-a-map"},
	}
	for i, in := range bad {
		if err := validatePricingMaster(in); err == nil {
			t.Errorf("bad case %d was accepted", i)
		}
	}
}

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
		{"min_credit_purchase": float64(-1)},
		{"application_service_charge": float64(-250)},
		{"confirmed_admission_charge": "750"},
		{"ad_click_prices": map[string]any{"sidebar": float64(25)}},
		{"ad_click_prices": map[string]any{"sponsored_search": float64(-25)}},
		{"ad_click_prices": "not-a-map"},
		{"settlement_days": map[string]any{"refund": float64(5)}},
		{"settlement_days": map[string]any{"application": "five"}},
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

// TestDeductionModelMaps pins the AY 2027–28 money maps: the five ad
// placements and both settlement windows normalize to their named objects
// with the policy defaults, so a stored partial map can never show a zero
// price or a zero-day lock.
func TestDeductionModelMaps(t *testing.T) {
	if pricingDefaults["student_platform_fee"] != 0 {
		t.Errorf("student_platform_fee must be retired at 0, got %v", pricingDefaults["student_platform_fee"])
	}
	if pricingDefaults["min_credit_purchase"] != 2000 ||
		pricingDefaults["application_service_charge"] != 250 ||
		pricingDefaults["confirmed_admission_charge"] != 750 {
		t.Errorf("deduction-model defaults drifted: %v", pricingDefaults)
	}

	prices := adClickPrices(map[string]any{"sponsored_search": float64(30)})
	want := map[string]int{
		"sponsored_search": 30, "course_promotion": 40, "regional_promotion": 50,
		"homepage_featured": 75, "premium_homepage_banner": 100,
	}
	for placement, price := range want {
		if prices[placement] != price {
			t.Errorf("adClickPrices[%s] = %d, want %d", placement, prices[placement], price)
		}
	}

	days := settlementDays(map[string]any{"admission": float64(2)})
	if days["application"] != 5 || days["admission"] != 2 {
		t.Errorf("settlementDays = %v, want application 5 / admission 2", days)
	}

	ok := map[string]any{
		"ad_click_prices": map[string]any{
			"sponsored_search": float64(25), "course_promotion": float64(40),
			"regional_promotion": float64(50), "homepage_featured": float64(75),
			"premium_homepage_banner": float64(100),
		},
		"settlement_days": map[string]any{"application": float64(5), "admission": float64(3)},
	}
	if err := validatePricingMaster(ok); err != nil {
		t.Fatalf("valid money maps rejected: %v", err)
	}
}

package admin

import (
	"strings"
	"testing"
)

// TestNormalizeContractRequest pins the Founding 100 contract validation: the
// money fields are non-negative, the price card is keyed by the five 2027–28
// ad products, the settlement map by the two fee windows, an empty
// effective_from defaults to today so a contract saved today is active today,
// and effective_to may never precede effective_from.
func TestNormalizeContractRequest(t *testing.T) {
	today := "2027-04-01"
	valid := ContractTermsRequest{
		ContractRef:              " FOUNDING-100 ",
		ApplicationServiceCharge: intPtr(150),
		ConfirmedAdmissionCharge: intPtr(500),
		MinCreditPurchase:        intPtr(1000),
		AdClickPrices:            map[string]int{"sponsored_search": 15},
		SettlementDays:           map[string]int{"application": 3, "admission": 2},
		EffectiveFrom:            "",
		Note:                     "  founding partner terms  ",
	}

	got, problem := NormalizeContractRequest(valid, today)
	if problem != "" {
		t.Fatalf("valid contract rejected: %s", problem)
	}
	if got.ContractRef != "FOUNDING-100" || got.EffectiveFrom != today ||
		got.Note != "founding partner terms" {
		t.Fatalf("contract was not normalized: %+v", got)
	}
	if got.ApplicationServiceCharge == nil || *got.ApplicationServiceCharge != 150 {
		t.Fatalf("application charge lost: %+v", got.ApplicationServiceCharge)
	}

	empty, problem := NormalizeContractRequest(ContractTermsRequest{}, today)
	if problem != "" {
		t.Fatalf("empty contract must be valid (platform prices apply): %s", problem)
	}
	if empty.ContractRef != defaultContractRef || empty.EffectiveFrom != today {
		t.Fatalf("empty contract defaults wrong: %+v", empty)
	}
	if empty.ApplicationServiceCharge != nil {
		t.Fatalf("absent charge must stay absent (platform price applies)")
	}

	cases := []struct {
		name   string
		mutate func(*ContractTermsRequest)
		want   string
	}{
		{"short ref", func(c *ContractTermsRequest) { c.ContractRef = "A" }, "reference"},
		{"long ref", func(c *ContractTermsRequest) { c.ContractRef = strings.Repeat("a", 61) }, "reference"},
		{"negative application charge", func(c *ContractTermsRequest) {
			c.ApplicationServiceCharge = intPtr(-1)
		}, "application service charge"},
		{"negative admission charge", func(c *ContractTermsRequest) {
			c.ConfirmedAdmissionCharge = intPtr(-1)
		}, "confirmed admission charge"},
		{"negative minimum purchase", func(c *ContractTermsRequest) {
			c.MinCreditPurchase = intPtr(-1)
		}, "minimum credit purchase"},
		{"unknown placement", func(c *ContractTermsRequest) {
			c.AdClickPrices = map[string]int{"sidebar": 25}
		}, "placement"},
		{"negative click price", func(c *ContractTermsRequest) {
			c.AdClickPrices = map[string]int{"sponsored_search": -25}
		}, "click prices"},
		{"unknown settlement window", func(c *ContractTermsRequest) {
			c.SettlementDays = map[string]int{"refund": 5}
		}, "settlement window"},
		{"negative settlement days", func(c *ContractTermsRequest) {
			c.SettlementDays = map[string]int{"application": -5}
		}, "settlement days"},
		{"bad from", func(c *ContractTermsRequest) { c.EffectiveFrom = "01-04-2027" }, "effective from"},
		{"bad to", func(c *ContractTermsRequest) { c.EffectiveTo = "not-a-date" }, "effective to"},
		{"to before from", func(c *ContractTermsRequest) {
			c.EffectiveFrom = "2027-04-02"
			c.EffectiveTo = "2027-04-01"
		}, "on or after"},
		{"long note", func(c *ContractTermsRequest) { c.Note = strings.Repeat("n", 501) }, "note"},
	}
	for _, tc := range cases {
		in := valid
		tc.mutate(&in)
		_, problem := NormalizeContractRequest(in, today)
		if problem == "" {
			t.Errorf("%s: expected rejection", tc.name)
			continue
		}
		if !strings.Contains(strings.ToLower(problem), tc.want) {
			t.Errorf("%s: problem %q does not mention %q", tc.name, problem, tc.want)
		}
	}
}

func intPtr(v int) *int { return &v }

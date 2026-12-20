package simulation

import (
	"testing"

	"github.com/aarvethu/server/internal/domain/sponsor"
)

// TestPolicyNumbers pins the published AY 2027–28 policy the whole simulation
// is written against: ₹250 application service charge, ₹750 confirmed
// admission charge, ₹2,000 minimum credit purchase, the five click prices and
// the 5-day application / 3-day admission settlement lock.
func TestPolicyNumbers(t *testing.T) {
	terms := DefaultTerms()
	if terms.ApplicationServiceCharge != 250 || terms.ConfirmedAdmissionCharge != 750 {
		t.Fatalf("service charges = %d/%d, want 250/750",
			terms.ApplicationServiceCharge, terms.ConfirmedAdmissionCharge)
	}
	if terms.MinCreditPurchase != 2000 {
		t.Fatalf("minimum credit purchase = %d, want 2000", terms.MinCreditPurchase)
	}
	if terms.SettlementDaysFor("application_fee") != 5 || terms.SettlementDaysFor("admission_fee") != 3 {
		t.Fatalf("settlement days = %d/%d, want 5/3",
			terms.SettlementDaysFor("application_fee"), terms.SettlementDaysFor("admission_fee"))
	}
	wantPrices := map[string]int{
		"sponsored_search": 25, "course_promotion": 40, "regional_promotion": 50,
		"homepage_featured": 75, "premium_homepage_banner": 100,
	}
	for _, placement := range sponsor.Placements {
		price, ok := terms.AdClickPrices[placement]
		if !ok {
			t.Errorf("placement %q has no click price", placement)
			continue
		}
		if price != wantPrices[placement] {
			t.Errorf("click price[%s] = %d, want %d", placement, price, wantPrices[placement])
		}
	}
}

// TestFeeDeductionSweep simulates paying every fee from ₹0 to ₹10,000 for
// both fee types: the student pays the college's listed fee only (no student
// surcharge), AARVETHU's charge is deducted from it, the charge is capped at
// the fee, and the two shares always add up to what was paid.
func TestFeeDeductionSweep(t *testing.T) {
	terms := DefaultTerms()
	for _, kind := range []string{"application", "admission"} {
		charge := terms.Charge(kind)
		for fee := 0; fee <= 10000; fee++ {
			split := terms.PayFee(kind, fee)
			if split.StudentPays != fee {
				t.Fatalf("%s fee %d: student pays %d, want the listed fee", kind, fee, split.StudentPays)
			}
			wantCharge := charge
			if wantCharge > fee {
				wantCharge = fee
			}
			if split.PlatformCharge != wantCharge {
				t.Fatalf("%s fee %d: charge %d, want %d", kind, fee, split.PlatformCharge, wantCharge)
			}
			if split.PlatformCharge+split.CollegeSettlement != split.StudentPays {
				t.Fatalf("%s fee %d: %d + %d != %d", kind, fee,
					split.PlatformCharge, split.CollegeSettlement, split.StudentPays)
			}
			if split.CollegeSettlement < 0 || split.PlatformCharge < 0 {
				t.Fatalf("%s fee %d: negative share %+v", kind, fee, split)
			}
		}
	}

	// The policy's worked example: a ₹10,000 admission fee settles ₹9,250 to
	// the college with ₹750 retained.
	split := terms.PayFee("admission", 10000)
	if split.StudentPays != 10000 || split.PlatformCharge != 750 || split.CollegeSettlement != 9250 {
		t.Fatalf("worked example = %+v, want 10000 / 750 / 9250", split)
	}
}

// TestFounding100ContractOverrides simulates a Founding 100 partner keeping
// agreed terms: the pinned fields win, every field left nil keeps the
// platform price, and a contract cannot invent a placement.
func TestFounding100ContractOverrides(t *testing.T) {
	terms := DefaultTerms()
	appCharge, minPurchase := 150, 1000
	contract := &Contract{
		ContractRef:              "FOUNDING-100",
		ApplicationServiceCharge: &appCharge,
		MinCreditPurchase:        &minPurchase,
		AdClickPrices:            map[string]int{"sponsored_search": 15},
		SettlementDays:           map[string]int{"application": 3},
	}
	resolved := terms.Resolve(contract)

	if resolved.ApplicationServiceCharge != 150 {
		t.Errorf("application charge = %d, want the agreed 150", resolved.ApplicationServiceCharge)
	}
	if resolved.ConfirmedAdmissionCharge != 750 {
		t.Errorf("admission charge = %d, want the platform 750 (not agreed)", resolved.ConfirmedAdmissionCharge)
	}
	if resolved.MinCreditPurchase != 1000 {
		t.Errorf("minimum purchase = %d, want the agreed 1000", resolved.MinCreditPurchase)
	}
	if resolved.AdClickPrices["sponsored_search"] != 15 {
		t.Errorf("sponsored search = %d, want the agreed 15", resolved.AdClickPrices["sponsored_search"])
	}
	if resolved.AdClickPrices["premium_homepage_banner"] != 100 {
		t.Errorf("premium banner = %d, want the platform 100", resolved.AdClickPrices["premium_homepage_banner"])
	}
	if resolved.SettlementDaysFor("application_fee") != 3 || resolved.SettlementDaysFor("admission_fee") != 3 {
		t.Errorf("settlement days = %d/%d, want 3/3",
			resolved.SettlementDaysFor("application_fee"), resolved.SettlementDaysFor("admission_fee"))
	}

	// A ₹500 application fee on the contract: ₹150 to AARVETHU, ₹350 settled.
	split := resolved.PayFee("application", 500)
	if split.PlatformCharge != 150 || split.CollegeSettlement != 350 {
		t.Errorf("contract split = %+v, want 150 / 350", split)
	}
	// The platform terms are never mutated by Resolve.
	if terms.ApplicationServiceCharge != 250 || terms.AdClickPrices["sponsored_search"] != 25 {
		t.Errorf("Resolve mutated the platform terms: %+v", terms)
	}
}

// TestCampaignNeverOverspends simulates a campaign spending its reserved
// budget click by click: impressions are free, every valid click bills the
// placement price, the campaign pauses at zero, no click is billed once it is
// paused, and cancelling releases exactly what is left.
func TestCampaignNeverOverspends(t *testing.T) {
	terms := DefaultTerms()

	// ₹2,000 at the ₹25 sponsored-search price: exactly 80 clicks, then paused.
	c := terms.NewCampaign("sponsored_search", 2000)
	for i := 0; i < 80; i++ {
		charged, status := c.Click()
		// The 80th click spends the last ₹25, which pauses the campaign itself.
		wantStatus := "active"
		if i == 79 {
			wantStatus = "paused"
		}
		if charged != 25 || status != wantStatus {
			t.Fatalf("click %d: charged %d status %q, want 25 / %s", i+1, charged, status, wantStatus)
		}
	}
	if charged, status := c.Click(); charged != 0 || status != "paused" {
		t.Fatalf("click 81: charged %d status %q, want 0 / paused", charged, status)
	}
	if c.Spent != 2000 || c.Clicks != 80 || c.Status != "paused" {
		t.Fatalf("campaign ended %+v, want 80 clicks / ₹2,000 spent / paused", c)
	}
	if released := c.Cancel(); released != 0 {
		t.Fatalf("exhausted campaign released %d, want 0", released)
	}

	// ₹2,050 at the ₹40 course-promotion price: 51 clicks (₹2,040), the 52nd
	// would overrun the budget so it pauses with ₹10 left, which cancel
	// releases back to the wallet.
	c2 := terms.NewCampaign("course_promotion", 2050)
	for i := 0; i < 51; i++ {
		if charged, _ := c2.Click(); charged != 40 {
			t.Fatalf("click %d charged %d, want 40", i+1, charged)
		}
	}
	if charged, status := c2.Click(); charged != 0 || status != "paused" {
		t.Fatalf("overrun click: charged %d status %q, want 0 / paused", charged, status)
	}
	if c2.Spent != 2040 {
		t.Fatalf("spent %d, want 2040 (never above the 2050 budget)", c2.Spent)
	}
	if released := c2.Cancel(); released != 10 {
		t.Fatalf("released %d, want the 10 unspent credits", released)
	}
	if released := c2.Cancel(); released != 0 {
		t.Fatalf("second cancel released %d, want 0 (idempotent)", released)
	}

	// An unknown placement is refused and bills nothing.
	bad := terms.NewCampaign("sidebar", 2000)
	if bad.Status != "invalid_placement" {
		t.Fatalf("unknown placement status = %q, want invalid_placement", bad.Status)
	}
	if charged, _ := bad.Click(); charged != 0 {
		t.Fatalf("unknown placement billed %d, want 0", charged)
	}
	if settled := terms.NewCampaign("sponsored_search", sponsor.MinCampaignBudget-1); settled.Status != "invalid_budget" {
		t.Fatalf("below-floor budget status = %q, want invalid_budget", settled.Status)
	}
}

// TestMonthBalances simulates one month of a college partner: buying credits
// (a below-minimum purchase is refused), reserving a campaign budget,
// cancelling it and getting the unspent part back, two paid fees and the
// payout cycles. The month must conserve money on both ledgers.
func TestMonthBalances(t *testing.T) {
	terms := DefaultTerms()
	m := NewMonth()

	if got := m.BuyCredits(terms, 1999); got != 0 {
		t.Fatalf("a ₹1,999 purchase was accepted (%d credits)", got)
	}
	if m.CreditsPurchased != 0 {
		t.Fatalf("refused purchase still moved the ledger: %d", m.CreditsPurchased)
	}
	if got := m.BuyCredits(terms, 4000); got != 4000 {
		t.Fatalf("a ₹4,000 purchase bought %d credits, want 4000", got)
	}
	if got := m.BuyCredits(terms, 1999); got != 0 {
		t.Fatalf("a second ₹1,999 purchase was accepted (%d credits)", got)
	}

	// A ₹2,050 course-promotion campaign: 51 clicks bill ₹2,040, the campaign
	// pauses with ₹10 unspent, and cancelling returns them.
	c := terms.NewCampaign("course_promotion", 2050)
	m.Spend("sponsor_reserve", c.Budget)
	for i := 0; i < 51; i++ {
		if charged, _ := c.Click(); charged > 0 {
			m.Spend("sponsor_click", charged)
		}
	}
	if released := c.Cancel(); released > 0 {
		m.Refund("sponsor_reserve", released)
	}

	// Fees: a ₹750 application fee and a ₹10,000 admission fee.
	m.Settle(terms.PayFee("application", 750))
	m.Settle(terms.PayFee("admission", 10000))

	// The settlement ledger pays out the application share, the admission
	// share stays in the reserve.
	m.Payout(500, true)
	m.Payout(9250, false)

	if err := m.Check(); err != nil {
		t.Fatalf("month does not balance: %v", err)
	}
	if m.CreditsPurchased != 4000 {
		t.Errorf("credits purchased = %d, want 4000", m.CreditsPurchased)
	}
	// ₹2,050 reserved minus the ₹10 released, plus ₹2,040 of clicks.
	if m.CreditsSpent != 4080 {
		t.Errorf("credits spent = %d, want 4080", m.CreditsSpent)
	}
	if m.CollegeEarned != 500+9250 {
		t.Errorf("college earned = %d, want 9750", m.CollegeEarned)
	}
	if m.PlatformCharges != 250+750 {
		t.Errorf("AARVETHU charges = %d, want 1000", m.PlatformCharges)
	}
	if m.ApplicationCharge != 250 || m.AdmissionCharge != 750 {
		t.Errorf("charges by fee = %d/%d, want 250/750", m.ApplicationCharge, m.AdmissionCharge)
	}
	if m.PayoutsSettled != 500 || m.PayoutsPending != 9250 {
		t.Errorf("payouts = %d/%d, want 500/9250", m.PayoutsSettled, m.PayoutsPending)
	}
}

// TestMonthCheckRejectsDrift guards the invariant checker itself: a month
// whose split does not add up, or that pays out more than the college earned,
// is reported rather than silently accepted.
func TestMonthCheckRejectsDrift(t *testing.T) {
	terms := DefaultTerms()
	m := NewMonth()
	m.Settle(terms.PayFee("application", 500))
	if err := m.Check(); err != nil {
		t.Fatalf("balanced month rejected: %v", err)
	}

	m.PlatformCharges += 1
	if err := m.Check(); err == nil {
		t.Errorf("a charge split mismatch was accepted")
	}

	bad := NewMonth()
	bad.Settle(terms.PayFee("application", 500))
	bad.PayoutsPending = bad.CollegeEarned + 1
	if err := bad.Check(); err == nil {
		t.Errorf("a payout above the college earnings was accepted")
	}

	spent := NewMonth()
	spent.CreditsSpent = 100
	spent.SpentByKind["sponsor_click"] = 60
	if err := spent.Check(); err == nil {
		t.Errorf("a per-kind spend mismatch was accepted")
	}
}

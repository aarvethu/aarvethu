// Package simulation models the AARVETHU College Partner Commercial Model
// 2027–28 in plain Go so a CI job can simulate whole flows without a
// database: a student paying a fee, a college topping up credits, a campaign
// spending its reserved budget click by click, and a month closing into the
// consolidated billing report.
//
// The bookkeeping itself lives in SQL (migrations 118/119) and in the Go money
// path (admissions/payment_service.go, sponsor, billing). This package is the
// executable statement of the POLICY those paths implement: it proves the
// published numbers conserve money (college settlement + AARVETHU charge ==
// what the student paid, never more), that a campaign can never overspend its
// reserved budget, and that a Founding 100 contract overrides only what was
// agreed and never the platform default.
package simulation

import (
	"fmt"

	"github.com/aarvethu/server/internal/domain/admissions"
	"github.com/aarvethu/server/internal/domain/sponsor"
)

// Terms is the money rulebook one college partner is priced on: the platform
// pricing_master row, or a Founding 100 contract that pins some of it.
type Terms struct {
	ApplicationServiceCharge int
	ConfirmedAdmissionCharge int
	MinCreditPurchase        int
	AdClickPrices            map[string]int
	SettlementDays           map[string]int
}

// DefaultTerms is the AY 2027–28 platform policy (migration 118): ₹250 from a
// paid application fee, ₹750 from a paid admission fee, ₹2,000 minimum credit
// purchase, the five click prices, and a 5-day application / 3-day admission
// settlement lock.
func DefaultTerms() Terms {
	return Terms{
		ApplicationServiceCharge: int(admissions.DefaultApplicationServiceCharge),
		ConfirmedAdmissionCharge: int(admissions.DefaultConfirmedAdmissionCharge),
		MinCreditPurchase:        sponsor.MinTopUp,
		AdClickPrices: map[string]int{
			"sponsored_search":        25,
			"course_promotion":        40,
			"regional_promotion":      50,
			"homepage_featured":       75,
			"premium_homepage_banner": 100,
		},
		SettlementDays: map[string]int{"application": 5, "admission": 3},
	}
}

// Contract pins agreed terms over the platform defaults: a nil field (or a
// missing map key) keeps the platform value, which is exactly how the SQL
// readers resolve contract -> pricing_master.
type Contract struct {
	ContractRef              string
	ApplicationServiceCharge *int
	ConfirmedAdmissionCharge *int
	MinCreditPurchase        *int
	AdClickPrices            map[string]int
	SettlementDays           map[string]int
}

// Resolve returns the terms a partner on this contract is priced on.
func (t Terms) Resolve(c *Contract) Terms {
	out := Terms{
		ApplicationServiceCharge: t.ApplicationServiceCharge,
		ConfirmedAdmissionCharge: t.ConfirmedAdmissionCharge,
		MinCreditPurchase:        t.MinCreditPurchase,
		AdClickPrices:            map[string]int{},
		SettlementDays:           map[string]int{},
	}
	for k, v := range t.AdClickPrices {
		out.AdClickPrices[k] = v
	}
	for k, v := range t.SettlementDays {
		out.SettlementDays[k] = v
	}
	if c == nil {
		return out
	}
	if c.ApplicationServiceCharge != nil {
		out.ApplicationServiceCharge = *c.ApplicationServiceCharge
	}
	if c.ConfirmedAdmissionCharge != nil {
		out.ConfirmedAdmissionCharge = *c.ConfirmedAdmissionCharge
	}
	if c.MinCreditPurchase != nil {
		out.MinCreditPurchase = *c.MinCreditPurchase
	}
	for k, v := range c.AdClickPrices {
		out.AdClickPrices[k] = v
	}
	for k, v := range c.SettlementDays {
		out.SettlementDays[k] = v
	}
	return out
}

// Charge returns AARVETHU's charge for the fee kind ("application" or
// "admission").
func (t Terms) Charge(kind string) int {
	if kind == "admission" {
		return t.ConfirmedAdmissionCharge
	}
	return t.ApplicationServiceCharge
}

// SettlementDaysFor returns the settlement lock for a fee type
// ("application_fee" or "admission_fee").
func (t Terms) SettlementDaysFor(feeType string) int {
	if feeType == "admission_fee" {
		return t.SettlementDays["admission"]
	}
	return t.SettlementDays["application"]
}

// FeeSplit is the outcome of one paid college fee under the deduction model.
type FeeSplit struct {
	FeeType           string
	StudentPays       int
	PlatformCharge    int
	CollegeSettlement int
}

// PayFee applies the deduction model: the student pays the college's listed
// fee only, AARVETHU's charge is deducted from it (capped at the fee), and the
// remainder settles to the college. Additional student charges are NIL.
func (t Terms) PayFee(kind string, listedFee int) FeeSplit {
	feeType := "application_fee"
	if kind == "admission" {
		feeType = "admission_fee"
	}
	if listedFee < 0 {
		listedFee = 0
	}
	charge := t.Charge(kind)
	if charge > listedFee {
		charge = listedFee
	}
	return FeeSplit{
		FeeType:           feeType,
		StudentPays:       listedFee,
		PlatformCharge:    charge,
		CollegeSettlement: listedFee - charge,
	}
}

// Campaign is a simulated per-click advertisement campaign.
type Campaign struct {
	Placement  string
	ClickPrice int
	Budget     int
	Spent      int
	Clicks     int
	Status     string
}

// NewCampaign reserves a per-click budget for a placement.
func (t Terms) NewCampaign(placement string, budget int) *Campaign {
	c := &Campaign{
		Placement:  placement,
		ClickPrice: t.AdClickPrices[placement],
		Budget:     budget,
		Status:     "active",
	}
	if c.ClickPrice <= 0 {
		c.Status = "invalid_placement"
		return c
	}
	if c.Budget < sponsor.MinCampaignBudget || budget > sponsor.MaxCampaignBudget {
		c.Status = "invalid_budget"
	}
	return c
}

// Click bills one valid click from the reserved budget and pauses the
// campaign at zero. It returns the credits charged (0 when nothing bills) and
// the campaign status after the click. Impressions never call Click — they are
// free by policy.
func (c *Campaign) Click() (int, string) {
	if c.Status != "active" {
		return 0, c.Status
	}
	if c.Spent+c.ClickPrice > c.Budget {
		c.Status = "paused"
		return 0, c.Status
	}
	c.Spent += c.ClickPrice
	c.Clicks++
	if c.Spent >= c.Budget {
		c.Status = "paused"
	}
	return c.ClickPrice, c.Status
}

// Cancel releases the unspent reserved budget and closes the campaign.
func (c *Campaign) Cancel() int {
	released := c.Budget - c.Spent
	if released < 0 {
		released = 0
	}
	c.Spent = c.Budget
	c.Status = "cancelled"
	return released
}

// Month accumulates one calendar month of the two separate ledgers: the
// credits ledger (bought and spent) and the settlement ledger (the college's
// share, the AARVETHU charge retained, and the payout cycles).
type Month struct {
	CreditsPurchased  int
	CreditsSpent      int
	SpentByKind       map[string]int
	CollegeEarned     int
	PlatformCharges   int
	ApplicationFees   int
	AdmissionFees     int
	ApplicationCharge int
	AdmissionCharge   int
	PayoutsSettled    int
	PayoutsPending    int
}

// NewMonth starts an empty month.
func NewMonth() *Month {
	return &Month{SpentByKind: map[string]int{}}
}

// BuyCredits buys credits; a purchase below the minimum credit purchase is
// refused (0), exactly as sponsor/guide TopUp and crm.fn_min_credit_purchase
// reject it.
func (m *Month) BuyCredits(t Terms, credits int) int {
	if credits < t.MinCreditPurchase {
		return 0
	}
	m.CreditsPurchased += credits
	return credits
}

// Spend debits credits from the wallet ledger under a wallet kind
// (sponsor_reserve, sponsor_click, lead_purchase, ...).
func (m *Month) Spend(kind string, credits int) {
	if credits <= 0 {
		return
	}
	m.CreditsSpent += credits
	m.SpentByKind[kind] += credits
}

// Refund returns released credits (a cancelled campaign's unspent reservation,
// a refunded fee): the spent total and the per-kind total drop by the same
// amount, never below zero.
func (m *Month) Refund(kind string, credits int) {
	if credits <= 0 {
		return
	}
	if m.SpentByKind[kind] <= credits {
		m.CreditsSpent -= m.SpentByKind[kind]
		delete(m.SpentByKind, kind)
		return
	}
	m.SpentByKind[kind] -= credits
	m.CreditsSpent -= credits
}

// Settle records a paid fee on the settlement ledger: the college's share and
// the AARVETHU charge retained, never a third amount (additional commission
// is 0%, additional student charges are NIL).
func (m *Month) Settle(split FeeSplit) {
	m.CollegeEarned += split.CollegeSettlement
	m.PlatformCharges += split.PlatformCharge
	if split.FeeType == "admission_fee" {
		m.AdmissionFees += split.CollegeSettlement
		m.AdmissionCharge += split.PlatformCharge
		return
	}
	m.ApplicationFees += split.CollegeSettlement
	m.ApplicationCharge += split.PlatformCharge
}

// Payout books one payout cycle of the settlement ledger.
func (m *Month) Payout(amount int, settled bool) {
	if amount < 0 {
		return
	}
	if settled {
		m.PayoutsSettled += amount
		return
	}
	m.PayoutsPending += amount
}

// Check reports the ledger invariants of the month: the settlement ledger
// conserves every rupee paid (college share + retained charge), the split by
// fee type adds up to those totals, and no payout exceeds what the college
// earned.
func (m *Month) Check() error {
	if m.ApplicationFees+m.AdmissionFees != m.CollegeEarned {
		return fmt.Errorf("college earnings %d != application %d + admission %d",
			m.CollegeEarned, m.ApplicationFees, m.AdmissionFees)
	}
	if m.ApplicationCharge+m.AdmissionCharge != m.PlatformCharges {
		return fmt.Errorf("platform charges %d != application %d + admission %d",
			m.PlatformCharges, m.ApplicationCharge, m.AdmissionCharge)
	}
	if m.PayoutsSettled+m.PayoutsPending > m.CollegeEarned {
		return fmt.Errorf("payouts %d exceed college earnings %d",
			m.PayoutsSettled+m.PayoutsPending, m.CollegeEarned)
	}
	spentByKind := 0
	for _, v := range m.SpentByKind {
		spentByKind += v
	}
	if spentByKind != m.CreditsSpent {
		return fmt.Errorf("spent by kind %d != credits spent %d", spentByKind, m.CreditsSpent)
	}
	return nil
}

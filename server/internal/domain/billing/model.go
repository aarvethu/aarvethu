// Package billing owns the college Billing & Credits console: the shared
// AARVETHU Credits wallet view, the credits-purchase invoice ledger, application
// -fee earnings, and weekly payouts.
//
// Every figure is a real aggregate over crm.wallet_txns, crm.wallets,
// catalog.college_invoices, catalog.college_earnings and catalog.college_payouts
// — never fabricated. AARVETHU Credits are a sandbox ledger and the internal mock
// gateway collects no money, so invoices are labelled as sandbox documents.
package billing

// Summary is the GET /college/billing payload — one request for the whole page.
type Summary struct {
	CollegeName           string         `json:"college_name,omitempty"`
	Balance               int            `json:"balance"`
	CreditsPurchasedTotal int            `json:"credits_purchased_total"`
	CreditsSpentTotal     int            `json:"credits_spent_total"`
	SpentByKind           map[string]int `json:"spent_by_kind"`
	Ledger                []LedgerEntry  `json:"ledger"`
	Invoices              []Invoice      `json:"invoices"`
	Earnings              Earnings       `json:"earnings"`
	EarningsRows          []EarningRow   `json:"earnings_rows"`
	Payouts               []Payout       `json:"payouts"`
}

// LedgerEntry is one crm.wallet_txns row. InvoiceNumber is present when the row
// is a credits purchase (linked to its catalogue invoice via ref_id).
type LedgerEntry struct {
	CreatedAt     string `json:"created_at"`
	Kind          string `json:"kind"`
	Description   string `json:"description"`
	Reference     string `json:"reference,omitempty"`
	Credits       int    `json:"credits"`
	BalanceAfter  int    `json:"balance_after"`
	InvoiceNumber string `json:"invoice_number,omitempty"`
}

// Invoice is one catalog.college_invoices row.
type Invoice struct {
	ID            string  `json:"id"`
	InvoiceNumber string  `json:"invoice_number"`
	Credits       int     `json:"credits"`
	InrPerCredit  float64 `json:"inr_per_credit"`
	Subtotal      float64 `json:"subtotal"`
	TaxAmount     float64 `json:"tax_amount"`
	TotalAmount   float64 `json:"total_amount"`
	Status        string  `json:"status"`
	Gateway       string  `json:"gateway"`
	TxnID         string  `json:"txn_id"`
	CreatedAt     string  `json:"created_at"`
}

// Earnings is the settlement-ledger money summary. Holdings are the college's
// share of paid fees that has cleared its settlement lock (AY 2027–28: an
// application fee settles in 5 days, an admission fee reserves for 3 days —
// pricing_master.settlement_days); LockedAmount is the part still inside the
// lock and only becomes payable afterwards. Next payout follows the weekly
// cycle.
type Earnings struct {
	Holdings         float64 `json:"holdings"`
	LockedAmount     float64 `json:"locked_amount"`
	EligibleAmount   float64 `json:"eligible_amount"`
	CollectedTotal   float64 `json:"collected_total"`
	PlatformFeeTotal float64 `json:"platform_fee_total"`
	NextPayoutAmount float64 `json:"next_payout_amount"`
	NextPayoutDate   string  `json:"next_payout_date"`
}

// EarningRow is one catalog.college_earnings row.
type EarningRow struct {
	CreatedAt         string  `json:"created_at"`
	ApplicationNumber string  `json:"application_number,omitempty"`
	CollegeAmount     float64 `json:"college_amount"`
	PlatformAmount    float64 `json:"platform_amount"`
	TxnID             string  `json:"txn_id"`
	FeeType           string  `json:"fee_type"`
	EligibleAt        string  `json:"eligible_at"`
}

// Payout is one catalog.college_payouts cycle.
type Payout struct {
	CycleStart string  `json:"cycle_start"`
	CycleEnd   string  `json:"cycle_end"`
	Amount     float64 `json:"amount"`
	Status     string  `json:"status"`
	SettledBy  string  `json:"settled_by,omitempty"`
	SettledAt  string  `json:"settled_at,omitempty"`
}

// MonthlyReport is the GET /college/billing/monthly payload — the AY 2027–28
// "Monthly Consolidated Billing Report": one calendar month of the credits
// ledger (bought and spent) and the settlement ledger (the college's share,
// the AARVETHU charge deducted from it, and the payout cycles closed).
type MonthlyReport struct {
	Month             string         `json:"month"`
	CollegeName       string         `json:"college_name,omitempty"`
	CreditsPurchased  int            `json:"credits_purchased"`
	CreditsSpent      int            `json:"credits_spent"`
	SpentByKind       map[string]int `json:"spent_by_kind"`
	PurchasedAmount   float64        `json:"purchased_amount"`
	CollegeEarned     float64        `json:"college_earned"`
	PlatformCharges   float64        `json:"platform_charges"`
	ApplicationFees   float64        `json:"application_fees"`
	AdmissionFees     float64        `json:"admission_fees"`
	ApplicationCharge float64        `json:"application_charge"`
	AdmissionCharge   float64        `json:"admission_charge"`
	PayoutsSettled    float64        `json:"payouts_settled"`
	PayoutsPending    float64        `json:"payouts_pending"`
	Ledger            []LedgerEntry  `json:"ledger"`
	Invoices          []Invoice      `json:"invoices"`
}

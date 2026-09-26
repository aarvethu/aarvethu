// Package sponsor owns sponsored college placement: the college-facing sponsor
// console (balance + top-up + click ledger) and the server-side per-click
// billing that runs inside the existing lead event.
//
// The ledger (catalog.college_card_clicks) is append-only and written only by
// catalog.fn_record_college_card_click (SECURITY DEFINER, single mutation path
// §3.5). Credits live in the shared AARVETHU wallet owned by the package credits.
package sponsor

// Click is one row of the college-visible click ledger. Student identity is
// never included (trust rule: student data masked from colleges).
type Click struct {
	CreatedAt    string `json:"created_at"`
	Source       string `json:"source"`
	Sponsored    bool   `json:"sponsored"`
	CreditsSpent int    `json:"credits_spent"`
}

// Summary is the sponsor console payload. Every figure is a real aggregate over
// catalog.college_card_clicks / crm.wallet_txns — never fabricated.
type Summary struct {
	Sponsored          bool    `json:"sponsored"`
	Balance            int     `json:"balance"`
	CreditsRemaining   int     `json:"credits_remaining"`
	CreditsSpentTotal  int     `json:"credits_spent_total"`
	OrganicClicks30d   int     `json:"organic_clicks_30d"`
	SponsoredClicks30d int     `json:"sponsored_clicks_30d"`
	Clicks             []Click `json:"clicks"`
}

// TopUpRequest is the POST /college/sponsor/topup body.
type TopUpRequest struct {
	Credits int `json:"credits"`
}

// TopUpResult is returned after a successful sandbox top-up.
type TopUpResult struct {
	Balance       int    `json:"balance"`
	TxnID         string `json:"txn_id"`
	Sponsored     bool   `json:"sponsored"`
	InvoiceNumber string `json:"invoice_number,omitempty"`
}

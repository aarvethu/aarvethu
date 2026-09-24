// Package credits owns the AARVETHU Credits ledger: shared sandbox wallets,
// append-only transaction history, and guidance escrow holds.
//
// It is deliberately separate from the payment gateway (integration/payment).
// Payment processing is a consultant-only top-up concern: the guide domain
// charges the mock gateway and then calls credits.Grant. Student flows — the
// 500 opening grant, guidance escrow, refunds and payouts — never touch the
// gateway at all. guide and student (identity) delegate here; nothing else may
// write crm.wallets/crm.wallet_txns (single mutation path, AGENTS.md §3.5).
package credits

// WalletTxn is one append-only ledger entry. amount is signed.
type WalletTxn struct {
	ID           string `json:"id"`
	Kind         string `json:"kind"`
	Amount       int    `json:"amount"`
	BalanceAfter int    `json:"balance_after"`
	RefType      string `json:"ref_type"`
	RefID        string `json:"ref_id,omitempty"`
	Note         string `json:"note"`
	CreatedAt    string `json:"created_at"`
}

// CreditHold is current guidance escrow state. guide_id is empty until a
// consultant acquires the guide-agnostic request that owns the hold.
type CreditHold struct {
	ID        string `json:"id"`
	StudentID string `json:"student_id"`
	GuideID   string `json:"guide_id,omitempty"`
	RequestID string `json:"request_id"`
	Amount    int    `json:"amount"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at"`
	SettledAt string `json:"settled_at,omitempty"`
}

// Wallet is a user's balance plus recent ledger and escrow rows.
type Wallet struct {
	Balance int          `json:"balance"`
	Txns    []WalletTxn  `json:"txns"`
	Holds   []CreditHold `json:"holds"`
}

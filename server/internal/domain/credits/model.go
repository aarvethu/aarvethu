// Package credits owns the AARVETHU Credits ledger: partner wallets and an
// append-only transaction history.
//
// It is deliberately separate from the payment gateway (integration/payment).
// Credits are a partner-only settlement currency (V4.0): consultants top up to
// buy consented qualified leads, and colleges top up for sponsorship and
// admission invoices. Students start at 0, never top up, and never pay for
// guidance — there is no student wallet dependency and no guidance escrow.
// Nothing else may write crm.wallets/crm.wallet_txns (single mutation path,
// AGENTS.md §3.5).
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

// CreditHold is one historical guidance escrow row. V4.0 no longer creates
// holds; the type remains so the wallet read path can show legacy settlements.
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

// CreditLot is the remaining purchased-credit validity lot. Purchased credits
// (1 Credit = ₹1) expire `credit_validity_days` (365) after the top-up;
// signup/growth/refund credits never expire and are not lotted.
type CreditLot struct {
	ID        string `json:"id"`
	Credits   int    `json:"credits"`
	Remaining int    `json:"remaining"`
	Source    string `json:"source"`
	ExpiresAt string `json:"expires_at,omitempty"`
	TxnID     string `json:"txn_id,omitempty"`
	CreatedAt string `json:"created_at"`
}

// Wallet is a user's balance plus recent ledger, escrow rows and live lots.
// Reserved is the sum of credits held by pending external-admission reviews
// (already debited from Balance at submission — A-2 D-1 debit-on-reserve).
type Wallet struct {
	Balance  int          `json:"balance"`
	Reserved int          `json:"reserved"`
	Txns     []WalletTxn  `json:"txns"`
	Holds    []CreditHold `json:"holds"`
	Lots     []CreditLot  `json:"lots"`
}

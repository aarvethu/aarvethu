package credits

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Repository is the only component that reads or writes the credits ledger
// tables. All escrow transitions go through the SECURITY DEFINER functions so
// they are atomic with their audit rows and cannot be forged by the client.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// Wallet returns the user's balance, recent ledger entries and escrow holds.
func (r *Repository) Wallet(ctx context.Context, tx pgx.Tx, userID string) (*Wallet, error) {
	var w Wallet
	if err := tx.QueryRow(ctx, `SELECT COALESCE((SELECT balance FROM crm.wallets WHERE user_id=$1),0)`, userID).Scan(&w.Balance); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `SELECT id::text,kind::text,amount,balance_after,ref_type,COALESCE(ref_id::text,''),note,created_at::text FROM crm.wallet_txns WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	w.Txns = []WalletTxn{}
	for rows.Next() {
		var v WalletTxn
		if err := rows.Scan(&v.ID, &v.Kind, &v.Amount, &v.BalanceAfter, &v.RefType, &v.RefID, &v.Note, &v.CreatedAt); err != nil {
			return nil, err
		}
		w.Txns = append(w.Txns, v)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	holds, err := tx.Query(ctx, `SELECT id::text,student_id::text,COALESCE(guide_id::text,''),request_id::text,amount,status::text,created_at::text,COALESCE(settled_at::text,'') FROM crm.credit_holds WHERE student_id=$1 OR guide_id=$1 ORDER BY created_at DESC LIMIT 100`, userID)
	if err != nil {
		return nil, err
	}
	defer holds.Close()
	w.Holds = []CreditHold{}
	for holds.Next() {
		var h CreditHold
		if err := holds.Scan(&h.ID, &h.StudentID, &h.GuideID, &h.RequestID, &h.Amount, &h.Status, &h.CreatedAt, &h.SettledAt); err != nil {
			return nil, err
		}
		w.Holds = append(w.Holds, h)
	}
	return &w, holds.Err()
}

// Credit adds credits to a user's wallet and appends the ledger row. Used by
// the consultant top-up path after the gateway succeeds.
func (r *Repository) Credit(ctx context.Context, tx pgx.Tx, userID string, credits int, kind, note string, refID *string) (int, error) {
	var balance int
	if _, err := tx.Exec(ctx, `INSERT INTO crm.wallets(user_id,balance) VALUES($1,0) ON CONFLICT(user_id) DO NOTHING`, userID); err != nil {
		return 0, err
	}
	if err := tx.QueryRow(ctx, `SELECT balance FROM crm.wallets WHERE user_id=$1 FOR UPDATE`, userID).Scan(&balance); err != nil {
		return 0, err
	}
	balance += credits
	var ref any
	if refID != nil && *refID != "" {
		ref = *refID
	} else {
		ref = nil
	}
	if _, err := tx.Exec(ctx, `UPDATE crm.wallets SET balance=$2 WHERE user_id=$1`, userID, balance); err != nil {
		return 0, err
	}
	_, err := tx.Exec(ctx, `INSERT INTO crm.wallet_txns(user_id,kind,amount,balance_after,ref_type,ref_id,note) VALUES($1,$2,$3,$4,$5,$6,$7)`, userID, kind, credits, balance, kind, ref, note)
	return balance, err
}

// GrantSignup applies the one-time opening grant through the SECURITY DEFINER
// function. Idempotent: a second call returns the current balance unchanged.
func (r *Repository) GrantSignup(ctx context.Context, tx pgx.Tx, userID string, amount int) (int, error) {
	var balance int
	err := tx.QueryRow(ctx, `SELECT crm.fn_grant_signup_credits($1,$2)`, userID, amount).Scan(&balance)
	return balance, err
}

// Hold places guidance credits in escrow for a request.
func (r *Repository) Hold(ctx context.Context, tx pgx.Tx, studentID, requestID string, amount int) error {
	_, err := tx.Exec(ctx, `SELECT crm.fn_hold_credits($1,$2,$3)`, studentID, requestID, amount)
	return err
}

// Refund releases a held escrow back to the student.
func (r *Repository) Refund(ctx context.Context, tx pgx.Tx, requestID string) error {
	_, err := tx.Exec(ctx, `SELECT crm.fn_refund_hold($1)`, requestID)
	return err
}

// Capture settles a held escrow to the acquiring consultant on completion.
func (r *Repository) Capture(ctx context.Context, tx pgx.Tx, requestID string) error {
	_, err := tx.Exec(ctx, `SELECT crm.fn_capture_hold($1)`, requestID)
	return err
}

package billing

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// Repository reads the college's billing view and writes credits-purchase
// invoices. Reads run on the request transaction so RLS (wallet_txns_user_own,
// invoices_college, earnings_college, payouts_college) is the enforcement layer;
// the invoice insert runs inside the caller's top-up transaction.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// Summary assembles the whole billing page payload in one call.
func (r *Repository) Summary(ctx context.Context, tx pgx.Tx, collegeID, userID string, payoutDays int) (*Summary, error) {
	if payoutDays <= 0 {
		payoutDays = 7
	}
	s := &Summary{
		SpentByKind:  map[string]int{},
		Ledger:       []LedgerEntry{},
		Invoices:     []Invoice{},
		EarningsRows: []EarningRow{},
		Payouts:      []Payout{},
	}

	if err := tx.QueryRow(ctx, `SELECT name FROM catalog.colleges WHERE id = $1::uuid`, collegeID).
		Scan(&s.CollegeName); err != nil {
		return nil, err
	}
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE((SELECT balance FROM crm.wallets WHERE user_id = $1), 0)`,
		userID).Scan(&s.Balance); err != nil {
		return nil, err
	}

	// Period totals over the college wallet's ledger.
	if err := tx.QueryRow(ctx, `
		SELECT
			COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0),
			COALESCE(SUM(-amount) FILTER (WHERE amount < 0), 0)
		FROM crm.wallet_txns WHERE user_id = $1`, userID).
		Scan(&s.CreditsPurchasedTotal, &s.CreditsSpentTotal); err != nil {
		return nil, err
	}

	spendRows, err := tx.Query(ctx, `
		SELECT kind::text, COALESCE(SUM(-amount), 0)
		FROM crm.wallet_txns WHERE user_id = $1 AND amount < 0
		GROUP BY kind`, userID)
	if err != nil {
		return nil, err
	}
	for spendRows.Next() {
		var kind string
		var total int
		if err := spendRows.Scan(&kind, &total); err != nil {
			spendRows.Close()
			return nil, err
		}
		s.SpentByKind[kind] = total
	}
	spendRows.Close()
	if err := spendRows.Err(); err != nil {
		return nil, err
	}

	ledgerRows, err := tx.Query(ctx, `
		SELECT t.created_at::text, t.kind::text, t.note,
		       COALESCE(t.ref_type, ''),
		       t.amount, t.balance_after,
		       COALESCE(inv.invoice_number, '')
		FROM crm.wallet_txns t
		LEFT JOIN catalog.college_invoices inv ON inv.id = t.ref_id
		WHERE t.user_id = $1
		ORDER BY t.created_at DESC LIMIT 100`, userID)
	if err != nil {
		return nil, err
	}
	for ledgerRows.Next() {
		var e LedgerEntry
		var refType string
		if err := ledgerRows.Scan(&e.CreatedAt, &e.Kind, &e.Description, &refType,
			&e.Credits, &e.BalanceAfter, &e.InvoiceNumber); err != nil {
			ledgerRows.Close()
			return nil, err
		}
		e.Reference = refType
		s.Ledger = append(s.Ledger, e)
	}
	ledgerRows.Close()
	if err := ledgerRows.Err(); err != nil {
		return nil, err
	}

	invoiceRows, err := tx.Query(ctx, `
		SELECT id::text, invoice_number, credits, inr_per_credit, subtotal,
		       tax_amount, total_amount, status, gateway, txn_id, created_at::text
		FROM catalog.college_invoices WHERE college_id = $1::uuid
		ORDER BY created_at DESC LIMIT 100`, collegeID)
	if err != nil {
		return nil, err
	}
	for invoiceRows.Next() {
		var inv Invoice
		if err := invoiceRows.Scan(&inv.ID, &inv.InvoiceNumber, &inv.Credits, &inv.InrPerCredit,
			&inv.Subtotal, &inv.TaxAmount, &inv.TotalAmount, &inv.Status, &inv.Gateway,
			&inv.TxnID, &inv.CreatedAt); err != nil {
			invoiceRows.Close()
			return nil, err
		}
		s.Invoices = append(s.Invoices, inv)
	}
	invoiceRows.Close()
	if err := invoiceRows.Err(); err != nil {
		return nil, err
	}

	// Earnings math mirrors catalog.college_portal_repository.PortalEarnings:
	// the college share clears a settlement lock first, and the lock length is
	// the AY 2027–28 policy's (application fee settles in 5 days, admission
	// fee reserves for 3 days — pricing_master.settlement_days through
	// catalog.fn_settlement_days); only unlocked money counts toward the next
	// payout, and locked money is reported separately. The next payout date is
	// the last cycle end + the weekly interval. Duplicated deliberately here to
	// keep billing self-contained (same rule, same reader).
	var lastEnd string
	if err := tx.QueryRow(ctx, `
		WITH e AS (
			SELECT e.college_amount, e.created_at,
			       e.created_at + make_interval(
			           days => catalog.fn_settlement_days_for(e.college_id, p.type::text)) AS eligible_at
			FROM catalog.college_earnings e
			LEFT JOIN admissions.payments p ON p.id = e.payment_id
			WHERE e.college_id = $1::uuid
		)
		SELECT
			COALESCE((SELECT sum(college_amount) FROM e
			          WHERE eligible_at <= now()
			            AND created_at > COALESCE((SELECT max(cycle_end) FROM catalog.college_payouts
			                                       WHERE college_id = $1::uuid), 'epoch'::timestamptz)), 0),
			COALESCE((SELECT sum(college_amount) FROM e WHERE eligible_at > now()), 0),
			COALESCE((SELECT sum(college_amount) FROM e), 0),
			COALESCE((SELECT sum(platform_amount) FROM catalog.college_earnings
			          WHERE college_id = $1::uuid), 0),
			COALESCE((SELECT max(cycle_end)::text FROM catalog.college_payouts
			          WHERE college_id = $1::uuid), '')`,
		collegeID).Scan(&s.Earnings.EligibleAmount, &s.Earnings.LockedAmount,
		&s.Earnings.CollectedTotal, &s.Earnings.PlatformFeeTotal, &lastEnd); err != nil {
		return nil, err
	}
	s.Earnings.Holdings = s.Earnings.EligibleAmount + s.Earnings.LockedAmount
	s.Earnings.NextPayoutAmount = s.Earnings.EligibleAmount
	s.Earnings.NextPayoutDate = nextPayoutDate(lastEnd, payoutDays)

	earningRows, err := tx.Query(ctx, `
		SELECT e.created_at::text, COALESCE(a.app_number, ''),
		       e.college_amount, e.platform_amount, e.txn_id,
		       COALESCE(p.type::text, 'application_fee'),
		       (e.created_at + make_interval(
		           days => catalog.fn_settlement_days_for(e.college_id, p.type::text)))::text
		FROM catalog.college_earnings e
		LEFT JOIN admissions.applications a ON a.id = e.application_id
		LEFT JOIN admissions.payments p ON p.id = e.payment_id
		WHERE e.college_id = $1::uuid
		ORDER BY e.created_at DESC LIMIT 100`, collegeID)
	if err != nil {
		return nil, err
	}
	for earningRows.Next() {
		var e EarningRow
		if err := earningRows.Scan(&e.CreatedAt, &e.ApplicationNumber,
			&e.CollegeAmount, &e.PlatformAmount, &e.TxnID, &e.FeeType, &e.EligibleAt); err != nil {
			earningRows.Close()
			return nil, err
		}
		s.EarningsRows = append(s.EarningsRows, e)
	}
	earningRows.Close()
	if err := earningRows.Err(); err != nil {
		return nil, err
	}

	payoutRows, err := tx.Query(ctx, `
		SELECT cycle_start::text, cycle_end::text, amount, status,
		       COALESCE(settled_by::text, ''), COALESCE(settled_at::text, '')
		FROM catalog.college_payouts WHERE college_id = $1::uuid
		ORDER BY cycle_end DESC`, collegeID)
	if err != nil {
		return nil, err
	}
	for payoutRows.Next() {
		var p Payout
		if err := payoutRows.Scan(&p.CycleStart, &p.CycleEnd, &p.Amount, &p.Status,
			&p.SettledBy, &p.SettledAt); err != nil {
			payoutRows.Close()
			return nil, err
		}
		s.Payouts = append(s.Payouts, p)
	}
	payoutRows.Close()
	return s, payoutRows.Err()
}

// RecordCreditsPurchase inserts the invoice for a credits top-up inside the
// same transaction as the wallet grant (single mutation path §3.5). It returns
// the invoice number and id; the caller stores the id as the wallet txn's ref_id
// so the ledger row and its invoice can never drift. inr_per_credit comes from
// sponsor_config (default ₹1).
func (r *Repository) RecordCreditsPurchase(ctx context.Context, tx pgx.Tx, collegeID, txnID string, credits int) (string, string, error) {
	var rate float64 = 1
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE((system.fn_get_app_config('sponsor_config')->>'inr_per_credit')::numeric, 1)
	`).Scan(&rate); err != nil {
		rate = 1
	}
	subtotal := rate * float64(credits)
	var number, id string
	err := tx.QueryRow(ctx, `
		INSERT INTO catalog.college_invoices
			(invoice_number, college_id, credits, inr_per_credit, subtotal,
			 tax_amount, total_amount, status, gateway, txn_id)
		VALUES (
			'ARV-INV-' || to_char(now(), 'YYYY') || '-' ||
				lpad(nextval('catalog.college_invoice_seq')::text, 6, '0'),
			$1::uuid, $2, $3, $4, 0, $4, 'paid', 'internal_mock', $5)
		RETURNING invoice_number, id::text`,
		collegeID, credits, rate, subtotal, txnID).Scan(&number, &id)
	return number, id, err
}

// nextPayoutDate returns the projected next payout date as YYYY-MM-DD. Falls
// back to today + payoutDays when no cycle has closed yet.
func nextPayoutDate(lastEnd string, payoutDays int) string {
	if lastEnd == "" {
		return nowUTC().AddDate(0, 0, payoutDays).Format("2006-01-02")
	}
	t, err := parseTimestamp(lastEnd)
	if err != nil {
		return nowUTC().AddDate(0, 0, payoutDays).Format("2006-01-02")
	}
	return t.AddDate(0, 0, payoutDays).Format("2006-01-02")
}

// MonthlyReport assembles one calendar month's consolidated statement for a
// college (AY 2027–28, "Monthly Consolidated Billing Report"). month is
// YYYY-MM in UTC, validated by the service before it reaches here.
//
// Every figure is a real aggregate over the same tables the billing page
// reads, so credits and money never mix (policy §5 — separate credit and
// settlement ledgers):
//
//	crm.wallet_txns        the credits ledger (bought and spent)
//	catalog.college_invoices   credit purchase invoices (money)
//	catalog.college_earnings   the settlement ledger: the college's share and
//	                           the AARVETHU charge retained from it
//	catalog.college_payouts    the settlement ledger (payout cycles)
func (r *Repository) MonthlyReport(ctx context.Context, tx pgx.Tx, collegeID, userID, month string) (*MonthlyReport, error) {
	start, err := time.Parse("2006-01", month)
	if err != nil {
		return nil, err
	}
	end := start.AddDate(0, 1, 0)
	m := &MonthlyReport{
		Month:       month,
		SpentByKind: map[string]int{},
		Ledger:      []LedgerEntry{},
		Invoices:    []Invoice{},
	}

	if err := tx.QueryRow(ctx, `SELECT name FROM catalog.colleges WHERE id = $1::uuid`, collegeID).
		Scan(&m.CollegeName); err != nil {
		return nil, err
	}

	// Credits bought and spent in the month (the credits ledger).
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0),
		       COALESCE(SUM(-amount) FILTER (WHERE amount < 0), 0)
		FROM crm.wallet_txns
		WHERE user_id = $1 AND created_at >= $2 AND created_at < $3`,
		userID, start, end).Scan(&m.CreditsPurchased, &m.CreditsSpent); err != nil {
		return nil, err
	}

	spendRows, err := tx.Query(ctx, `
		SELECT kind::text, COALESCE(SUM(-amount), 0)
		FROM crm.wallet_txns
		WHERE user_id = $1 AND amount < 0 AND created_at >= $2 AND created_at < $3
		GROUP BY kind`, userID, start, end)
	if err != nil {
		return nil, err
	}
	for spendRows.Next() {
		var kind string
		var total int
		if err := spendRows.Scan(&kind, &total); err != nil {
			spendRows.Close()
			return nil, err
		}
		m.SpentByKind[kind] = total
	}
	spendRows.Close()
	if err := spendRows.Err(); err != nil {
		return nil, err
	}

	// Money bought in the month: the credit purchase invoices.
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(total_amount), 0)
		FROM catalog.college_invoices
		WHERE college_id = $1::uuid AND created_at >= $2 AND created_at < $3`,
		collegeID, start, end).Scan(&m.PurchasedAmount); err != nil {
		return nil, err
	}

	// Settlement ledger: the college's share and the AARVETHU charge retained
	// from it, split by the fee the payment was for (application 5-day lock,
	// admission 3-day lock).
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(e.college_amount), 0),
		       COALESCE(SUM(e.platform_amount), 0),
		       COALESCE(SUM(e.college_amount) FILTER (WHERE p.type::text = 'application_fee'), 0),
		       COALESCE(SUM(e.college_amount) FILTER (WHERE p.type::text = 'admission_fee'), 0),
		       COALESCE(SUM(e.platform_amount) FILTER (WHERE p.type::text = 'application_fee'), 0),
		       COALESCE(SUM(e.platform_amount) FILTER (WHERE p.type::text = 'admission_fee'), 0)
		FROM catalog.college_earnings e
		LEFT JOIN admissions.payments p ON p.id = e.payment_id
		WHERE e.college_id = $1::uuid AND e.created_at >= $2 AND e.created_at < $3`,
		collegeID, start, end).Scan(&m.CollegeEarned, &m.PlatformCharges,
		&m.ApplicationFees, &m.AdmissionFees,
		&m.ApplicationCharge, &m.AdmissionCharge); err != nil {
		return nil, err
	}

	// Payout cycles that closed in the month.
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'settled'), 0),
		       COALESCE(SUM(amount) FILTER (WHERE status <> 'settled'), 0)
		FROM catalog.college_payouts
		WHERE college_id = $1::uuid AND cycle_end >= $2 AND cycle_end < $3`,
		collegeID, start, end).Scan(&m.PayoutsSettled, &m.PayoutsPending); err != nil {
		return nil, err
	}

	ledgerRows, err := tx.Query(ctx, `
		SELECT t.created_at::text, t.kind::text, t.note,
		       COALESCE(t.ref_type, ''),
		       t.amount, t.balance_after,
		       COALESCE(inv.invoice_number, '')
		FROM crm.wallet_txns t
		LEFT JOIN catalog.college_invoices inv ON inv.id = t.ref_id
		WHERE t.user_id = $1 AND t.created_at >= $2 AND t.created_at < $3
		ORDER BY t.created_at DESC`, userID, start, end)
	if err != nil {
		return nil, err
	}
	for ledgerRows.Next() {
		var e LedgerEntry
		var refType string
		if err := ledgerRows.Scan(&e.CreatedAt, &e.Kind, &e.Description, &refType,
			&e.Credits, &e.BalanceAfter, &e.InvoiceNumber); err != nil {
			ledgerRows.Close()
			return nil, err
		}
		e.Reference = refType
		m.Ledger = append(m.Ledger, e)
	}
	ledgerRows.Close()
	if err := ledgerRows.Err(); err != nil {
		return nil, err
	}

	invoiceRows, err := tx.Query(ctx, `
		SELECT id::text, invoice_number, credits, inr_per_credit, subtotal,
		       tax_amount, total_amount, status, gateway, txn_id, created_at::text
		FROM catalog.college_invoices
		WHERE college_id = $1::uuid AND created_at >= $2 AND created_at < $3
		ORDER BY created_at DESC`, collegeID, start, end)
	if err != nil {
		return nil, err
	}
	for invoiceRows.Next() {
		var inv Invoice
		if err := invoiceRows.Scan(&inv.ID, &inv.InvoiceNumber, &inv.Credits, &inv.InrPerCredit,
			&inv.Subtotal, &inv.TaxAmount, &inv.TotalAmount, &inv.Status, &inv.Gateway,
			&inv.TxnID, &inv.CreatedAt); err != nil {
			invoiceRows.Close()
			return nil, err
		}
		m.Invoices = append(m.Invoices, inv)
	}
	invoiceRows.Close()
	return m, invoiceRows.Err()
}

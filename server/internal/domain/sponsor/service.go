package sponsor

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/credits"
	"github.com/aarvethu/server/internal/integration/payment"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// Top-up bounds mirror the guide wallet (and the seeded sponsor_config row);
// kept in code so a malformed client request is rejected before the gateway.
const (
	MinTopUp = 50
	MaxTopUp = 10000
)

// Service is the single mutation path for sponsored placement.
type Service struct {
	repo     *Repository
	credits  *credits.Service
	gw       *payment.Service
	invoices InvoiceRecorder
}

// InvoiceRecorder writes the credits-purchase invoice in the same transaction
// as the wallet grant. Implemented by billing.Service; an interface so the
// sponsor tests need no billing dependency.
type InvoiceRecorder interface {
	RecordCreditsPurchase(ctx context.Context, tx pgx.Tx, collegeID, txnID string, credits int) (string, string, error)
}

func NewService(repo *Repository, creditsSvc *credits.Service, gw *payment.Service, invoices InvoiceRecorder) *Service {
	return &Service{repo: repo, credits: creditsSvc, gw: gw, invoices: invoices}
}

// Summary returns the college sponsor-console payload.
func (s *Service) Summary(ctx context.Context, tx pgx.Tx, collegeID, userID string) (*Summary, error) {
	return s.repo.Summary(ctx, tx, collegeID, userID)
}

// TopUp charges the internal mock gateway, grants the credits to the college's
// shared wallet, and turns the sponsored placement on. Exact shape of
// guide.Service.TopUp (sandbox ledger, no money).
func (s *Service) TopUp(ctx context.Context, tx pgx.Tx, userID, collegeID string, amount int) (*TopUpResult, error) {
	if amount < MinTopUp || amount > MaxTopUp {
		return nil, phttp.NewBadRequest("credits must be between 50 and 10000")
	}
	result, err := s.gw.ProcessPayment(ctx, float64(amount), "Sponsorship")
	if err != nil {
		return nil, err
	}
	// One invoice per purchase, written before the wallet grant so the ledger
	// row can carry the invoice id as its ref_id (they can never drift). Same
	// transaction as the grant (single mutation path §3.5).
	var invoiceNumber, invoiceID string
	if s.invoices != nil {
		invoiceNumber, invoiceID, err = s.invoices.RecordCreditsPurchase(ctx, tx, collegeID, result.TxnID, amount)
		if err != nil {
			return nil, err
		}
	}
	var refID *string
	if invoiceID != "" {
		refID = &invoiceID
	}
	balance, err := s.credits.Grant(ctx, tx, userID, amount, "sponsor_topup", "Sponsorship credits top-up", refID)
	if err != nil {
		return nil, err
	}
	if err := s.repo.SetSponsored(ctx, tx, collegeID, true); err != nil {
		return nil, err
	}
	return &TopUpResult{Balance: balance, TxnID: result.TxnID, Sponsored: true, InvoiceNumber: invoiceNumber}, nil
}

// RecordCardClick is called by the guide lead event inside the same transaction,
// so a student's single click both announces the lead and bills (or records as
// organic) the sponsored placement.
func (s *Service) RecordCardClick(ctx context.Context, tx pgx.Tx, studentID, collegeID, courseID, source string) error {
	_, _, _, err := s.repo.RecordCardClick(ctx, tx, studentID, collegeID, courseID, source)
	return err
}

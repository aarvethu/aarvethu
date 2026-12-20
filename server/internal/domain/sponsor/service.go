package sponsor

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/aarvethu/server/internal/domain/credits"
	"github.com/aarvethu/server/internal/integration/payment"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// Top-up bounds in credits (1 Credit = ₹1). The AY 2027–28 College Partner
// Commercial Model sets a ₹2,000 minimum credit purchase / recharge
// ("Minimum Credit Purchase – ₹2,000", "Minimum Recharge – ₹2,000"); the
// live floor is pricing_master.min_credit_purchase (crm.fn_min_credit_purchase)
// and these constants are the policy fallback the client request is rejected
// against before the gateway is touched.
const (
	MinTopUp = 2000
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
//
// The minimum is the platform's minimum credit purchase (₹2,000 by default,
// read from pricing_master so the Super Admin changes it without a deploy).
func (s *Service) TopUp(ctx context.Context, tx pgx.Tx, userID, collegeID string, amount int) (*TopUpResult, error) {
	minCredits := MinTopUp
	if tx != nil {
		if configured, err := s.repo.MinCreditPurchase(ctx, tx, collegeID); err == nil && configured > 0 {
			minCredits = configured
		}
	}
	if amount < minCredits || amount > MaxTopUp {
		return nil, phttp.NewBadRequest(fmt.Sprintf("credits must be between %d and %d", minCredits, MaxTopUp))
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
// organic) the sponsored placement. A live campaign is billed from its reserved
// budget first (migration 117); the legacy flag is the fallback.
func (s *Service) RecordCardClick(ctx context.Context, tx pgx.Tx, studentID, collegeID, courseID, source string) error {
	_, _, _, err := s.repo.RecordCardClick(ctx, tx, studentID, collegeID, courseID, source)
	return err
}

// Campaigns lists the college's campaigns after sweeping lifecycle transitions.
func (s *Service) Campaigns(ctx context.Context, tx pgx.Tx, collegeID string) ([]Campaign, error) {
	return s.repo.Campaigns(ctx, tx, collegeID)
}

// CreateCampaign validates the form, reserves the budget from the shared wallet
// and inserts the campaign as pending moderation.
func (s *Service) CreateCampaign(ctx context.Context, tx pgx.Tx, userID, collegeID string, in CreateCampaignRequest) (*Campaign, error) {
	norm, problem := NormalizeCampaignInput(in, time.Now().UTC())
	if problem != "" {
		return nil, phttp.NewBadRequest(problem)
	}
	c, err := s.repo.CreateCampaign(ctx, tx, collegeID, userID, norm)
	if err != nil {
		return nil, campaignError(err)
	}
	return c, nil
}

// CampaignAction pauses, resumes or cancels a college-owned campaign. Cancel
// (and an expired resume) releases the unused reserved budget to the wallet.
func (s *Service) CampaignAction(ctx context.Context, tx pgx.Tx, collegeID, campaignID, action string) (*CampaignActionResult, error) {
	if !ValidCampaignAction(action) {
		return nil, phttp.NewBadRequest("invalid campaign action")
	}
	status, released, err := s.repo.CampaignAction(ctx, tx, collegeID, campaignID, action)
	if err != nil {
		return nil, campaignError(err)
	}
	return &CampaignActionResult{Status: status, Released: released}, nil
}

// StaffCampaigns returns the admin/support moderation queue.
func (s *Service) StaffCampaigns(ctx context.Context, tx pgx.Tx, status string) ([]Campaign, error) {
	return s.repo.StaffCampaigns(ctx, tx, status)
}

// ModerateCampaign approves or rejects a pending campaign (staff roles).
func (s *Service) ModerateCampaign(ctx context.Context, tx pgx.Tx, campaignID string, in ModerateCampaignRequest) (*CampaignActionResult, error) {
	decision := strings.TrimSpace(in.Decision)
	if decision != "approve" && decision != "reject" {
		return nil, phttp.NewBadRequest("decision must be approve or reject")
	}
	note := strings.TrimSpace(in.Note)
	if len([]rune(note)) > 500 {
		return nil, phttp.NewBadRequest("moderation note must be 500 characters or fewer")
	}
	status, released, err := s.repo.ModerateCampaign(ctx, tx, campaignID, decision, note)
	if err != nil {
		return nil, campaignError(err)
	}
	return &CampaignActionResult{Status: status, Released: released}, nil
}

// campaignError maps the SQL function's error codes to the API errors the
// campaign console expects (never a bare 500 for a rule the user can fix).
func campaignError(err error) error {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return err
	}
	switch pgErr.Code {
	case "23505":
		return phttp.NewConflict("A campaign is already reserved or live for this placement.")
	case "P0001":
		if strings.Contains(pgErr.Message, "insufficient") {
			return phttp.NewConflict("Insufficient AARVETHU Credits for that budget.")
		}
		return phttp.NewConflict(pgErr.Message)
	case "22023":
		return phttp.NewBadRequest(pgErr.Message)
	case "P0002":
		return phttp.NewNotFound(pgErr.Message)
	case "42501":
		return phttp.NewForbidden("You cannot change this campaign.")
	}
	return err
}

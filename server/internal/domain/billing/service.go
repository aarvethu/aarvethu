package billing

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// DefaultPayoutDays mirrors the trustscore weekly payout cycle default. The
// portal analytics uses the trustscore-configured value; billing uses the same
// 7-day default so both surfaces agree.
const DefaultPayoutDays = 7

// Service is the billing console read path plus the invoice writer used by the
// sponsor top-up (single mutation path §3.5).
type Service struct {
	repo *Repository
}

func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// Summary returns the whole billing page payload.
func (s *Service) Summary(ctx context.Context, tx pgx.Tx, collegeID, userID string) (*Summary, error) {
	return s.repo.Summary(ctx, tx, collegeID, userID, DefaultPayoutDays)
}

// RecordCreditsPurchase writes the invoice for a credits top-up and returns its
// number and id. Called from sponsor.Service.TopUp inside the same transaction.
func (s *Service) RecordCreditsPurchase(ctx context.Context, tx pgx.Tx, collegeID, txnID string, credits int) (string, string, error) {
	return s.repo.RecordCreditsPurchase(ctx, tx, collegeID, txnID, credits)
}

// Monthly returns one calendar month's consolidated billing statement (AY
// 2027–28 "Monthly Consolidated Billing Report"). month is YYYY-MM; an empty
// value means the current month in UTC.
func (s *Service) Monthly(ctx context.Context, tx pgx.Tx, collegeID, userID, month string) (*MonthlyReport, error) {
	if month == "" {
		month = time.Now().UTC().Format("2006-01")
	}
	if _, err := time.Parse("2006-01", month); err != nil {
		return nil, phttp.NewBadRequest("month must be YYYY-MM")
	}
	return s.repo.MonthlyReport(ctx, tx, collegeID, userID, month)
}

func nowUTC() time.Time { return time.Now().UTC() }

// parseTimestamp parses the text timestamps returned by ::text casts.
func parseTimestamp(s string) (time.Time, error) {
	formats := []string{
		"2006-01-02 15:04:05.999999999-07",
		"2006-01-02 15:04:05.999999999-07:00",
		"2006-01-02 15:04:05-07",
		"2006-01-02 15:04:05-07:00",
		time.RFC3339Nano,
		time.RFC3339,
	}
	for _, f := range formats {
		if t, err := time.Parse(f, s); err == nil {
			return t, nil
		}
	}
	return time.Time{}, &time.ParseError{}
}

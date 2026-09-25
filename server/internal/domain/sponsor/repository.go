package sponsor

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Repository handles all SQL for the sponsor domain. Reads run on the request
// transaction so RLS (clicks_college, wallets_user_own) is the enforcement layer;
// the billable click is written only through the SECURITY DEFINER function.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// Summary reads the college's sponsorship state. The click aggregates are scoped
// by RLS to the caller's college; the explicit college_id filter is
// defense-in-depth (mirrors the catalog search pattern).
func (r *Repository) Summary(ctx context.Context, tx pgx.Tx, collegeID, userID string) (*Summary, error) {
	s := &Summary{Clicks: []Click{}}

	if err := tx.QueryRow(ctx, `
		SELECT c.sponsored,
		       COALESCE((SELECT w.balance FROM crm.wallets w WHERE w.user_id = $2), 0)
		FROM catalog.colleges c WHERE c.id = $1::uuid`,
		collegeID, userID).Scan(&s.Sponsored, &s.Balance); err != nil {
		return nil, err
	}
	s.CreditsRemaining = s.Balance

	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(credits_spent), 0),
		       COUNT(*) FILTER (WHERE NOT sponsored AND created_at >= now() - interval '30 days'),
		       COUNT(*) FILTER (WHERE sponsored AND created_at >= now() - interval '30 days')
		FROM catalog.college_card_clicks WHERE college_id = $1::uuid`,
		collegeID).Scan(&s.CreditsSpentTotal, &s.OrganicClicks30d, &s.SponsoredClicks30d); err != nil {
		return nil, err
	}

	rows, err := tx.Query(ctx, `
		SELECT created_at::text, source, sponsored, credits_spent
		FROM catalog.college_card_clicks WHERE college_id = $1::uuid
		ORDER BY created_at DESC LIMIT 30`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var c Click
		if err := rows.Scan(&c.CreatedAt, &c.Source, &c.Sponsored, &c.CreditsSpent); err != nil {
			return nil, err
		}
		s.Clicks = append(s.Clicks, c)
	}
	return s, rows.Err()
}

// SetSponsored flips the placement flag (top-up turns it on; the click function
// turns it off at zero budget).
func (r *Repository) SetSponsored(ctx context.Context, tx pgx.Tx, collegeID string, sponsored bool) error {
	_, err := tx.Exec(ctx, `UPDATE catalog.colleges SET sponsored = $2 WHERE id = $1::uuid`, collegeID, sponsored)
	return err
}

// RecordCardClick delegates the atomic bill-and-record to the SECURITY DEFINER
// function. Returns the click outcome plus the resulting college wallet balance.
func (r *Repository) RecordCardClick(ctx context.Context, tx pgx.Tx, studentID, collegeID, courseID, source string) (bool, int, int, error) {
	var sponsored bool
	var spent, balance int
	err := tx.QueryRow(ctx,
		`SELECT r_sponsored, r_credits_spent, r_balance FROM catalog.fn_record_college_card_click($1::uuid, $2::uuid, NULLIF($3, '')::uuid, $4)`,
		collegeID, studentID, courseID, source).Scan(&sponsored, &spent, &balance)
	return sponsored, spent, balance, err
}

package sponsor

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Repository handles all SQL for the sponsor domain. Reads run on the request
// transaction so RLS (clicks_college, wallets_user_own) is the enforcement layer;
// billable clicks and campaign mutations are written only through the SECURITY
// DEFINER functions (single mutation path §3.5).
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// Summary reads the college's sponsorship state. The click aggregates are scoped
// by RLS to the caller's college; the explicit college_id filter is
// defense-in-depth (mirrors the catalog search pattern).
func (r *Repository) Summary(ctx context.Context, tx pgx.Tx, collegeID, userID string) (*Summary, error) {
	s := &Summary{Clicks: []Click{}, Placements: []AdPlacement{}}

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
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// The click price card priced for this college partner: its agreed
	// contract terms first (Founding 100 grandfathering, migration 119), then
	// the platform price card. Never a hard-coded "1 credit / click".
	placementRows, err := tx.Query(ctx, `
		SELECT placement, label, COALESCE(click_price, 0), legacy
		FROM catalog.fn_ad_placements_for($1::uuid)`, collegeID)
	if err != nil {
		return nil, err
	}
	defer placementRows.Close()
	for placementRows.Next() {
		var p AdPlacement
		if err := placementRows.Scan(&p.Placement, &p.Label, &p.ClickPrice, &p.Legacy); err != nil {
			return nil, err
		}
		s.Placements = append(s.Placements, p)
	}
	if err := placementRows.Err(); err != nil {
		return nil, err
	}

	// The minimum credit purchase / recharge floor the console enforces, and
	// the contract reference when the college keeps agreed terms.
	if err := tx.QueryRow(ctx, `SELECT crm.fn_min_credit_purchase_for($1::uuid)`, collegeID).
		Scan(&s.MinCreditPurchase); err != nil {
		s.MinCreditPurchase = MinTopUp
	}
	if err := tx.QueryRow(ctx,
		`SELECT COALESCE(catalog.fn_college_contract_terms($1::uuid)->>'contract_ref', '')`,
		collegeID).Scan(&s.ContractRef); err != nil {
		s.ContractRef = ""
	}
	s.MaxCreditPurchase = MaxTopUp
	return s, nil
}

// MinCreditPurchase reads the minimum credit purchase / recharge for a college
// partner (₹2,000 by default, read from pricing_master; the college's agreed
// contract terms win). The SQL reader is SECURITY DEFINER because neither the
// contract table nor pricing_master is readable from the college's session.
func (r *Repository) MinCreditPurchase(ctx context.Context, tx pgx.Tx, collegeID string) (int, error) {
	var min int
	err := tx.QueryRow(ctx, `SELECT crm.fn_min_credit_purchase_for($1::uuid)`, collegeID).Scan(&min)
	return min, err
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

// campaignSelect is shared by the college list, staff queue and single read.
// Every figure is a real aggregate; student identity is never selected.
const campaignSelect = `
	SELECT c.id::text, c.college_id::text, COALESCE(col.name, ''), c.name,
	       c.placement, c.target_state, c.target_course,
	       c.budget_credits, c.spent_credits, c.click_price,
	       c.start_date::text, c.end_date::text, c.status, c.moderation_note,
	       c.created_at::text,
	       (SELECT COUNT(*)::int FROM catalog.sponsor_campaign_clicks cc WHERE cc.campaign_id = c.id)
	FROM catalog.sponsor_campaigns c
	JOIN catalog.colleges col ON col.id = c.college_id`

func scanCampaign(row pgx.Row) (*Campaign, error) {
	var c Campaign
	if err := row.Scan(&c.ID, &c.CollegeID, &c.CollegeName, &c.Name,
		&c.Placement, &c.TargetState, &c.TargetCourse,
		&c.BudgetCredits, &c.SpentCredits, &c.ClickPrice,
		&c.StartDate, &c.EndDate, &c.Status, &c.ModerationNote,
		&c.CreatedAt, &c.Clicks); err != nil {
		return nil, err
	}
	c.RemainingCredits = c.BudgetCredits - c.SpentCredits
	if c.RemainingCredits < 0 {
		c.RemainingCredits = 0
	}
	return &c, nil
}

// Campaigns lists the college's campaigns after sweeping lifecycle transitions
// (scheduled → active, expired → completed + release) for that college.
func (r *Repository) Campaigns(ctx context.Context, tx pgx.Tx, collegeID string) ([]Campaign, error) {
	if _, err := tx.Exec(ctx, `SELECT catalog.fn_sponsor_campaign_sweep($1::uuid)`, collegeID); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, campaignSelect+`
		WHERE c.college_id = $1::uuid
		ORDER BY c.created_at DESC LIMIT 50`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Campaign{}
	for rows.Next() {
		c, err := scanCampaign(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *c)
	}
	return out, rows.Err()
}

// StaffCampaigns lists every campaign for the admin/support moderation queue,
// optionally filtered by status, after a global lifecycle sweep.
func (r *Repository) StaffCampaigns(ctx context.Context, tx pgx.Tx, status string) ([]Campaign, error) {
	if _, err := tx.Exec(ctx, `SELECT catalog.fn_sponsor_campaign_sweep(NULL::uuid)`); err != nil {
		return nil, err
	}
	query := campaignSelect
	args := []any{}
	if status != "" && status != "all" {
		query += ` WHERE c.status = $1`
		args = append(args, status)
	}
	query += `
		ORDER BY CASE c.status WHEN 'pending_moderation' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
		         c.created_at DESC
		LIMIT 100`
	rows, err := tx.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Campaign{}
	for rows.Next() {
		c, err := scanCampaign(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *c)
	}
	return out, rows.Err()
}

// Campaign reads one campaign row by id.
func (r *Repository) Campaign(ctx context.Context, tx pgx.Tx, id string) (*Campaign, error) {
	return scanCampaign(tx.QueryRow(ctx, campaignSelect+` WHERE c.id = $1::uuid`, id))
}

// CreateCampaign reserves the budget and inserts the campaign in one SQL
// function call (wallet debit + ledger + campaign row are atomic).
func (r *Repository) CreateCampaign(ctx context.Context, tx pgx.Tx, collegeID, userID string, in CreateCampaignRequest) (*Campaign, error) {
	var id string
	if err := tx.QueryRow(ctx, `
		SELECT catalog.fn_sponsor_campaign_create(
			$1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::date, $9::date)`,
		collegeID, userID, in.Name, in.Placement, in.TargetState, in.TargetCourse,
		in.BudgetCredits, in.StartDate, in.EndDate).Scan(&id); err != nil {
		return nil, err
	}
	return r.Campaign(ctx, tx, id)
}

// CampaignAction runs pause/resume/cancel for a college-owned campaign.
func (r *Repository) CampaignAction(ctx context.Context, tx pgx.Tx, collegeID, campaignID, action string) (string, int, error) {
	var status string
	var released int
	err := tx.QueryRow(ctx, `
		SELECT r_status, r_released
		FROM catalog.fn_sponsor_campaign_action($1::uuid, $2::uuid, $3)`,
		campaignID, collegeID, action).Scan(&status, &released)
	return status, released, err
}

// ModerateCampaign approves or rejects a pending campaign (staff roles).
func (r *Repository) ModerateCampaign(ctx context.Context, tx pgx.Tx, campaignID, decision, note string) (string, int, error) {
	var status string
	var released int
	err := tx.QueryRow(ctx, `
		SELECT r_status, r_released
		FROM catalog.fn_sponsor_campaign_moderate($1::uuid, $2, $3)`,
		campaignID, decision, note).Scan(&status, &released)
	return status, released, err
}

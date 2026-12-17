// Package sponsor owns sponsored college placement: the college-facing sponsor
// console (balance + top-up + click ledger + budget campaigns) and the
// server-side per-click billing that runs inside the existing lead event.
//
// The ledger (catalog.college_card_clicks) is append-only and written only by
// catalog.fn_record_college_card_click (SECURITY DEFINER, single mutation path
// §3.5). Credits live in the shared AARVETHU wallet owned by the package credits.
//
// Campaigns (migration 117, V16): a college reserves a per-click budget from
// its wallet; admin/support moderation makes it scheduled/live; every valid
// click consumes click_price from the reserved budget; at zero the campaign
// pauses; the unused remainder returns to the wallet on reject/cancel/expiry.
package sponsor

import (
	"strings"
	"time"
)

// Campaign bounds mirror the SQL function and the sponsor console form.
const (
	MinCampaignBudget = 50
	MaxCampaignBudget = 1000000
	MaxCampaignDays   = 365
)

// Campaign statuses.
const (
	CampaignPendingModeration = "pending_moderation"
	CampaignScheduled         = "scheduled"
	CampaignActive            = "active"
	CampaignPaused            = "paused"
	CampaignRejected          = "rejected"
	CampaignCompleted         = "completed"
	CampaignCancelled         = "cancelled"
)

// AdPlacement is one advertisement product from the AY 2027–28 price card:
// the placement id, its label and what one valid click costs in credits.
// Legacy marks the three V16 placements that a stored campaign may still
// carry; they are never newly creatable.
type AdPlacement struct {
	Placement  string `json:"placement"`
	Label      string `json:"label"`
	ClickPrice int    `json:"click_price"`
	Legacy     bool   `json:"legacy"`
}

// Placements is the closed set of AY 2027–28 advertisement products a college
// may reserve a campaign for. Prices live in pricing_master.ad_click_prices
// and are read through catalog.fn_ad_click_price, never hard-coded here.
var Placements = []string{
	"sponsored_search", "course_promotion", "regional_promotion",
	"homepage_featured", "premium_homepage_banner",
}

// LegacyPlacements are the V16 placements a stored campaign may still carry
// (search_top, college_card, homepage_premium). Readable and price-resolvable
// through their 2027–28 product, never newly creatable.
var LegacyPlacements = []string{"search_top", "college_card", "homepage_premium"}

// ValidPlacement reports whether p is a 2027–28 advertisement product a new
// campaign may reserve.
func ValidPlacement(p string) bool {
	for _, v := range Placements {
		if v == p {
			return true
		}
	}
	return false
}

// ValidCampaignAction reports whether action is a college campaign transition.
func ValidCampaignAction(action string) bool {
	return action == "pause" || action == "resume" || action == "cancel"
}

// Click is one row of the college-visible click ledger. Student identity is
// never included (trust rule: student data masked from colleges).
type Click struct {
	CreatedAt    string `json:"created_at"`
	Source       string `json:"source"`
	Sponsored    bool   `json:"sponsored"`
	CreditsSpent int    `json:"credits_spent"`
}

// Summary is the sponsor console payload. Every figure is a real aggregate over
// catalog.college_card_clicks / crm.wallet_txns — never fabricated. Placements
// carries the AY 2027–28 ad price card so the console never invents a price.
type Summary struct {
	Sponsored          bool         `json:"sponsored"`
	Balance            int          `json:"balance"`
	CreditsRemaining   int          `json:"credits_remaining"`
	CreditsSpentTotal  int          `json:"credits_spent_total"`
	OrganicClicks30d   int          `json:"organic_clicks_30d"`
	SponsoredClicks30d int          `json:"sponsored_clicks_30d"`
	MinCreditPurchase  int          `json:"min_credit_purchase"`
	MaxCreditPurchase  int          `json:"max_credit_purchase"`
	// ContractRef is the college's agreed contract reference when it keeps
	// grandfathered terms (Founding 100); empty means platform prices apply.
	ContractRef        string       `json:"contract_ref,omitempty"`
	Placements         []AdPlacement `json:"placements"`
	Clicks             []Click      `json:"clicks"`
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

// Campaign is one campaign row for the college console or staff queue.
type Campaign struct {
	ID               string `json:"id"`
	CollegeID        string `json:"college_id,omitempty"`
	CollegeName      string `json:"college_name,omitempty"`
	Name             string `json:"name"`
	Placement        string `json:"placement"`
	TargetState      string `json:"target_state"`
	TargetCourse     string `json:"target_course"`
	BudgetCredits    int    `json:"budget_credits"`
	SpentCredits     int    `json:"spent_credits"`
	RemainingCredits int    `json:"remaining_credits"`
	ClickPrice       int    `json:"click_price"`
	StartDate        string `json:"start_date"`
	EndDate          string `json:"end_date"`
	Status           string `json:"status"`
	ModerationNote   string `json:"moderation_note,omitempty"`
	CreatedAt        string `json:"created_at"`
	Clicks           int    `json:"clicks"`
}

// CreateCampaignRequest is the POST /college/sponsor/campaigns body.
type CreateCampaignRequest struct {
	Name          string `json:"name"`
	Placement     string `json:"placement"`
	TargetState   string `json:"target_state"`
	TargetCourse  string `json:"target_course"`
	BudgetCredits int    `json:"budget_credits"`
	StartDate     string `json:"start_date"`
	EndDate       string `json:"end_date"`
}

// CampaignActionResult is the POST .../{pause,resume,cancel} response.
type CampaignActionResult struct {
	Status   string `json:"status"`
	Released int    `json:"released"`
}

// ModerateCampaignRequest is the POST /admin/sponsor-campaigns/{id}/moderate body.
type ModerateCampaignRequest struct {
	Decision string `json:"decision"`
	Note     string `json:"note"`
}

// NormalizeCampaignInput trims the campaign input and validates every rule the
// SQL function enforces, so a malformed form is rejected with a field message
// before the gateway/credits services are touched. Returns the normalized input
// and an empty problem string when valid.
func NormalizeCampaignInput(in CreateCampaignRequest, today time.Time) (CreateCampaignRequest, string) {
	norm := CreateCampaignRequest{
		Name:          strings.TrimSpace(in.Name),
		Placement:     strings.TrimSpace(in.Placement),
		TargetState:   strings.TrimSpace(in.TargetState),
		TargetCourse:  strings.TrimSpace(in.TargetCourse),
		BudgetCredits: in.BudgetCredits,
		StartDate:     strings.TrimSpace(in.StartDate),
		EndDate:       strings.TrimSpace(in.EndDate),
	}

	if n := len([]rune(norm.Name)); n < 2 || n > 120 {
		return norm, "Campaign name must be 2–120 characters."
	}
	if !ValidPlacement(norm.Placement) {
		return norm, "Choose a valid placement."
	}
	if len([]rune(norm.TargetState)) > 80 || len([]rune(norm.TargetCourse)) > 80 {
		return norm, "Audience fields must be 80 characters or fewer."
	}
	if norm.BudgetCredits < MinCampaignBudget || norm.BudgetCredits > MaxCampaignBudget {
		return norm, "Budget must be between 50 and 1000000 credits."
	}

	start, err := time.Parse("2006-01-02", norm.StartDate)
	if err != nil {
		return norm, "Start date must be YYYY-MM-DD."
	}
	end, err := time.Parse("2006-01-02", norm.EndDate)
	if err != nil {
		return norm, "End date must be YYYY-MM-DD."
	}
	todayDate := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC)
	if start.Before(todayDate) {
		return norm, "Start date cannot be in the past."
	}
	if end.Before(start) {
		return norm, "End date must be on or after the start date."
	}
	if end.Sub(start) > MaxCampaignDays*24*time.Hour {
		return norm, "Campaigns can run for at most 365 days."
	}

	norm.StartDate = start.Format("2006-01-02")
	norm.EndDate = end.Format("2006-01-02")
	return norm, ""
}

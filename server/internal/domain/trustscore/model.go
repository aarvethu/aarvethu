// Package trustscore implements the AARVETHU Score engine: a bounded, rolling,
// append-only penalty + earn-back ledger on top of the reward base
// (rating / completion / engagement / verification).
//
//	Final Score = clamp( ARVBase + SUM(active score events), 0, 100 )
//
// All weights, thresholds, caps and expiries are data-driven via
// system.app_config so Super Admin can retune them without a code deploy.
// The package never imports catalog/admissions; callers pass in the reward
// base they already compute, keeping the base formula single-owned.
package trustscore

import "strings"

// Event types (append-only catalog.college_score_events.event_type).
const (
	EventSeatUpdateStale         = "seat_update_stale"         // penalty
	EventSLABreach               = "sla_breach"                // penalty
	EventPaidApplicationRejected = "paid_application_rejected" // penalty
	EventAdmissionCancelled      = "admission_cancelled"       // penalty
	EventSeatUpdateStreak        = "seat_update_streak"        // earn-back
	EventSLAFastResponse         = "sla_fast_response"         // earn-back
	EventAdmissionSecured        = "admission_secured"         // earn-back
)

// Score zones (WS8 shield/battery indicator).
const (
	ZoneProtected      = "protected"       // >= 90
	ZoneStable         = "stable"          // 70–89
	ZoneNeedsAttention = "needs_attention" // 50–69
	ZoneAtRisk         = "at_risk"         // < 50
)

// PenaltyRule is one configurable penalty factor.
type PenaltyRule struct {
	Points           int `json:"points"`
	WarnHours        int `json:"warn_hours"`
	DeductHours      int `json:"deduct_hours"`
	RepeatDays       int `json:"repeat_days"`
	WeeklyCap        int `json:"weekly_cap"`
	SLAHours         int `json:"sla_hours"`
	WarnThreshold    int `json:"warn_threshold"`
	SuspendThreshold int `json:"suspend_threshold"`
	ExpiryDays       int `json:"expiry_days"`
}

// EarnRule is one configurable earn-back factor.
type EarnRule struct {
	Points     int `json:"points"`
	Cap        int `json:"cap"`
	ExpiryDays int `json:"expiry_days"`
}

// PenaltyConfig maps event type → penalty rule.
type PenaltyConfig map[string]PenaltyRule

// BonusConfig holds the seven V4.0 reward weights (sum 100) plus the
// earn-back factors.
type BonusConfig struct {
	SLAComplianceWeight       int      `json:"sla_compliance_weight"`
	AdmissionConversionWeight int      `json:"admission_conversion_weight"`
	LeadEngagementWeight      int      `json:"lead_engagement_weight"`
	LowCancellationsWeight    int      `json:"low_cancellations_weight"`
	ProfileEngagementWeight   int      `json:"profile_engagement_weight"`
	StudentFeedbackWeight     int      `json:"student_feedback_weight"`
	ProfileCompletenessWeight int      `json:"profile_completeness_weight"`
	SeatUpdateStreak          EarnRule `json:"seat_update_streak"`
	SLAFastResponse           EarnRule `json:"sla_fast_response"`
	AdmissionSecured          EarnRule `json:"admission_secured"`
}

// CycleConfig is the yearly cancellation-cycle reset date.
type CycleConfig struct {
	Month int `json:"month"`
	Day   int `json:"day"`
}

// SupportContact is shown to a suspended college.
type SupportContact struct {
	Email string `json:"email"`
	Phone string `json:"phone"`
}

// PayoutConfig is the college payout cycle length.
type PayoutConfig struct {
	Days int `json:"days"`
}

// GrowthLevel is one legacy college growth milestone (leads-keyed). Retained for
// append-only historical config compatibility; the portal payload is now driven
// by GrowthTier.
type GrowthLevel struct {
	Level  int    `json:"level"`
	Name   string `json:"name"`
	Min    int    `json:"min"`
	Unlock string `json:"unlock"`
}

// GrowthTier is one admissions-gated growth tier (user-directed 2026-09-27):
// reaching Min confirmed admissions auto-grants Credits once; a college may pay
// PriceInr (internal mock gateway) to skip to the next tier immediately.
type GrowthTier struct {
	Level    int    `json:"level"`
	Key      string `json:"key"`
	Name     string `json:"name"`
	Min      int    `json:"min"`
	Credits  int    `json:"credits"`
	PriceInr int    `json:"price_inr"`
	Unlock   string `json:"unlock"`
}

// Rules is the fully-parsed scoring configuration. Lowercase JSON tags keep
// the portal payload contract aligned with the web client's ScoringRules
// interface (`scoring_rules.penalties` / `.bonuses` / `.support`).
type Rules struct {
	Penalties   PenaltyConfig  `json:"penalties"`
	Bonuses     BonusConfig    `json:"bonuses"`
	Cycle       CycleConfig    `json:"cycle"`
	Support     SupportContact `json:"support"`
	Payout      PayoutConfig   `json:"payout"`
	Growth      []GrowthLevel  `json:"growth"`
	GrowthTiers []GrowthTier   `json:"growth_tiers"`
}

// DefaultRules mirrors the migration 052 seed. Used as a fallback when the
// config cannot be loaded (e.g. cold cache) so scoring never hard-fails.
func DefaultRules() Rules {
	return Rules{
		Penalties: PenaltyConfig{
			EventSeatUpdateStale:         {Points: 2, WarnHours: 48, DeductHours: 72, RepeatDays: 7, WeeklyCap: 10, ExpiryDays: 90},
			EventSLABreach:               {Points: 1, SLAHours: 24, WeeklyCap: 10, ExpiryDays: 90},
			EventPaidApplicationRejected: {Points: 2, WeeklyCap: 6, ExpiryDays: 90},
			EventAdmissionCancelled:      {Points: 10, WarnThreshold: 8, SuspendThreshold: 10, ExpiryDays: 90},
		},
		Bonuses: BonusConfig{
			SLAComplianceWeight:       25,
			AdmissionConversionWeight: 20,
			LeadEngagementWeight:      15,
			LowCancellationsWeight:    15,
			ProfileEngagementWeight:   10,
			StudentFeedbackWeight:     10,
			ProfileCompletenessWeight: 5,
			SeatUpdateStreak:          EarnRule{Points: 2, Cap: 6, ExpiryDays: 90},
			SLAFastResponse:           EarnRule{Points: 1, Cap: 5, ExpiryDays: 90},
			AdmissionSecured:          EarnRule{Points: 5, ExpiryDays: 365},
		},
		Cycle:   CycleConfig{Month: 1, Day: 1},
		Support: SupportContact{Email: "support@aarvethu.com", Phone: "+91-XXXXXXXXXX"},
		Payout:  PayoutConfig{Days: 7},
		Growth: []GrowthLevel{
			{Level: 1, Name: "Starter", Min: 10, Unlock: "Standard listing"},
			{Level: 2, Name: "Rising", Min: 100, Unlock: "Enhanced search visibility"},
			{Level: 3, Name: "Premium", Min: 1000, Unlock: "Priority search placement"},
			{Level: 4, Name: "Elite", Min: 10000, Unlock: "Top visibility + priority support"},
		},
		GrowthTiers: []GrowthTier{
			{Level: 1, Key: "basic", Name: "Basic", Min: 0, Credits: 10, PriceInr: 0, Unlock: "Standard listing"},
			{Level: 2, Key: "standard", Name: "Standard", Min: 100, Credits: 100, PriceInr: 999, Unlock: "Enhanced search visibility"},
			{Level: 3, Key: "advanced", Name: "Advanced", Min: 1000, Credits: 1000, PriceInr: 4999, Unlock: "Priority search placement"},
			{Level: 4, Key: "premium", Name: "Premium", Min: 10000, Credits: 10000, PriceInr: 24999, Unlock: "Top visibility + priority support"},
		},
	}
}

// Penalty returns the rule for a penalty event type.
func (r Rules) Penalty(eventType string) PenaltyRule {
	if rule, ok := r.Penalties[eventType]; ok {
		return rule
	}
	return DefaultRules().Penalties[eventType]
}

// Event is one active (or historical) score ledger row.
type Event struct {
	ID          string `json:"id"`
	EventType   string `json:"event_type"`
	Weight      int    `json:"weight"`
	Description string `json:"description"`
	RelatedType string `json:"related_type,omitempty"`
	RelatedID   string `json:"related_id,omitempty"`
	CreatedAt   string `json:"created_at"`
	ExpiresAt   string `json:"expires_at"`
}

// Health is the score breakdown for the college portal.
type Health struct {
	Score     int     `json:"score"`
	Base      int     `json:"base"`
	Zone      string  `json:"zone"`
	Penalties []Event `json:"penalties"`
	Bonuses   []Event `json:"bonuses"`
}

// Zone classifies a final score into a shield/battery zone.
func Zone(score int) string {
	switch {
	case score >= 90:
		return ZoneProtected
	case score >= 70:
		return ZoneStable
	case score >= 50:
		return ZoneNeedsAttention
	default:
		return ZoneAtRisk
	}
}

// ZoneLabel is the human-readable zone name.
func ZoneLabel(zone string) string {
	switch zone {
	case ZoneProtected:
		return "Protected"
	case ZoneStable:
		return "Stable"
	case ZoneNeedsAttention:
		return "Needs Attention"
	case ZoneAtRisk:
		return "At Risk"
	}
	return strings.Title(zone)
}

// Clamp bounds a score to [0, 100].
func Clamp(score int) int {
	if score < 0 {
		return 0
	}
	if score > 100 {
		return 100
	}
	return score
}

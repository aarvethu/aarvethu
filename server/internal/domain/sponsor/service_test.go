package sponsor

import (
	"context"
	"strings"
	"testing"
	"time"
)

// TestTopUpBounds verifies the client-facing top-up bounds are enforced before
// the gateway/credits services are touched (nil deps would panic otherwise).
func TestTopUpBounds(t *testing.T) {
	svc := NewService(NewRepository(), nil, nil, nil)
	for _, amount := range []int{MinTopUp - 1, MaxTopUp + 1, 0, -10} {
		if _, err := svc.TopUp(context.Background(), nil, "user", "college", amount); err == nil {
			t.Fatalf("expected amount %d to be rejected", amount)
		}
	}
}

func TestTopUpBoundaryConstants(t *testing.T) {
	if MinTopUp != 2000 || MaxTopUp != 10000 {
		t.Fatalf("unexpected top-up bounds: %d..%d (must match the ₹2,000 minimum credit purchase)", MinTopUp, MaxTopUp)
	}
}

func TestCampaignConstantsMatchSQL(t *testing.T) {
	if MinCampaignBudget != 50 || MaxCampaignBudget != 1000000 || MaxCampaignDays != 365 {
		t.Fatalf("unexpected campaign bounds: %d..%d / %d days", MinCampaignBudget, MaxCampaignBudget, MaxCampaignDays)
	}
	if len(Placements) != 5 {
		t.Fatalf("expected the 5 AY 2027–28 ad products, got %v", Placements)
	}
	for _, p := range []string{
		"sponsored_search", "course_promotion", "regional_promotion",
		"homepage_featured", "premium_homepage_banner",
	} {
		if !ValidPlacement(p) {
			t.Errorf("placement %q must be valid", p)
		}
	}
	// The three V16 placements stay readable for stored campaigns and are
	// never newly creatable.
	for _, p := range LegacyPlacements {
		if ValidPlacement(p) {
			t.Errorf("legacy placement %q must not be creatable", p)
		}
	}
	if ValidPlacement("sidebar") {
		t.Error("unknown placement must be rejected")
	}
	for _, a := range []string{"pause", "resume", "cancel"} {
		if !ValidCampaignAction(a) {
			t.Errorf("action %q must be valid", a)
		}
	}
	if ValidCampaignAction("approve") {
		t.Error("approve is a staff moderation action, not a college action")
	}
}

func TestNormalizeCampaignInput(t *testing.T) {
	today := time.Date(2026, 12, 10, 0, 0, 0, 0, time.UTC)
	valid := CreateCampaignRequest{
		Name:          "  December UG push  ",
		Placement:     "sponsored_search",
		TargetState:   " Karnataka ",
		TargetCourse:  " B.Tech CSE ",
		BudgetCredits: 500,
		StartDate:     "2026-12-10",
		EndDate:       "2027-01-10",
	}

	got, problem := NormalizeCampaignInput(valid, today)
	if problem != "" {
		t.Fatalf("valid campaign rejected: %s", problem)
	}
	if got.Name != "December UG push" || got.Placement != "sponsored_search" ||
		got.TargetState != "Karnataka" || got.TargetCourse != "B.Tech CSE" {
		t.Fatalf("input was not trimmed: %+v", got)
	}

	cases := []struct {
		name   string
		mutate func(*CreateCampaignRequest)
		want   string
	}{
		{"short name", func(c *CreateCampaignRequest) { c.Name = " A " }, "name"},
		{"long name", func(c *CreateCampaignRequest) { c.Name = strings.Repeat("a", 121) }, "name"},
		{"bad placement", func(c *CreateCampaignRequest) { c.Placement = "sidebar" }, "placement"},
		{"legacy placement", func(c *CreateCampaignRequest) { c.Placement = "search_top" }, "placement"},
		{"low budget", func(c *CreateCampaignRequest) { c.BudgetCredits = MinCampaignBudget - 1 }, "budget"},
		{"high budget", func(c *CreateCampaignRequest) { c.BudgetCredits = MaxCampaignBudget + 1 }, "budget"},
		{"long audience", func(c *CreateCampaignRequest) { c.TargetState = strings.Repeat("x", 81) }, "audience"},
		{"bad start", func(c *CreateCampaignRequest) { c.StartDate = "10-12-2026" }, "start"},
		{"bad end", func(c *CreateCampaignRequest) { c.EndDate = "not-a-date" }, "end"},
		{"past start", func(c *CreateCampaignRequest) { c.StartDate = "2026-12-09" }, "past"},
		{"end before start", func(c *CreateCampaignRequest) { c.EndDate = "2026-12-09" }, "start date"},
		{"too long", func(c *CreateCampaignRequest) {
			c.StartDate = "2026-12-10"
			c.EndDate = "2028-01-01"
		}, "365"},
	}
	for _, tc := range cases {
		in := valid
		tc.mutate(&in)
		_, problem := NormalizeCampaignInput(in, today)
		if problem == "" {
			t.Errorf("%s: expected rejection", tc.name)
			continue
		}
		if !strings.Contains(strings.ToLower(problem), tc.want) {
			t.Errorf("%s: problem %q does not mention %q", tc.name, problem, tc.want)
		}
	}
}

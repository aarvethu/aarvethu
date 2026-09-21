package guide

import (
	"strings"
	"testing"
)

func TestLegalCRMStageTransitions(t *testing.T) {
	allowed := [][2]string{{"new", "contacted"}, {"contacted", "profile"}, {"profile", "forms"}, {"forms", "submitted"}, {"submitted", "payment_pending"}, {"payment_pending", "locked"}, {"locked", "won"}}
	for _, transition := range allowed {
		if !legalStages[transition[0]][transition[1]] {
			t.Fatalf("expected %s -> %s to be legal", transition[0], transition[1])
		}
	}
	if legalStages["new"]["won"] || legalStages["won"]["new"] {
		t.Fatal("illegal CRM stage jump was accepted")
	}
}

func TestEscrowDecisionMatrix(t *testing.T) {
	tests := []struct {
		event, status, action string
		fee                   int
		ok                    bool
	}{
		{"request", "none", "hold", 75, true},
		{"accept", "held", "none", 75, true},
		{"reject", "held", "refund", 75, true},
		{"cancel", "held", "refund", 75, true},
		{"complete", "held", "capture", 75, true},
		{"complete", "captured", "capture", 75, false},
		{"reject", "refunded", "refund", 75, false},
		{"request", "none", "none", 0, true},
	}
	for _, tt := range tests {
		action, ok := escrowDecision(tt.event, tt.status, tt.fee)
		if action != tt.action || ok != tt.ok {
			t.Errorf("%s/%s/%d: got (%s,%v), want (%s,%v)", tt.event, tt.status, tt.fee, action, ok, tt.action, tt.ok)
		}
	}
}

func TestGuideInputValidationBounds(t *testing.T) {
	experience := 81
	if validateProfilePatch(GuideProfilePatch{ExperienceYears: &experience}) == nil {
		t.Fatal("expected out-of-range experience to fail")
	}
	fee := 100001
	if validateProfilePatch(GuideProfilePatch{GuidanceFeeDefault: &fee}) == nil {
		t.Fatal("expected out-of-range fee to fail")
	}
	validGuide := "ffff6666-0000-0000-0000-000000000006"
	if validateGuidanceInput(validGuide, GuidanceRequestInput{StudentNote: strings.Repeat("x", 1001)}) == nil {
		t.Fatal("expected oversized guidance note to fail")
	}
}

func TestLeadMaskFormatting(t *testing.T) {
	lead, err := scanLead(scanRowStub{values: []any{
		"lead", "student", "Student", "3210", "City", "college", "College", "", "", "college_card", "standard", "open", 25, false, "now", "later",
	}})
	if err != nil {
		t.Fatal(err)
	}
	if lead.MaskedMobile != "••••••3210" {
		t.Fatalf("unexpected mask %q", lead.MaskedMobile)
	}
}

type scanRowStub struct{ values []any }

func (s scanRowStub) Scan(dest ...any) error {
	for i := range dest {
		switch target := dest[i].(type) {
		case *string:
			*target = s.values[i].(string)
		case *int:
			*target = s.values[i].(int)
		case *bool:
			*target = s.values[i].(bool)
		}
	}
	return nil
}

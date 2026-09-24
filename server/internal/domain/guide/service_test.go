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

func TestGuideInputValidationBounds(t *testing.T) {
	experience := 81
	if validateProfilePatch(GuideProfilePatch{ExperienceYears: &experience}) == nil {
		t.Fatal("expected out-of-range experience to fail")
	}
	fee := 100001
	if validateProfilePatch(GuideProfilePatch{GuidanceFeeDefault: &fee}) == nil {
		t.Fatal("expected out-of-range fee to fail")
	}
	validCollege := "ffff6666-0000-0000-0000-000000000006"
	if validateGuidanceInput(GuidanceRequestInput{CollegeID: validCollege, StudentNote: strings.Repeat("x", 1001)}) == nil {
		t.Fatal("expected oversized guidance note to fail")
	}
	if validateGuidanceInput(GuidanceRequestInput{CollegeID: "not-a-uuid"}) == nil {
		t.Fatal("expected invalid college id to fail")
	}
	if err := validateGuidanceInput(GuidanceRequestInput{CollegeID: validCollege, StudentNote: "help me"}); err != nil {
		t.Fatalf("expected valid guidance input, got %v", err)
	}
}

func TestLeadMaskFormatting(t *testing.T) {
	lead, err := scanLead(scanRowStub{values: []any{
		"lead", "student", "Student", "3210", "City", "college", "College", "", "", "college_card", "standard", "open", 25, "", "", false, "now", "later",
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

package guide

import (
	"context"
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

func TestManualWonConversionRequiresVerifiedAdmission(t *testing.T) {
	if checkConversionTransition("won", true) != nil {
		t.Fatal("verified conversion should allow won")
	}
	err := checkConversionTransition("won", false)
	if err == nil {
		t.Fatal("manual won without a verified admission must be refused")
	}
	if checkConversionTransition("lost", false) != nil {
		t.Fatal("lost should not require a verified admission")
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

// TestLandingRequestValidationBounds pins the anonymous capture field rules and
// the honeypot no-op. The repo call is never reached for an invalid/honeypot
// input, so a bare Service with a nil repo exercises the validation path.
func TestLandingRequestValidationBounds(t *testing.T) {
	s := &Service{}
	ctx := context.Background()

	if got, err := s.CaptureLandingRequest(ctx, nil, LandingRequestInput{Mobile: "12345", Name: "Asha", Email: "a@b.co"}); err == nil || got != nil {
		t.Fatal("expected invalid mobile to fail")
	}
	if got, err := s.CaptureLandingRequest(ctx, nil, LandingRequestInput{Mobile: "9876543210", Name: "  ", Email: "a@b.co"}); err == nil || got != nil {
		t.Fatal("expected blank name to fail")
	}
	if got, err := s.CaptureLandingRequest(ctx, nil, LandingRequestInput{Mobile: "9876543210", Name: "Asha", Email: "not-an-email"}); err == nil || got != nil {
		t.Fatal("expected invalid email to fail")
	}
	if got, err := s.CaptureLandingRequest(ctx, nil, LandingRequestInput{Mobile: "9876543210", Name: "Asha", Email: "a@b.co", Message: strings.Repeat("x", 1001)}); err == nil || got != nil {
		t.Fatal("expected oversized message to fail")
	}
	if got, err := s.CaptureLandingRequest(ctx, nil, LandingRequestInput{Mobile: "9876543210", Name: "Asha", Email: "a@b.co", CollegeID: "not-a-uuid"}); err == nil || got != nil {
		t.Fatal("expected invalid college id to fail")
	}
	// Honeypot: a non-empty website is a benign success with no write and no repo call.
	got, err := s.CaptureLandingRequest(ctx, nil, LandingRequestInput{Website: "http://spam"})
	if err != nil || got == nil || got.Created {
		t.Fatalf("honeypot should return a benign non-created capture, got %+v err=%v", got, err)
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

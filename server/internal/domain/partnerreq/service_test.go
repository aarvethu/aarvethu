package partnerreq

import (
	"context"
	"strings"
	"testing"
)

// TestCaptureHoneypotIsBenign pins the bot-filter contract: a filled honeypot
// returns a non-persisting success and never reaches the database (nil tx is
// safe), so a bot cannot distinguish the outcome from a real submit.
func TestCaptureHoneypotIsBenign(t *testing.T) {
	s := NewService(NewRepository())
	got, err := s.Capture(context.Background(), nil, CreateInput{Trap: "http://spam"})
	if err != nil {
		t.Fatalf("honeypot returned error %v, want benign success", err)
	}
	if got == nil || got.Created || got.ID != "" {
		t.Fatalf("honeypot = %+v, want non-created empty result", got)
	}
}

// TestCaptureValidationRejectsBadInput pins the field validation that runs
// before any database write (the same nil-tx safety as the honeypot test).
func TestCaptureValidationRejectsBadInput(t *testing.T) {
	s := NewService(NewRepository())
	cases := []struct {
		name string
		in   CreateInput
	}{
		{"bad kind", CreateInput{Kind: "vendor", Name: "Asha", Email: "a@b.co"}},
		{"missing name", CreateInput{Kind: "guide", Name: "  ", Email: "a@b.co"}},
		{"long name", CreateInput{Kind: "guide", Name: strings.Repeat("x", 121), Email: "a@b.co"}},
		{"bad email", CreateInput{Kind: "guide", Name: "Asha", Email: "not-an-email"}},
		// Institutional-email policy (2026-10-16): the learning and career
		// tracks represent an organisation, so a free-mail contact is rejected.
		{"freemail learning", CreateInput{Kind: "learning", Name: "Asha", Email: "asha@gmail.com"}},
		{"freemail career", CreateInput{Kind: "career", Name: "Asha", Email: "asha@yahoo.com"}},
		{"bad phone", CreateInput{Kind: "guide", Name: "Asha", Email: "a@b.co", Phone: "12345"}},
		{"long message", CreateInput{Kind: "guide", Name: "Asha", Email: "a@b.co", Message: strings.Repeat("x", 1001)}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := s.Capture(context.Background(), nil, tc.in)
			if err == nil || got != nil {
				t.Fatalf("Capture(%+v) = (%+v, %v), want validation error", tc.in, got, err)
			}
		})
	}
}

// TestListRejectsBadFilters pins the admin filter validation.
func TestListRejectsBadFilters(t *testing.T) {
	s := NewService(NewRepository())
	if _, err := s.List(context.Background(), nil, "vendor", ""); err == nil {
		t.Fatal("List with invalid kind: want error")
	}
	if _, err := s.List(context.Background(), nil, "", "unknown"); err == nil {
		t.Fatal("List with invalid status: want error")
	}
}
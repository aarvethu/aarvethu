package v4ops

import "testing"

func TestScrubNILAQuestionRedactsIdentity(t *testing.T) {
	cases := map[string]string{
		"mail me at Student.Name+demo@example.com": "mail me at [redacted]",
		"call +91 98765 43210 about my admission":  "call [redacted] about my admission",
		"my roll number is 1234567890":             "my roll number is [redacted]",
		"  Fee   refund\npolicy?  ":                "Fee refund policy?",
	}
	for in, want := range cases {
		if got := ScrubNILAQuestion(in); got != want {
			t.Errorf("ScrubNILAQuestion(%q) = %q, want %q", in, got, want)
		}
	}
	long := make([]rune, 700)
	for i := range long {
		long[i] = 'a'
	}
	if got := []rune(ScrubNILAQuestion(string(long))); len(got) != 500 {
		t.Errorf("long question length = %d, want 500", len(got))
	}
}

func TestGrievanceTransitions(t *testing.T) {
	allowed := [][2]string{
		{"open", "under_review"}, {"under_review", "escalated"}, {"under_review", "resolved"},
		{"escalated", "resolved"}, {"resolved", "closed"},
	}
	for _, p := range allowed {
		if !allowedGrievanceTransitions[p[0]][p[1]] {
			t.Errorf("expected %s -> %s allowed", p[0], p[1])
		}
	}
	denied := [][2]string{{"open", "escalated"}, {"closed", "open"}, {"resolved", "open"}}
	for _, p := range denied {
		if allowedGrievanceTransitions[p[0]][p[1]] {
			t.Errorf("expected %s -> %s denied", p[0], p[1])
		}
	}
}

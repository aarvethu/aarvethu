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

func TestNILALanguageSelection(t *testing.T) {
	cases := []struct {
		raw, question, want string
		ok                  bool
	}{
		{"", "fees refund?", "en", true},
		{"auto", "fees refund?", "en", true},
		{"auto", "கட்டணம் எவ்வளவு?", "ta", true},
		{"en", "fees refund?", "en", true},
		{"ta", "fees refund?", "ta", true},
		{"tanglish", "fees evlo?", "tanglish", true},
		{"hi", "fees?", "", false},
	}
	for _, c := range cases {
		got, ok := nilaResolveLanguage(c.raw, c.question)
		if got != c.want || ok != c.ok {
			t.Errorf("nilaResolveLanguage(%q, %q) = (%q, %v), want (%q, %v)", c.raw, c.question, got, ok, c.want, c.ok)
		}
	}
}

func TestNILASafetyOverrideCoversRaggingAbuseAndLanguages(t *testing.T) {
	inputs := []string{
		"seniors are ragging me in the hostel",
		"my roommate is threatening me",
		"I am being harassed every day",
		"I want to kill myself",
		"ராகிங் பண்றாங்க help",
		"ragging panranga, kaapaathunga",
		"மிரட்டுகிறார்கள்",
		"I am in danger right now",
	}
	for _, q := range inputs {
		if !nilaIsEmergency(q) {
			t.Errorf("nilaIsEmergency(%q) = false, want true", q)
		}
	}
	if nilaIsEmergency("what is the hostel fee?") {
		t.Error("nilaIsEmergency triggered on an ordinary question")
	}
	for _, lang := range []string{"en", "ta", "tanglish"} {
		ans := nilaEmergencyAnswer(lang)
		for _, want := range []string{"112", "1800-180-5522"} {
			if !containsString(ans, want) {
				t.Errorf("nilaEmergencyAnswer(%q) missing %q", lang, want)
			}
		}
	}
}

func containsString(haystack, needle string) bool {
	for i := 0; i+len(needle) <= len(haystack); i++ {
		if haystack[i:i+len(needle)] == needle {
			return true
		}
	}
	return false
}

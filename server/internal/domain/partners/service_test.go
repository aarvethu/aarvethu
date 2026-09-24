package partners

import "testing"

func TestKindValid(t *testing.T) {
	if !KindLearning.Valid() || !KindCareer.Valid() {
		t.Fatal("learning/career should be valid kinds")
	}
	if Kind("other").Valid() {
		t.Fatal("unknown kind should be invalid")
	}
}

func TestNormalizeWebsiteURL(t *testing.T) {
	cases := []struct {
		in      string
		want    string
		wantErr bool
	}{
		{"gardengreensenterprises.in", "https://gardengreensenterprises.in", false},
		{"https://www.hicoretech.in/", "https://www.hicoretech.in/", false},
		{"http://example.com", "http://example.com", false},
		{"  scoutedge.in  ", "https://scoutedge.in", false},
		{"", "", true},
		{"javascript:alert(1)", "", true},
	}
	for _, c := range cases {
		got, err := normalizeWebsiteURL(c.in)
		if c.wantErr {
			if err == nil {
				t.Fatalf("normalizeWebsiteURL(%q) expected error, got %q", c.in, got)
			}
			continue
		}
		if err != nil {
			t.Fatalf("normalizeWebsiteURL(%q) unexpected error: %v", c.in, err)
		}
		if got != c.want {
			t.Fatalf("normalizeWebsiteURL(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}

func TestValidateLogoDimensions(t *testing.T) {
	if err := validateLogoDimensions(800, 500); err != nil {
		t.Fatalf("800×500 should be valid: %v", err)
	}
	if err := validateLogoDimensions(640, 400); err != nil {
		t.Fatalf("640×400 should be valid: %v", err)
	}
	if err := validateLogoDimensions(320, 200); err == nil {
		t.Fatal("320×200 is below the minimum and should be rejected")
	}
	if err := validateLogoDimensions(800, 450); err == nil {
		t.Fatal("800×450 (16:9) is outside the 16:10 tolerance and should be rejected")
	}
}

func TestValidateTitle(t *testing.T) {
	if _, err := validateTitle("  Learning Partner A  "); err != nil {
		t.Fatalf("valid title rejected: %v", err)
	}
	if _, err := validateTitle("   "); err == nil {
		t.Fatal("empty title should be rejected")
	}
}

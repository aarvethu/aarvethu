package partners

import (
	"strings"
	"testing"
)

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
		{"  example.com  ", "https://example.com", false},
		{"", "", true},
		{"javascript:alert(1)", "", true},
		{"ftp://x.com", "", true},
		{"https://", "", true},
		{"exa mple.com", "", true},
		{"https://exa mple.com", "", true},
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

// TestNormalizeWebsiteURLHostMessage locks the host-less case to its named copy
// so the message an admin reads can never collapse back into the generic one.
func TestNormalizeWebsiteURLHostMessage(t *testing.T) {
	_, err := normalizeWebsiteURL("https://")
	if err == nil {
		t.Fatal("https:// with no host should be rejected")
	}
	if !strings.Contains(err.Error(), "host") {
		t.Fatalf("error should name the missing host, got %q", err.Error())
	}
	// A non-http(s) scheme must not be silently rewritten to https://ftp://…
	if _, err := normalizeWebsiteURL("ftp://x.com"); err == nil {
		t.Fatal("ftp:// scheme should be rejected, not prepended")
	}
}

func TestValidateLogoDimensions(t *testing.T) {
	valid := [][2]int{
		{800, 500},  // 16:10, the recommended upload
		{1672, 941}, // 16:9, the shipped founding-learning-01 seed
		{640, 400},  // 16:10, exactly the floor and the 049 DB CHECK
		{800, 450},  // 16:9, previously rejected under the 16:10-only gate
		{1000, 600}, // 5:3 (1.67), inside the band
		{900, 500},  // 1.80, upper edge of the band
	}
	for _, c := range valid {
		if err := validateLogoDimensions(c[0], c[1]); err != nil {
			t.Fatalf("%d×%d should be valid: %v", c[0], c[1], err)
		}
	}
	invalid := [][2]int{
		{320, 200},   // below the 640×400 floor
		{640, 360},   // 16:9 but below the height floor (the old, drifted gate)
		{800, 399},   // just under the height floor
		{1000, 900},  // 1.11, portrait-ish / nearly square
		{1000, 1000}, // square
		{1200, 1600}, // portrait
		{2000, 800},  // 2.5, extreme panorama
		{800, 700},   // 1.14, below the band
	}
	for _, c := range invalid {
		if err := validateLogoDimensions(c[0], c[1]); err == nil {
			t.Fatalf("%d×%d is outside the accepted band and should be rejected", c[0], c[1])
		}
	}
}

// TestValidateLogoDimensionsFloorMessage locks the floor to the error copy so
// the consts and the message an admin reads can never drift apart.
func TestValidateLogoDimensionsFloorMessage(t *testing.T) {
	err := validateLogoDimensions(640, 360)
	if err == nil {
		t.Fatal("640×360 should be rejected under the 640×400 floor")
	}
	if !strings.Contains(err.Error(), "640×400") {
		t.Fatalf("error should name the 640×400 floor, got %q", err.Error())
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

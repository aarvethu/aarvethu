package system

import (
	"strings"
	"testing"
)

func TestValidatePublish(t *testing.T) {
	long := strings.Repeat("a", 200)
	cases := []struct {
		name    string
		key     string
		raw     string
		sani    string
		version string
		date    string
		wantErr bool
	}{
		{"valid", "contact", "<p>" + long + "</p>", long, "1.1", "2026-10-13", false},
		{"unknown key", "internal_notes", long, long, "1.0", "2026-10-13", true},
		{"script rejected", "terms", "<script>alert(1)</script>" + long, long, "1.0", "2026-10-13", true},
		{"onclick rejected", "terms", `<p onclick="x">` + long + "</p>", long, "1.0", "2026-10-13", true},
		{"too short", "terms", "hi", "hi", "1.0", "2026-10-13", true},
		{"bad version", "terms", "<p>" + long + "</p>", long, "one", "2026-10-13", true},
		{"bad date", "terms", "<p>" + long + "</p>", long, "1.0", "13-10-2026", true},
		{"far future date", "terms", "<p>" + long + "</p>", long, "1.0", "2099-01-01", true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := ValidatePublish(tc.key, tc.raw, tc.sani, tc.version, tc.date)
			if (err != nil) != tc.wantErr {
				t.Fatalf("ValidatePublish() error = %v, wantErr %v", err, tc.wantErr)
			}
		})
	}
}

func TestSitePageKeysMatchAllowlist(t *testing.T) {
	if len(SitePageKeys) != len(legalDocTypes) {
		t.Fatalf("SitePageKeys has %d entries, legalDocTypes has %d", len(SitePageKeys), len(legalDocTypes))
	}
	for _, k := range SitePageKeys {
		if !legalDocTypes[k] {
			t.Errorf("SitePageKeys lists %q but the public read allowlist does not admit it", k)
		}
		if SitePageTitles[k] == "" || SitePageRoutes[k] == "" {
			t.Errorf("site page %q is missing a title or route", k)
		}
	}
}

func TestValidateCompanyProfile(t *testing.T) {
	ok := CompanyProfile{SupportEmail: "support@aarvethu.com", GrievanceEmail: "g@aarvethu.com", SupportPhone: "+91 88254 54486"}
	if err := ValidateCompanyProfile(ok); err != nil {
		t.Fatalf("valid profile rejected: %v", err)
	}
	bad := CompanyProfile{SupportEmail: "not-an-email"}
	if err := ValidateCompanyProfile(bad); err == nil {
		t.Fatal("malformed support email accepted")
	}
	empty := CompanyProfile{}
	if err := ValidateCompanyProfile(empty); err != nil {
		t.Fatalf("empty profile should be allowed: %v", err)
	}
}

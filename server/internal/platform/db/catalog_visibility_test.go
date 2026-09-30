package db

import (
	"strings"
	"testing"
)

// TestShouldWarnPublicCatalog pins the warning predicate behind the 2026-09-30b
// incident: a dark catalog is "verified colleges exist but zero are publicly
// visible". An empty platform (0,0) and a partially-hidden catalog (public > 0)
// must stay quiet; only the (verified>0, public=0) state is the silent disaster
// the boot warning exists to surface.
func TestShouldWarnPublicCatalog(t *testing.T) {
	cases := []struct {
		name     string
		verified int
		public   int
		want     bool
	}{
		{"no colleges at all", 0, 0, false},
		{"healthy catalog", 4, 4, false},
		{"partially hidden", 4, 3, false},
		{"verified but all hidden", 4, 0, true},
		{"single verified and hidden", 1, 0, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := ShouldWarnPublicCatalog(tc.verified, tc.public); got != tc.want {
				t.Errorf("ShouldWarnPublicCatalog(%d, %d) = %v, want %v",
					tc.verified, tc.public, got, tc.want)
			}
		})
	}
}

// TestDarkCatalogRemediationHintIsExecutable pins the dark-catalog runbook: an
// operator copying it must reach a working fix and not mistake stale caches for
// a failed one. It must name the condition, the hidden colleges with their
// completion, the triage SQL, `cd server`, `--apply-pending`, `--confirm-host=`,
// the cache caveat, and the /healthz + /api/colleges smoke checks.
func TestDarkCatalogRemediationHintIsExecutable(t *testing.T) {
	hidden := []HiddenCollege{
		{Name: "Sundaram Arts & Science College", CompletionPercent: 38},
		{Name: "Meridian Institute of Technology", CompletionPercent: 92},
	}
	hint := DarkCatalogRemediationHint(4, 0, hidden)
	for _, want := range []string{
		"public catalog is dark",
		"4 verified college(s) exist but 0 clear the 100% completion gate",
		"Sundaram Arts & Science College",
		"Meridian Institute of Technology",
		"38%",
		"92%",
		"partner_status = 'verified'",
		"cd server",
		"--confirm-host=",
		"--apply-pending",
		"cache caveat",
		"/healthz",
		"/api/colleges/stats",
	} {
		if !strings.Contains(hint, want) {
			t.Errorf("DarkCatalogRemediationHint missing %q:\n%s", want, hint)
		}
	}

	// An empty hidden list (e.g. the query failed) must still produce a usable
	// runbook, not a panic or a bare string.
	empty := DarkCatalogRemediationHint(1, 0, nil)
	for _, want := range []string{"public catalog is dark", "--apply-pending", "/healthz"} {
		if !strings.Contains(empty, want) {
			t.Errorf("DarkCatalogRemediationHint(nil hidden) missing %q:\n%s", want, empty)
		}
	}
	if strings.Contains(empty, "hidden verified colleges (completion_percent < 100):") {
		t.Errorf("DarkCatalogRemediationHint(nil hidden) should not print an empty hidden header:\n%s", empty)
	}
}

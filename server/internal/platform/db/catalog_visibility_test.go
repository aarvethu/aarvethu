package db

import "testing"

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

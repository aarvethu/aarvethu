package identity

import (
	"errors"
	"testing"
)

// TestGoogleLinkErrorMapping pins the fn_link_google_sub outcome contract
// (migration 088). Outcome 2 ("already a different Google account") must map to
// ErrGoogleLinked so the identity service returns its existing 403; the success
// outcomes 0 (linked now) and 1 (already this same account) must map to nil.
// Before 088 this case was inferred from RowsAffected()==0, which a denied UPDATE
// under non-owner RLS also produced — a phantom 403.
func TestGoogleLinkErrorMapping(t *testing.T) {
	cases := []struct {
		code int
		want error
	}{
		{googleLinkLinked, nil},
		{googleLinkAlreadySame, nil},
		{googleLinkAlreadyOther, ErrGoogleLinked},
		{42, nil}, // unknown codes are not a link conflict
	}
	for _, tc := range cases {
		if got := googleLinkError(tc.code); !errors.Is(got, tc.want) {
			t.Errorf("googleLinkError(%d) = %v, want %v", tc.code, got, tc.want)
		}
	}
}

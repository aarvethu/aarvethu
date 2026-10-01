package admin

import (
	"regexp"
	"testing"
)

func TestGenerateCollegePassword(t *testing.T) {
	password, err := generateCollegePassword()
	if err != nil {
		t.Fatal(err)
	}
	if len(password) != 14 {
		t.Fatalf("length = %d, want 14", len(password))
	}
	if !regexp.MustCompile(`[A-Za-z]`).MatchString(password) {
		t.Fatal("password has no letter")
	}
	if !regexp.MustCompile(`[0-9]`).MatchString(password) {
		t.Fatal("password has no digit")
	}
}

// TestClampAuditLimit pins the audit-log page-size clamp: default 100 for a
// non-positive value, hard cap 500, pass-through otherwise. A query param must
// never let a caller ask for an unbounded page.
func TestClampAuditLimit(t *testing.T) {
	cases := map[int]int{
		-1:   100,
		0:    100,
		1:    1,
		100:  100,
		500:  500,
		501:  500,
		9999: 500,
	}
	for in, want := range cases {
		if got := clampAuditLimit(in); got != want {
			t.Errorf("clampAuditLimit(%d) = %d, want %d", in, got, want)
		}
	}
}

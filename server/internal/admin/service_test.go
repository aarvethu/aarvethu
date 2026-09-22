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

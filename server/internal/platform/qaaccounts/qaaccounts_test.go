package qaaccounts

import "testing"

func TestAllowlistIsClosed(t *testing.T) {
	if len(Emails) != 5 || len(Phones) != 3 {
		t.Fatalf("allowlist size changed: %d emails, %d phones", len(Emails), len(Phones))
	}
	for _, email := range Emails {
		if !IsEmail(email) {
			t.Fatalf("%s missing from email allowlist", email)
		}
	}
	for _, phone := range Phones {
		if !IsPhone(phone) {
			t.Fatalf("%s missing from phone allowlist", phone)
		}
	}
}

func TestEmailMatching(t *testing.T) {
	cases := []struct {
		email string
		want  bool
	}{
		{"student.test@aarvethu.local", true},
		{" Student.Test@AARVETHU.local ", true},
		{"registrar@testcollege.edu.in", true},
		{"someone@gmail.com", false},
		{"student.test@aarvethu.local.evil.com", false},
		{"", false},
	}
	for _, c := range cases {
		if got := IsEmail(c.email); got != c.want {
			t.Errorf("IsEmail(%q) = %v, want %v", c.email, got, c.want)
		}
	}
}

func TestPhoneMatching(t *testing.T) {
	cases := []struct {
		phone string
		want  bool
	}{
		{"9000000001", true},
		{"+91 90000 00001", true},
		{"09000000002", true},
		{"9000000009", false},
		{"9111111111", false},
		{"", false},
	}
	for _, c := range cases {
		if got := IsPhone(c.phone); got != c.want {
			t.Errorf("IsPhone(%q) = %v, want %v", c.phone, got, c.want)
		}
	}
}

package identity

import "testing"

// The email-OTP generate/hash/consume lifecycle now lives in the web client
// (Vercel + Nodemailer, user-directed 2026-10-11). The server keeps only the
// trusted session mint, so the former OTP/mailer unit tests are gone with it.

func TestNameFromEmail(t *testing.T) {
	cases := map[string]string{
		"jane.doe@example.com": "Jane doe",
		"student@example.com":  "Student",
		"@example.com":         "Student",
	}
	for in, want := range cases {
		if got := nameFromEmail(in); got != want {
			t.Errorf("nameFromEmail(%q) = %q, want %q", in, got, want)
		}
	}
}

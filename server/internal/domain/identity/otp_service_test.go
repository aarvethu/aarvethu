package identity

import (
	"context"
	"regexp"
	"testing"

	"github.com/aarvethu/server/internal/platform/config"
)

func TestRandomDigits(t *testing.T) {
	for _, n := range []int{4, 6, 8} {
		got := RandomDigits(n)
		if len(got) != n {
			t.Fatalf("RandomDigits(%d) length = %d, want %d", n, len(got), n)
		}
		if !regexp.MustCompile(`^\d+$`).MatchString(got) {
			t.Fatalf("RandomDigits(%d) = %q, want digits", n, got)
		}
	}
}

func TestHashOTPIsStableAndHex(t *testing.T) {
	a := hashOTP("123456")
	b := hashOTP("123456")
	if a != b {
		t.Fatalf("hashOTP not stable: %q != %q", a, b)
	}
	if hashOTP("123456") == hashOTP("654321") {
		t.Fatal("distinct codes hashed equal")
	}
	if len(a) != 64 {
		t.Fatalf("hashOTP length = %d, want 64 hex chars", len(a))
	}
}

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

func TestNewMailerSelection(t *testing.T) {
	if _, ok := NewMailer(config.EmailConfig{}).(devLogMailer); !ok {
		t.Fatal("NewMailer with no SMTP host should return devLogMailer")
	}
	if _, ok := NewMailer(config.EmailConfig{SMTPHost: "smtp.example.com"}).(*smtpMailer); !ok {
		t.Fatal("NewMailer with SMTP host should return smtpMailer")
	}
}

// captureMailer records the last code so RequestEmailOTP's delivery step is
// testable without a live DB or SMTP relay.
type captureMailer struct {
	email string
	code  string
}

func (c *captureMailer) SendOTP(_ context.Context, email, code string) error {
	c.email, c.code = email, code
	return nil
}

func TestSetMailerOverride(t *testing.T) {
	s := &Service{emailCfg: config.EmailConfig{OTPEnabled: true, OTPLength: 6}}
	m := &captureMailer{}
	s.SetMailer(m)
	if s.mailer != m {
		t.Fatal("SetMailer did not override the mailer")
	}
}

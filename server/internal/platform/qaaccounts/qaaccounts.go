// Package qaaccounts owns the visual-QA account allowlist (user-directed
// 2026-12-06).
//
// The five accounts below are the ones seeded by scripts/seed_dev_roles.sql and
// cmd/seeddev. In production the global OTP mock stays off; when
// QA_TEST_ACCOUNTS_ENABLED=true the OTP dev code (123456) is accepted ONLY for
// these exact normalized emails/phones, so a real user's account never gets a
// weaker verification path.
//
// Keep this list in sync with server/scripts/seed_dev_roles.sql and
// client/web/src/lib/otp/qa-accounts.ts — the three files must name the same
// accounts.
package qaaccounts

import "strings"

// Emails is the closed allowlist of QA test accounts (normalized: lower-case).
var Emails = []string{
	"student.test@aarvethu.local",
	"guide.test@aarvethu.local",
	"registrar@testcollege.edu.in",
	"support.test@aarvethu.local",
	"admin.test@aarvethu.local",
}

// Phones is the closed allowlist of QA test mobiles (10-digit, India).
var Phones = []string{"9000000001", "9000000002", "9000000003"}

// NormalizeEmail lower-cases and trims an email for allowlist comparison.
func NormalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

// NormalizePhone reduces an Indian mobile to its 10 significant digits:
// "+91 90000 00001" → "9000000001". Anything that is not 10 digits after
// stripping a +91 / 0 prefix is returned as-is (and so never matches).
func NormalizePhone(phone string) string {
	digits := strings.NewReplacer(" ", "", "-", "", "(", "", ")", "").Replace(strings.TrimSpace(phone))
	if i := strings.IndexByte(digits, '+'); i == 0 {
		digits = digits[1:]
	}
	if strings.HasPrefix(digits, "91") && len(digits) == 12 {
		digits = digits[2:]
	} else if strings.HasPrefix(digits, "0") && len(digits) == 11 {
		digits = digits[1:]
	}
	return digits
}

// IsEmail reports whether raw is an allowlisted QA email.
func IsEmail(raw string) bool {
	want := NormalizeEmail(raw)
	for _, e := range Emails {
		if e == want {
			return true
		}
	}
	return false
}

// IsPhone reports whether raw is an allowlisted QA mobile.
func IsPhone(raw string) bool {
	want := NormalizePhone(raw)
	for _, p := range Phones {
		if p == want {
			return true
		}
	}
	return false
}

package qaaccounts

import (
	"os"
	"strings"
	"testing"
)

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

// TestSeedScriptStaysEmailIdempotent pins the 2026-12-06 production failure:
// the users upsert conflicted on the fixed id only, so one pre-existing QA
// email that carried a different UUID (a /register row the seed had to adopt)
// aborted the whole run on uk_users_email and four of the five accounts never
// landed — every partner/staff login then answered "not_registered".
func TestSeedScriptStaysEmailIdempotent(t *testing.T) {
	seed := readScript(t, "../../../scripts/seed_dev_roles.sql")
	for _, email := range Emails {
		if !strings.Contains(seed, email) {
			t.Errorf("seed_dev_roles.sql is missing allowlisted account %s", email)
		}
	}
	if strings.Contains(seed, "ON CONFLICT (id) DO UPDATE SET\n  email = EXCLUDED.email") {
		t.Error("users upsert conflicts on id again; a pre-existing row with another UUID aborts the seed")
	}
	if !strings.Contains(seed, "WHERE NOT EXISTS (SELECT 1 FROM platform.users u WHERE u.email = v.email)") {
		t.Error("users insert is no longer guarded by email")
	}
	if !strings.Contains(seed, "SELECT id FROM qa_ids WHERE key = 'student'") {
		t.Error("dependent rows no longer resolve the adopted account id through qa_ids")
	}

	cleanup := readScript(t, "../../../scripts/cleanup_qa_accounts.sql")
	users := strings.Index(cleanup, "DELETE FROM platform.users")
	college := strings.Index(cleanup, "DELETE FROM catalog.colleges")
	if users < 0 || college < 0 || users > college {
		t.Error("cleanup must delete platform.users before catalog.colleges (fk_users_college_id is NO ACTION)")
	}
}

func readScript(t *testing.T, path string) string {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read %s: %v", path, err)
	}
	return string(b)
}

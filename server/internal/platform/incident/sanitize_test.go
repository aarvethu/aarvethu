package incident

import (
	"strings"
	"testing"
)

func TestSanitizeRedactsSensitiveValues(t *testing.T) {
	cases := []struct {
		name string
		in   string
		want string
	}{
		{"email", "failed for student@example.com", "failed for <email>"},
		{"indian mobile", "otp sent to +91 98765 43210", "otp sent to <mobile>"},
		{"jwt", "token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc123", "token <jwt>"},
		{"bearer", "Authorization: Bearer abcDEF123", "Authorization: Bearer <redacted>"},
		{"query token", "GET /x?token=secretvalue&a=1", "GET /x?token=<redacted>&a=1"},
		{"cookie", "aarvethu_at=abc.def.ghi; other=1", "aarvethu_at=<redacted>; other=1"},
		{"dsn", "connect postgres://user:pass@host/db failed", "connect postgres://<redacted> failed"},
		{"ansi", "\x1b[31merror\x1b[0m", "error"},
		{"long digits", "account 123456789012 invalid", "account <digits> invalid"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := Sanitize(tc.in); got != tc.want {
				t.Fatalf("Sanitize(%q) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}

func TestSanitizeTruncatesMessage(t *testing.T) {
	long := strings.Repeat("x", maxMessageBytes+100)
	e := &Entry{ErrorMessage: long, StackTrace: long}
	SanitizeEntry(e)
	if !strings.HasSuffix(e.ErrorMessage, "[truncated]") {
		t.Fatalf("expected truncated message, got len=%d", len(e.ErrorMessage))
	}
	if len(e.StackTrace) > maxStackBytes+32 {
		t.Fatalf("stack not capped: %d", len(e.StackTrace))
	}
}

func TestMaskIP(t *testing.T) {
	if got := MaskIP("203.0.113.42"); got != "203.0.x.x" {
		t.Fatalf("MaskIP v4 = %q", got)
	}
	if got := MaskIP("2001:db8::1"); got != "2001:db8::x" {
		t.Fatalf("MaskIP v6 = %q", got)
	}
}

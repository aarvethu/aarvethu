package incident

import (
	"regexp"
	"strings"
)

// maxMessageBytes bounds a stored error message; maxStackBytes bounds a stack.
const (
	maxMessageBytes = 4 * 1024
	maxStackBytes   = 16 * 1024
)

// Sanitisation is authoritative: even a client-reported body is re-redacted
// server-side. Patterns are ordered most-specific first.
var (
	reANSI     = regexp.MustCompile(`\x1b\[[0-9;]*[A-Za-z]`)
	reEmail    = regexp.MustCompile(`(?i)\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b`)
	reBearer   = regexp.MustCompile(`(?i)\b(bearer|basic)\s+[A-Za-z0-9\-._~+/]+=*`)
	reJWT      = regexp.MustCompile(`\beyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]*\b`)
	reQueryTok = regexp.MustCompile(`(?i)([?&](?:token|otp|code|access_token|refresh_token|key|secret|password)=)[^&\s]+`)
	reCookie   = regexp.MustCompile(`(?i)(aarvethu_(?:at|rt|csrf|cid))=[^;\s]+`)
	reDSN      = regexp.MustCompile(`(?i)postgres(?:ql)?://[^\s"']+`)
	reMobileIN = regexp.MustCompile(`(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b`)
	// Long digit runs (>=12) are card/account/aadhaar-shaped — redact before the
	// generic 4+ digit pass.
	reLongDigits = regexp.MustCompile(`\b\d{12,}\b`)
	reDigits     = regexp.MustCompile(`\b\d{4,}\b`)
)

// Sanitize redacts PII and secrets from a free-text field. It is the single
// redaction authority for the incident pipeline.
func Sanitize(s string) string {
	if s == "" {
		return ""
	}
	s = reANSI.ReplaceAllString(s, "")
	s = reDSN.ReplaceAllString(s, "postgres://<redacted>")
	s = reBearer.ReplaceAllString(s, "$1 <redacted>")
	s = reJWT.ReplaceAllString(s, "<jwt>")
	s = reQueryTok.ReplaceAllString(s, "$1<redacted>")
	s = reCookie.ReplaceAllString(s, "$1=<redacted>")
	s = reEmail.ReplaceAllString(s, "<email>")
	s = reMobileIN.ReplaceAllString(s, "<mobile>")
	s = reLongDigits.ReplaceAllString(s, "<digits>")
	s = reDigits.ReplaceAllString(s, "<digits>")
	return s
}

// SanitizeEntry redacts every free-text field of an entry and applies length
// caps. It mutates the entry in place and returns it.
func SanitizeEntry(e *Entry) *Entry {
	e.ErrorMessage = truncate(Sanitize(e.ErrorMessage), maxMessageBytes)
	e.StackTrace = truncate(Sanitize(e.StackTrace), maxStackBytes)
	e.UserAgent = truncate(Sanitize(e.UserAgent), 512)
	e.HTTPPath = truncate(Sanitize(e.HTTPPath), 512)
	e.UserRole = truncate(Sanitize(e.UserRole), 64)
	return e
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max] + "…[truncated]"
}

// maskIP hides the host portion of an IP by default for display: IPv4 keeps the
// first two octets, IPv6 keeps the first two groups. The full value is stored;
// masking is a presentation concern (an audited reveal in the console).
func maskIP(ip string) string {
	if ip == "" {
		return ""
	}
	if strings.Contains(ip, ":") {
		groups := strings.Split(ip, ":")
		if len(groups) >= 2 {
			return groups[0] + ":" + groups[1] + "::x"
		}
		return "x"
	}
	parts := strings.Split(ip, ".")
	if len(parts) == 4 {
		return parts[0] + "." + parts[1] + ".x.x"
	}
	return "x"
}

// MaskIP is the exported presentation-layer mask.
func MaskIP(ip string) string { return maskIP(ip) }

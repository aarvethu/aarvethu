package incident

import (
	"crypto/sha256"
	"encoding/base32"
	"regexp"
	"strings"
)

// normalized patterns strip volatile values so the same class of failure
// collapses to one fingerprint: UUIDs, long hex tokens, timestamps, digit runs
// (ids/amounts) and email local-parts.
var (
	reUUID    = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`)
	reHex     = regexp.MustCompile(`(?i)\b[0-9a-f]{16,}\b`)
	reNumber  = regexp.MustCompile(`\d+`)
	reSpaces  = regexp.MustCompile(`\s+`)
	base32Enc = base32.StdEncoding.WithPadding(base32.NoPadding)
)

// Fingerprint derives a stable identifier for a class of incident from the
// fixed dimensions (service, source, error type, normalised message, route and
// status). Two occurrences of the same bug share a fingerprint even when the
// message embeds a request id, mobile number or timestamp.
func Fingerprint(service string, source Source, errorType, message, route string, status int) string {
	normalized := normalize(message)
	seed := strings.Join([]string{
		strings.ToLower(service),
		string(source),
		strings.ToLower(errorType),
		normalized,
		strings.ToLower(route),
		itoa(status),
	}, "|")
	sum := sha256.Sum256([]byte(seed))
	return "fp_" + strings.ToLower(base32Enc.EncodeToString(sum[:10]))
}

// Code derives the human-readable, stable incident code ("ERR-XXXXXXXX") from a
// fingerprint. Attendance to a fingerprint means the code a user quotes keeps
// resolving to the same incident class. The code is deterministic and never
// contains ambiguous characters (base32 A–Z2–7).
func Code(fingerprint string) string {
	sum := sha256.Sum256([]byte(fingerprint))
	return "ERR-" + base32Enc.EncodeToString(sum[:5])
}

func normalize(s string) string {
	s = strings.TrimSpace(s)
	s = reUUID.ReplaceAllString(s, "<uuid>")
	s = reHex.ReplaceAllString(s, "<hex>")
	s = reNumber.ReplaceAllString(s, "<n>")
	s = reSpaces.ReplaceAllString(s, " ")
	return strings.ToLower(s)
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	neg := n < 0
	if neg {
		n = -n
	}
	var buf [20]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}

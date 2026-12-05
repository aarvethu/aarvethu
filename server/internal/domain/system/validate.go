// validate.go — pure server-side validation for the admin Site Pages write
// path (server-architecture.md §5.10). Trust rule §12: validation is enforced
// on the server, never only in the console. Keeping it here makes the rules
// unit-testable without a database and keeps the HTTP handler thin.
package system

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
)

// SitePageKeys is the ordered list of publishable document types the admin
// console exposes, matching legalDocTypes and the public read allowlist.
var SitePageKeys = []string{
	"contact",
	"terms",
	"privacy",
	"refund_policy",
	"fee_schedule",
	"service_levels",
	"guide_partner_agreement",
}

// SitePageTitles is the console label for each key.
var SitePageTitles = map[string]string{
	"contact":                 "Contact & Grievances",
	"terms":                   "Terms & Conditions",
	"privacy":                 "Privacy Notice",
	"refund_policy":           "Refund Policy",
	"fee_schedule":            "Fee & Charges",
	"service_levels":          "Service Levels",
	"guide_partner_agreement": "Guide Partner Agreement",
}

// SitePageRoutes is the public URL each key renders.
var SitePageRoutes = map[string]string{
	"contact":        "/contact",
	"terms":          "/terms",
	"privacy":        "/privacy",
	"refund_policy":  "/refund-policy",
	"fee_schedule":   "/fees",
	"service_levels": "/support-sla",
	// The guide partner agreement renders at its own URL like every other
	// document; the guide portal reads the same current version.
	"guide_partner_agreement": "/guide-agreement",
}

var (
	versionRe = regexp.MustCompile(`^\d+\.\d+$`)
	dateRe    = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
	// activeContentRe is a conservative pre-check for active content. The
	// authoritative strip is htmlsanitize.Sanitize; rejecting here gives the
	// admin a clear message instead of silently discarding half a paste, and
	// records an attempted injection.
	activeContentRe = regexp.MustCompile(`(?is)<\s*(script|iframe|object|embed|style|form)\b|on[a-z]+\s*=|javascript:`)
)

// contentMin/contentMax bound a published body. The minimum rejects an
// accidental empty publish; the maximum matches the request body ceiling.
const (
	contentMin = 100
	contentMax = 200_000
)

// IsSitePageKey reports whether key is a publishable document type.
func IsSitePageKey(key string) bool {
	for _, k := range SitePageKeys {
		if k == key {
			return true
		}
	}
	return false
}

// ValidatePublish validates the raw inputs of a publish request. sanitized is
// the already-sanitized body (its length is what is bounded). raw is the
// original body, checked for active content so an attempted injection fails
// loudly rather than being silently stripped.
func ValidatePublish(key, raw, sanitized, version, effectiveDate string) error {
	if !IsSitePageKey(key) {
		return fmt.Errorf("unknown site page %q", key)
	}
	if activeContentRe.MatchString(raw) {
		return errors.New("content contains markup that is not allowed (scripts, embedded frames, event handlers or javascript: links)")
	}
	trimmed := strings.TrimSpace(sanitized)
	if len(trimmed) < contentMin {
		return fmt.Errorf("content is too short (%d characters; minimum %d)", len(trimmed), contentMin)
	}
	if len(sanitized) > contentMax {
		return fmt.Errorf("content is too large (%d characters; maximum %d)", len(sanitized), contentMax)
	}
	if !versionRe.MatchString(version) {
		return errors.New("version must look like 1.0 (major.minor)")
	}
	if !dateRe.MatchString(effectiveDate) {
		return errors.New("effective date must be YYYY-MM-DD")
	}
	d, err := time.Parse("2006-01-02", effectiveDate)
	if err != nil {
		return errors.New("effective date is not a valid date")
	}
	if d.After(time.Now().AddDate(0, 0, 30)) {
		return errors.New("effective date cannot be more than 30 days in the future")
	}
	return nil
}

// ValidateCompanyProfile validates the structured contact facts. It is lenient
// (empty is accepted so an admin can clear a field) but enforces the shape of
// any value that is present: a malformed mailbox or phone number must never be
// published.
func ValidateCompanyProfile(p CompanyProfile) error {
	for label, email := range map[string]string{
		"support email":   p.SupportEmail,
		"grievance email": p.GrievanceEmail,
		"refund email":    p.RefundEmail,
	} {
		if email == "" {
			continue
		}
		if !emailShape(email) {
			return fmt.Errorf("%s is not a valid email address", label)
		}
	}
	if p.SupportPhone != "" && !phoneShape(p.SupportPhone) {
		return errors.New("support phone is not valid")
	}
	return nil
}

var emailRe = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)

func emailShape(s string) bool { return emailRe.MatchString(strings.TrimSpace(s)) }

func phoneShape(s string) bool {
	digits := 0
	for _, r := range s {
		switch {
		case r >= '0' && r <= '9':
			digits++
		case r == ' ' || r == '-' || r == '+' || r == '(' || r == ')':
		default:
			return false
		}
	}
	return digits >= 7 && digits <= 15
}

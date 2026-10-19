// Package collegeemail is the server-authoritative institutional-email policy
// for organisation identities (college, learning and career partners)
// (user-directed 2026-10-16).
//
// Before this package the only free-provider block lived as a 6-entry map in
// internal/admin/service.go and applied only to support-provisioned colleges.
// The public /login, /partner and registration paths had no domain rule, so any
// Gmail address could become a "college". This is the one Go source of the
// exact-domain block; the web mirror is client/web/src/lib/college-email.ts.
//
// It is a POLICY check, never DNS/MX: a college hosted on Google Workspace or
// Zoho Mail (e.g. user@sasc.edu.in) must stay allowed; only the provider's own
// domain (…@gmail.com, …@zoho.com) is banned. The comparison is on the exact
// lower-cased host after the final "@", so user@gmail.com.evil.com is a
// different (allowed) domain.
package collegeemail

import "strings"

// freeMailDomains is the exact, lower-cased host blocklist. Keep in lockstep
// with FREE_MAIL_DOMAINS in client/web/src/lib/college-email.ts.
var freeMailDomains = map[string]struct{}{
	"gmail.com":      {},
	"googlemail.com": {},
	"yahoo.com":      {},
	"yahoo.in":       {},
	"yahoo.co.in":    {},
	"yahoo.co.uk":    {},
	"outlook.com":    {},
	"outlook.in":     {},
	"hotmail.com":    {},
	"live.com":       {},
	"live.in":        {},
	"msn.com":        {},
	"icloud.com":     {},
	"me.com":         {},
	"mac.com":        {},
	"rediffmail.com": {},
	"zoho.com":       {},
	"zohomail.com":   {},
	"protonmail.com": {},
	"proton.me":      {},
	"tutanota.com":   {},
	"tutanota.de":    {},
	"yandex.com":     {},
	"yandex.ru":      {},
	"aol.com":        {},
	"gmx.com":        {},
	"gmx.de":         {},
	"mail.com":       {},
	"inbox.com":      {},
	"yeah.net":       {},
}

// exemptCollegeEmails is the explicit per-address allowlist for the
// institutional-email policy (user-directed exception, 2026-10-19). An exact,
// lower-cased full address listed here is never treated as free-mail, so a
// specific known account can sign in with its provider mailbox. Deliberately
// narrow and auditable; keep in lockstep with the web/mobile mirrors
// (client/web/src/lib/college-email.ts, client/mobile/src/lib/college-email.ts).
var exemptCollegeEmails = map[string]struct{}{
	"ae989724@gmail.com": {},
}

// Domain returns the lower-cased host after the final "@", or "" when the
// address has no host part.
func Domain(email string) string {
	at := strings.LastIndex(email, "@")
	if at < 0 || at == len(email)-1 {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(email[at+1:]))
}

// IsExemptCollegeEmail reports whether the full address is explicitly allowed by
// the policy regardless of its provider domain.
func IsExemptCollegeEmail(email string) bool {
	_, ok := exemptCollegeEmails[strings.ToLower(strings.TrimSpace(email))]
	return ok
}

// IsFreeMail reports whether the address is hosted on a blocked provider. An
// explicitly exempted address (IsExemptCollegeEmail) is never treated as
// free-mail, so every caller inherits the exception.
func IsFreeMail(email string) bool {
	if IsExemptCollegeEmail(email) {
		return false
	}
	_, ok := freeMailDomains[Domain(email)]
	return ok
}

// IsInstitutional reports whether the address has a host and is NOT a free-mail
// provider. It does not validate the local part; callers run the shape check
// separately.
func IsInstitutional(email string) bool {
	return Domain(email) != "" && !IsFreeMail(email)
}

// Message is the canonical server-side policy copy for a college identity.
const Message = "Please use your institution's official email address (Gmail, Yahoo, Outlook, Zoho and other free providers are not accepted for college accounts)."

// OrganisationMessage is the policy copy for the learning / career partner
// tracks, where the entity is an organisation rather than a college.
const OrganisationMessage = "Please use your organisation's official email address (Gmail, Yahoo, Outlook, Zoho and other free providers are not accepted for partner accounts)."
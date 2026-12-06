// qa_accounts.go — visual-QA allowlist checks (user-directed 2026-12-06).
//
// These helpers are the single gate for the QA bypass: they require BOTH
// QA_TEST_ACCOUNTS_ENABLED and an exact allowlist match, so flipping the flag
// can never widen verification beyond the five seeded accounts.
package identity

import "github.com/aarvethu/server/internal/platform/qaaccounts"

// QAAllowsEmail reports whether the QA allowlist is enabled and email is one
// of the seeded QA accounts.
func (s *Service) QAAllowsEmail(email string) bool {
	return s.qaTestAccountsEnabled && qaaccounts.IsEmail(email)
}

// QAAllowsPhone reports whether the QA allowlist is enabled and mobile is one
// of the seeded QA mobiles.
func (s *Service) QAAllowsPhone(mobile string) bool {
	return s.qaTestAccountsEnabled && qaaccounts.IsPhone(mobile)
}

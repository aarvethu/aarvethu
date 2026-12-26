// Package partnerreq implements the inbound partner-request intake for the
// public /partner hub (user-directed 2026-10-13).
//
// The hub offers four partner tracks (guide / college / learning / career).
// The college track keeps the real registration flow (POST /auth/register
// role=college); the three lightweight tracks submit here so the Super Admin can
// triage interest from the console. This is inbound demand, deliberately
// separate from the admin-managed landing rails (system.landing_partners).
//
// Single mutation path (§3.5): handler → service (validate) → repository
// (persist via the SECURITY DEFINER capture function) → audit log. The public
// route is unauthenticated and CSRF-exempt, so it is bounded by the strict/IP
// rate limiter, a 4KB body cap and a honeypot (mirrors the "Ask a Guide"
// capture, server-architecture.md §5.22).
package partnerreq

// Kind is the partner track a request belongs to.
type Kind string

const (
	KindGuide    Kind = "guide"
	KindCollege  Kind = "college"
	KindLearning Kind = "learning"
	KindCareer   Kind = "career"
)

// Valid reports whether k is one of the four partner tracks.
func (k Kind) Valid() bool {
	switch k {
	case KindGuide, KindCollege, KindLearning, KindCareer:
		return true
	}
	return false
}

// Status is the intake triage state.
type Status string

const (
	StatusPending             Status = "pending"
	StatusContacted           Status = "contacted"
	StatusApproved            Status = "approved"
	StatusRejected            Status = "rejected"
	StatusCorrectionRequested Status = "correction_requested"
)

// Valid reports whether s is a known triage status.
func (s Status) Valid() bool {
	switch s {
	case StatusPending, StatusContacted, StatusApproved, StatusRejected, StatusCorrectionRequested:
		return true
	}
	return false
}

// PartnerRequest is one inbound request row.
type PartnerRequest struct {
	ID                    string `json:"id"`
	Kind                  string `json:"kind"`
	Name                  string `json:"name"`
	Email                 string `json:"email"`
	Phone                 string `json:"phone,omitempty"`
	Org                   string `json:"org,omitempty"`
	Website               string `json:"website,omitempty"`
	Message               string `json:"message,omitempty"`
	Status                string `json:"status"`
	CorrectionNote        string `json:"correction_note,omitempty"`
	CorrectionRequestedAt string `json:"correction_requested_at,omitempty"`
	CorrectionExpiresAt   string `json:"correction_expires_at,omitempty"`
	CreatedAt             string `json:"created_at"`
	UpdatedAt             string `json:"updated_at"`
}

// CorrectionInput is the POST /api/admin/partner-requests/{id}/request-correction body.
type CorrectionInput struct {
	Note string `json:"note"`
}

// PartnerInvite is one invitation issued for an approved partner-request slot.
type PartnerInvite struct {
	ID               string `json:"id"`
	RequestID        string `json:"request_id"`
	Email            string `json:"email"`
	Status           string `json:"status"`
	ExpiresAt        string `json:"expires_at"`
	DeliveryAttempts int    `json:"delivery_attempts"`
	Delivery         string `json:"delivery"`
}

// CreateInput is the public POST /api/partner-requests body. Trap is the hidden
// honeypot — a bot that fills it gets a benign success and no row.
//
// EmailVerificationToken is the short-lived, HMAC-signed proof that the visitor
// owns the email (minted by the web client's EmailOtpField via
// /api/auth/email/verify/*, purpose verify:partner-request). The handler
// verifies it before the service persists, so a bot cannot forge a mailbox
// (user-directed 2026-10-13, trust rule §3.4). It is never stored.
type CreateInput struct {
	Kind                   string `json:"kind"`
	Name                   string `json:"name"`
	Email                  string `json:"email"`
	Phone                  string `json:"phone"`
	Org                    string `json:"org"`
	Website                string `json:"website"`
	Message                string `json:"message"`
	Trap                   string `json:"trap"`
	EmailVerificationToken string `json:"emailVerificationToken,omitempty"`
}

// CreateResult is the capture outcome. Created=false is the benign honeypot /
// duplicate response and never echoes PII.
type CreateResult struct {
	ID      string `json:"id,omitempty"`
	Created bool   `json:"created"`
}

// DecisionInput is the PATCH /api/admin/partner-requests/{id} body.
type DecisionInput struct {
	Status string `json:"status"`
}
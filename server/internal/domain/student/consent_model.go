package student

// ConsentScope is the one scoped permission a student reviews before granting
// a guide contact consent (crm.access_grants, migrations 041/103). Duration
// matches the 7-day Assist Access window the database stores in expires_at.
type ConsentScope struct {
	Purpose        string   `json:"purpose"`
	Fields         []string `json:"fields"`
	ContactChannel string   `json:"contact_channel"`
	DurationDays   int      `json:"duration_days"`
}

// GuideConsent is one student→guide consent row with its timestamped state.
// Active is derived live (granted, not revoked, not expired).
type GuideConsent struct {
	Reference string  `json:"reference"`
	GuideID   string  `json:"guide_id"`
	GuideName string  `json:"guide_name"`
	Granted   bool    `json:"granted"`
	Active    bool    `json:"active"`
	GrantedAt string  `json:"granted_at"`
	ExpiresAt *string `json:"expires_at"`
	RevokedAt *string `json:"revoked_at"`
}

// ConsentMutation is the response of grant/revoke. Changed is false when the
// request was a no-op replay of the current state (no new audit row).
type ConsentMutation struct {
	Reference string       `json:"reference"`
	Changed   bool         `json:"changed"`
	Consent   GuideConsent `json:"consent"`
}

// consentRequest is the strict body for grant and revoke. The student is
// always derived from the authenticated session, never from the body.
type consentRequest struct {
	GuideID string `json:"guide_id"`
}

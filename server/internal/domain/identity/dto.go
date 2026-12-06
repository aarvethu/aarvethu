package identity

// RegisterRequest is the body for POST /auth/register.
type RegisterRequest struct {
	Email   string `json:"email"`
	Mobile  string `json:"mobile"`
	Role    string `json:"role"`
	Name    string `json:"name"`
	DOB     string `json:"dob,omitempty"`
	State   string `json:"state,omitempty"`
	City    string `json:"city,omitempty"`
	Course  string `json:"preferredCourse,omitempty"`
	Consent bool   `json:"consent"`

	// Dev-mock identity verification (student role only): the OTP must match
	// the configured OTP_DEV_CODE. Aadhaar is removed (user-directed deviation,
	// 2026-09-15) — mobile is the student identity. AGENTS.md §3.2 /
	// docs/client-web-architecture.md §6.1 deviation record.
	// Aadhaar string `json:"aadhaar,omitempty"`
	OTP string `json:"otp,omitempty"`

	// MobileFirebaseIDToken proves mobile ownership at student registration
	// (user-directed 2026-10-25). The client completes Firebase Phone Auth and
	// presents the resulting ID token; the service verifies it (same path as
	// /auth/student/mobile/verify) and stamps mobile_verified_at on the new
	// account. When present it replaces the dev-mock OTP check. The proven
	// number must match the submitted Mobile.
	MobileFirebaseIDToken string `json:"mobileFirebaseIdToken,omitempty"`

	// Partner registration fields (role=college). Mirrors the reference
	// PartnerWithUs form (aarvethu-app-v8.html:1162-1224) and the
	// catalog.colleges + college_representative columns (db-schema.md §5.1/§5.3).
	// CategoryIds are the admin-authored category UUIDs the college belongs to
	// (migration 074, ≥1 required). Supersedes the legacy single-value
	// InstitutionType, which is now a server-derived mirror of the primary
	// category; the field is retained only for source compatibility.
	CategoryIds     []string `json:"categoryIds,omitempty"`
	InstitutionType string   `json:"institutionType,omitempty"`
	Ownership       string   `json:"ownership,omitempty"`
	ShortName       string   `json:"shortName,omitempty"`
	EstablishedYear *int     `json:"establishedYear,omitempty"`
	Website         string   `json:"website,omitempty"`
	OfficialEmail   string   `json:"officialEmail,omitempty"`
	OfficialPhone   string   `json:"officialPhone,omitempty"`
	AltPhone        string   `json:"altPhone,omitempty"`
	Locality        string   `json:"locality,omitempty"`
	District        string   `json:"district,omitempty"`
	Pin             string   `json:"pin,omitempty"`
	Address         string   `json:"address,omitempty"`
	RepName         string   `json:"repName,omitempty"`
	RepDesignation  string   `json:"repDesignation,omitempty"`
	RepEmail        string   `json:"repEmail,omitempty"`
	RepMobile       string   `json:"repMobile,omitempty"`

	// Proof-of-ownership tokens (user-directed 2026-10-13). The web client
	// verifies the mailbox via /api/auth/email/verify/* and presents the
	// short-lived signed token here; the handler HMAC-verifies it before the
	// service registers. EmailVerificationToken covers the login email (guide
	// register / college portal login email); OfficialEmailVerificationToken
	// covers the college's official email. Required for guide/college roles when
	// the shared OTP_EMAIL_SECRET is configured.
	EmailVerificationToken         string `json:"emailVerificationToken,omitempty"`
	OfficialEmailVerificationToken string `json:"officialEmailVerificationToken,omitempty"`
	// RepEmailVerificationToken covers the optional representative email — it is
	// verified only when RepEmail is provided (user-directed 2026-10-13).
	RepEmailVerificationToken string `json:"repEmailVerificationToken,omitempty"`
}

// AuthResponse is returned by register and login (without tokens — tokens go in cookies).
type AuthResponse struct {
	User User `json:"user"`
}

// EmailCheckRequest is the body for POST /auth/email/check — the pre-login
// email existence probe used by the /login partner flow to branch between
// a registered account (proceed to OTP) and an unregistered one (open that
// role's registration form). Unauthenticated by design, so it is CSRF-exempt.
type EmailCheckRequest struct {
	Email string `json:"email"`
	// Role is the login tab the probe was made from (student|guide|college).
	// When an unregistered college/guide email is probed the server silently
	// records a login attempt (the superadmin "login attempts" feed). Absent
	// or unknown roles record nothing.
	Role string `json:"role,omitempty"`
}

// EmailCheckResponse returns ONLY the boolean — no account details — to keep
// the enumeration surface minimal.
type EmailCheckResponse struct {
	Registered bool `json:"registered"`
}

// EmailOTPMintRequest is the body for POST /auth/email/otp/mint — the internal
// session-mint bridge called by the Vercel OTP verify handler after it has
// consumed a valid code. It is never reached by a browser directly; it is
// authenticated by an HMAC-SHA256 signature over the raw body (OTP_EMAIL_SECRET).
type EmailOTPMintRequest struct {
	Email string `json:"email"`
	Role  string `json:"role"`
	// RememberMe is deprecated and ignored (user-directed 2026-10-13): sessions
	// are always-long. The field is retained for one release so in-flight Vercel
	// deployments and old mobile builds still decode; hard-delete next release.
	RememberMe bool `json:"rememberMe,omitempty"`
	// QATestBypass is set by the Vercel verify handler when it accepted the dev
	// OTP under the visual-QA allowlist (user-directed 2026-12-06). The bridge
	// re-checks the allowlist server-side: with the flag off, or for any email
	// outside it, the mint is refused 403.
	QATestBypass bool `json:"qa_test_bypass,omitempty"`
}

// GoogleMintRequest is the body for POST /auth/google/mint — the internal
// session-mint bridge called by the Vercel Google mint handler after it has
// verified a Google ID token (JWKS signature + aud/iss/exp/email_verified). It
// is never reached by a browser directly; it is authenticated by the same
// HMAC-SHA256 signature over the raw body (OTP_EMAIL_SECRET) as
// /auth/email/otp/mint.
//
// GoogleSub is the stable Google account id (ID-token `sub`), linked to
// platform.users.google_sub. Email is the Google-verified email and is the
// first-link join key.
type GoogleMintRequest struct {
	GoogleSub string `json:"google_sub"`
	Email     string `json:"email"`
	// RememberMe is deprecated and ignored (user-directed 2026-10-13): sessions
	// are always-long. Retained for one release for backward compatibility.
	RememberMe bool `json:"rememberMe,omitempty"`
}

// MintResponse is the bridge's reply: the user plus the freshly issued tokens.
// The browser session consumes them as httpOnly cookies (also set on this
// response); the mobile app consumes the JSON body tokens as a bearer grant.
// It is reused by the mobile bearer branches of /auth/refresh and
// /auth/student/mobile/verify, which return token-bearing JSON to a cookie-less
// native client instead of setting cookies (user-directed cutover, 2026-10-21).
type MintResponse struct {
	User         User   `json:"user"`
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
}

// StudentMobileRequestInput is the body for POST /auth/student/mobile/request.
type StudentMobileRequestInput struct {
	Mobile string `json:"mobile"`
}

// StudentMobileVerifyRequest is the body for POST /auth/student/mobile/verify.
// The primary path completes Firebase Phone Auth, then presents the resulting
// ID token. The dev-mock path (user-directed 2026-10-29) instead sends the
// Mobile + OTP; the service accepts it only when OTP_MOCK_ENABLED is true and
// OTP equals OTP_DEV_CODE.
type StudentMobileVerifyRequest struct {
	IDToken string `json:"idToken"`
	Mobile  string `json:"mobile,omitempty"`
	OTP     string `json:"otp,omitempty"`
}

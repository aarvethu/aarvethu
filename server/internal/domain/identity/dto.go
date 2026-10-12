 package identity
 
 // RegisterRequest is the body for POST /auth/register.
 type RegisterRequest struct {
 	Email      string `json:"email"`
 	Password   string `json:"password"`
 	Mobile     string `json:"mobile"`
 	Role       string `json:"role"`
 	Name       string `json:"name"`
 	DOB        string `json:"dob,omitempty"`
 	State      string `json:"state,omitempty"`
 	City       string `json:"city,omitempty"`
	Course     string `json:"preferredCourse,omitempty"`
	Consent    bool   `json:"consent"`

	// Dev-mock identity verification (student role only): the OTP must match
	// the configured OTP_DEV_CODE. Aadhaar is removed (user-directed deviation,
	// 2026-09-15) — mobile is the student identity. AGENTS.md §3.2 /
	// docs/client-web-architecture.md §6.1 deviation record.
	// Aadhaar string `json:"aadhaar,omitempty"`
	OTP     string `json:"otp,omitempty"`
 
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
 	ShortName       string `json:"shortName,omitempty"`
 	EstablishedYear *int   `json:"establishedYear,omitempty"`
 	Website         string `json:"website,omitempty"`
 	OfficialEmail   string `json:"officialEmail,omitempty"`
 	OfficialPhone   string `json:"officialPhone,omitempty"`
 	AltPhone        string `json:"altPhone,omitempty"`
 	Locality        string `json:"locality,omitempty"`
 	District        string `json:"district,omitempty"`
 	Pin             string `json:"pin,omitempty"`
 	Address         string `json:"address,omitempty"`
 	RepName         string `json:"repName,omitempty"`
 	RepDesignation  string `json:"repDesignation,omitempty"`
 	RepEmail        string `json:"repEmail,omitempty"`
 	RepMobile       string `json:"repMobile,omitempty"`
 }
 
// LoginRequest is the body for POST /auth/login.
type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	// RememberMe extends the refresh/session TTL from the short default (24h)
	// to the full configured refresh TTL (default 720h / 30 days).
	RememberMe bool `json:"rememberMe"`
}
 
 // AuthResponse is returned by register and login (without tokens — tokens go in cookies).
 type AuthResponse struct {
 	User User `json:"user"`
 }

// EmailCheckRequest is the body for POST /auth/email/check — the pre-login
// email existence probe used by the /login partner flow to branch between
// "reveal password box" (registered) and "open partner registration" (new).
// Unauthenticated by design, so it is CSRF-exempt like /auth/login.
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
	Email      string `json:"email"`
	Role       string `json:"role"`
	RememberMe bool   `json:"rememberMe"`
}

// ClerkMintRequest is the body for POST /auth/clerk/mint — the internal
// session-mint bridge called by the Vercel Clerk mint handler after it has
// verified the Clerk session. It is never reached by a browser directly; it is
// authenticated by the same HMAC-SHA256 signature over the raw body
// (OTP_EMAIL_SECRET) as /auth/email/otp/mint.
//
// ClerkID is the Clerk user id ("user_…"), linked to platform.users.clerk_id.
// Email is the Clerk-verified primary email and is the platform join key.
type ClerkMintRequest struct {
	ClerkID    string `json:"clerk_id"`
	Email      string `json:"email"`
	RememberMe bool   `json:"rememberMe"`
}

// MintResponse is the bridge's reply: the user plus the freshly issued tokens.
// The browser session consumes them as httpOnly cookies (also set on this
// response); the mobile app consumes the JSON body tokens as a bearer grant.
type MintResponse struct {
	User         User   `json:"user"`
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
}

// StaffLoginRequest is the body for POST /auth/staff/login — the isolated
// /superadmin and /supportadmin password logins. expected_role must be 'admin'
// or 'support'; a valid credential for the wrong role is rejected with 403.
type StaffLoginRequest struct {
	Email        string `json:"email"`
	Password     string `json:"password"`
	ExpectedRole string `json:"expectedRole"`
	RememberMe   bool   `json:"rememberMe"`
}

// StudentMobileVerifyRequest is the body for POST /auth/student/mobile/{request,verify}.
type StudentMobileVerifyRequest struct {
	Mobile string `json:"mobile"`
	OTP    string `json:"otp"`
}

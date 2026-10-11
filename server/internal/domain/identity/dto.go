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

// OTPRequest is the body for POST /auth/otp/request — initiates student OTP
// login by mobile (dev-mock, no SMS). Non-production only.
type OTPRequest struct {
	Mobile string `json:"mobile"`
}

// OTPVerifyRequest is the body for POST /auth/otp/verify — exchanges the
// submitted OTP for a session (dev-mock). Non-production only.
type OTPVerifyRequest struct {
	Mobile     string `json:"mobile"`
	OTP        string `json:"otp"`
	RememberMe bool   `json:"rememberMe"`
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

// EmailOTPRequest is the body for POST /auth/email/otp/request — sends a real
// email OTP for the given address + role. Dev fallback logs the code.
type EmailOTPRequest struct {
	Email string `json:"email"`
	Role  string `json:"role"`
}

// EmailOTPVerifyRequest is the body for POST /auth/email/otp/verify — exchanges
// the submitted OTP for a session. For an unknown student email the account is
// auto-created; unknown guide/college emails return 404 not_registered.
type EmailOTPVerifyRequest struct {
	Email      string `json:"email"`
	Role       string `json:"role"`
	OTP        string `json:"otp"`
	RememberMe bool   `json:"rememberMe"`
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

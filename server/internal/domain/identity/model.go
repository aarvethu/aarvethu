 // Package identity implements the identity domain (platform schema: users, sessions).
 // server-architecture.md §5.1: POST /auth/register, /login, /email/check,
 // /refresh, /logout, GET /auth/me.
 package identity
 
 // User mirrors platform.users.
 type User struct {
	ID           string `json:"id"`
	Email        string `json:"email"`
	Mobile       string `json:"mobile"`
	Role         string `json:"role"`
	Name         string `json:"name"`
	StudentID    string `json:"student_id,omitempty"`
	CollegeID    string `json:"college_id,omitempty"`
	Suspended    bool   `json:"suspended"`
	CreatedAt    string `json:"created_at"`
	// Verification flags (migration 075). mobile_verified_at drives the
	// student mobile-verification gate; needs_mobile_verification is derived
	// for the client so it never has to interpret a nullable timestamp.
	EmailVerifiedAt         *string `json:"email_verified_at,omitempty"`
	MobileVerifiedAt        *string `json:"mobile_verified_at,omitempty"`
	NeedsMobileVerification bool    `json:"needs_mobile_verification,omitempty"`
	PasswordHash            string  `json:"-"` // never serialized
}
 
 // Session mirrors platform.sessions.
 type Session struct {
 	ID           string `json:"id"`
 	UserID       string `json:"user_id"`
 	RefreshHash  string `json:"-"`
 	ExpiresAt    string `json:"expires_at"`
 	RevokedAt    *string `json:"revoked_at,omitempty"`
 	CreatedAt    string `json:"created_at"`
 }

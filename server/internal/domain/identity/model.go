 // Package identity implements the identity domain (platform schema: users, sessions).
 // server-architecture.md §5.1: POST /auth/register, /login, /refresh, /logout, GET /auth/me.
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
 	PasswordHash string `json:"-"` // never serialized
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

(End of file - total 27 lines)
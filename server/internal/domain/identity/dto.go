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
 
 	// Partner registration fields (role=college). Mirrors the reference
 	// PartnerWithUs form (aarvethu-app-v8.html:1162-1224) and the
 	// catalog.colleges + college_representative columns (db-schema.md §5.1/§5.3).
 	InstitutionType string `json:"institutionType,omitempty"`
 	Ownership       string `json:"ownership,omitempty"`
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

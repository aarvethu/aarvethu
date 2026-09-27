package http

import "net/http"

// RequireRole is the single role-gate helper for role-gated handlers. It
// separates the two distinct failures so the client can react correctly:
//
//   - userID == ""   → 401 "unauthorized": the caller presented no/expired
//     access credential, so api()'s single-flight /auth/refresh and retry can
//     engage (client-web-architecture §5.5).
//   - role ∉ allowed → 403 "<allowed[0]> role required": an authenticated
//     caller with the wrong role.
//
// It returns true when the caller may proceed, writing nothing; otherwise the
// {"error":…} body has already been written. Kept beside Error so the wire
// shape — and the logger's reason extraction — stays byte-identical.
func RequireRole(w http.ResponseWriter, userID, role string, allowed ...string) bool {
	if userID == "" {
		Error(w, http.StatusUnauthorized, "unauthorized")
		return false
	}
	for _, a := range allowed {
		if role == a {
			return true
		}
	}
	msg := "role required"
	if len(allowed) > 0 {
		msg = allowed[0] + " role required"
	}
	Error(w, http.StatusForbidden, msg)
	return false
}

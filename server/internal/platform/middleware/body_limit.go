package middleware

import "net/http"

// BodyLimit caps the request body size using http.MaxBytesReader. n is the
// maximum number of bytes (the router passes 10MB, matching admissions.MaxDocSize).
func BodyLimit(n int64) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			r.Body = http.MaxBytesReader(w, r.Body, n)
			next.ServeHTTP(w, r)
		})
	}
}

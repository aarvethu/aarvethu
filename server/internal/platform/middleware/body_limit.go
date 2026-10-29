package middleware

import (
	"net/http"
	"strings"
)

// BodyLimit caps the request body size using http.MaxBytesReader. n is the
// maximum number of bytes (the router passes 10MB, matching admissions.MaxDocSize).
func BodyLimit(n int64) func(http.Handler) http.Handler {
	return BodyLimitWithOverrides(n, nil)
}

// BodyLimitWithOverrides is BodyLimit with per-path-prefix caps: a request whose
// path starts with one of the given prefixes uses that prefix's limit instead of
// n. The KYC document upload needs this because a 10MB file plus the multipart
// envelope cannot fit inside the global 10MB cap; every other route keeps n.
func BodyLimitWithOverrides(n int64, overrides map[string]int64) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			limit := n
			for prefix, prefixLimit := range overrides {
				if strings.HasPrefix(r.URL.Path, prefix) {
					limit = prefixLimit
					break
				}
			}
			r.Body = http.MaxBytesReader(w, r.Body, limit)
			next.ServeHTTP(w, r)
		})
	}
}

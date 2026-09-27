package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRequireRole(t *testing.T) {
	tests := []struct {
		name       string
		userID     string
		role       string
		allowed    []string
		wantOK     bool
		wantStatus int
		wantError  string
	}{
		{
			name:       "no identity is 401 not 403",
			userID:     "",
			role:       "",
			allowed:    []string{"college"},
			wantOK:     false,
			wantStatus: http.StatusUnauthorized,
			wantError:  "unauthorized",
		},
		{
			name:       "authenticated wrong role is 403",
			userID:     "user-1",
			role:       "student",
			allowed:    []string{"college"},
			wantOK:     false,
			wantStatus: http.StatusForbidden,
			wantError:  "college role required",
		},
		{
			name:       "matching role proceeds without writing",
			userID:     "user-1",
			role:       "college",
			allowed:    []string{"college"},
			wantOK:     true,
			wantStatus: http.StatusOK,
			wantError:  "",
		},
		{
			name:       "support passes admin-or-support gate",
			userID:     "user-2",
			role:       "support",
			allowed:    []string{"admin", "support"},
			wantOK:     true,
			wantStatus: http.StatusOK,
			wantError:  "",
		},
		{
			name:       "wrong role on admin-or-support gate uses first allowed name",
			userID:     "user-3",
			role:       "college",
			allowed:    []string{"admin", "support"},
			wantOK:     false,
			wantStatus: http.StatusForbidden,
			wantError:  "admin role required",
		},
		{
			name:       "empty allow list denies with generic message",
			userID:     "user-1",
			role:       "college",
			allowed:    nil,
			wantOK:     false,
			wantStatus: http.StatusForbidden,
			wantError:  "role required",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			got := RequireRole(rec, tt.userID, tt.role, tt.allowed...)
			if got != tt.wantOK {
				t.Fatalf("RequireRole() = %v, want %v", got, tt.wantOK)
			}
			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if tt.wantError == "" {
				if rec.Body.Len() != 0 {
					t.Fatalf("body = %q, want empty", rec.Body.String())
				}
				return
			}
			var payload struct {
				Error string `json:"error"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
				t.Fatalf("body %q is not JSON: %v", rec.Body.String(), err)
			}
			if payload.Error != tt.wantError {
				t.Fatalf("error = %q, want %q", payload.Error, tt.wantError)
			}
		})
	}
}

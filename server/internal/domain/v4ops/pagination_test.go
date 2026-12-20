package v4ops

import (
	"net/http/httptest"
	"testing"
	"time"
)

func TestPageCursorRoundTrip(t *testing.T) {
	at := time.Date(2026, 12, 20, 10, 30, 15, 123456000, time.UTC)
	id := "11111111-2222-3333-4444-555555555555"
	cur := encodePageCursor(at, id)
	gotTime, gotID, err := decodePageCursor(cur)
	if err != nil {
		t.Fatalf("decode: %v", err)
	}
	if gotID != id || !gotTime.Equal(at) {
		t.Fatalf("round trip = (%v, %s), want (%v, %s)", gotTime, gotID, at, id)
	}
}

func TestDecodePageCursorRejectsBadInput(t *testing.T) {
	for _, bad := range []string{"not-base64!!", "Zm9v", "MjAyNi0xMi0yMHxub3QtYS11dWlk"} {
		if _, _, err := decodePageCursor(bad); err == nil {
			t.Errorf("decodePageCursor(%q) expected error", bad)
		}
	}
}

func TestParsePageParams(t *testing.T) {
	tests := []struct {
		query      string
		wantLimit  int
		wantCursor string
		wantErr    bool
	}{
		{"", defaultPageLimit, "", false},
		{"?limit=10", 10, "", false},
		{"?limit=100", 100, "", false},
		{"?limit=0", 0, "", true},
		{"?limit=101", 0, "", true},
		{"?limit=abc", 0, "", true},
		{"?cursor=garbage", 0, "", true},
	}
	for _, tt := range tests {
		r := httptest.NewRequest("GET", "/x"+tt.query, nil)
		p, err := parsePageParams(r)
		if tt.wantErr {
			if err == nil {
				t.Errorf("parsePageParams(%q) expected error", tt.query)
			}
			continue
		}
		if err != nil {
			t.Errorf("parsePageParams(%q) unexpected error: %v", tt.query, err)
			continue
		}
		if p.limit != tt.wantLimit {
			t.Errorf("parsePageParams(%q) limit = %d, want %d", tt.query, p.limit, tt.wantLimit)
		}
	}

	cur := encodePageCursor(time.Now().UTC(), "11111111-2222-3333-4444-555555555555")
	r := httptest.NewRequest("GET", "/x?limit=20&cursor="+cur, nil)
	p, err := parsePageParams(r)
	if err != nil {
		t.Fatalf("valid cursor rejected: %v", err)
	}
	if p.cursor != cur || p.limit != 20 {
		t.Fatalf("parsed = (%d, %q), want (20, %q)", p.limit, p.cursor, cur)
	}
}

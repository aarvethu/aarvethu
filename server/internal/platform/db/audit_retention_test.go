package db

import (
	"testing"
	"time"
)

// TestNextPruneRun pins the only timezone/rollover arithmetic in the audit
// retention feature: the next run is always strictly in the future, always at
// the requested wall-clock HH:MM in IST (+05:30), and rolls to the next day when
// today's time has passed or is exactly now.
func TestNextPruneRun(t *testing.T) {
	istLoc := IST()
	if _, off := time.Now().In(istLoc).Zone(); off != 5*60*60+30*60 {
		t.Fatalf("IST offset = %d, want %d", off, 5*60*60+30*60)
	}

	midnight := time.Date(2026, 10, 1, 0, 0, 0, 0, istLoc)

	cases := []struct {
		name string
		now  time.Time
		want time.Time
	}{
		{"before midnight same day", midnight.Add(-time.Hour), midnight},
		{"midnight exactly rolls forward", midnight, midnight.AddDate(0, 0, 1)},
		{"after midnight rolls forward", midnight.Add(30 * time.Minute), midnight.AddDate(0, 0, 1)},
		{"just before midnight", midnight.AddDate(0, 0, 1).Add(-time.Minute), midnight.AddDate(0, 0, 1)},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := NextPruneRun(tc.now, "00:00", istLoc)
			if err != nil {
				t.Fatalf("NextPruneRun() error: %v", err)
			}
			if !got.Equal(tc.want) {
				t.Fatalf("NextPruneRun(%v) = %v, want %v", tc.now, got, tc.want)
			}
			if !got.After(tc.now) {
				t.Errorf("NextPruneRun(%v) = %v is not strictly in the future", tc.now, got)
			}
			if _, off := got.Zone(); off != 5*60*60+30*60 {
				t.Errorf("NextPruneRun result zone offset = %d, want IST +05:30", off)
			}
			if h, m := got.Hour(), got.Minute(); h != 0 || m != 0 {
				t.Errorf("NextPruneRun result = %02d:%02d, want 00:00", h, m)
			}
		})
	}
}

// TestNextPruneRunCustomTime verifies a non-midnight schedule (the local
// verification path: set AUDIT_LOG_PRUNE_AT a couple of minutes out).
func TestNextPruneRunCustomTime(t *testing.T) {
	istLoc := IST()
	now := time.Date(2026, 10, 1, 14, 30, 0, 0, istLoc)
	got, err := NextPruneRun(now, "14:37", istLoc)
	if err != nil {
		t.Fatalf("NextPruneRun() error: %v", err)
	}
	want := time.Date(2026, 10, 1, 14, 37, 0, 0, istLoc)
	if !got.Equal(want) {
		t.Fatalf("NextPruneRun() = %v, want %v", got, want)
	}
	// A time already passed today rolls to tomorrow.
	got, err = NextPruneRun(now, "09:00", istLoc)
	if err != nil {
		t.Fatalf("NextPruneRun() error: %v", err)
	}
	if want := time.Date(2026, 10, 2, 9, 0, 0, 0, istLoc); !got.Equal(want) {
		t.Fatalf("NextPruneRun(now=14:30, at=09:00) = %v, want %v", got, want)
	}
}

// TestNextPruneRunInvalid rejects a malformed schedule instead of silently
// defaulting, so config validation and the scheduler agree on the contract.
func TestNextPruneRunInvalid(t *testing.T) {
	for _, bad := range []string{"", "25:00", "12:60", "12", "1:2", "ab:cd", "12:3"} {
		if _, err := NextPruneRun(time.Now(), bad, IST()); err == nil {
			t.Errorf("NextPruneRun(%q) = nil error, want error", bad)
		}
	}
}

// TestNextPruneRunNilLocDefaultsIST documents the nil-location default.
func TestNextPruneRunNilLocDefaultsIST(t *testing.T) {
	got, err := NextPruneRun(time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC), "00:00", nil)
	if err != nil {
		t.Fatalf("NextPruneRun() error: %v", err)
	}
	if _, off := got.Zone(); off != 5*60*60+30*60 {
		t.Fatalf("nil loc result offset = %d, want IST +05:30", off)
	}
}

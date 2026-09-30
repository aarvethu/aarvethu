package incident

import (
	"math/rand"
	"testing"
)

func newTestRecorder(size int) *Recorder {
	return &Recorder{
		cfg:   Config{Enabled: true, Service: "test-svc", Environment: "test", QueueSize: size, SampleRatePct: 100, MaxBatch: 10},
		store: NewStore(nil),
		ch:    make(chan Entry, size),
		rng:   rand.New(rand.NewSource(1)),
	}
}

func TestRecorderDropsWhenQueueFull(t *testing.T) {
	r := newTestRecorder(2)
	for i := 0; i < 5; i++ {
		r.Enqueue(Entry{Severity: SeverityError, ErrorMessage: "boom"})
	}
	if got := r.dropped.Load(); got != 3 {
		t.Fatalf("dropped = %d, want 3", got)
	}
	if got := len(r.ch); got != 2 {
		t.Fatalf("queued = %d, want 2", got)
	}
}

func TestRecorderIgnoresNonQualifyingSeverity(t *testing.T) {
	r := newTestRecorder(4)
	r.Enqueue(Entry{Severity: SeverityInfo, ErrorMessage: "noise"})
	r.Enqueue(Entry{Severity: SeverityDebug, ErrorMessage: "noise"})
	if got := len(r.ch); got != 0 {
		t.Fatalf("queued = %d, want 0 for info/debug", got)
	}
}

func TestPrepareDerivesFingerprintAndCode(t *testing.T) {
	r := newTestRecorder(4)
	r.Enqueue(Entry{Severity: SeverityError, ErrorMessage: "user 111 not found", HTTPPath: "/x", HTTPStatus: 500})
	if len(r.ch) != 1 {
		t.Fatal("expected one entry")
	}
	e := <-r.ch
	if e.Fingerprint == "" || e.IncidentCode == "" {
		t.Fatalf("expected fingerprint+code, got %+v", e)
	}
	if e.Service != "test-svc" || e.Environment != "test" {
		t.Fatalf("defaults not applied: %+v", e)
	}
}

func TestDisabledRecorderIsInert(t *testing.T) {
	r := NewRecorder(nil, Config{Enabled: false})
	r.Enqueue(Entry{Severity: SeverityCritical, ErrorMessage: "x"})
	if w, d := r.Stats(); w != 0 || d != 0 {
		t.Fatalf("disabled recorder wrote stats: %d/%d", w, d)
	}
	r.Close()
}

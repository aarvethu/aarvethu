package incident

import (
	"context"
	"log/slog"
	"math/rand"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Config is the recorder's runtime configuration (mirrors config.IncidentConfig
// without importing it, so the package stays dependency-light).
type Config struct {
	Enabled       bool
	Service       string
	Environment   string
	Release       string
	QueueSize     int
	FlushInterval time.Duration
	MaxBatch      int
	SampleRatePct int
}

// Recorder is the single server-side incident sink. It owns a bounded channel
// and a background writer goroutine that batches entries onto its own pool
// connection. A full queue drops entries and counts them — an incident capture
// must never block or crash a response.
type Recorder struct {
	cfg   Config
	store *Store
	ch    chan Entry

	dropped atomic.Int64
	written atomic.Int64

	wg        sync.WaitGroup
	mu        sync.Mutex
	closed    bool
	rng       *rand.Rand
}

// NewRecorder builds a recorder and starts its writer. When disabled the
// recorder is inert (Enqueue is a no-op, no goroutine starts).
func NewRecorder(pool *pgxpool.Pool, cfg Config) *Recorder {
	if cfg.QueueSize <= 0 {
		cfg.QueueSize = 2048
	}
	if cfg.FlushInterval <= 0 {
		cfg.FlushInterval = time.Second
	}
	if cfg.MaxBatch <= 0 {
		cfg.MaxBatch = 50
	}
	if cfg.SampleRatePct == 0 {
		cfg.SampleRatePct = 100
	}
	r := &Recorder{
		cfg:   cfg,
		store:  NewStore(pool),
		ch:    make(chan Entry, cfg.QueueSize),
		rng:   rand.New(rand.NewSource(time.Now().UnixNano())),
	}
	if cfg.Enabled && pool != nil {
		r.wg.Add(1)
		go r.run()
	}
	return r
}

// Enabled reports whether capture is active.
func (r *Recorder) Enabled() bool { return r != nil && r.cfg.Enabled && r.store != nil }

// Enqueue prepares an entry (defaults, fingerprint, sanitisation), applies the
// sampling policy and queues it. It never blocks.
func (r *Recorder) Enqueue(e Entry) {
	if !r.Enabled() {
		return
	}
	if !qualifies(e.Severity) {
		return
	}
	// Sample WARN only; ERROR/CRITICAL are always written.
	if e.Severity == SeverityWarn && r.cfg.SampleRatePct < 100 {
		r.mu.Lock()
		roll := r.rng.Intn(100)
		r.mu.Unlock()
		if roll >= r.cfg.SampleRatePct {
			return
		}
	}
	e = r.prepare(e)

	r.mu.Lock()
	if r.closed {
		r.mu.Unlock()
		return
	}
	select {
	case r.ch <- e:
	default:
		r.dropped.Add(1)
	}
	r.mu.Unlock()
}

// prepare fills defaults, derives the fingerprint/code and sanitises.
func (r *Recorder) prepare(e Entry) Entry {
	if e.OccurredAt.IsZero() {
		e.OccurredAt = time.Now().UTC()
	}
	if e.Service == "" {
		e.Service = r.cfg.Service
	}
	if e.Environment == "" {
		e.Environment = r.cfg.Environment
	}
	if e.Release == "" {
		e.Release = r.cfg.Release
	}
	if e.Fingerprint == "" {
		e.Fingerprint = Fingerprint(e.Service, e.Source, e.ErrorType, e.ErrorMessage, e.HTTPPath, e.HTTPStatus)
	}
	if e.IncidentCode == "" {
		e.IncidentCode = Code(e.Fingerprint)
	}
	SanitizeEntry(&e)
	return e
}

// CodeFor derives the stable, user-facing incident code for a fingerprint
// without queuing anything. The middleware calls it synchronously to put
// X-Incident-Id on the response before the body is flushed.
func (r *Recorder) CodeFor(fingerprint string) string {
	if fingerprint == "" {
		return ""
	}
	return Code(fingerprint)
}

// FingerprintFor exposes fingerprint derivation to middleware.
func (r *Recorder) FingerprintFor(source Source, errorType, message, route string, status int) string {
	return Fingerprint(r.cfg.Service, source, errorType, message, route, status)
}

// run is the background writer: it batches until MaxBatch or a flush tick.
func (r *Recorder) run() {
	defer r.wg.Done()
	ticker := time.NewTicker(r.cfg.FlushInterval)
	defer ticker.Stop()
	buf := make([]Entry, 0, r.cfg.MaxBatch)

	flush := func() {
		if len(buf) == 0 {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		if err := r.store.InsertBatch(ctx, buf); err != nil {
			// Capture failures are warned and swallowed: the incident pipeline
			// must never take down the process it observes.
			slog.Warn("incident write failed", "error", err, "count", len(buf))
		} else {
			r.written.Add(int64(len(buf)))
		}
		cancel()
		buf = buf[:0]
	}

	for {
		select {
		case e, ok := <-r.ch:
			if !ok {
				flush()
				return
			}
			buf = append(buf, e)
			if len(buf) >= r.cfg.MaxBatch {
				flush()
			}
		case <-ticker.C:
			flush()
		}
	}
}

// Close drains and stops the writer. Safe to call once (subsequent calls are
// no-ops). Enqueue after Close is a no-op, never a panic.
func (r *Recorder) Close() {
	if r == nil {
		return
	}
	r.mu.Lock()
	if r.closed {
		r.mu.Unlock()
		return
	}
	r.closed = true
	close(r.ch)
	r.mu.Unlock()
	r.wg.Wait()
}

// Stats returns the written/dropped counters for the boot/health log.
func (r *Recorder) Stats() (written, dropped int64) {
	if r == nil {
		return 0, 0
	}
	return r.written.Load(), r.dropped.Load()
}

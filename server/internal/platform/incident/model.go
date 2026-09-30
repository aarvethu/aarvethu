// Package incident implements AARVETHU's incident capture pipeline.
//
// An "incident" is an unexpected server or client failure worth investigating —
// a panic, a 5xx, or a deduplicated browser crash. It is deliberately NOT the
// same thing as system.audit_log (the append-only user-action audit trail,
// trust rule §12.8): an incident is mutable (status unresolved → resolved),
// carries severity/request metadata and is pruned by retention. Conflating the
// two would break the audit guarantee.
//
// The pipeline is: middleware builds an Entry → Recorder enqueues on a bounded
// channel (never blocking a response) → a background writer batches entries and
// inserts them on its own pool connection. The request's RLS transaction is
// rolled back on any status >= 400 (middleware/rls.go), so an incident row can
// never be written inside the failing request's transaction — the writer must
// use its own connection after the response is written.
package incident

import "time"

// Severity is the incident_severity enum.
type Severity string

const (
	SeverityDebug    Severity = "debug"
	SeverityInfo     Severity = "info"
	SeverityWarn     Severity = "warn"
	SeverityError    Severity = "error"
	SeverityCritical Severity = "critical"
)

// Source is the incident_source enum.
type Source string

const (
	SourceServer Source = "server"
	SourceClient Source = "client"
)

// Status is the incident_status enum.
type Status string

const (
	StatusUnresolved Status = "unresolved"
	StatusResolved   Status = "resolved"
	StatusIgnored    Status = "ignored"
)

// Entry is one incident occurrence ready to be persisted. Zero values mean
// "absent" and are written as SQL NULL where the column is nullable.
type Entry struct {
	IncidentCode  string
	OccurredAt    time.Time
	CorrelationID string
	Fingerprint   string
	Severity      Severity
	Source        Source
	Service       string
	Environment   string
	Release       string
	HTTPMethod    string
	HTTPPath      string
	HTTPStatus    int
	DurationMS    int
	UserID        string
	UserRole      string
	CollegeID     string
	ClientIP      string
	UserAgent     string
	ErrorType     string
	ErrorMessage  string
	StackTrace    string
	Context       map[string]any
}

// qualifies reports whether an entry's severity is always written. WARN and
// above always are; INFO/DEBUG never are (they are counters only). This is a
// deliberate deviation from a "log every error" blueprint: 4xx bodies carry
// validation text and user-typed values, so they are PII risk and pure noise.
func qualifies(sev Severity) bool {
	switch sev {
	case SeverityWarn, SeverityError, SeverityCritical:
		return true
	default:
		return false
	}
}

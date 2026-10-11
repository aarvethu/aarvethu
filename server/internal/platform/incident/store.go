package incident

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Store is the read/write data access for system.incident_log. The write path
// (InsertBatch, Prune) runs on its own pool connection, never the request's RLS
// transaction (which is rolled back on failure).
type Store struct {
	pool *pgxpool.Pool
}

// NewStore wraps a pool.
func NewStore(pool *pgxpool.Pool) *Store { return &Store{pool: pool} }

// Querier is the minimal query surface shared by *pgxpool.Pool and pgx.Tx.
// Reads run through the request's RLS transaction (so the admin/support read
// policy applies); writes run on the recorder's own pool connection.
type Querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// insertColumns is the fixed column order shared by InsertBatch.
var insertColumns = []string{
	"incident_code", "logged_at", "last_seen_at", "occurrence_count",
	"correlation_id", "fingerprint", "severity", "source",
	"service", "environment", "release",
	"http_method", "http_path", "http_status", "duration_ms",
	"user_id", "user_role", "college_id", "client_ip", "user_agent",
	"error_type", "error_message", "stack_trace", "context",
}

// InsertBatch writes one multi-row INSERT for entries. It is the only write
// path; batching is mandatory because a Neon round-trip from Singapore is
// expensive (one INSERT regardless of batch size).
func (s *Store) InsertBatch(ctx context.Context, entries []Entry) error {
	if len(entries) == 0 {
		return nil
	}
	var b strings.Builder
	b.WriteString("INSERT INTO system.incident_log (")
	b.WriteString(strings.Join(insertColumns, ", "))
	b.WriteString(") VALUES ")

	args := make([]any, 0, len(entries)*len(insertColumns))
	for i, e := range entries {
		if i > 0 {
			b.WriteString(", ")
		}
		b.WriteString("(")
		for j := range insertColumns {
			if j > 0 {
				b.WriteString(", ")
			}
			args = append(args, entryArg(e, insertColumns[j]))
			fmt.Fprintf(&b, "$%d", len(args))
		}
		b.WriteString(")")
	}
	_, err := s.pool.Exec(ctx, b.String(), args...)
	return err
}

// entryArg maps an entry field to its bound value (nil for SQL NULL).
func entryArg(e Entry, col string) any {
	switch col {
	case "incident_code":
		return e.IncidentCode
	case "logged_at":
		if e.OccurredAt.IsZero() {
			return time.Now().UTC()
		}
		return e.OccurredAt
	case "last_seen_at":
		if e.OccurredAt.IsZero() {
			return time.Now().UTC()
		}
		return e.OccurredAt
	case "occurrence_count":
		return 1
	case "correlation_id":
		return nullStr(e.CorrelationID)
	case "fingerprint":
		return e.Fingerprint
	case "severity":
		return string(e.Severity)
	case "source":
		return string(e.Source)
	case "service":
		return e.Service
	case "environment":
		return e.Environment
	case "release":
		return nullStr(e.Release)
	case "http_method":
		return nullStr(e.HTTPMethod)
	case "http_path":
		return nullStr(e.HTTPPath)
	case "http_status":
		if e.HTTPStatus == 0 {
			return nil
		}
		return e.HTTPStatus
	case "duration_ms":
		if e.DurationMS == 0 {
			return nil
		}
		return e.DurationMS
	case "user_id":
		return nullableUUID(e.UserID)
	case "user_role":
		return nullStr(e.UserRole)
	case "college_id":
		return nullableUUID(e.CollegeID)
	case "client_ip":
		if net.ParseIP(e.ClientIP) == nil {
			return nil
		}
		return e.ClientIP
	case "user_agent":
		return nullStr(e.UserAgent)
	case "error_type":
		return nullStr(e.ErrorType)
	case "error_message":
		return nullStr(e.ErrorMessage)
	case "stack_trace":
		return nullStr(e.StackTrace)
	case "context":
		if len(e.Context) == 0 {
			return nil
		}
		b, err := json.Marshal(e.Context)
		if err != nil {
			return nil
		}
		// NEVER bind []byte: the pool runs pgx QueryExecModeExec
		// (platform/db/postgres.go), which sends parameters with no type OIDs
		// and encodes args by their Go type. []byte encodes as bytea (\x-hex),
		// which jsonb rejects with SQLSTATE 22P02 ("invalid input syntax for
		// type json"). A string crosses verbatim and jsonb_in parses it. See
		// docs/server-architecture.md §5.19.
		return string(b)
	}
	return nil
}

// Record is a read projection of one incident row.
type Record struct {
	ID              string         `json:"id"`
	IncidentCode    string         `json:"incident_code"`
	LoggedAt        string         `json:"logged_at"`
	LastSeenAt      string         `json:"last_seen_at"`
	OccurrenceCount int            `json:"occurrence_count"`
	CorrelationID   string         `json:"correlation_id,omitempty"`
	Fingerprint     string         `json:"fingerprint"`
	Severity        string         `json:"severity"`
	Source          string         `json:"source"`
	Service         string         `json:"service"`
	Environment     string         `json:"environment"`
	Release         string         `json:"release,omitempty"`
	HTTPMethod      string         `json:"http_method,omitempty"`
	HTTPPath        string         `json:"http_path,omitempty"`
	HTTPStatus      int            `json:"http_status,omitempty"`
	DurationMS      int            `json:"duration_ms,omitempty"`
	UserID          string         `json:"user_id,omitempty"`
	UserRole        string         `json:"user_role,omitempty"`
	CollegeID       string         `json:"college_id,omitempty"`
	ClientIPMasked  string         `json:"client_ip_masked,omitempty"`
	UserAgent       string         `json:"user_agent,omitempty"`
	ErrorType       string         `json:"error_type,omitempty"`
	ErrorMessage    string         `json:"error_message,omitempty"`
	StackTrace      string         `json:"stack_trace,omitempty"`
	Context         map[string]any `json:"context,omitempty"`
	Status          string         `json:"status"`
	ResolvedAt      string         `json:"resolved_at,omitempty"`
	ResolvedBy      string         `json:"resolved_by,omitempty"`
}

const recordColumns = `
	id, incident_code, logged_at::text, last_seen_at::text, occurrence_count,
	COALESCE(correlation_id, ''), fingerprint, severity::text, source::text,
	service, environment, COALESCE(release, ''),
	COALESCE(http_method, ''), COALESCE(http_path, ''), COALESCE(http_status, 0),
	COALESCE(duration_ms, 0),
	COALESCE(user_id::text, ''), COALESCE(user_role, ''), COALESCE(college_id::text, ''),
	COALESCE(host(client_ip), ''), COALESCE(user_agent, ''),
	COALESCE(error_type, ''), COALESCE(error_message, ''), COALESCE(stack_trace, ''),
	context, status::text, COALESCE(resolved_at::text, ''), COALESCE(resolved_by::text, '')`

func scanRecord(row pgx.Row) (*Record, error) {
	var r Record
	var ctxRaw []byte
	if err := row.Scan(
		&r.ID, &r.IncidentCode, &r.LoggedAt, &r.LastSeenAt, &r.OccurrenceCount,
		&r.CorrelationID, &r.Fingerprint, &r.Severity, &r.Source,
		&r.Service, &r.Environment, &r.Release,
		&r.HTTPMethod, &r.HTTPPath, &r.HTTPStatus, &r.DurationMS,
		&r.UserID, &r.UserRole, &r.CollegeID, &r.ClientIPMasked, &r.UserAgent,
		&r.ErrorType, &r.ErrorMessage, &r.StackTrace,
		&ctxRaw, &r.Status, &r.ResolvedAt, &r.ResolvedBy,
	); err != nil {
		return nil, err
	}
	r.ClientIPMasked = MaskIP(r.ClientIPMasked)
	if len(ctxRaw) > 0 {
		_ = json.Unmarshal(ctxRaw, &r.Context)
	}
	return &r, nil
}

// Filter is the admin console query filter.
type Filter struct {
	Severity string
	Source   string
	Service  string
	Status   string
	Query    string
	Limit    int
	Offset   int
}

// List returns incidents newest-first under the given filter.
func (s *Store) List(ctx context.Context, q Querier, f Filter) ([]Record, int, error) {
	if f.Limit <= 0 || f.Limit > 200 {
		f.Limit = 100
	}
	where := []string{"1=1"}
	args := []any{}
	add := func(clause string, val any) {
		args = append(args, val)
		where = append(where, fmt.Sprintf(clause, len(args)))
	}
	if f.Severity != "" {
		add("severity = $%d::incident_severity", f.Severity)
	}
	if f.Source != "" {
		add("source = $%d::incident_source", f.Source)
	}
	if f.Service != "" {
		add("service = $%d", f.Service)
	}
	if f.Status != "" {
		add("status = $%d::incident_status", f.Status)
	}
	if f.Query != "" {
		args = append(args, "%"+f.Query+"%")
		n := len(args)
		where = append(where, fmt.Sprintf(
			"(incident_code ILIKE $%d OR COALESCE(correlation_id,'') ILIKE $%d OR COALESCE(error_message,'') ILIKE $%d)",
			n, n, n))
	}
	clause := strings.Join(where, " AND ")

	var total int
	if err := q.QueryRow(ctx, "SELECT count(*) FROM system.incident_log WHERE "+clause, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, f.Limit, f.Offset)
	limitN, offsetN := len(args)-1, len(args)
	rows, err := q.Query(ctx, fmt.Sprintf(
		"SELECT %s FROM system.incident_log WHERE %s ORDER BY logged_at DESC LIMIT $%d OFFSET $%d",
		recordColumns, clause, limitN, offsetN), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := []Record{}
	for rows.Next() {
		r, err := scanRecord(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, *r)
	}
	return out, total, rows.Err()
}

// Get returns one incident by id.
func (s *Store) Get(ctx context.Context, q Querier, id string) (*Record, error) {
	row := q.QueryRow(ctx, "SELECT "+recordColumns+" FROM system.incident_log WHERE id = $1::uuid LIMIT 1", id)
	return scanRecord(row)
}

// SetStatus updates the mutable status of one incident and returns the row.
func (s *Store) SetStatus(ctx context.Context, q Querier, id, status, by string) (*Record, error) {
	tag, err := q.Exec(ctx, `
		UPDATE system.incident_log
		SET status = $2::incident_status,
		    resolved_at = CASE WHEN $2 = 'resolved' THEN now() ELSE resolved_at END,
		    resolved_by = CASE WHEN $2 = 'resolved' THEN $3::citext ELSE resolved_by END
		WHERE id = $1::uuid`,
		id, status, nullStr(by))
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, pgx.ErrNoRows
	}
	return s.Get(ctx, q, id)
}

// Metrics holds the KPI counters for the console header.
type Metrics struct {
	Total          int            `json:"total"`
	Unresolved     int            `json:"unresolved"`
	Last24h        int            `json:"last_24h"`
	CriticalLast24 int            `json:"critical_last_24h"`
	BySeverity     map[string]int `json:"by_severity"`
}

// Metrics aggregates the dashboard counters over the given window.
func (s *Store) Metrics(ctx context.Context, q Querier) (*Metrics, error) {
	m := &Metrics{BySeverity: map[string]int{}}
	err := q.QueryRow(ctx, `
		SELECT
			count(*),
			count(*) FILTER (WHERE status = 'unresolved'),
			count(*) FILTER (WHERE logged_at > now() - INTERVAL '24 hours'),
			count(*) FILTER (WHERE logged_at > now() - INTERVAL '24 hours' AND severity = 'critical')
		FROM system.incident_log`).Scan(&m.Total, &m.Unresolved, &m.Last24h, &m.CriticalLast24)
	if err != nil {
		return nil, err
	}
	rows, err := q.Query(ctx, `SELECT severity::text, count(*) FROM system.incident_log GROUP BY severity`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var sev string
		var n int
		if err := rows.Scan(&sev, &n); err != nil {
			return nil, err
		}
		m.BySeverity[sev] = n
	}
	return m, rows.Err()
}

// Bucket is one point of the 24-hour trend chart.
type Bucket struct {
	Hour     string `json:"hour"`
	Total    int    `json:"total"`
	Critical int    `json:"critical"`
}

// Timeseries returns hourly buckets for the trend chart. Inline SQL (no chart
// dependency, no DB function) keeps the read path self-contained.
func (s *Store) Timeseries(ctx context.Context, q Querier, hours int) ([]Bucket, error) {
	if hours <= 0 || hours > 168 {
		hours = 24
	}
	rows, err := q.Query(ctx, `
		WITH buckets AS (
			SELECT generate_series(
				date_trunc('hour', now()) - ($1::int - 1) * INTERVAL '1 hour',
				date_trunc('hour', now()),
				INTERVAL '1 hour') AS hour
		)
		SELECT b.hour::text,
		       count(i.id),
		       count(i.id) FILTER (WHERE i.severity = 'critical')
		FROM buckets b
		LEFT JOIN system.incident_log i
		  ON date_trunc('hour', i.logged_at) = b.hour
		GROUP BY b.hour
		ORDER BY b.hour`, hours)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Bucket{}
	for rows.Next() {
		var b Bucket
		if err := rows.Scan(&b.Hour, &b.Total, &b.Critical); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

// PruneResult reports what a prune pass removed.
type PruneResult struct {
	FunctionDeleted int `json:"function_deleted"`
	DryRun          bool `json:"dry_run"`
}

// Prune removes incidents older than before via the SECURITY DEFINER function
// (the table has no DELETE policy by design). Whole expired partitions are
// dropped by the function when possible.
func (s *Store) Prune(ctx context.Context, before time.Time, dry bool) (*PruneResult, error) {
	var deleted int
	if err := s.pool.QueryRow(ctx,
		`SELECT system.fn_prune_incidents($1, $2)`, before, dry).Scan(&deleted); err != nil {
		return nil, err
	}
	return &PruneResult{FunctionDeleted: deleted, DryRun: dry}, nil
}

func nullStr(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func nullableUUID(s string) any {
	if s == "" {
		return nil
	}
	return s
}

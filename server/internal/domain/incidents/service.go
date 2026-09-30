package incidents

import (
	"context"
	"strings"

	"github.com/aarvethu/server/internal/platform/incident"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// validStatuses is the incident_status enum, as accepted from the console.
var validStatuses = map[string]bool{
	string(incident.StatusUnresolved): true,
	string(incident.StatusResolved):   true,
	string(incident.StatusIgnored):    true,
}

// Service validates and coordinates incident reads, status writes and client
// reports. The Recorder is the single write path for capture (server and
// client); status mutations are the only direct writes.
type Service struct {
	repo     *Repository
	recorder *incident.Recorder
}

// NewService builds the service.
func NewService(repo *Repository, recorder *incident.Recorder) *Service {
	return &Service{repo: repo, recorder: recorder}
}

// ReportInput is a sanitized-on-arrival client crash report.
type ReportInput struct {
	Message   string `json:"message"`
	Stack     string `json:"stack"`
	ErrorType string `json:"error_type"`
	Severity  string `json:"severity"`
	Route     string `json:"route"`
	Component string `json:"component"`
	Build     string `json:"build"`
}

// ReportMeta is request-derived context attached to a client report (never
// trusted from the body).
type ReportMeta struct {
	ClientIP      string
	UserAgent     string
	UserID        string
	UserRole      string
	CollegeID     string
	CorrelationID string
}

// Report enqueues a client incident and returns its stable code. It never
// fails on a database problem: capture is best-effort and must never make the
// reporting client loop.
func (s *Service) Report(ctx context.Context, in ReportInput, meta ReportMeta) (string, error) {
	if strings.TrimSpace(in.Message) == "" && strings.TrimSpace(in.Stack) == "" {
		return "", phttp.NewBadRequest("message or stack is required")
	}
	severity := incident.Severity(strings.ToLower(strings.TrimSpace(in.Severity)))
	switch severity {
	case incident.SeverityWarn, incident.SeverityError, incident.SeverityCritical:
	default:
		severity = incident.SeverityError
	}
	route := truncate(in.Route, 512)
	fp := s.recorder.FingerprintFor(incident.SourceClient, in.ErrorType, in.Message, route, 0)
	code := s.recorder.CodeFor(fp)
	s.recorder.Enqueue(incident.Entry{
		CorrelationID: meta.CorrelationID,
		Fingerprint:   fp,
		IncidentCode:  code,
		Severity:      severity,
		Source:        incident.SourceClient,
		HTTPPath:      route,
		UserID:        meta.UserID,
		UserRole:      meta.UserRole,
		CollegeID:     meta.CollegeID,
		ClientIP:      meta.ClientIP,
		UserAgent:     meta.UserAgent,
		ErrorType:     in.ErrorType,
		ErrorMessage:  in.Message,
		StackTrace:    in.Stack,
		Context: map[string]any{
			"route":     route,
			"component": truncate(in.Component, 256),
			"build":     truncate(in.Build, 128),
		},
	})
	return code, nil
}

// List delegates a filtered read.
func (s *Service) List(ctx context.Context, q incident.Querier, f incident.Filter) ([]incident.Record, int, error) {
	return s.repo.List(ctx, q, f)
}

// Get delegates a single read.
func (s *Service) Get(ctx context.Context, q incident.Querier, id string) (*incident.Record, error) {
	return s.repo.Get(ctx, q, id)
}

// Metrics delegates the KPI read.
func (s *Service) Metrics(ctx context.Context, q incident.Querier) (*incident.Metrics, error) {
	return s.repo.Metrics(ctx, q)
}

// Timeseries delegates the trend read.
func (s *Service) Timeseries(ctx context.Context, q incident.Querier, hours int) ([]incident.Bucket, error) {
	return s.repo.Timeseries(ctx, q, hours)
}

// SetStatus validates and applies a status change.
func (s *Service) SetStatus(ctx context.Context, q incident.Querier, id, status, by string) (*incident.Record, error) {
	status = strings.ToLower(strings.TrimSpace(status))
	if !validStatuses[status] {
		return nil, phttp.NewBadRequest("status must be unresolved, resolved or ignored")
	}
	return s.repo.SetStatus(ctx, q, id, status, by)
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max]
}

package admissions

import (
	"context"
	"errors"
	"reflect"
	"testing"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type queuedRow struct {
	values []any
	err    error
}

func (r queuedRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	if len(dest) != len(r.values) {
		return errors.New("unexpected scan destination count")
	}
	for i := range dest {
		reflect.ValueOf(dest[i]).Elem().Set(reflect.ValueOf(r.values[i]))
	}
	return nil
}

type execCall struct {
	args []any
}

type fakeTx struct {
	pgx.Tx
	rows  []pgx.Row
	execs []execCall
}

func (tx *fakeTx) QueryRow(_ context.Context, _ string, _ ...any) pgx.Row {
	if len(tx.rows) == 0 {
		return queuedRow{err: errors.New("unexpected query")}
	}
	row := tx.rows[0]
	tx.rows = tx.rows[1:]
	return row
}

func (tx *fakeTx) Exec(_ context.Context, _ string, arguments ...any) (pgconn.CommandTag, error) {
	tx.execs = append(tx.execs, execCall{args: arguments})
	return pgconn.NewCommandTag("UPDATE 1"), nil
}

func assertAPIError(t *testing.T, err error, status int, message string) {
	t.Helper()
	var apiErr *phttp.APIError
	if !errors.As(err, &apiErr) {
		t.Fatalf("expected APIError, got %T (%v)", err, err)
	}
	if apiErr.Status != status || apiErr.Message != message {
		t.Fatalf("unexpected API error: status=%d message=%q", apiErr.Status, apiErr.Message)
	}
}

func TestPayRejectsExistingPaidPaymentBeforeGateway(t *testing.T) {
	tx := &fakeTx{rows: []pgx.Row{
		queuedRow{values: []any{
			"app-id", "ARV-APP-TEST", "student-id", "student@example.com", "college-id", "course-id",
			"submitted", "", "2026-09-20 10:00:00+00", "2026-09-20 10:00:00+00",
		}},
		queuedRow{values: []any{true}},
	}}
	service := NewPaymentService(NewRepository(), nil, nil, nil)

	_, err := service.Pay(context.Background(), tx, "student@example.com", PayRequest{
		ApplicationID: "app-id",
		Type:          "application_fee",
		Method:        "UPI",
		Outcome:       "success",
		Consent:       true,
	})

	assertAPIError(t, err, 409, "This fee has already been paid.")
	if len(tx.execs) != 0 {
		t.Fatalf("duplicate payment attempted %d writes", len(tx.execs))
	}
}

func TestCreateApplicationMapsActiveUniqueConflict(t *testing.T) {
	tx := &fakeTx{rows: []pgx.Row{
		queuedRow{values: []any{1}},
		queuedRow{err: pgx.ErrNoRows},
		queuedRow{err: &pgconn.PgError{Code: "23505", ConstraintName: "uq_apps_active"}},
	}}
	service := NewService(NewRepository())

	_, err := service.CreateApplication(
		context.Background(), tx, "student@example.com", "student-id", "college-id", "course-id",
	)

	assertAPIError(t, err, 409, "You already have an application for this course.")
}

func TestCorrectionReasonPersistsToTimeline(t *testing.T) {
	tx := &fakeTx{rows: []pgx.Row{
		queuedRow{values: []any{
			"app-id", "ARV-APP-TEST", "student-id", "student@example.com", "college-id", "course-id",
			"under_review", "", "2026-09-20 10:00:00+00", "2026-09-20 10:00:00+00",
		}},
	}}
	service := NewStatusService(NewRepository(), nil)

	app, err := service.ChangeStatus(
		context.Background(), tx, "college-id", "Example College", "app-id", "correction_required",
		"reviewer@example.com", "  Please update your 12th percentage.  ",
	)
	if err != nil {
		t.Fatal(err)
	}
	if app.Status != "correction_required" {
		t.Fatalf("unexpected status %q", app.Status)
	}
	if len(tx.execs) != 3 {
		t.Fatalf("expected status, timeline, and notification writes; got %d", len(tx.execs))
	}
	if got := tx.execs[1].args[2]; got != "Correction required: Please update your 12th percentage." {
		t.Fatalf("unexpected timeline note %q", got)
	}
	if got := tx.execs[2].args[1]; got != "Example College needs changes to your application." {
		t.Fatalf("unexpected notification %q", got)
	}
}

func TestConfirmedApplicationActivatesDirectMembership(t *testing.T) {
	tx := &fakeTx{}
	repo := NewRepository()
	if err := repo.UpdateApplicationStatus(context.Background(), tx, "app-1", "confirmed"); err != nil {
		t.Fatal(err)
	}
	if len(tx.execs) != 2 {
		t.Fatalf("expected status update + direct membership activation; got %d writes", len(tx.execs))
	}
	if got := tx.execs[1].args[0]; got != "app-1" {
		t.Fatalf("membership activation got application %v, want app-1", got)
	}
}

func TestNonConfirmedApplicationSkipsMembershipActivation(t *testing.T) {
	tx := &fakeTx{}
	repo := NewRepository()
	if err := repo.UpdateApplicationStatus(context.Background(), tx, "app-1", "under_review"); err != nil {
		t.Fatal(err)
	}
	if len(tx.execs) != 1 {
		t.Fatalf("expected only the status update for a non-confirmed status; got %d writes", len(tx.execs))
	}
}

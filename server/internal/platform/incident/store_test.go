package incident

import (
	"encoding/json"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
)

// fullEntry populates every field so entryArg never returns a nil short-circuit.
func fullEntry() Entry {
	return Entry{
		IncidentCode:  "ERR-TEST0001",
		CorrelationID: "req-123",
		Fingerprint:   "fp",
		Severity:      SeverityError,
		Source:        SourceServer,
		Service:       "svc",
		Environment:   "test",
		Release:       "rel",
		HTTPMethod:    "GET",
		HTTPPath:      "/x",
		HTTPStatus:    500,
		DurationMS:    12,
		UserID:        "11111111-1111-1111-1111-111111111111",
		UserRole:      "student",
		CollegeID:     "22222222-2222-2222-2222-222222222222",
		ClientIP:      "1.2.3.4",
		UserAgent:     "test-agent",
		ErrorType:     "internal",
		ErrorMessage:  "boom",
		StackTrace:    "stack",
		Context:       map[string]any{"route": "/x"},
	}
}

// TestEntryArgNeverBindsRawBytes guards the whole insert column set against the
// []byte→bytea coercion that jsonb rejects under QueryExecModeExec.
func TestEntryArgNeverBindsRawBytes(t *testing.T) {
	e := fullEntry()
	for _, col := range insertColumns {
		arg := entryArg(e, col)
		switch arg.(type) {
		case []byte:
			t.Fatalf("entryArg(%q) bound []byte — it encodes as bytea and jsonb rejects it (SQLSTATE 22P02)", col)
		case json.RawMessage:
			t.Fatalf("entryArg(%q) bound json.RawMessage — it encodes as bytea (SQLSTATE 22P02)", col)
		}
	}
}

// TestEntryArgContextEncodesAsJSONUnderExecMode reproduces the exact production
// encoding path: pgx QueryExecModeExec calls Map.Encode(0, TextFormatCode, arg).
// A string must cross as raw JSON text; []byte would cross as \x-hex.
func TestEntryArgContextEncodesAsJSONUnderExecMode(t *testing.T) {
	m := pgtype.NewMap()
	enc, err := m.Encode(0, pgtype.TextFormatCode, entryArg(fullEntry(), "context"), nil)
	if err != nil {
		t.Fatalf("Encode: %v", err)
	}
	if got, want := string(enc), `{"route":"/x"}`; got != want {
		t.Fatalf("context encoded as %q, want %q (\\x-prefixed means []byte/bytea regression)", got, want)
	}
}

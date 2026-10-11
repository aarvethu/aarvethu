package pgjson

import "testing"

// TestMarshalReturnsString guards the contract: the value bound to a jsonb
// parameter must be a string, never []byte (which pgx would encode as bytea
// under QueryExecModeExec → SQLSTATE 22P02).
func TestMarshalReturnsString(t *testing.T) {
	got, err := Marshal(map[string]string{"route": "/x"})
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	if got != `{"route":"/x"}` {
		t.Fatalf("Marshal = %q, want %q", got, `{"route":"/x"}`)
	}
	if _, ok := any(got).(string); !ok {
		t.Fatalf("Marshal returned %T, want string", got)
	}

	empty, err := Marshal([]string(nil))
	if err != nil {
		t.Fatalf("Marshal(nil slice): %v", err)
	}
	if empty != "null" {
		t.Fatalf("Marshal(nil slice) = %q, want %q", empty, "null")
	}
}

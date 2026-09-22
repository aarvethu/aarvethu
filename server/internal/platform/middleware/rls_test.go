package middleware

import (
	"reflect"
	"testing"
	"time"
)

func TestBuildRLSConfigStatementCombinesPresentValues(t *testing.T) {
	query, args := buildRLSConfigStatement(8*time.Second, [][2]string{
		{"app.current_user_id", "user-1"},
		{"app.current_user_email", ""},
		{"app.current_user_role", "admin"},
	})

	wantQuery := "SELECT set_config('statement_timeout', $1, true), " +
		"set_config('jit', 'off', true), " +
		"set_config('app.current_user_id', $2, true), " +
		"set_config('app.current_user_role', $3, true)"
	if query != wantQuery {
		t.Fatalf("query = %q, want %q", query, wantQuery)
	}
	wantArgs := []any{"8s", "user-1", "admin"}
	if !reflect.DeepEqual(args, wantArgs) {
		t.Fatalf("args = %#v, want %#v", args, wantArgs)
	}
}

func TestBuildRLSConfigStatementDefaultsInvalidTimeout(t *testing.T) {
	query, args := buildRLSConfigStatement(0, nil)
	if query != "SELECT set_config('statement_timeout', $1, true), set_config('jit', 'off', true)" {
		t.Fatalf("query = %q", query)
	}
	if !reflect.DeepEqual(args, []any{"8s"}) {
		t.Fatalf("args = %#v", args)
	}
}

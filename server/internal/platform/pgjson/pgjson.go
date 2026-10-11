// Package pgjson marshals values for Postgres json/jsonb parameters.
//
// The server runs pgx in QueryExecModeExec (platform/db/postgres.go), which
// sends parameters with no type OIDs and encodes them by their Go type: []byte
// encodes as bytea (\x-hex) and Postgres rejects it with SQLSTATE 22P02
// ("invalid input syntax for type json"). JSON must always cross as a string.
//
// Use Marshal (or an explicit nil-guarded string(value)) for every json/jsonb
// parameter — never bind []byte or json.RawMessage directly. See
// docs/server-architecture.md §5.19.
package pgjson

import "encoding/json"

// Marshal returns v as raw JSON text (a string), safe to bind to a json/jsonb
// column or a $n::jsonb parameter under QueryExecModeExec.
func Marshal(v any) (string, error) {
	b, err := json.Marshal(v)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

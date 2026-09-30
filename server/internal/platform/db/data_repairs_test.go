package db

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

// TestDataRepairsWellFormed guards the data-repair registry: every entry must
// name a real file in server/migrations, carry a label and a non-empty Applied
// predicate, and no file may be listed twice. A stale File or an empty
// predicate would make the guard either query the wrong thing or silently
// report the repair as applied.
func TestDataRepairsWellFormed(t *testing.T) {
	migrationsDir := filepath.Join("..", "..", "..", "migrations")
	entries, err := os.ReadDir(migrationsDir)
	if err != nil {
		t.Fatalf("read migrations dir %s: %v", migrationsDir, err)
	}
	files := map[string]bool{}
	for _, entry := range entries {
		if !entry.IsDir() {
			files[entry.Name()] = true
		}
	}

	seen := map[string]bool{}
	for _, repair := range dataRepairs {
		if repair.File == "" {
			t.Errorf("data repair has an empty File")
			continue
		}
		if !files[repair.File] {
			t.Errorf("data repair %q names a file that does not exist in server/migrations", repair.File)
		}
		if repair.Name == "" {
			t.Errorf("data repair %q has an empty Name", repair.File)
		}
		if repair.Applied == "" {
			t.Errorf("data repair %q has an empty Applied predicate", repair.File)
		}
		if seen[repair.File] {
			t.Errorf("data repair %q is listed more than once", repair.File)
		}
		seen[repair.File] = true
	}
}

// TestMergePendingMigrationsOrdersRepairsWithSchema pins the union the
// --apply-pending path relies on: a pending data repair must be interleaved
// with the schema migrations in numeric order (067 before 068), each file
// exactly once, and an empty input must not add a spurious entry.
func TestMergePendingMigrationsOrdersRepairsWithSchema(t *testing.T) {
	got := MergePendingMigrations(
		[]string{"068_incident_log.sql", "063_profile_completion_gate.sql"},
		[]string{"067_public_college_profile_backfill.sql"},
	)
	want := []string{
		"063_profile_completion_gate.sql",
		"067_public_college_profile_backfill.sql",
		"068_incident_log.sql",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("MergePendingMigrations() = %v, want %v", got, want)
	}

	// Duplicates collapse; order is numeric.
	got = MergePendingMigrations(
		[]string{"068_incident_log.sql"},
		[]string{"067_public_college_profile_backfill.sql", "067_public_college_profile_backfill.sql"},
	)
	want = []string{
		"067_public_college_profile_backfill.sql",
		"068_incident_log.sql",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("MergePendingMigrations(dedup) = %v, want %v", got, want)
	}

	if got := MergePendingMigrations(nil, nil); len(got) != 0 {
		t.Errorf("MergePendingMigrations(nil, nil) = %v, want empty", got)
	}
}

// TestDataRepairRemediationHintIsExecutable mirrors TestRemediationHintIsExecutable
// for the data-repair runbook: an operator copying it must not hit a second
// failure. It must name the pending file, `cd server`, `--confirm-host=`,
// `--apply-pending`, and end with `--verify`.
func TestDataRepairRemediationHintIsExecutable(t *testing.T) {
	files := []string{"067_public_college_profile_backfill.sql"}
	hint := DataRepairRemediationHint(files)
	for _, want := range []string{
		"067_public_college_profile_backfill.sql",
		"cd server",
		"--confirm-host=",
		"--apply-pending",
		"--verify",
	} {
		if !strings.Contains(hint, want) {
			t.Errorf("DataRepairRemediationHint missing %q:\n%s", want, hint)
		}
	}
	if got := DataRepairRemediationHint(nil); got != "" {
		t.Errorf("DataRepairRemediationHint(nil) = %q, want empty", got)
	}
}

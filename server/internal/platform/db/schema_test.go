package db

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

// TestSchemaRegistryWellFormed guards the boot-time schema contract against
// typos: every entry must be schema-qualified with non-empty parts, and no
// duplicate may appear. A malformed entry would make VerifySchema query the
// wrong name and could either mask drift or fail a healthy database.
func TestSchemaRegistryWellFormed(t *testing.T) {
	seen := map[string]bool{}
	check := func(kind string, names []string) {
		for _, name := range names {
			parts := strings.Split(name, ".")
			if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
				t.Errorf("%s %q is not schema-qualified", kind, name)
			}
			key := kind + ":" + name
			if seen[key] {
				t.Errorf("duplicate %s %q", kind, name)
			}
			seen[key] = true
		}
	}
	check("relation", requiredRelations)
	check("function", requiredFunctions)
	check("index", requiredIndexes)

	for rel, cols := range requiredColumns {
		if parts := strings.Split(rel, "."); len(parts) != 2 || parts[0] == "" || parts[1] == "" {
			t.Errorf("column relation %q is not schema-qualified", rel)
		}
		colSeen := map[string]bool{}
		for _, col := range cols {
			if col == "" {
				t.Errorf("relation %s has an empty required column", rel)
			}
			if colSeen[col] {
				t.Errorf("relation %s has duplicate required column %q", rel, col)
			}
			colSeen[col] = true
		}
	}

	for enum, labels := range requiredEnumValues {
		if !strings.Contains(enum, "_") {
			t.Errorf("enum %q does not look like an enum type name", enum)
		}
		labelSeen := map[string]bool{}
		for _, label := range labels {
			if label == "" {
				t.Errorf("enum %s has an empty label", enum)
			}
			if labelSeen[label] {
				t.Errorf("enum %s has duplicate label %q", enum, label)
			}
			labelSeen[label] = true
		}
	}
}

// TestEveryRequiredObjectMapsToAMigration keeps the guard's remediation hints
// honest. Every object VerifySchema checks must have a mapping, every mapped
// file must exist in server/migrations, and no stale mapping may linger for an
// object that is no longer required. Without this, the hint list silently rots
// and an operator is pointed at the wrong migration.
func TestEveryRequiredObjectMapsToAMigration(t *testing.T) {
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

	expected := map[string]bool{}
	for _, name := range requiredRelations {
		expected["relation "+name] = true
	}
	for _, name := range requiredFunctions {
		expected["function "+name] = true
	}
	for _, name := range requiredIndexes {
		expected["index "+name] = true
	}
	for rel, cols := range requiredColumns {
		for _, col := range cols {
			expected["column "+rel+"."+col] = true
		}
	}
	for enum, labels := range requiredEnumValues {
		for _, label := range labels {
			expected["enum "+enum+"."+label] = true
		}
	}

	for key := range expected {
		file, ok := requiredObjectMigrations[key]
		if !ok {
			t.Errorf("required object %q has no migration mapping", key)
			continue
		}
		if !files[file] {
			t.Errorf("required object %q maps to %q, which does not exist in server/migrations", key, file)
		}
	}
	for key := range requiredObjectMigrations {
		if !expected[key] {
			t.Errorf("migration mapping %q does not match any required object (stale entry)", key)
		}
	}
}

// TestPendingMigrationsOrdersAndDeduplicates proves the remediation hint lists
// each pending file once, in migration-number order, and ignores objects it
// cannot map.
func TestPendingMigrationsOrdersAndDeduplicates(t *testing.T) {
	missing := []string{
		"function catalog.fn_record_growth_unlock",       // 061
		"enum crm_wallet_kind.growth_bonus",              // 060
		"relation catalog.college_invoices",              // 059
		"function catalog.fn_college_applicant_profile",  // 058
		"column catalog.college_admission.admission_fee", // 062 (column-only)
		"column admissions.payments.college_fee",         // 054 (column-only)
		"relation catalog.college_invoices",              // duplicate of 059
		"relation not.a.required.object",                 // unmapped -> ignored
	}
	want := []string{
		"054_payment_fee_breakdown.sql",
		"058_college_applicant_profile.sql",
		"059_college_invoices.sql",
		"060_growth_tier_enums.sql",
		"061_college_growth_tiers.sql",
		"062_college_admission_fee.sql",
	}
	if got := PendingMigrations(missing); !reflect.DeepEqual(got, want) {
		t.Errorf("PendingMigrations() = %v, want %v", got, want)
	}
	if got := PendingMigrations(nil); len(got) != 0 {
		t.Errorf("PendingMigrations(nil) = %v, want empty", got)
	}
}

// TestRemediationHintIsExecutable guards the guard's only runbook: an operator
// copying it at 21:37 on a failed deploy must not hit a second failure. The
// hint must cd into the module root (go run fails from the repo root), name the
// target with --confirm-host (cmd/migrate always refuses a remote DDL run
// without it), list every pending file exactly once in numeric order, and offer
// the one-command --apply-pending remediation plus the --verify postflight.
func TestRemediationHintIsExecutable(t *testing.T) {
	missing := []string{
		"relation system.profile_sections",       // 064
		"function catalog.fn_profile_completion", // 063
		"relation system.profile_fields",         // 064 (duplicate file)
	}
	hint := RemediationHint(missing)
	for _, want := range []string{"cd server", "--confirm-host=", "--apply-pending", "--verify"} {
		if !strings.Contains(hint, want) {
			t.Errorf("RemediationHint missing %q:\n%s", want, hint)
		}
	}

	pending := PendingMigrations(missing) // 063 then 064
	if want := []string{"063_profile_completion_gate.sql", "064_admin_config_tables.sql"}; !reflect.DeepEqual(pending, want) {
		t.Fatalf("PendingMigrations() = %v, want %v", pending, want)
	}
	last := -1
	for _, file := range pending {
		if got := strings.Count(hint, file); got != 1 {
			t.Errorf("pending file %s appears %d times, want exactly 1:\n%s", file, got, hint)
		}
		idx := strings.Index(hint, file)
		if idx <= last {
			t.Errorf("pending file %s is out of order in:\n%s", file, hint)
		}
		last = idx
	}
	if got := RemediationHint(nil); got != "" {
		t.Errorf("RemediationHint(nil) = %q, want empty", got)
	}
}

// TestRequiredObjectMigration proves --apply-pending can resolve a mapped
// object and refuses an unknown one instead of silently skipping it.
func TestRequiredObjectMigration(t *testing.T) {
	file, ok := RequiredObjectMigration("function catalog.fn_profile_completion")
	if !ok || file != "063_profile_completion_gate.sql" {
		t.Errorf("RequiredObjectMigration(mapped) = %q, %v; want 063_profile_completion_gate.sql, true", file, ok)
	}
	if file, ok := RequiredObjectMigration("relation not.a.required.object"); ok {
		t.Errorf("RequiredObjectMigration(unknown) = %q, true; want no mapping", file)
	}
}

// TestLandingRequestSourceCheckAcceptsLandingRequest pins the 073 source-CHECK
// drift lesson: a CHECK constraint's text is invisible to VerifySchema, so a
// binary that inserts source='landing_request' would fail at request time
// (SQLSTATE 23514) against a database whose CHECK was never widened. Assert the
// migration widens BOTH crm.leads and crm.lead_events, defines the two new
// capture/claim functions, and adds the two new nullable-binding columns.
func TestLandingRequestSourceCheckAcceptsLandingRequest(t *testing.T) {
	data, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "073_landing_guidance_request.sql"))
	if err != nil {
		t.Fatalf("read 073 migration: %v", err)
	}
	sql := string(data)
	for _, want := range []string{
		"leads_source_check",
		"lead_events_source_check",
		"idx_guidance_anonymous_unique",
		"idx_guidance_bound_unique",
		"fn_capture_landing_request",
		"fn_claim_landing_requests",
		"ADD COLUMN IF NOT EXISTS student_mobile",
		"ADD COLUMN IF NOT EXISTS claimed_at",
	} {
		if !strings.Contains(sql, want) {
			t.Errorf("073 migration is missing %q", want)
		}
	}
	// Both source CHECKs must list the new label (a single occurrence would mean
	// one constraint was left un-widened).
	if got := strings.Count(sql, "'landing_request'"); got < 2 {
		t.Errorf("073 migration lists 'landing_request' %d time(s); want it in both source CHECKs", got)
	}
}

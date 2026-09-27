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
		"function catalog.fn_record_growth_unlock",      // 061
		"enum crm_wallet_kind.growth_bonus",             // 060
		"relation catalog.college_invoices",             // 059
		"function catalog.fn_college_applicant_profile", // 058
		"relation catalog.college_invoices",             // duplicate of 059
		"relation not.a.required.object",                // unmapped -> ignored
	}
	want := []string{
		"058_college_applicant_profile.sql",
		"059_college_invoices.sql",
		"060_growth_tier_enums.sql",
		"061_college_growth_tiers.sql",
	}
	if got := PendingMigrations(missing); !reflect.DeepEqual(got, want) {
		t.Errorf("PendingMigrations() = %v, want %v", got, want)
	}
	if got := PendingMigrations(nil); len(got) != 0 {
		t.Errorf("PendingMigrations(nil) = %v, want empty", got)
	}
}

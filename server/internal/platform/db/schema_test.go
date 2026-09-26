package db

import (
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

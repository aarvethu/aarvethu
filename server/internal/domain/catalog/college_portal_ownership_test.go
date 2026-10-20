package catalog

import "testing"

// TestValidOwnershipTypes locks the Super-Admin ownership correction to the
// public.ownership_type enum (migration 002) and the client's
// PARTNER_OWNERSHIP_TYPES. The DB enum remains the outer wall.
func TestValidOwnershipTypes(t *testing.T) {
	want := []string{
		"Government", "Government Aided", "Private", "Deemed",
		"Autonomous", "Public", "Other",
	}
	if len(validOwnershipTypes) != len(want) {
		t.Fatalf("validOwnershipTypes has %d entries, want %d", len(validOwnershipTypes), len(want))
	}
	for _, value := range want {
		if !validOwnershipTypes[value] {
			t.Fatalf("%q must be accepted", value)
		}
	}
	for _, value := range []string{"", "private", "Private ", "Trust", "Government-Aided"} {
		if validOwnershipTypes[value] {
			t.Fatalf("%q must be rejected", value)
		}
	}
}

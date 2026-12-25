package db

// Registration for migration 142 (Slice 6: grievance triage + NILA human
// handoff). All four tables it creates are relations, so the object guard
// sees them directly — no data-repair predicate is needed.
func init() {
	const triage = "142_v4_grievance_triage_and_nila_handoff.sql"
	relations142 := []string{
		"engagement.grievance_escalations",
		"engagement.grievance_reopen_requests",
		"engagement.grievance_triage_notes",
		"engagement.nila_human_requests",
	}
	requiredRelations = append(requiredRelations, relations142...)
	for _, rel := range relations142 {
		requiredObjectMigrations["relation "+rel] = triage
	}
}

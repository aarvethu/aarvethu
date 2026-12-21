package db

// Registrations for guide CRM follow-ups (migration 132). Kept beside schema.go
// so the boot guard checks the new columns and index too.
func init() {
	requiredColumns["crm.crm_students"] = append(requiredColumns["crm.crm_students"],
		"next_follow_up_at", "next_follow_up_reason",
	)
	requiredColumns["crm.crm_notes"] = append(requiredColumns["crm.crm_notes"], "kind")
	requiredIndexes = append(requiredIndexes, "crm.idx_crm_students_guide_follow_up")

	const followups = "132_guide_crm_followups.sql"
	for _, col := range []string{"next_follow_up_at", "next_follow_up_reason"} {
		requiredObjectMigrations["column crm.crm_students."+col] = followups
	}
	requiredObjectMigrations["column crm.crm_notes.kind"] = followups
	requiredObjectMigrations["index crm.idx_crm_students_guide_follow_up"] = followups
}

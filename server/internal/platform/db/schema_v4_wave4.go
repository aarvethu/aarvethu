package db

// Registration for migration 147 (Wave 4 college grievance routing/replies
// and NILA KB versioning).
func init() {
	const wave4 = "147_v4_wave4_college_grievances_and_nila_kb_versions.sql"
	requiredRelations = append(requiredRelations,
		"engagement.college_grievance_replies",
		"engagement.nila_kb_versions",
	)
	requiredColumns["engagement.academic_grievances"] = append(requiredColumns["engagement.academic_grievances"],
		"routed_to_college", "routed_at", "sla_due_at", "sla_updated_at",
		"private_evidence_key", "private_evidence_label",
	)
	requiredColumns["engagement.nila_kb"] = append(requiredColumns["engagement.nila_kb"],
		"published_version_id",
	)
	for _, rel := range []string{
		"relation engagement.college_grievance_replies",
		"relation engagement.nila_kb_versions",
	} {
		requiredObjectMigrations[rel] = wave4
	}
	for _, col := range []string{"routed_to_college", "routed_at", "sla_due_at", "sla_updated_at", "private_evidence_key", "private_evidence_label"} {
		requiredObjectMigrations["column engagement.academic_grievances."+col] = wave4
	}
	requiredObjectMigrations["column engagement.nila_kb.published_version_id"] = wave4
}

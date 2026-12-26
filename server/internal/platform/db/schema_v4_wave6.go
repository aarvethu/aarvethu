package db

// Registration for migration 149 (Wave 6 Career Hub tables).
func init() {
	const wave6 = "149_v4_wave6_career_hub.sql"
	requiredRelations = append(requiredRelations,
		"career.employer_profiles",
		"career.opportunities",
		"career.applications",
		"career.interviews",
		"career.offers",
		"career.joining_verifications",
	)
	for _, rel := range []string{
		"relation career.employer_profiles",
		"relation career.opportunities",
		"relation career.applications",
		"relation career.interviews",
		"relation career.offers",
		"relation career.joining_verifications",
	} {
		requiredObjectMigrations[rel] = wave6
	}
}

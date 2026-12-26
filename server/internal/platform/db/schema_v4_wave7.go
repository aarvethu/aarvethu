package db

// Registration for migration 150 (Wave 7 Learning Hub + Student Benefits).
func init() {
	const wave7 = "150_v4_wave7_learning_hub_and_benefits.sql"
	requiredRelations = append(requiredRelations,
		"learning.partners",
		"learning.courses",
		"learning.offers",
		"learning.enrolments",
		"learning.offer_claims",
		"learning.certificates",
		"learning.enquiries",
		"learning.refunds",
	)
	for _, rel := range []string{
		"relation learning.partners",
		"relation learning.courses",
		"relation learning.offers",
		"relation learning.enrolments",
		"relation learning.offer_claims",
		"relation learning.certificates",
		"relation learning.enquiries",
		"relation learning.refunds",
	} {
		requiredObjectMigrations[rel] = wave7
	}
}

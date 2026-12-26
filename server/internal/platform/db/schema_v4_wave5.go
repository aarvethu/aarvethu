package db

// Registration for migration 148 (Wave 5 SLA engine: policies, tasks,
// breaches and remedy decisions).
func init() {
	const wave5 = "148_v4_wave5_sla_engine.sql"
	requiredRelations = append(requiredRelations,
		"system.sla_policies",
		"system.sla_tasks",
		"system.sla_breaches",
		"system.sla_remedy_policies",
		"system.sla_remedy_decisions",
	)
	for _, rel := range []string{
		"relation system.sla_policies",
		"relation system.sla_tasks",
		"relation system.sla_breaches",
		"relation system.sla_remedy_policies",
		"relation system.sla_remedy_decisions",
	} {
		requiredObjectMigrations[rel] = wave5
	}
}

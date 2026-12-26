package db

// Registration for migration 151 (Razorpay payment gateway ledger).
func init() {
	const razorpay = "151_razorpay_gateway.sql"
	requiredRelations = append(requiredRelations,
		"payments.gateway_orders",
		"payments.gateway_webhook_events",
		"payments.gateway_refunds",
		"payments.gateway_disputes",
	)
	for _, rel := range []string{
		"relation payments.gateway_orders",
		"relation payments.gateway_webhook_events",
		"relation payments.gateway_refunds",
		"relation payments.gateway_disputes",
	} {
		requiredObjectMigrations[rel] = razorpay
	}
}

 // Package system implements the system domain (5 tables: audit_log, terms_documents, reference_states, reference_districts, app_config).
 // server-architecture.md §5.10.
 package system
 
 // AuditEntry mirrors system.audit_log.
 type AuditEntry struct {
 	ID        string `json:"id"`
 	ActorEmail string `json:"actor_email"`
 	Action    string `json:"action"`
 	Resource  string `json:"resource"`
 	Metadata  string `json:"metadata,omitempty"`
 	CreatedAt string `json:"created_at"`
 }
 
// TermsDoc mirrors system.terms_documents (the current published document).
type TermsDoc struct {
	ID            string `json:"id"`
	DocType       string `json:"doc_type"` // terms | refund_policy | privacy | fee_schedule | service_levels | contact
 	Version       string `json:"version"`
 	EffectiveDate string `json:"effective_date"`
 	LastUpdated   string `json:"last_updated,omitempty"`
 	Content       string `json:"content"`
 	PublishedBy   string `json:"published_by,omitempty"`
 	IsCurrent     bool   `json:"is_current"`
 	CreatedAt     string `json:"created_at"`
 }

// CompanyProfile is the structured operator identity + contact facts the
// /contact page renders, stored as JSONB under the system.app_config key
// 'company_profile' (migration 084). client/web/src/lib/company.ts holds the
// same values as documented fallback defaults when the key is absent, so the
// page never renders blank.
type CompanyProfile struct {
	LegalName            string `json:"legal_name"`
	TradingName          string `json:"trading_name"`
	RegisteredOffice     string `json:"registered_office"`
	SupportEmail         string `json:"support_email"`
	SupportPhone         string `json:"support_phone"`
	SupportHours         string `json:"support_hours"`
	GrievanceDesignation string `json:"grievance_designation"`
	GrievanceEmail       string `json:"grievance_email"`
	RefundEmail          string `json:"refund_email"`
	GrievanceAckDays     string `json:"grievance_ack_days"`
	GrievanceResolveDays string `json:"grievance_resolve_days"`
}

// SitePageSummary is one row of the admin Site Pages list: the current version
// metadata for a publishable document, or empty version fields when the type
// has no current row yet.
type SitePageSummary struct {
	Key           string `json:"key"`
	Title         string `json:"title"`
	Route         string `json:"route"`
	Version       string `json:"version"`
	EffectiveDate string `json:"effective_date"`
	PublishedBy   string `json:"published_by,omitempty"`
	UpdatedAt     string `json:"updated_at,omitempty"`
	IsCurrent     bool   `json:"is_current"`
}

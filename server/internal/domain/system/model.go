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
 	DocType       string `json:"doc_type"` // terms | refund_policy
 	Version       string `json:"version"`
 	EffectiveDate string `json:"effective_date"`
 	LastUpdated   string `json:"last_updated,omitempty"`
 	Content       string `json:"content"`
 	PublishedBy   string `json:"published_by,omitempty"`
 	IsCurrent     bool   `json:"is_current"`
 	CreatedAt     string `json:"created_at"`
 }
 
 // PlatformStats mirrors platform.fn_platform_stats() (Phase C landing trust strip).
 type PlatformStats struct {
 	VerifiedColleges  int64 `json:"verified_colleges"`
 	ApplicationsTotal int64 `json:"applications_total"`
 }

(End of file - total 32 lines)
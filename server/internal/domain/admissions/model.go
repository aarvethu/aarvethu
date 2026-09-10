 // Package admissions implements the admissions domain (6 tables: applications, documents, timeline, payments, refunds, drafts).
 // server-architecture.md §5.3–5.5.
 package admissions
 
 import "encoding/json"
 
 // Application mirrors admissions.applications.
 type Application struct {
 	ID              string  `json:"id"`
 	AppNumber       string  `json:"app_number"`
 	StudentID       string  `json:"student_id"`
 	StudentEmail    string  `json:"student_email"`
 	CollegeID       string  `json:"college_id"`
 	CourseID        string  `json:"course_id"`
 	Status          string  `json:"status"`
 	AdmissionNumber string  `json:"admission_number,omitempty"`
 	OfferAcceptedAt *string `json:"offer_accepted_at,omitempty"`
 	CreatedAt       string  `json:"created_at"`
 	UpdatedAt       string  `json:"updated_at"`
 }
 
 // Payment mirrors admissions.payments.
 type Payment struct {
 	ID            string  `json:"id"`
 	ApplicationID string  `json:"application_id"`
 	StudentID     string  `json:"student_id"`
 	Type          string  `json:"type"` // application_fee | admission_fee
 	Amount        float64 `json:"amount"`
 	Method        string  `json:"method"`
 	Status        string  `json:"status"` // pending | paid | failed
 	TxnID         string  `json:"txn_id"`
 	GatewayRef    string  `json:"gateway_ref,omitempty"`
 	CreatedAt     string  `json:"created_at"`
 }
 
 // RefundRequest mirrors admissions.refund_requests (db-schema.md §7.5).
 type RefundRequest struct {
 	ID            string   `json:"id"`
 	ApplicationID string   `json:"application_id"`
 	StudentEmail  string   `json:"student_email,omitempty"`
 	CollegeName   string   `json:"college_name,omitempty"`
 	Type          string   `json:"type"` // application_fee | admission_fee
 	RefundPercent *int     `json:"refund_percent,omitempty"`
 	Reason        string   `json:"reason"`
 	Amount        float64  `json:"amount"`
 	Status        string   `json:"status"` // requested | approved | rejected
 	DecisionNote  string   `json:"decision_note,omitempty"`
 	DecidedBy     string   `json:"decided_by,omitempty"`
 	DecidedAt     string   `json:"decided_at,omitempty"`
 	CreatedAt     string   `json:"created_at"`
 }
 
 // ApplicationListItem is a light DTO for GET /applications — an application plus
 // its college/course display info and the latest timeline status.
 type ApplicationListItem struct {
 	ID              string      `json:"id"`
 	AppNumber       string      `json:"app_number"`
 	CollegeID       string      `json:"college_id"`
 	CollegeName     string      `json:"college_name"`
 	CollegeShort    string      `json:"college_short_name,omitempty"`
 	CourseID        string      `json:"course_id"`
 	CourseName      string      `json:"course_name"`
 	CourseDegree    string      `json:"course_degree,omitempty"`
 	StudentEmail    string      `json:"student_email,omitempty"`
 	StudentName     string      `json:"student_name,omitempty"`
 	Status          string      `json:"status"`
 	AdmissionNumber string      `json:"admission_number,omitempty"`
 	OfferAcceptedAt *string     `json:"offer_accepted_at,omitempty"`
 	CreatedAt       string      `json:"created_at"`
 	UpdatedAt       string      `json:"updated_at"`
 	LatestEntry     *TimelineEntry `json:"latest_timeline,omitempty"`
 }
 
 // CollegeAppWithSLA wraps an application for the college review tab with its
 // SLA status (reference slaStatus L412–419 — college portal pill).
 type CollegeAppWithSLA struct {
 	ApplicationListItem
 	SLA *SLAInfo `json:"sla,omitempty"`
 }
 
 // TimelineEntry mirrors one admissions.application_timeline row.
 type TimelineEntry struct {
 	ID            string `json:"id"`
 	ApplicationID string `json:"application_id"`
 	Status        string `json:"status"`
 	Note          string `json:"note,omitempty"`
 	ActorEmail    string `json:"actor_email,omitempty"`
 	ActorRole     string `json:"actor_role,omitempty"`
 	CreatedAt     string `json:"created_at"`
 }
 
 // ApplicationDraft mirrors admissions.application_drafts.
 type ApplicationDraft struct {
 	ID           string          `json:"id"`
 	StudentEmail string          `json:"student_email"`
 	CollegeID    string          `json:"college_id"`
 	CourseID     string          `json:"course_id"`
 	Step         int             `json:"step"`
 	FormData     json.RawMessage `json:"form_data,omitempty"`
 	CreatedAt    string          `json:"created_at"`
 	UpdatedAt    string          `json:"updated_at"`
 }
 
 // Document mirrors admissions.application_documents. Status follows the
 // reference doc lifecycle: 'uploaded' at submit, then 'verified' (sandbox
 // self-verify / college verification) or 'rejected' (L817). The checklist
 // type ("Passport photo", "10th Marksheet", ...) is carried by Name.
 type Document struct {
 	ID            string `json:"id"`
 	ApplicationID string `json:"application_id"`
 	Name          string `json:"name"`
 	Status        string `json:"status"` // uploaded | verified | rejected
 	R2ObjectKey   string `json:"r2_object_key,omitempty"`
 	R2Bucket      string `json:"r2_bucket,omitempty"`
 	ContentType   string `json:"content_type,omitempty"`
 	SizeBytes     int64  `json:"size_bytes,omitempty"`
 	CreatedAt     string `json:"created_at"`
 }
 

(End of file - total 119 lines)
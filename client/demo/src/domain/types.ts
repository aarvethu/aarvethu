// Prototype data model. Mirrors the dossier's entities; money is always paise integers.
export type Role = "guest" | "student" | "guide" | "college" | "support" | "admin" | "career" | "learning";
export type ListingType = "verified_partner" | "information_listing";
export type CollegeStatus = "draft" | "submitted" | "under_verification" | "correction_required" | "verified" | "suspended" | "rejected";
export type AppStatus =
  | "draft" | "submitted" | "paid" | "under_review" | "correction_required" | "resubmitted" | "shortlisted"
  | "waitlisted" | "offered" | "rejected" | "accepted" | "withdrawn" | "refund_pending" | "refunded" | "expired";
export type Tone = "ok" | "warn" | "bad" | "info" | "mute";
export type AuditClass = "financial" | "consent" | "credit" | "moderation" | "auth" | "operational";

export interface Ev { at: number; label: string; by: string; note?: string }
export interface Doc { id: string; type: string; name: string; sizeKb: number; status: "uploaded" | "verified" | "rejected"; reason?: string; at: number; supportRec?: "verify" | "reject" }

export interface Course { id: string; defId: string; name: string; level: string; feeYr: number; seats: number; filled: number; cutoff: number; years: number; active: boolean; seatsVerifiedAt?: number }
export interface College {
  id: string; slug: string; name: string; city: string; district?: string; state: string; ownership: string; category: string;
  listingType: ListingType; status: CollegeStatus; published: boolean; deleted?: boolean; established: number;
  rating: number; trust: number; naac: string; about: string; appFee: number; courses: Course[];
  completion: number; growthLevel: number; credits: number; email: string; repName: string; repPhone: string;
  address: string; website: string; affiliation: string;
  bank: { holder: string; account: string; ifsc: string };
  brochure?: { name: string; sizeKb: number; at: number };
  hostel: boolean; hostelFeeYr: number; placementPct: number; medianLpa: number; photos: string[];
  scholarships: { name: string; amount: number; criteria: string }[];
  menu: Record<string, string>;
  correctionReason?: string; suspendReason?: string; sponsored: boolean; createdAt: number; createdBy: string;
  kyc: { status: "not_started" | "submitted" | "support_reviewed" | "verified" | "rejected"; docs: Doc[]; reason?: string; supportNote?: string };
  contract?: { commissionPct: number; founding: boolean; settlement: string; note: string };
  unlocked: string[];
}
export interface Student {
  id: string; code: string; name: string; email: string; mobile: string; city: string; dob: string; gender: string;
  category: string; pct: number; stream: string; school: string; status: "active" | "suspended"; suspendReason?: string;
  joinedAt: number; consents: { lead: boolean; guideAccess: boolean; updates: boolean }; docs: Doc[];
  saved: string[]; compare: string[]; prefCities: string[]; prefCourses: string[]; budget: number;
  mobileVerified: boolean; language: string; membership?: string;
}
export interface Application {
  id: string; studentId: string; collegeId: string; courseId: string; status: AppStatus; createdAt: number; updatedAt: number;
  fee: number; platformFee: number; orderId?: string; revealed: boolean; timeline: Ev[]; slaDueAt: number;
  offer?: { deadline: number; admissionFee: number; note: string }; admissionOrderId?: string; note?: string;
  correctionNote?: string; byGuideId?: string; step?: number; certReturned?: boolean;
}
export type OrderStatus = "creating" | "created" | "attempted" | "captured" | "failed";
export interface Order {
  id: string; purpose: "application_fee" | "admission_fee" | "guide_topup" | "college_topup"; refId: string;
  payerKind: Role; payerId: string; amount: number; status: OrderStatus; paymentId?: string; method?: string;
  createdAt: number; updatedAt: number; attempts: { at: number; result: "failed" | "captured"; code?: string; method: string }[];
  refunded: number; invoiceNo?: string; credits?: number;
}
export interface Webhook { id: string; event: string; orderId: string; at: number; status: "received" | "processed" | "ignored" | "failed"; note: string }
export interface Refund {
  id: string; orderId: string; appId?: string; studentId?: string; kind: "application" | "admission" | "auto" | "goodwill";
  pct: number | null; amount: number; reason: string; decision: "requested" | "recommended_approve" | "recommended_reject" | "approved" | "rejected";
  gateway: "none" | "creating" | "pending" | "processed" | "failed"; createdAt: number; expiresAt: number; timeline: Ev[]; supportNote?: string; rejectCode?: string;
}
export interface Dispute { id: string; paymentId: string; orderId: string; amount: number; reason: string; status: "open" | "under_review" | "won" | "lost"; openedAt: number; respondBy: number; recommendation?: string }
export interface Guide {
  id: string; name: string; email: string; mobile: string; city: string; college: string; bio: string; languages: string[]; expertise: string[];
  status: "onboarding" | "submitted" | "under_review" | "verified" | "rejected" | "correction_required" | "suspended";
  agreementV?: number; agreementAt?: number; docs: Doc[]; location?: { city: string; photo: boolean }; credits: number; rating: number;
  rejectReason?: string; supportRec?: { rec: "approve" | "reject" | "correction"; note: string; by: string }; referral?: string; joinedAt: number; grantGiven: boolean; submittedAt?: number;
}
export interface Lead {
  id: string; studentId: string | null; name: string; mobile: string; city: string; interest: string; pct: number; source: "landing_request" | "profile_request" | "broadcast" | "sponsor_click";
  tier: "standard" | "priority" | "exclusive"; cost: number; consent: boolean; status: "open" | "acquired" | "contacted" | "replied" | "closed";
  ownerKind?: "guide" | "college"; ownerId?: string; createdAt: number; replyDueAt: number; events: Ev[]; message: string; acked?: boolean;
}
export interface Guidance {
  id: string; studentId: string; guideId: string; status: "requested" | "active" | "completed" | "cancelled" | "switched";
  stage: "new" | "contacted" | "shortlisting" | "applying" | "applied" | "admitted"; followUpAt?: number; notes: Ev[]; timeline: Ev[];
  access: boolean; review?: { rating: number; text: string }; verdict?: "helpful" | "not_helpful"; createdAt: number; message: string;
  conversion?: { collegeId: string; appId?: string; status: "recorded" | "verified" | "rejected"; at: number; amount: number };
  paymentNotifiedAt?: number;
}
export interface Ticket {
  id: string; byKind: Role; byId: string; byName: string; subject: string; body: string; category: string; status: "open" | "resolved";
  priority: "low" | "normal" | "high"; createdAt: number; slaDueAt: number; assignee?: string; replies: Ev[]; resolvedAt?: number;
  breach?: { reviewedBy: string; outcome: "justified" | "remedy_due" | "false_alarm"; note: string; at: number }; source: "form" | "nila" | "staff_question";
  slaClaim?: { status: "claimed" | "verified" | "rejected"; remedy?: string; note?: string };
}
export interface Grievance {
  id: string; studentId: string; appId: string; collegeId: string; category: string; description: string; sensitive: boolean;
  status: "open" | "college_responded" | "escalated" | "resolved" | "ignored"; replies: Ev[]; createdAt: number; slaDueAt: number; evidence?: string;
}
export interface ExtClaim {
  id: string; studentId: string; guideId?: string; collegeId?: string; collegeName: string; course: string; payer: "student" | "guide" | "college";
  proof: { name: string; sizeKb: number; type: string }; declarationV: number; status: "submitted" | "support_reviewed" | "approved" | "rejected" | "auto_rejected";
  submittedAt: number; supportRec?: { rec: "approve" | "reject"; note: string; by: string }; reason?: string; reserved: number;
  dispute?: { reason: string; status: "open" | "upheld" | "dismissed"; at: number; note?: string }; reminders: number[]; timeline: Ev[]; retainUntil: number;
}
export interface PartnerRequest {
  id: string; kind: "guide" | "college" | "learning" | "career"; org: string; contact: string; email: string; phone: string; city: string;
  status: "submitted" | "under_review" | "correction_required" | "resubmitted" | "approved" | "rejected";
  supportRec?: { rec: "approve" | "reject" | "correction"; note: string; by: string; at: number }; correction?: { fields: string[]; note: string };
  invite?: { token: string; sentAt: number; expiresAt: number; redeemedAt?: number; resent: number };
  kyc: { status: "not_started" | "submitted" | "support_reviewed" | "verified" | "rejected"; docs: Doc[]; reason?: string; supportNote?: string };
  publication: { status: "not_ready" | "pending" | "live" | "held"; reason?: string; summary: string };
  founding: boolean; contacted: boolean; createdAt: number; fields: Record<string, string>; rejectReason?: string; timeline: Ev[];
}
export interface Payout { id: string; payeeKind: "guide" | "college"; payeeId: string; payeeName: string; amount: number; period: string; status: "pending" | "approved" | "settled" | "failed"; utr?: string; createdAt: number; items: number }
export interface Review { id: string; collegeId: string; author: string; rating: number; text: string; status: "visible" | "hidden" | "flagged"; reply?: string; at: number; modReason?: string }
export interface Question { id: string; collegeId: string; by: string; text: string; answer?: string; at: number; staffRaised: boolean }
export interface Staff { id: string; name: string; email: string; role: "support" | "admin"; status: "active" | "suspended"; lastLogin?: number; createdAt: number }
export interface LoginAttempt { id: string; at: number; email: string; role: Role; result: "success" | "otp_failed" | "role_mismatch" | "suspended" | "rate_limited"; ip: string }
export interface Audit { id: string; at: number; actor: string; role: Role | "system"; action: string; entity: string; entityId: string; cls: AuditClass; before?: string; after?: string; result: "success" | "failure" }
export interface Incident { id: string; at: number; severity: "debug" | "info" | "warn" | "error" | "critical"; source: "server" | "client"; title: string; route: string; count: number; status: "unresolved" | "resolved" | "ignored"; detail: string }
export interface PageVersion { v: number; at: number; by: string; body: string; note: string }
export interface SitePage { key: string; title: string; versions: PageVersion[]; draft?: string }
export interface FeeVersion { v: number; at: number; by: string; platformFee: number; refundPct: number; expiryDays: number; appFeeMax: number; admissionFeeMax: number; note: string }
export interface Campaign { id: string; collegeId: string; name: string; status: "pending" | "active" | "paused" | "auto_paused" | "cancelled" | "rejected"; dailyCap: number; clicks: number; spent: number; headline: string; creative: "pending" | "approved" | "rejected"; createdAt: number; reason?: string }
export interface SponsorCharge { id: string; at: number; day: string; collegeId: string; campaignId: string; credits: number }
export interface Notification { id: string; toKind: Role; toId: string; title: string; body: string; at: number; read: boolean; section?: string }
export interface Handoff { id: string; fromRole: Role; fromName: string; toRole: "support" | "admin"; entity: string; entityId: string; ask: string; note: string; status: "open" | "answered" | "closed"; createdAt: number; dueAt: number; replies: Ev[]; section: string }
export interface Certificate { ref: string; student: string; course: string; partner: string; issuedAt: number; status: "valid" | "revoked" }
export interface WalletTxn { id: string; ownerKind: "guide" | "college" | "student"; ownerId: string; kind: string; amount: number; balanceAfter: number; note: string; at: number }
export interface GuideOffer { id: string; guideId: string; collegeId: string; courseName: string; kind: string; detail: string; proof?: string; status: "open" | "approved" | "rejected" | "withdrawn"; at: number; reason?: string }
export type MappingStatus = "pending_support" | "needs_info" | "recommended_approve" | "recommended_reject" | "approved" | "rejected";
export type ConnectionType = "alumni_student" | "local_counselor" | "guided_past_admits" | "stream_specialist";
export type SupportRec = "recommend_approve" | "needs_info" | "recommend_reject";
export interface ProofRef { name: string; mime: string; sizeKb: number; dataUrl?: string }
export interface Mapping { id: string; guideId: string; collegeId: string; status: MappingStatus; at: number; note: string; reason?: string;
  connectionType?: ConnectionType; courseIds?: string[]; languages?: string[]; proofRef?: ProofRef;
  capacityBucket?: string; replyTimeBucket?: string; contextNote?: string; pledgeAt?: number;
  supportNote?: string; supportRec?: SupportRec; adminReason?: string; cooldownUntil?: number }
export interface UnlistedCollegeRequest { id: string; guideId: string; collegeName: string; cityDistrict: string; courseStream: string; websiteUrl?: string; status: "pending" | "added" | "rejected"; at: number }
export interface KbEntry { id: string; q: string; a: string; lang: string; status: "draft" | "pending" | "published" | "rejected"; v: number; at: number; by: string }
export interface Unanswered { id: string; studentId: string; q: string; at: number; status: "queued" | "answered" | "rejected"; draft?: string; lang: string; human: boolean }
export interface HubItem { id: string; hub: "career" | "learning"; type: string; title: string; partner: string; city: string; detail: string; status: "pending" | "live" | "rejected"; price: number; at: number }
export interface HubResponse { id: string; itemId: string; studentId: string; stage: "applied" | "shortlisted" | "interview" | "offered" | "joined" | "enrolled" | "verified" | "completed" | "declined" | "refunded"; at: number; note?: string; interviewAt?: number }
export interface Benefit { id: string; title: string; partner: string; detail: string; code: string }
export interface RoutingRule { id: string; city: string; course: string; guideId: string; active: boolean; priority: number }
export interface LandingPartner { id: string; name: string; order: number; logo: boolean }
export interface SchemaField { id: string; section: string; label: string; type: string; required: boolean; completion: boolean; enabled: boolean; min?: number; max?: number }
export interface CourseDef { id: string; name: string; level: string; stream: string; active: boolean }

export interface DB {
  seededAt: number; dataset: "busy" | "day1";
  colleges: College[]; students: Student[]; applications: Application[]; orders: Order[]; webhooks: Webhook[]; refunds: Refund[]; disputes: Dispute[];
  guides: Guide[]; leads: Lead[]; guidance: Guidance[]; tickets: Ticket[]; grievances: Grievance[]; claims: ExtClaim[]; partners: PartnerRequest[];
  payouts: Payout[]; reviews: Review[]; questions: Question[]; staff: Staff[]; logins: LoginAttempt[]; audit: Audit[]; incidents: Incident[];
  pages: SitePage[]; fees: FeeVersion[]; campaigns: Campaign[]; sponsorLedger: SponsorCharge[]; sponsorDedup: string[]; notifications: Notification[];
  handoffs: Handoff[]; certificates: Certificate[]; txns: WalletTxn[]; guideOffers: GuideOffer[]; mappings: Mapping[]; unlistedColleges: UnlistedCollegeRequest[]; kb: KbEntry[]; kbVersion: number; unanswered: Unanswered[];
  hubItems: HubItem[]; hubResponses: HubResponse[]; benefits: Benefit[]; benefitClaims: { benefitId: string; studentId: string }[];
  routing: RoutingRule[]; landingPartners: LandingPartner[]; hero: { name: string; sizeKb: number } | null;
  schema: SchemaField[]; sections: { id: string; label: string; enabled: boolean }[]; courseDefs: CourseDef[]; categories: { id: string; name: string }[];
  trust: { verification: number; completion: number; reviews: number; responsiveness: number };
  pricing: { key: string; label: string; value: number; unit: string }[];
  growthLevels: { level: number; name: string; minCompletion: number; benefit: string }[];
  growthMetrics: { key: string; label: string; weight: number }[];
  flags: { career_hub: boolean; learning_hub: boolean; student_benefits: boolean };
  slaPolicy: { ticketHours: number; grievanceHours: number; applicationHours: number; leadReplyHours: number; remedy: string };
  company: { name: string; cin: string; address: string; email: string; phone: string; grievanceOfficer: string };
  invoiceSeq: number; seq: number;
}
export interface Session { role: Role; studentId: string; guideId: string; collegeId: string; staffName: string; hubPartner: string }

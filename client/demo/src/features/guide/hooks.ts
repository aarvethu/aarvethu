"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiUpload } from "@/lib/api-client";

export type GuideProfile = {
  user_id: string;
  display_name: string;
  headline: string;
  specialties: string[];
  regions: string[];
  languages: string[];
  experience_years: number;
  rating_avg: number;
  rating_count: number;
  verified: boolean;
  guidance_fee_default: number;
  lead_tier_pref: string;
  reviews?: GuideReview[];
};
export type GuideReview = {
  id: string;
  guide_id: string;
  student_id: string;
  student_name: string;
  request_id: string;
  rating: number;
  comment: string;
  created_at: string;
};
export type Lead = {
  id: string;
  student_id?: string;
  student_name: string;
  masked_mobile: string;
  student_city: string;
  student_email?: string;
  college_id: string;
  college_name: string;
  course_name?: string;
  source: string;
  tier: string;
  status: string;
  price_credits: number;
  guidance_request_id?: string;
  contact_revealed?: boolean;
  announced_at: string;
  expires_at: string;
};
export type WalletTxn = {
  id: string;
  kind: string;
  amount: number;
  balance_after: number;
  note: string;
  created_at: string;
};
export type CreditHold = {
  id: string;
  student_id: string;
  guide_id?: string;
  request_id: string;
  amount: number;
  status: "held" | "captured" | "refunded";
  created_at: string;
  settled_at?: string;
};
export type CreditLot = {
  id: string;
  credits: number;
  remaining: number;
  source: string;
  expires_at?: string;
  txn_id?: string;
  created_at: string;
};
export type Wallet = { balance: number; reserved?: number; txns: WalletTxn[]; holds: CreditHold[]; lots?: CreditLot[] };
export type GuidanceRequest = {
  id: string;
  student_id: string;
  student_name: string;
  guide_id?: string;
  guide_name?: string;
  selected_guide_id?: string;
  college_id?: string;
  college_name?: string;
  fee_credits: number;
  status: string;
  student_note: string;
  guide_note: string;
  created_at: string;
};
export type LeadTier = "standard" | "high_intent" | "exclusive" | "priority_exclusive" | "priority";
export type LeadTierPrice = {
  tier: LeadTier;
  label: string;
  credits: number;
  hint: string;
};
export type PublicGuideOffer = {
  id: string;
  guide_id: string;
  guide_name: string;
  guide_code?: string;
  rating_avg: number;
  rating_count: number;
  experience_years: number;
  specialties: string[];
  languages: string[];
  sponsored: boolean;
  course_label: string;
  department: string;
  official_fee: number;
  concession_amount: number;
  student_payable_fee: number;
  validity_to: string;
  terms: string;
};
export type CRMStage =
  | "new"
  | "contacted"
  | "profile"
  | "forms"
  | "submitted"
  | "payment_pending"
  | "locked"
  | "won"
  | "lost";
export type CRMStudent = {
  id: string;
  guide_id: string;
  guide_name?: string;
  student_id: string;
  student_name: string;
  student_email: string;
  request_id?: string;
  active_application_id?: string;
  active_application_number?: string;
  stage: CRMStage;
  notes_count: number;
  access_granted: boolean;
  access_expires_at?: string;
  last_activity_at: string;
  next_follow_up_at?: string;
  next_follow_up_reason: string;
  bucket: "overdue" | "today" | "upcoming" | "none";
  last_event: string;
  last_event_at?: string;
};
export type CRMNote = {
  id: string;
  author_email: string;
  kind: "note" | "call";
  text: string;
  created_at: string;
};
export type CRMTimelineEntry = {
  id: string;
  kind: "note" | "call" | "stage" | "application";
  label: string;
  detail?: string;
  at: string;
};
export type StudentGuideDashboard = {
  enrollment?: CRMStudent;
  requests: GuidanceRequest[];
};

const invalidate = (qc: ReturnType<typeof useQueryClient>, ...keys: string[]) =>
  Promise.all(keys.map((key) => qc.invalidateQueries({ queryKey: [key] })));
export function useGuideLeads(acquired = false) {
  return useQuery<{
    leads: Lead[];
    count: number;
    free_leads_used?: number;
    free_leads_limit?: number;
    pilot_active?: boolean;
    pilot_ends_at?: string;
  }>({
    queryKey: [acquired ? "guide-leads-acquired" : "guide-leads"],
    queryFn: () => api(`/guide/leads${acquired ? "/acquired" : ""}`),
  });
}

export function usePublicGuideOffers(collegeID?: string) {
  return useQuery<{ offers: PublicGuideOffer[] }>({
    queryKey: ["public-guide-offers", collegeID],
    queryFn: () => api(`/guide-offers?college_id=${encodeURIComponent(collegeID || "")}`),
    enabled: !!collegeID,
  });
}

// ── fee-concession offers (V4.0 §08/§09) ───────────────────────────────────
export type GuideOffer = {
  id: string;
  guide_id: string;
  guide_name: string;
  college_id: string;
  course_label: string;
  department: string;
  official_fee: number;
  concession_amount: number;
  student_payable_fee: number;
  validity_from: string;
  validity_to: string;
  terms: string;
  proof_file_name?: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  decision_reason?: string;
  decided_at?: string;
  created_at: string;
};

export type GuideOfferInput = {
  college_id: string;
  course_label: string;
  department?: string;
  official_fee: number;
  concession_amount: number;
  guide_remuneration?: number;
  validity_from: string;
  validity_to: string;
  terms?: string;
};

export function useGuideOffers() {
  return useQuery<{ offers: GuideOffer[] }>({
    queryKey: ["guide-offers"],
    queryFn: () => api("/guide/offers"),
  });
}

export function useCreateGuideOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: GuideOfferInput) =>
      api<GuideOffer>("/guide/offers", {
        method: "POST",
        body: JSON.stringify(vars),
      }),
    onSuccess: () => invalidate(qc, "guide-offers"),
  });
}

export function useWithdrawGuideOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api(`/guide/offers/${id}/withdraw`, { method: "POST", body: "{}" }),
    onSuccess: () => invalidate(qc, "guide-offers"),
  });
}

// ── college mappings (V4.0 §05/§08) ────────────────────────────────────────
export type GuideMapping = {
  id: string;
  guide_id: string;
  guide_name: string;
  guide_code?: string;
  college_id: string;
  college_name: string;
  department: string;
  kind: "declared" | "college_authorised";
  status: "pending" | "approved" | "rejected";
  note?: string;
  decided_at?: string;
  created_at: string;
};

export function useGuideMappings() {
  return useQuery<{ mappings: GuideMapping[] }>({
    queryKey: ["guide-mappings"],
    queryFn: () => api("/guide/college-mappings"),
  });
}

export function useCreateGuideMapping() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { college_id: string; department: string; kind: string }) =>
      api<GuideMapping>("/guide/college-mappings", {
        method: "POST",
        body: JSON.stringify(vars),
      }),
    onSuccess: () => invalidate(qc, "guide-mappings"),
  });
}
export function useWallet() {
  return useQuery<Wallet>({
    queryKey: ["guide-wallet"],
    queryFn: () => api("/guide/wallet"),
  });
}
export function useStudentWallet(enabled = true) {
  return useQuery<Wallet>({
    queryKey: ["student-guide-wallet"],
    queryFn: () => api("/student/guide/wallet"),
    enabled,
  });
}
export function useAcquireLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ balance: number; student_email?: string; guidance_request_id?: string }>(
        `/guide/leads/${id}/acquire`,
        { method: "POST", body: "{}" },
      ),
    onSuccess: () =>
      invalidate(
        qc,
        "guide-leads",
        "guide-leads-acquired",
        "guide-wallet",
        "guide-crm",
      ),
  });
}
export function useRevealPhone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, kind = "call" }: { id: string; kind?: "call" | "share" }) =>
      api<{ mobile: string; kind: string }>(`/guide/leads/${id}/contact`, {
        method: "POST",
        body: JSON.stringify({ kind }),
      }),
    onSuccess: () =>
      invalidate(qc, "guide-leads-acquired", "guide-wallet"),
  });
}
export function useTopUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (credits: number) =>
      api<{ balance: number; txn_id: string }>("/guide/wallet/topup", {
        method: "POST",
        body: JSON.stringify({ credits }),
      }),
    onSuccess: () => invalidate(qc, "guide-wallet"),
  });
}
export function useGuideProfile() {
  return useQuery<{ profile: GuideProfile }>({
    queryKey: ["guide-profile"],
    queryFn: () => api("/guide/profile"),
  });
}
export function useUpdateGuideProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (profile: Partial<Pick<GuideProfile, "headline" | "specialties" | "regions" | "languages" | "experience_years" | "guidance_fee_default" | "lead_tier_pref">>) =>
      api<{ profile: GuideProfile }>("/guide/profile", {
        method: "PATCH",
        body: JSON.stringify(profile),
      }),
    onSuccess: () => invalidate(qc, "guide-profile"),
  });
}
export function useCompleteRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (crmID: string) => api(`/guide/crm/${crmID}/complete`, { method: "POST", body: "{}" }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student", "guide-crm-timeline", "guide-wallet"),
  });
}
export function useCRM() {
  return useQuery<{ students: CRMStudent[]; count: number }>({
    queryKey: ["guide-crm"],
    queryFn: () => api("/guide/crm"),
  });
}
export function useCRMStudent(id?: string) {
  return useQuery<{ student: CRMStudent; notes: CRMNote[] }>({
    queryKey: ["guide-crm-student", id],
    queryFn: () => api(`/guide/crm/${id}`),
    enabled: !!id,
  });
}
export function useMoveStage() {
  const qc = useQueryClient();
  return useMutation<
    CRMStudent,
    Error,
    { id: string; stage: CRMStage; next_follow_up_at?: string; reason?: string }
  >({
    mutationFn: ({ id, stage, next_follow_up_at, reason }) =>
      api(`/guide/crm/${id}/stage`, {
        method: "POST",
        body: JSON.stringify({ stage, next_follow_up_at, reason }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student", "guide-crm-timeline"),
  });
}
export function useSetFollowUp() {
  const qc = useQueryClient();
  return useMutation<
    CRMStudent,
    Error,
    { id: string; next_follow_up_at?: string; reason?: string }
  >({
    mutationFn: ({ id, next_follow_up_at, reason }) =>
      api(`/guide/crm/${id}/follow-up`, {
        method: "PATCH",
        body: JSON.stringify({ next_follow_up_at: next_follow_up_at ?? "", reason: reason ?? "" }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student", "guide-crm-timeline"),
  });
}
export function useCRMTimeline(id?: string) {
  return useQuery<{ entries: CRMTimelineEntry[] }>({
    queryKey: ["guide-crm-timeline", id],
    queryFn: () => api(`/guide/crm/${id}/timeline`),
    enabled: !!id,
  });
}
export function useAddCRMNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text, kind }: { id: string; text: string; kind?: "note" | "call" }) =>
      api(`/guide/crm/${id}/notes`, {
        method: "POST",
        body: JSON.stringify({ text, kind: kind ?? "note" }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student", "guide-crm-timeline"),
  });
}
export function useNotifyPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      applicationId,
    }: {
      id: string;
      applicationId: string;
    }) =>
      api(`/guide/crm/${id}/notify-payment`, {
        method: "POST",
        body: JSON.stringify({ application_id: applicationId }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student", "guide-crm-timeline"),
  });
}
export function useCRMProfile(id?: string) {
  return useQuery<{ profile: Record<string, Record<string, string>> }>({
    queryKey: ["guide-crm-profile", id],
    queryFn: () => api(`/guide/crm/${id}/profile`),
    enabled: !!id,
  });
}
export function useActAsProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      studentId,
      section,
      data,
    }: {
      studentId: string;
      section: string;
      data: Record<string, unknown>;
    }) =>
      api(`/guide/act-as/${studentId}/profile`, {
        method: "PATCH",
        body: JSON.stringify({ section, data }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm-profile"),
  });
}
export function useActAsDraft() {
  return useMutation({
    mutationFn: ({
      studentId,
      collegeId,
      courseId,
      step,
      data,
    }: {
      studentId: string;
      collegeId: string;
      courseId: string;
      step: number;
      data: Record<string, unknown>;
    }) =>
      api<{ id: string }>(`/guide/act-as/${studentId}/applications`, {
        method: "POST",
        body: JSON.stringify({
          college_id: collegeId,
          course_id: courseId,
          step,
          data,
        }),
      }),
  });
}
export function useActAsEligibility() {
  return useMutation({
    mutationFn: ({ studentId, collegeId, courseId }: { studentId: string; collegeId: string; courseId: string }) =>
      api<{ eligible: boolean; reasons: string[]; notes: string[] }>(`/guide/act-as/${studentId}/eligibility`, {
        method: "POST",
        body: JSON.stringify({ college_id: collegeId, course_id: courseId }),
      }),
  });
}
export function useActAsSubmit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ studentId, draftId, formData }: { studentId: string; draftId: string; formData: Record<string, unknown> }) =>
      api<{ application_id: string; app_number: string }>(`/guide/act-as/${studentId}/applications/submit`, {
        method: "POST",
        body: JSON.stringify({ draft_id: draftId, form_data: formData }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student", "guide-crm-timeline"),
  });
}
export function useCreateGuidanceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ collegeId, note, guideId }: { collegeId: string; note?: string; guideId?: string }) =>
      api("/student/guide-requests", {
        method: "POST",
        body: JSON.stringify({
          college_id: collegeId,
          student_note: note || "",
          guide_id: guideId || "",
        }),
      }),
    onSuccess: () =>
      invalidate(qc, "student-guide", "student-guide-requests", "student-guide-wallet"),
  });
}
export function useCancelGuidanceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => api(`/student/guide/requests/${requestId}/cancel`, { method: "POST", body: "{}" }),
    onSuccess: () => invalidate(qc, "student-guide", "student-guide-requests", "student-guide-wallet"),
  });
}
export function useSwitchGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) =>
      api(`/student/guide/requests/${requestId}/switch`, { method: "POST", body: "{}" }),
    onSuccess: () => invalidate(qc, "student-guide", "student-guide-requests"),
  });
}
export function useReviewGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ guideId, requestId, rating, comment }: { guideId: string; requestId: string; rating: number; comment: string }) =>
      api(`/student/guides/${guideId}/review`, {
        method: "POST",
        body: JSON.stringify({ request_id: requestId, rating, comment }),
      }),
    onSuccess: () => invalidate(qc, "student-guide"),
  });
}
export function useGuideVerdict() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ guideId, verdict, notes }: { guideId: string; verdict: "approve" | "reject"; notes: string }) =>
      api(`/student/guides/${guideId}/verdict`, {
        method: "POST",
        body: JSON.stringify({ verdict, notes }),
      }),
    onSuccess: () => invalidate(qc, "student-guide"),
  });
}
export function useStudentGuide(enabled = true) {
  return useQuery<StudentGuideDashboard>({
    queryKey: ["student-guide"],
    queryFn: () => api("/student/guide"),
    enabled,
  });
}
export function useSetGuideAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ guideId, grant }: { guideId: string; grant: boolean }) =>
      api(grant ? "/student/consents/grant" : "/student/consents/revoke", {
        method: "POST",
        body: JSON.stringify({ guide_id: guideId }),
      }),
    onSuccess: () => invalidate(qc, "student-guide", "student-consents"),
  });
}
export function useFireLead() {
  return useMutation({
    mutationFn: ({
      collegeId,
      courseId = "",
      source = "college_card",
    }: {
      collegeId: string;
      courseId?: string;
      source?: string;
    }) =>
      api("/guide/leads/events", {
        method: "POST",
        body: JSON.stringify({
          college_id: collegeId,
          course_id: courseId,
          source,
        }),
      }),
  });
}

// ─── V4.0 guide onboarding (migration 098) ──────────────────────────────────
export type GuideKYCDocument = {
  id: string;
  document_type: string;
  file_name: string;
  content_type: string;
  file_size: number;
  is_current: boolean;
  is_verified: boolean;
  review_notes: string;
  created_at: string;
  url?: string;
};
export type GuideVerdict = {
  id: string;
  reviewer_role: "aarvethu" | "college" | "student";
  reviewer_user_id: string;
  reviewer_name?: string;
  college_id?: string;
  verdict: "approve" | "reject" | "flag";
  notes: string;
  created_at: string;
};
export type GuideVerdictSummary = {
  aarvethu: string;
  college: string;
  student: string;
  consolidated: string;
};
export type GuideOnboarding = {
  verification_status: "pending_kyc" | "in_review" | "approved" | "rejected" | "suspended";
  verification_status_at: string;
  verification_reason: string;
  verified: boolean;
  agreement_version: string;
  agreement_required: string;
  agreement_accepted: boolean;
  agreement_current: boolean;
  agreement_text: string;
  required_documents: string[];
  documents: GuideKYCDocument[];
  has_current_kyc: boolean;
  can_submit_for_review: boolean;
  verdicts: GuideVerdict[];
  summary: GuideVerdictSummary;
  // Owner selfie / GPS office capture (migration 100, V4 §08).
  selfie_uploaded: boolean;
  office_latitude?: number;
  office_longitude?: number;
  office_accuracy_m?: number;
  office_captured_at?: string;
  office_photo_file_name?: string;
  has_office_location: boolean;
  home_based: boolean;
  manual_review_requested: boolean;
};

export function useGuideOnboarding(enabled = true) {
  return useQuery<GuideOnboarding>({
    queryKey: ["guide-onboarding"],
    queryFn: () => api("/guide/onboarding"),
    enabled,
  });
}
export function useAcceptGuideAgreement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (version: string) =>
      api<GuideOnboarding>("/guide/agreement", {
        method: "POST",
        body: JSON.stringify({ version }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guide-onboarding"] }),
  });
}

// Owner selfie + GPS office capture (migration 100, V4 §08). The selfie and the
// office photo ride the KYC upload endpoint under their own document types.
export function useUploadGuideLocationPhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) =>
      apiUpload<{ document: GuideKYCDocument }>("/guide/kyc/location/photo", file),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guide-onboarding"] }),
  });
}

export type GuideLocationCapture = {
  latitude: number;
  longitude: number;
  accuracy_m: number;
  captured_at: string;
  home_based: boolean;
  manual_review_reason?: string;
};

export function useSaveGuideLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GuideLocationCapture) =>
      api<GuideOnboarding>("/guide/kyc/location", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guide-onboarding"] }),
  });
}

export function useSubmitGuideForReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<GuideOnboarding>("/guide/verification/submit", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guide-onboarding"] }),
  });
}
export function useUploadGuideKYC() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      documentType,
      file,
    }: {
      documentType: string;
      file: File;
    }) =>
      apiUpload<{ document: GuideKYCDocument; message: string }>(
        `/guide/kyc?document_type=${encodeURIComponent(documentType)}`,
        file,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guide-onboarding"] }),
  });
}

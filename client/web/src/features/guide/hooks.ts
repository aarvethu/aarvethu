"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export type GuideProfile = {
  user_id: string;
  display_name: string;
  headline: string;
  specialties: string[];
  regions: string[];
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
  college_id: string;
  college_name: string;
  course_name?: string;
  source: string;
  tier: string;
  status: string;
  price_credits: number;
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
  guide_id: string;
  request_id: string;
  amount: number;
  status: "held" | "captured" | "refunded";
  created_at: string;
  settled_at?: string;
};
export type Wallet = { balance: number; txns: WalletTxn[]; holds: CreditHold[] };
export type GuidanceRequest = {
  id: string;
  student_id: string;
  student_name: string;
  guide_id: string;
  guide_name: string;
  college_id?: string;
  college_name?: string;
  fee_credits: number;
  status: string;
  student_note: string;
  guide_note: string;
  created_at: string;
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
  last_activity_at: string;
};
export type CRMNote = {
  id: string;
  author_email: string;
  text: string;
  created_at: string;
};
export type StudentGuideDashboard = {
  enrollment?: CRMStudent;
  requests: GuidanceRequest[];
};

const invalidate = (qc: ReturnType<typeof useQueryClient>, ...keys: string[]) =>
  Promise.all(keys.map((key) => qc.invalidateQueries({ queryKey: [key] })));
export function useGuideLeads(acquired = false) {
  return useQuery<{ leads: Lead[]; count: number }>({
    queryKey: [acquired ? "guide-leads-acquired" : "guide-leads"],
    queryFn: () => api(`/guide/leads${acquired ? "/acquired" : ""}`),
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
      api<{ balance: number }>(`/guide/leads/${id}/acquire`, {
        method: "POST",
        body: "{}",
      }),
    onSuccess: () =>
      invalidate(qc, "guide-leads", "guide-leads-acquired", "guide-wallet"),
  });
}
export function useRevealContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: "call" | "share" }) =>
      api<{ mobile: string; kind: string }>(`/guide/leads/${id}/contact`, {
        method: "POST",
        body: JSON.stringify({ kind }),
      }),
    onSuccess: () => invalidate(qc, "guide-leads-acquired"),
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
export function useStudentWalletTopUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (credits: number) =>
      api<{ balance: number; txn_id: string }>("/student/guide/wallet/topup", {
        method: "POST",
        body: JSON.stringify({ credits }),
      }),
    onSuccess: () => invalidate(qc, "student-guide-wallet"),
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
    mutationFn: (profile: Partial<Pick<GuideProfile, "headline" | "specialties" | "regions" | "experience_years" | "guidance_fee_default" | "lead_tier_pref">>) =>
      api<{ profile: GuideProfile }>("/guide/profile", {
        method: "PATCH",
        body: JSON.stringify(profile),
      }),
    onSuccess: () => invalidate(qc, "guide-profile", "public-guides"),
  });
}
export function useGuideRequests() {
  return useQuery<{ requests: GuidanceRequest[]; count: number }>({
    queryKey: ["guide-requests"],
    queryFn: () => api("/guide/requests"),
  });
}
export function useDecideRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      decision,
      note,
    }: {
      id: string;
      decision: "accept" | "reject";
      note?: string;
    }) =>
      api(`/guide/requests/${id}/${decision}`, {
        method: "POST",
        body: JSON.stringify({ guide_note: note || "" }),
      }),
    onSuccess: () =>
      invalidate(qc, "guide-requests", "guide-crm", "guide-wallet"),
  });
}
export function useCompleteRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (crmID: string) => api(`/guide/crm/${crmID}/complete`, { method: "POST", body: "{}" }),
    onSuccess: () => invalidate(qc, "guide-requests", "guide-crm", "guide-crm-student", "guide-wallet"),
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
  return useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: CRMStage }) =>
      api(`/guide/crm/${id}/stage`, {
        method: "POST",
        body: JSON.stringify({ stage }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student"),
  });
}
export function useAddCRMNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      api(`/guide/crm/${id}/notes`, {
        method: "POST",
        body: JSON.stringify({ text }),
      }),
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student"),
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
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student"),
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
    onSuccess: () => invalidate(qc, "guide-crm", "guide-crm-student"),
  });
}
export function usePublicGuides() {
  return useQuery<{ guides: GuideProfile[]; count: number }>({
    queryKey: ["public-guides"],
    queryFn: () => api("/guides"),
  });
}
export function useGuide(id?: string) {
  return useQuery<{ guide: GuideProfile }>({
    queryKey: ["public-guide", id],
    queryFn: () => api(`/guides/${id}`),
    enabled: !!id,
  });
}
export function useRequestGuidance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      guideId,
      collegeId,
      note,
    }: {
      guideId: string;
      collegeId?: string;
      note?: string;
    }) =>
      api(`/guides/${guideId}/requests`, {
        method: "POST",
        body: JSON.stringify({
          college_id: collegeId || "",
          student_note: note || "",
        }),
      }),
    onSuccess: () => invalidate(qc, "student-guide", "student-guide-requests"),
  });
}
export function useCancelGuidanceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => api(`/student/guide/requests/${requestId}/cancel`, { method: "POST", body: "{}" }),
    onSuccess: () => invalidate(qc, "student-guide", "student-guide-requests", "student-guide-wallet"),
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
    onSuccess: () => invalidate(qc, "student-guide", "public-guides"),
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
      api(`/student/guides/${guideId}/access`, {
        method: "POST",
        body: JSON.stringify({ grant }),
      }),
    onSuccess: () => invalidate(qc, "student-guide"),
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

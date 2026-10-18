 // features/admissions/hooks.ts — TanStack Query hooks for the admissions domain.
 // Single mutation path: component → hook → api() → server (client-web-architecture.md §3.5).
 // Mirrors the reference's ApplicationCard/ApplyFlow state transitions against the
 // real PostgreSQL-backed API (all DTO field names from the backend json tags).
 'use client';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 // ─── DTO interfaces (exact backend json tags) ───────────────────────────────
 
 export interface Application {
   id: string;
   app_number: string;
   student_email: string;
   college_id: string;
   course_id: string;
   status: string;
   admission_number?: string;
   offer_accepted_at?: string | null;
   created_at: string;
   updated_at: string;
 }
 
 export interface ApplicationListItem {
   id: string;
   app_number: string;
   college_id: string;
   college_name: string;
   college_short_name?: string;
   course_id: string;
   course_name: string;
   course_degree?: string;
   student_code?: string;
   student_email?: string;
   student_name?: string;
   application_fee_amount?: number;
   application_fee_college?: number;
   application_fee_platform?: number;
   status: string;
   admission_number?: string;
   offer_accepted_at?: string | null;
   created_at: string;
   updated_at: string;
   latest_timeline?: TimelineEntry;
 }
 
 export interface TimelineEntry {
   id: string;
   application_id: string;
   status: string;
   note?: string;
   actor_email?: string;
   actor_role?: string;
   created_at: string;
 }
 
 export interface Payment {
   id: string;
   application_id: string;
   type: string; // application_fee | admission_fee
   amount: number;
   method: string;
   status: string; // pending | paid | failed
   txn_id: string;
   created_at: string;
 }
 
 export interface RefundRequest {
   id: string;
   application_id: string;
   student_email?: string;
   college_name?: string;
   type: string;
   refund_percent?: number;
   reason: string;
   amount: number;
   status: string; // requested | approved | rejected
   decision_note?: string;
   created_at: string;
 }
 
 export interface ApplicationDraft {
   id: string;
   student_email: string;
   college_id: string;
   course_id: string;
   step: number;
   form_data?: Record<string, unknown>;
   created_at: string;
   updated_at: string;
 }
 
 
 // ─── List ────────────────────────────────────────────────────────────────────
 
 export function useApplications(enabled = true) {
   return useQuery<{ applications: ApplicationListItem[]; count: number }>({
     queryKey: ['applications'],
     queryFn: () => api(`/applications`),
     enabled,
   });
 }
 
 export interface CollegeApplication extends ApplicationListItem {
   student_mobile?: string;
   mobile_revealed?: boolean;
   application_fee_amount?: number;
   application_fee_college?: number;
   application_fee_platform?: number;
   payment_txn_id?: string;
   payment_status?: string;
   payment_method?: string;
   sla?: { overdue: boolean; hours_elapsed: number; hours_remaining: number };
 }

 // ApplicantProfile mirrors the server ApplicantProfile DTO (GET
 // /college/applications/{id}/student, migration 058). No platform.users.id.
 export interface ApplicantProfile {
   full_name: string;
   student_code?: string;
   email?: string;
   mobile?: string;
   mobile_revealed: boolean;
   profile_completion_pct: number;
   personal: {
     dob?: string; gender?: string; address?: string; state?: string;
     district?: string; city?: string; pin?: string;
   };
   academic: {
     tenth?: string; tenth_year?: string; twelfth?: string; twelfth_year?: string;
     diploma?: string; degree?: string; entrance_exam?: string; marks?: string;
   };
   preferences: {
     course?: string; stream?: string; degree?: string; interest_course?: string;
     states?: string[]; cities?: string[]; budget?: string; hostel?: string;
     placement?: string; study_mode?: string; career_interests?: string;
   };
 }

 // Full applicant profile for the college review popup — fetched lazily per
 // application only while the dialog is open.
 export function useCollegeApplicantProfile(id: string, enabled = true) {
   return useQuery<ApplicantProfile>({
     queryKey: ['college-applicant-profile', id],
     queryFn: () => api(`/college/applications/${id}/student`),
     enabled: !!id && enabled,
   });
 }
 
 // College review tab — the college's own applications with SLA + doc count
 // (reference CollegeArea.applications, L1255–1260; GET /college/applications).
 export function useCollegeApplications() {
   return useQuery<{ applications: CollegeApplication[]; count: number }>({
     queryKey: ['college-applications'],
     queryFn: () => api(`/college/applications`),
   });
 }
 
 // College status transition — reference changeStatus (L1232–1241). The server
 // enforces the status machine + timeline + student notification.
export function useChangeApplicationStatus() {
   const qc = useQueryClient();
   return useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: string; note?: string }) =>
      api<Application>(`/applications/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, note }) }),
     onSuccess: () => {
       qc.invalidateQueries({ queryKey: ['college-applications'] });
       qc.invalidateQueries({ queryKey: ['applications'] });
       // A status transition moves analytics.total_applications /
       // confirmed_applications, so refresh the portal payload that renders them.
       qc.invalidateQueries({ queryKey: ['college-portal'] });
     },
   });
 }
 
 // Reveal the applicant's phone for 100 AARVETHU Credits (once per application;
// guidance-lead reveal pattern). Server enforces the spend + idempotency.
export function useRevealCollegeContact() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (id: string) =>
       api<{ mobile: string; revealed: boolean }>(`/college/applications/${id}/reveal-contact`, { method: 'POST' }),
     onSuccess: (_data, id) => {
       qc.invalidateQueries({ queryKey: ['college-applications'] });
       qc.invalidateQueries({ queryKey: ['college-applicant-profile', id] });
       qc.invalidateQueries({ queryKey: ['college-billing'] });
       // Reveal spends 100 credits from the same wallet the sponsor tab shows.
       qc.invalidateQueries({ queryKey: ['college-sponsor'] });
     },
   });
 }

export function useApplication(id: string) {
   return useQuery<{ application: Application; sla?: { overdue: boolean; hours_elapsed: number; hours_remaining: number } }>({
     queryKey: ['application', id],
     queryFn: () => api(`/applications/${id}`),
     enabled: !!id,
   });
 }
 
 export function useTimeline(id: string, enabled = true) {
   return useQuery<{ application_id: string; timeline: TimelineEntry[]; count: number }>({
     queryKey: ['timeline', id],
     queryFn: () => api(`/applications/${id}/timeline`),
     enabled: !!id && enabled,
   });
 }
 
 export function usePayments(id: string, enabled = true) {
   return useQuery<{ application_id: string; payments: Payment[]; count: number }>({
     queryKey: ['payments', id],
     queryFn: () => api(`/applications/${id}/payments`),
     enabled: !!id && enabled,
   });
 }
 
export function useDraft(collegeId?: string, courseId?: string) {
  return useQuery<ApplicationDraft>({
    queryKey: ['draft', collegeId, courseId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (collegeId) params.set('college_id', collegeId);
      if (courseId) params.set('course_id', courseId);
      const q = params.toString();
      return api(`/applications/draft${q ? `?${q}` : ''}`);
    },
    enabled: !!collegeId,
  });
}

// All of the current user's drafts (resume banner / dashboard "Continue
// Application" CTA). Backed by GET /applications/drafts (handler ListDrafts).
export function useDrafts(enabled = true) {
  return useQuery<{ drafts: ApplicationDraft[]; count: number }>({
    queryKey: ['drafts'],
    queryFn: () => api(`/applications/drafts`),
    enabled,
  });
}
 
 export function useRefunds() {
   return useQuery<{ refund_requests: RefundRequest[]; count: number }>({
     queryKey: ['refunds'],
     queryFn: () => api(`/refunds`),
   });
 }
 
 // ─── Mutations ───────────────────────────────────────────────────────────────
 
 export function useCreateApplication() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (body: { college_id: string; course_id: string }) =>
       api<Application>(`/applications`, { method: 'POST', body: JSON.stringify(body) }),
     onSuccess: () => {
       qc.invalidateQueries({ queryKey: ['applications'] });
     },
   });
 }
 
 export function useSaveDraft() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (body: { college_id: string; course_id: string; step: number; data: Record<string, unknown> }) =>
       api<ApplicationDraft>(`/applications/draft`, { method: 'POST', body: JSON.stringify(body) }),
      onSuccess: () => {
        // useDraft reads ['draft', collegeId, courseId]; useDrafts reads the
        // separate ['drafts'] list. Both must refresh, or the "resume" banner
        // shows a stale list after a save.
        qc.invalidateQueries({ queryKey: ['draft'] });
        qc.invalidateQueries({ queryKey: ['drafts'] });
      },
    });
  }
 
 export function usePay() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (body: { application_id: string; type: string; method: string; outcome: string; consent: boolean }) =>
       api<{
         status: string;
         application_id: string;
         admission_number?: string;
         txn_id: string;
         amount: number;
         seats_remaining?: number;
         offers_closed?: number;
       }>(`/payments`, { method: 'POST', body: JSON.stringify(body) }),
     onSuccess: () => {
       qc.invalidateQueries({ queryKey: ['applications'] });
       qc.invalidateQueries({ queryKey: ['refunds'] });
       qc.invalidateQueries({ queryKey: ['payments'] });
     },
   });
 }
 
 export function useAcceptOffer() {
   const qc = useQueryClient();
   return useMutation({
      mutationFn: (id: string) => api<{ accepted: boolean }>(`/applications/${id}/accept-offer`, { method: 'POST' }),
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ['applications'] });
        qc.invalidateQueries({ queryKey: ['timeline'] });
      },
   });
 }
 
 export function useWithdraw() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (id: string) => api<{ application: Application; message: string }>(`/applications/${id}/withdraw`, { method: 'POST' }),
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ['applications'] });
        qc.invalidateQueries({ queryKey: ['refunds'] });
        qc.invalidateQueries({ queryKey: ['timeline'] });
      },
    });
  }

  export function useCancelAdmission() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (id: string) =>
       api<{ refund_request: RefundRequest; message: string }>(`/applications/${id}/cancel-admission`, { method: 'POST' }),
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ['applications'] });
        qc.invalidateQueries({ queryKey: ['refunds'] });
        qc.invalidateQueries({ queryKey: ['timeline'] });
      },
    });
  }

// POST /applications/eligibility-check {college_id, course_id} — apply-flow
// step 1 (micro-commitment): the server evaluates the student's real academic
// record against the course's criteria. Never a checkbox decoration.
export interface EligibilityCheckResult {
  eligible: boolean;
  reasons?: string[];
  notes?: string[];
}

export function useEligibilityCheck() {
  return useMutation({
    mutationFn: ({ college_id, course_id }: { college_id: string; course_id: string }) =>
      api<EligibilityCheckResult>(`/applications/eligibility-check`, {
        method: 'POST',
        body: JSON.stringify({ college_id, course_id }),
      }),
  });
}

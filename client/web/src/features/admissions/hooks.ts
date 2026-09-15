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
   student_id: string;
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
   student_email?: string;
   student_name?: string;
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
 
 export interface Document {
   id: string;
   application_id: string;
   name: string;
   status: string; // uploaded | verified | rejected
   r2_object_key?: string;
   content_type?: string;
   size_bytes?: number;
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
 
 export interface DocChecklistItem {
   key: string;
   name: string;
   required: boolean;
 }
 
// DigiLocker integration disabled (AGENTS.md §3.2) — interfaces commented out.
// export interface DigiLockerDoc {
//   doc_type: string;
//   title: string;
//   issued_by: string;
//   issue_date: string;
//   percentage: number;
//   year: number;
//   fetched_at: string;
//   source: string;
// }

// export interface DigiLockerConnectResult {
//   mode: string; // mock | sandbox | production
//   tenth: DigiLockerDoc;
//   twelfth: DigiLockerDoc;
// }

 
 // ─── List ────────────────────────────────────────────────────────────────────
 
 export function useApplications() {
   return useQuery<{ applications: ApplicationListItem[]; count: number }>({
     queryKey: ['applications'],
     queryFn: () => api(`/applications`),
   });
 }
 
 export interface CollegeApplication extends ApplicationListItem {
   student_mobile?: string;
   documents_count: number;
   sla?: { overdue: boolean; hours_elapsed: number; hours_remaining: number };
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
     mutationFn: ({ id, status }: { id: string; status: string }) =>
       api<Application>(`/applications/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
     onSuccess: () => {
       qc.invalidateQueries({ queryKey: ['college-applications'] });
       qc.invalidateQueries({ queryKey: ['applications'] });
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
 
 export function useTimeline(id: string) {
   return useQuery<{ application_id: string; timeline: TimelineEntry[]; count: number }>({
     queryKey: ['timeline', id],
     queryFn: () => api(`/applications/${id}/timeline`),
     enabled: !!id,
   });
 }
 
 export function usePayments(id: string) {
   return useQuery<{ application_id: string; payments: Payment[]; count: number }>({
     queryKey: ['payments', id],
     queryFn: () => api(`/applications/${id}/payments`),
     enabled: !!id,
   });
 }
 
 export function useDocuments(id: string) {
   return useQuery<{ application_id: string; documents: Document[]; count: number }>({
     queryKey: ['documents', id],
     queryFn: () => api(`/applications/${id}/documents`),
     enabled: !!id,
   });
 }
 
 export function useChecklist(id: string) {
   return useQuery<{ application_id: string; course_id: string; checklist: DocChecklistItem[] }>({
     queryKey: ['checklist', id],
     queryFn: () => api(`/applications/${id}/documents/checklist`),
     enabled: !!id,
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
export function useDrafts() {
  return useQuery<{ drafts: ApplicationDraft[]; count: number }>({
    queryKey: ['drafts'],
    queryFn: () => api(`/applications/drafts`),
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
       qc.invalidateQueries({ queryKey: ['draft'] });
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

  export function useUploadDocument() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, file, name }: { id: string; file: File; name?: string }) => {
       const fd = new FormData();
       fd.append('file', file);
       if (name) fd.append('name', name);
       // Multipart upload — api() auto-detects FormData (no forced JSON
       // Content-Type) and still attaches the CSRF token on mutations.
       return api<Document>(`/applications/${id}/documents`, { method: 'POST', body: fd });
     },
     onSuccess: () => qc.invalidateQueries({ queryKey: ['documents'] }),
   });
 }
 
 export function useDocumentView() {
   return useMutation({
     mutationFn: (docId: string) => api<{ url: string; expires_in: number }>(`/documents/${docId}/view`),
   });
 }
 
// DigiLocker integration disabled (AGENTS.md §3.2) — hooks commented out.
// export function useDigiLockerConnect() {
//   return useMutation({
//     mutationFn: () => api<DigiLockerConnectResult>(`/digilocker/connect`, { method: 'POST' }),
//   });
// }

// // GET /digilocker/status — the active integration mode + label so the client
// // renders the honest Demo Sandbox tag or the full trust badge.
// export interface DigiLockerStatus {
//   mode: string;
//   label: string;
// }

// export function useDigiLockerStatus() {
//   return useQuery<DigiLockerStatus>({
//     queryKey: ['digilocker-status'],
//     queryFn: () => api(`/digilocker/status`),
//   });
// }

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

 // features/admin/hooks.ts — TanStack Query hooks for the admin/support domain.
 // All admin endpoints require the admin/support role (server-enforced).
 'use client';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 export interface AdminOverview {
   total_colleges: number;
   verified_colleges: number;
   total_applications: number;
   revenue: number;
 }
 
 export interface CollegeRow {
   id: string;
   name: string;
   city: string;
   state: string;
   partner_status: string;
   correction_note?: string;
   rating: number;
   score: number;
 }
 
 export interface StudentRow {
   id: string;
   email: string;
   name: string;
   suspended: boolean;
   suspend_reason?: string;
   applications_count: number;
 }
 
 export interface ReviewRow {
   id: string;
   college_id: string;
   college: string;
   student_email: string;
   text: string;
   status: string;
   college_response?: string;
 }
 
 export function useAdminOverview() {
   return useQuery<AdminOverview>({
     queryKey: ['admin-overview'],
     queryFn: () => api(`/admin/overview`),
   });
 }
 
 export function useAdminFunnel() {
   return useQuery<Record<string, number>>({
     queryKey: ['admin-funnel'],
     queryFn: () => api(`/admin/funnel`),
   });
 }
 
 export function useAdminRecentApps() {
   return useQuery<{ applications: Array<{ id: string; app_number: string; status: string; created_at: string; student: string; college: string; course: string }> }>({
     queryKey: ['admin-recent'],
     queryFn: () => api(`/admin/applications/recent`),
   });
 }
 
 export function useAdminColleges() {
   return useQuery<{ colleges: CollegeRow[] }>({
     queryKey: ['admin-colleges'],
     queryFn: () => api(`/admin/colleges`),
   });
 }
 
 export function useAdminStudents() {
   return useQuery<{ students: StudentRow[] }>({
     queryKey: ['admin-students'],
     queryFn: () => api(`/admin/students`),
   });
 }
 
 export function useAdminReviews() {
   return useQuery<{ reviews: ReviewRow[] }>({
     queryKey: ['admin-reviews'],
     queryFn: () => api(`/admin/reviews`),
   });
 }
 
 export function useAdminAuditLog() {
   return useQuery<{ audit_log: Array<{ user_email: string; role: string; action: string; resource: string; result: string; created_at: string }> }>({
     queryKey: ['admin-audit'],
     queryFn: () => api(`/admin/audit-log`),
   });
 }
 
 export function useAdminSearch(q: string) {
   return useQuery<{
     students: Array<{ id: string; email: string; name: string }>;
     colleges: Array<{ id: string; name: string }>;
     applications: Array<{ id: string; app_number: string }>;
     courses: Array<{ id: string; name: string; college: string }>;
   }>({
     queryKey: ['admin-search', q],
     queryFn: () => api(`/admin/search?q=${encodeURIComponent(q)}`),
     enabled: q.length > 0,
   });
 }
 
 // ─── Admin mutations ─────────────────────────────────────────────────────────
 
 export function useVerifyCollege() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (id: string) => api<{ message: string }>(`/admin/colleges/${id}/verify`, { method: 'POST' }),
     onSuccess: () => {
       qc.invalidateQueries({ queryKey: ['admin-colleges'] });
       qc.invalidateQueries({ queryKey: ['admin-overview'] });
     },
   });
 }
 
 export function useCorrectCollege() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, note }: { id: string; note: string }) =>
       api<{ message: string }>(`/admin/colleges/${id}/correct`, { method: 'POST', body: JSON.stringify({ note }) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-colleges'] }),
   });
 }
 
 export function useSuspendCollege() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, reason }: { id: string; reason: string }) =>
       api<{ message: string }>(`/admin/colleges/${id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-colleges'] }),
   });
 }
 
 export function useSuspendStudent() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, suspend, reason }: { id: string; suspend: boolean; reason?: string }) =>
       api<{ message: string }>(`/admin/students/${id}/suspend`, {
         method: 'POST',
         body: JSON.stringify({ suspend, reason: reason || '' }),
       }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-students'] }),
   });
 }
 
 export function useModerateReview() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, status }: { id: string; status: string }) =>
       api<{ message: string }>(`/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-reviews'] }),
   });
 }
 
 export function useDecideRefund() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, decision, note }: { id: string; decision: string; note?: string }) =>
       api<{ message: string }>(`/admin/refunds/${id}`, {
         method: 'PATCH',
         body: JSON.stringify({ decision, note: note || '' }),
       }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['refunds'] }),
   });
 }

(End of file - total 168 lines)
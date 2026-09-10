 // features/catalog/hooks.ts — TanStack Query hooks for the college portal domain
 // (GET /college/portal + write endpoints). College role only.
 'use client';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';
 
 export interface CollegeCompletion {
   percent: number;
   missing_sections: string[];
 }
 
 export interface ARVResult {
   score: number;
   breakdown: Record<string, number>;
   level: ARVLevel;
   next_level?: ARVLevel;
 }
 
 export interface ARVLevel {
   name: string;
   min: number;
   benefits: string[];
 }
 
 export interface PortalAnalytics {
   profile_views_30d: number;
   shortlists: number;
   conversion_rate: number;
   total_applications: number;
   confirmed_applications: number;
 }
 
 export interface PortalMotivation {
   views_30d: number;
   applications_total: number;
   platform_weekly_apps: number;
 }
 
 export interface PortalResponse {
   college: CollegeDetail;
   completion: CollegeCompletion;
   arv: ARVResult;
   analytics: PortalAnalytics;
 }
 
 export function useCollegePortal() {
   return useQuery<PortalResponse>({
     queryKey: ['college-portal'],
     queryFn: () => api(`/college/portal`),
   });
 }
 
 // GET /college/portal/motivation — honest loss-aversion banner aggregates
 // (Phase F): own views vs own applications + platform-wide weekly count.
 export function usePortalMotivation() {
   return useQuery<PortalMotivation>({
     queryKey: ['college-portal-motivation'],
     queryFn: () => api(`/college/portal/motivation`),
   });
 }
 
 export function useUpdateSection() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ section, data }: { section: string; data: Record<string, unknown> }) =>
       api<{ message: string }>(`/college/${section}`, { method: 'PATCH', body: JSON.stringify(data) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
   });
 }
 
 export function useUpdateProfile() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (data: Record<string, string>) =>
       api<{ message: string }>(`/college/profile`, { method: 'PATCH', body: JSON.stringify(data) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
   });
 }
 
 export function useSubmitVerification() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: () => api<{ status: string; message: string }>(`/college/submit-verification`, { method: 'POST' }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
   });
 }
 
 export function useCourseActions() {
   const qc = useQueryClient();
   return {
     add: useMutation({
       mutationFn: (data: Record<string, unknown>) =>
         api<{ course: CourseDetail; message: string }>(`/college/courses`, { method: 'POST', body: JSON.stringify(data) }),
       onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
     }),
     update: useMutation({
       mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
         api<{ message: string }>(`/college/courses/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
       onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
     }),
     remove: useMutation({
       mutationFn: (id: string) => api<{ outcome: string; message: string }>(`/college/courses/${id}`, { method: 'DELETE' }),
       onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
     }),
     restore: useMutation({
       mutationFn: (id: string) => api<{ message: string }>(`/college/courses/${id}/restore`, { method: 'POST' }),
       onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
     }),
     seats: useMutation({
       mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
         api<{ message: string }>(`/college/courses/${id}/seats`, { method: 'PATCH', body: JSON.stringify(data) }),
       onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
     }),
   };
 }
 
 export function useReviewReply() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, response }: { id: string; response: string }) =>
       api<{ message: string }>(`/college/reviews/${id}/reply`, { method: 'POST', body: JSON.stringify({ response }) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
   });
 }
 
 export function useSaveFoodMenu() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ day, data }: { day: string; data: Record<string, unknown> }) =>
       api<{ message: string }>(`/college/food-menu/${day}`, { method: 'PUT', body: JSON.stringify(data) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
   });
 }
 
 // ─── Student review submission (reference ReviewForm L1072) ─────────────────
 
 export interface ReviewDetail {
   id: string;
   college_id: string;
   student_email: string;
   status: string;
   rating_academics: number;
   rating_faculty: number;
   rating_infrastructure: number;
   rating_hostel: number;
   rating_food: number;
   rating_placement: number;
   rating_campus_life: number;
   rating_value: number;
   text: string;
   college_response?: string;
   date: string;
 }
 
 export function usePostReview() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ collegeId, ratings, text }: { collegeId: string; ratings: Record<string, number>; text: string }) =>
       api<ReviewDetail>(`/colleges/${collegeId}/reviews`, {
         method: 'POST',
         body: JSON.stringify({ ratings, text }),
       }),
     onSuccess: (_d, vars) => {
       qc.invalidateQueries({ queryKey: ['college', vars.collegeId] });
     },
   });
 }
 
 // ─── Cutoff Predictor data (student shell) ──────────────────────────────────
 // Real college-published admission text from GET /colleges/cutoffs. Deterministic
 // — no fabricated historical cutoffs. The page labels any inference "indicative".
 
 export interface CollegeCutoff {
   college_id: string;
   name: string;
   city: string;
   state: string;
   entrance_exam: string;
   eligibility: string;
   merit_criteria: string;
   cutoff: string;
 }
 
 export function useCollegeCutoffs() {
   return useQuery<{ cutoffs: CollegeCutoff[]; count: number }>({
     queryKey: ['college-cutoffs'],
     queryFn: () => api(`/colleges/cutoffs`),
   });
 }

(End of file - total 190 lines)
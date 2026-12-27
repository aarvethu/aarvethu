 // features/student/hooks.ts — TanStack Query hooks for the student profile domain
 // (profile sections, saved colleges, compare list). Exact backend json tags.
 'use client';
 import { useRef } from 'react';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 export interface PersonalInfo {
   dob?: string;
   gender?: string;
   address?: string;
   state?: string;
   district?: string;
   city?: string;
   pin?: string;
 }
 
 export interface AcademicInfo {
   tenth?: string;
   twelfth?: string;
   tenth_year?: string;
   twelfth_year?: string;
   diploma?: string;
   degree?: string;
   entrance_exam?: string;
   marks?: string;
 }
 
 export interface PreferenceInfo {
   college_id?: string;
   course?: string;
   stream?: string;
   degree?: string;
   interest_course?: string;
   states?: string[];
   cities?: string[];
   budget?: string;
   hostel?: string;
   placement?: string;
   study_mode?: string;
   career_interests?: string;
   // V4.0 Batch 1 questionnaire (migration 110).
   discipline?: string;
   admission_year?: string;
   qualification?: string;
   marks?: string;
   entrance_exam?: string;
   entrance_score?: string;
   district?: string;
   transport?: string;
 }
 
  export interface StudentProfile {
    user_id: string;
    personal: PersonalInfo;
    academic: AcademicInfo;
    preferences: PreferenceInfo;
    personal_updated_at?: string;
  }
 
 export interface ProfileResponse {
   profile: StudentProfile;
   saved_colleges: string[];
   compare_list: string[];
 }
 
export function useStudentProfile(enabled = true) {
  return useQuery<ProfileResponse>({
    queryKey: ['student-profile'],
    queryFn: () => api(`/student/profile`),
    enabled,
  });
}

// ─── Important dates (dashboard panel) ──────────────────────────────────────

export interface ImportantDate {
  id: string;
  title: string;
  category?: string;
  due_date: string;
  link?: string;
  sort_order: number;
}

export function useImportantDates() {
  return useQuery<{ important_dates: ImportantDate[]; count: number }>({
    queryKey: ['important-dates'],
    queryFn: () => api(`/student/important-dates`),
  });
}
 
 function useProfileMutation<T>(section: 'personal' | 'academic' | 'preferences') {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (data: T) =>
       api<{ status: string }>(`/student/profile/${section}`, { method: 'PATCH', body: JSON.stringify(data) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['student-profile'] }),
   });
 }
 
 export function useSavePersonal() {
   return useProfileMutation<PersonalInfo>('personal');
 }
 export function useSaveAcademic() {
   return useProfileMutation<AcademicInfo>('academic');
 }
 export function useSavePreferences() {
   return useProfileMutation<PreferenceInfo>('preferences');
 }
 
 // ─── Saved colleges ──────────────────────────────────────────────────────────
 
 export function useToggleSave() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: async (collegeId: string) => {
       const profile = qc.getQueryData<ProfileResponse>(['student-profile']);
       const saved = profile?.saved_colleges || [];
       if (saved.includes(collegeId)) {
         await api<void>(`/student/saved-colleges/${collegeId}`, { method: 'DELETE' });
       } else {
         await api<{ status: string }>(`/student/saved-colleges`, {
           method: 'POST',
           body: JSON.stringify({ college_id: collegeId }),
         });
       }
     },
     onSuccess: () => qc.invalidateQueries({ queryKey: ['student-profile'] }),
   });
 }
 
 // ─── Compare list ────────────────────────────────────────────────────────────
 
 export function useToggleCompare() {
   const qc = useQueryClient();
   const intent = useRef(new Map<string, 'add' | 'remove' | 'full'>());
   return useMutation({
     mutationFn: async (collegeId: string) => {
       const operation = intent.current.get(collegeId);
       intent.current.delete(collegeId);
       if (operation === 'remove') {
         await api<void>(`/student/compare-list/${collegeId}`, { method: 'DELETE' });
         return { removed: true };
       }
       if (operation === 'full') return { full: true };
       await api<{ status: string }>(`/student/compare-list`, {
         method: 'POST',
         body: JSON.stringify({ college_id: collegeId }),
       });
       return { added: true };
     },
     onMutate: async (collegeId) => {
       await qc.cancelQueries({ queryKey: ['student-profile'] });
       const prev = qc.getQueryData<ProfileResponse>(['student-profile']);
       const list = prev?.compare_list || [];

       if (list.includes(collegeId)) {
         intent.current.set(collegeId, 'remove');
         qc.setQueryData<ProfileResponse>(['student-profile'], (old) =>
           old
             ? { ...old, compare_list: old.compare_list.filter((id) => id !== collegeId) }
             : old,
         );
       } else if (list.length >= 5) {
         intent.current.set(collegeId, 'full');
       } else {
         intent.current.set(collegeId, 'add');
         qc.setQueryData<ProfileResponse>(['student-profile'], (old) =>
           old ? { ...old, compare_list: [...old.compare_list, collegeId] } : old,
         );
       }

       return { prev };
     },
     onError: (_error, _collegeId, context) => {
       if (context?.prev) qc.setQueryData(['student-profile'], context.prev);
     },
     onSuccess: () => qc.invalidateQueries({ queryKey: ['student-profile'] }),
   });
 }

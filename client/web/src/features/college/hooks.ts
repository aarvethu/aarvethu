// features/college/hooks.ts — TanStack Query hooks for the college portal
// (GET /college/portal + write endpoints). College role only. Moved out of
// features/catalog (the portal is college-role code, not public catalog code).
// Also re-exports the college-side application hooks from
// features/admissions so college code imports from its own folder.
'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';
import { useCollegeEditScope } from './edit-scope';

export {
  useCollegeApplications,
  useChangeApplicationStatus,
} from '@/features/admissions/hooks';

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

function useCollegeEditTarget() {
  const collegeId = useCollegeEditScope();
  return {
    base: collegeId ? `/admin/colleges/${collegeId}` : '/college',
    queryKey: collegeId ? ['admin-college-profile', collegeId] : ['college-portal'],
  } as const;
}

export function useCollegePortal(enabled = true) {
  const target = useCollegeEditTarget();
  return useQuery<PortalResponse>({
    queryKey: target.queryKey,
    queryFn: () => api(target.base === '/college' ? `/college/portal` : `${target.base}/profile`),
    enabled,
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
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ section, data }: { section: string; data: Record<string, unknown> }) =>
      api<{ message: string }>(`${target.base}/${section}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (data: Record<string, string | number | null>) =>
      api<{ message: string }>(`${target.base}/profile`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

export function useUpdateScholarships() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (scholarships: string) =>
      api<{ message: string }>(`${target.base}/scholarships`, {
        method: 'PATCH',
        body: JSON.stringify({ scholarships }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

// useUploadCollegeImage uploads the college's building photo (multipart → R2,
// §6.1k). api() auto-detects FormData and attaches the CSRF token. Returns the
// presigned image_url for immediate display; invalidates the portal so the hero
// and media panel refresh together.
export function useUploadCollegeImage() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ file }: { file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return api<{ image_url: string; message: string }>(`${target.base}/media/image`, { method: 'POST', body: fd });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

export function useUploadCollegeLogo() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ file }: { file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return api<{ logo_url: string; message: string }>(`${target.base}/media/logo`, { method: 'POST', body: fd });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

export function useUploadCollegePhoto() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ file }: { file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return api<{ photo: { id: string; url: string; position: number }; message: string }>(`${target.base}/media/photos`, { method: 'POST', body: fd });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

export function useDeleteCollegePhoto() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (photoId: string) => api<{ message: string }>(`${target.base}/media/photos/${photoId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

export function useReorderCollegePhotos() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (photoIds: string[]) => api<{ message: string }>(`${target.base}/media/photos/order`, { method: 'PATCH', body: JSON.stringify({ photo_ids: photoIds }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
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
  const target = useCollegeEditTarget();
  return {
    add: useMutation({
      mutationFn: (data: Record<string, unknown>) =>
        api<{ course: CourseDetail; message: string }>(`${target.base}/courses`, { method: 'POST', body: JSON.stringify(data) }),
      onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
    }),
    update: useMutation({
      mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
        api<{ message: string }>(`${target.base}/courses/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
      onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<{ outcome: string; message: string }>(`${target.base}/courses/${id}`, { method: 'DELETE' }),
      onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
    }),
    restore: useMutation({
      mutationFn: (id: string) => api<{ message: string }>(`${target.base}/courses/${id}/restore`, { method: 'POST' }),
      onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
    }),
    seats: useMutation({
      mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
        api<{ message: string }>(`${target.base}/courses/${id}/seats`, { method: 'PATCH', body: JSON.stringify(data) }),
      onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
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
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ day, data }: { day: string; data: Record<string, unknown> }) =>
      api<{ message: string }>(`${target.base}/food-menu/${day}`, { method: 'PUT', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: target.queryKey }),
  });
}

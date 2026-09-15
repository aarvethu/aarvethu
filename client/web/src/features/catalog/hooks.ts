// features/catalog/hooks.ts — PUBLIC catalog-domain hooks (student-facing).
// College-ROLE portal hooks moved to features/college/hooks.ts (the college
// partner portal is college-role code, not public catalog code — §6.2).
// What stays here is public surface used by the student/public pages:
//   usePostReview     — student review submission (reference ReviewForm L1072)
//   useCollegeCutoffs — Cutoff Predictor data (GET /colleges/cutoffs)
'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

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

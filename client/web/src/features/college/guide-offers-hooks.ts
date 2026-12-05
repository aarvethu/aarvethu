// features/college/guide-offers-hooks.ts — guide fee-concession queue for the
// college console (migration 099, V4.0 §08/§09). The guide's own offer hooks
// live in features/guide/hooks.ts; these read and decide the college side.
'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface GuideOffer {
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
  proof_url?: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  decision_reason?: string;
  decided_at?: string;
  created_at: string;
}

export type GuideOfferFilter = 'pending' | 'decided';

export function useCollegeGuideOffers(filter: GuideOfferFilter, enabled = true) {
  return useQuery<GuideOffer[], Error>({
    queryKey: ['college-guide-offers', filter],
    queryFn: async () => {
      const data = await api<{ offers: GuideOffer[] }>(`/college/guide-offers?status=${filter}`);
      return data.offers ?? [];
    },
    enabled,
    refetchInterval: 30_000,
  });
}

export function useGuideOfferVerdict() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, reason }: { id: string; decision: 'approve' | 'reject'; reason?: string }) =>
      api<GuideOffer>(`/college/guide-offers/${id}/verdict`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason: reason ?? '' }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['college-guide-offers'] }),
  });
}

// features/support/hooks.ts — TanStack Query hooks for the support console
// (reference SupportArea L1376–1383). There is deliberately no student-facing
// ticket-creation API (documented on the guidelines page): support is
// list/close only, enforced server-side.
'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface SupportTicket {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
}

export function useSupportTickets(enabled = true) {
  return useQuery<{ tickets: SupportTicket[] }>({
    queryKey: ['support-tickets'],
    queryFn: () => api(`/support/tickets`),
    enabled,
  });
}

export function useCloseTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/support/tickets/${id}/resolve`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['support-tickets'] }),
  });
}

// ── Guide (consultant) management (user-directed 2026-10-11) ───────────────

export interface GuideRow {
  id: string;
  email: string;
  name: string;
  display_name: string;
  headline: string;
  specialties: string[];
  regions: string[];
  experience_years: number;
  guidance_fee_default: number;
  verified: boolean;
  suspended: boolean;
  created_at: string;
}

export interface GuideInput {
  email?: string;
  password?: string;
  name?: string;
  display_name?: string;
  headline?: string;
  specialties?: string[];
  regions?: string[];
  experience_years?: number;
  guidance_fee_default?: number;
  verified?: boolean;
  suspend?: boolean;
  reason?: string;
}

export function useGuides(enabled = true) {
  return useQuery<{ guides: GuideRow[] }>({
    queryKey: ['support-guides'],
    queryFn: () => api(`/support/guides`),
    enabled,
  });
}

export function useCreateGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GuideInput) => api<{ id: string }>(`/support/guides`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['support-guides'] }),
  });
}

export function useUpdateGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: GuideInput & { id: string }) =>
      api(`/support/guides/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['support-guides'] }),
  });
}

export function useDeleteGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/support/guides/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['support-guides'] }),
  });
}


// ─── Sponsor campaign moderation queue (V16, migration 117) ──────────────────
// Support shares the admin/support moderation endpoints with Super Admin.
export interface SupportSponsorCampaign {
  id: string;
  college_id?: string;
  college_name?: string;
  name: string;
  placement: string;
  target_state: string;
  target_course: string;
  budget_credits: number;
  spent_credits: number;
  remaining_credits: number;
  click_price: number;
  start_date: string;
  end_date: string;
  status: string;
  moderation_note?: string;
  created_at: string;
  clicks: number;
}

export function useSupportSponsorCampaigns(enabled = true, status = 'pending_moderation') {
  const suffix = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return useQuery<{ campaigns: SupportSponsorCampaign[] }>({
    queryKey: ['support-sponsor-campaigns', status],
    queryFn: () => api(`/admin/sponsor-campaigns${suffix}`),
    enabled,
  });
}

export function useSupportModerateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: 'approve' | 'reject'; note: string }) =>
      api<{ status: string; released: number }>(`/admin/sponsor-campaigns/${id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['support-sponsor-campaigns'] });
      qc.invalidateQueries({ queryKey: ['admin-sponsor-campaigns'] });
    },
  });
}

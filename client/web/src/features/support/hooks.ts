// features/support/hooks.ts — TanStack Query hooks for the support console
// (reference SupportArea L1376–1383). There is deliberately no student-facing
// ticket-creation API (documented on the guidelines page): support is
// list/close/documents only, enforced server-side.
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

export interface SupportDoc {
  id: string;
  name: string;
  college_name: string;
  status: string;
}

export function useSupportTickets() {
  return useQuery<{ tickets: SupportTicket[] }>({
    queryKey: ['support-tickets'],
    queryFn: () => api(`/support/tickets`),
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

export function useSupportDocuments() {
  return useQuery<{ documents: SupportDoc[] }>({
    queryKey: ['support-documents'],
    queryFn: () => api(`/support/documents`),
  });
}

// features/engagement/hooks.ts — notifications + chats (realtime push via WS,
// with automatic short-interval polling fallback when the socket is down).
// server-architecture §5.6a.
'use client';
import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { realtime, realtimeHealthy } from '@/lib/realtime';

export type NotificationEventCode =
  | 'admin.question'
  | 'guide.contact_shared'
  | 'guide.payment_requested'
  | 'admissions.application_confirmed'
  | 'admissions.status_changed'
  | 'admissions.refund_decided'
  | 'trustscore.college_warning'
  | 'trustscore.college_auto_suspended'
  | 'student.kyc_verified'
  | 'student.kyc_rejected'
  | 'external_claim.submitted'
  | 'external_claim.needs_proof'
  | 'external_claim.proof_uploaded'
  | 'external_claim.support_verified'
  | 'external_claim.link_confirmed'
  | 'external_claim.disputed'
  | 'external_claim.dispute_upheld'
  | 'external_claim.dispute_dismissed'
  | 'external_claim.consent_reminder'
  | 'external_claim.needs_proof_reminder'
  | 'external_claim.auto_rejected'
  | 'external_claim.approved'
  | 'external_claim.rejected'
  | 'support.grievance_escalated'
  | 'support.grievance_reopened'
  | 'support.grievance_triaged'
  | 'support.nila_human_requested';

export interface Notification {
  id: string;
  user_email: string;
  text: string;
  read: boolean;
  created_at: string;
  event_code?: NotificationEventCode | string;
}

export interface Chat {
  id: string;
  college_id: string;
  student_email: string;
  college_name?: string;
  student_name?: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  chat_id: string;
  sender: string; // student | college
  text: string;
  created_at: string;
}

// enabled defaults to true so existing role-shell callers are unchanged; a
// caller that can mount on a public route passes hasSessionCookie() so an
// anonymous visitor never emits an authenticated 401 → /auth/refresh pair.
export function useNotifications(enabled = true) {
  return useQuery<{ notifications: Notification[]; count: number }>({
    queryKey: ['notifications'],
    queryFn: () => api(`/notifications`),
    enabled,
  });
}

export function useUnread() {
  return useQuery<{ unread: number }>({
    queryKey: ['notifications-unread'],
    queryFn: () => api(`/notifications/unread`),
    // Polling fallback only — realtime pushes the badge while the socket is up.
    refetchInterval: () => (realtimeHealthy() ? false : 15000),
  });
}

export function useReadAll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ read: boolean }>(`/notifications/read-all`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
  });
}

export function useChats() {
  return useQuery<{ chats: Chat[]; count: number }>({
    queryKey: ['chats'],
    queryFn: () => api(`/chats`),
  });
}

export function useChatMessages(chatId?: string) {
  const qc = useQueryClient();
  const query = useQuery<{ chat_id: string; messages: Message[]; count: number }>({
    queryKey: ['chat-messages', chatId],
    queryFn: () => api(`/chats/${chatId}/messages`),
    enabled: !!chatId,
    // Polling fallback only — realtime payload-pushes while the socket is up.
    refetchInterval: () => (realtimeHealthy() ? false : 8000),
  });

  // Subscribe to the open chat's topic: append incoming messages to the cache
  // instantly (sub-second UX) and refresh the chat list ordering.
  useEffect(() => {
    if (!chatId) return;
    return realtime.subscribe(`chat:${chatId}`, (_topic, payload) => {
      const msg = payload as Message | undefined;
      if (!msg || !msg.id) return;
      qc.setQueryData<{ chat_id: string; messages: Message[]; count: number }>(
        ['chat-messages', chatId],
        (old) => {
          if (!old) return old;
          if (old.messages.some((m) => m.id === msg.id)) return old; // dedupe
          return { ...old, messages: [...old.messages, msg], count: old.count + 1 };
        },
      );
      qc.invalidateQueries({ queryKey: ['chats'] });
    });
  }, [chatId, qc]);

  return query;
}

export function useSendChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ chatId, text }: { chatId: string; text: string }) =>
      api<Message>(`/chats/${chatId}/messages`, { method: 'POST', body: JSON.stringify({ text }) }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['chat-messages', vars.chatId] });
    },
  });
}

export function useOpenChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ collegeId, text }: { collegeId: string; text: string }) =>
      api<Message>(`/chats`, { method: 'POST', body: JSON.stringify({ college_id: collegeId, text }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chats'] }),
  });
}


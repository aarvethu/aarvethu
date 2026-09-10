 // features/engagement/hooks.ts — notifications + chats (long-polling MVP).
 'use client';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 export interface Notification {
   id: string;
   user_email: string;
   text: string;
   read: boolean;
   created_at: string;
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
 
 export function useNotifications() {
   return useQuery<{ notifications: Notification[]; count: number }>({
     queryKey: ['notifications'],
     queryFn: () => api(`/notifications`),
   });
 }
 
 export function useUnread() {
   return useQuery<{ unread: number }>({
     queryKey: ['notifications-unread'],
     queryFn: () => api(`/notifications/unread`),
     refetchInterval: 15000,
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
   return useQuery<{ chat_id: string; messages: Message[]; count: number }>({
     queryKey: ['chat-messages', chatId],
     queryFn: () => api(`/chats/${chatId}/messages`),
     enabled: !!chatId,
     refetchInterval: 8000,
   });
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

(End of file - total 92 lines)
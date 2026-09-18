// realtime-bridge.tsx — maps realtime events into the TanStack Query cache
// (server-architecture §5.6a). Renders nothing.
//
// It connects the single WebSocket when an authenticated user is present and
// routes server-pushed events to QueryClient invalidations so components stay
// dumb (TanStack remains the only data path consumers see). Chat-message
// payload-push lives in features/engagement/hooks.ts (useChatMessages), which
// owns the client-chosen chat:<id> subscription; this bridge owns the implicit
// topics (notif:<email>, chats:student:<email> / chats:college:<collegeID>).
'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { realtime, realtimeHealthy, subscribeHealthy } from '@/lib/realtime';
import { subscribeApiSuccess } from '@/lib/api-connectivity';

export function RealtimeBridge() {
  const { user } = useAuth();
  const pathname = usePathname();
  const qc = useQueryClient();

  useEffect(() => {
    // No authenticated user → tear the socket down (logout / anonymous).
    if (!user) {
      realtime.disconnect();
      return;
    }
    // On the login page there is no console to push to; leave it disconnected.
    if (pathname === '/login') {
      realtime.disconnect();
      return;
    }

    const email = user.email;
    const collegeId = user.college_id;

    const unsubs: Array<() => void> = [];

    // Notification changes → refetch list + unread badge (RLS-fresh).
    unsubs.push(
      realtime.subscribe(`notif:${email}`, () => {
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['notifications-unread'] });
      }),
    );

    // Chat-list changes → refetch the thread list for this role.
    const chatsTopic =
      user.role === 'college' && collegeId
        ? `chats:college:${collegeId}`
        : `chats:student:${email}`;
    unsubs.push(
      realtime.subscribe(chatsTopic, () => {
        qc.invalidateQueries({ queryKey: ['chats'] });
      }),
    );

    // A successful HTTP response proves the API is reachable. If the WS
    // transport was degraded, retry it immediately instead of waiting for the
    // next exponential-backoff interval. Auth and mutations remain HTTP-only.
    const stopApiRecovery = subscribeApiSuccess(() => realtime.connect());

    // Events can be missed while polling is active. When the socket returns,
    // revalidate the read-side caches once before polling is disabled again.
    const stopRealtimeRecovery = subscribeHealthy(() => {
      if (!realtimeHealthy()) return;
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
      qc.invalidateQueries({ queryKey: ['chats'] });
      qc.invalidateQueries({ queryKey: ['chat-messages'] });
    });

    realtime.connect();

    return () => {
      unsubs.forEach((u) => u());
      stopApiRecovery();
      stopRealtimeRecovery();
    };
  }, [user, pathname, qc]);

  return null;
}

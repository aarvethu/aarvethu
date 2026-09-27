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
import { hasSessionCookie } from '@/lib/session-cookie';
import { subscribeAuthFailure } from '@/lib/api-connectivity';

export function RealtimeBridge() {
  const { user } = useAuth();
  const pathname = usePathname();
  const qc = useQueryClient();

  // Synchronous teardown on the shared auth-failure signal, independent of the
  // user-state effect ordering below.
  useEffect(() => subscribeAuthFailure(() => realtime.disconnect()), []);

  useEffect(() => {
    // No authenticated user → tear the socket down (logout / anonymous).
    if (!user) {
      realtime.disconnect();
      return;
    }
    // On the login page there is no console to push to; leave it disconnected.
    if (pathname === '/login' || pathname.startsWith('/login/')) {
      realtime.disconnect();
      return;
    }
    // No readable session cookie → the server has already invalidated the
    // session, so there is nothing to hold a socket for even if the in-memory
    // user has not caught up yet. A later login revives realtime.
    if (!hasSessionCookie()) {
      realtime.disconnect();
      return;
    }

    const email = user.email;
    const collegeId = user.college_id;

    const unsubs: Array<() => void> = [];

    // Notification changes → refetch list + unread badge (RLS-fresh). A guidance
    // acquisition/cancellation also notifies the student, so refresh their
    // guide dashboard + wallet alongside.
    unsubs.push(
      realtime.subscribe(`notif:${email}`, () => {
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['notifications-unread'] });
        qc.invalidateQueries({ queryKey: ['student-guide'] });
        qc.invalidateQueries({ queryKey: ['student-guide-wallet'] });
      }),
    );

    // Chat-list changes are currently defined only for student↔college chat.
    // Guide realtime topics arrive with the CRM phases; never subscribe a guide
    // to a student topic merely because it is the non-college fallback.
    const chatsTopic = user.role === 'college' && collegeId
      ? `chats:college:${collegeId}`
      : user.role === 'student'
        ? `chats:student:${email}`
        : null;
    if (chatsTopic) {
      unsubs.push(
        realtime.subscribe(chatsTopic, () => {
          qc.invalidateQueries({ queryKey: ['chats'] });
        }),
      );
    }
    if (user.role === 'guide') {
      unsubs.push(
        realtime.subscribe(`guide:requests:${user.id}`, () => {
          qc.invalidateQueries({ queryKey: ['guide-leads'] });
        }),
        realtime.subscribe(`guide:crm:${user.id}`, () => {
          qc.invalidateQueries({ queryKey: ['guide-crm'] });
          qc.invalidateQueries({ queryKey: ['guide-crm-student'] });
        }),
      );
    }

    // Events can be missed while polling is active. When the socket returns,
    // revalidate the read-side caches once before polling is disabled again.
    const stopRealtimeRecovery = subscribeHealthy(() => {
      if (!realtimeHealthy()) return;
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
      qc.invalidateQueries({ queryKey: ['chats'] });
      qc.invalidateQueries({ queryKey: ['chat-messages'] });
      qc.invalidateQueries({ queryKey: ['guide-leads'] });
      qc.invalidateQueries({ queryKey: ['guide-crm'] });
      qc.invalidateQueries({ queryKey: ['student-guide'] });
    });

    realtime.connect();

    return () => {
      unsubs.forEach((u) => u());
      stopRealtimeRecovery();
    };
  }, [user, pathname, qc]);

  return null;
}

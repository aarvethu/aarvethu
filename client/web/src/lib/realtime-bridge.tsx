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

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { realtime } from '@/lib/realtime';

export function RealtimeBridge() {
  const { user } = useAuth();
  const pathname = usePathname();
  const qc = useQueryClient();
  const subscribed = useRef(false);

  useEffect(() => {
    // No authenticated user → tear the socket down (logout / anonymous).
    if (!user) {
      realtime.disconnect();
      subscribed.current = false;
      return;
    }
    // On the login page there is no console to push to; leave it disconnected.
    if (pathname === '/login') {
      return;
    }

    realtime.connect();

    if (subscribed.current) return;
    subscribed.current = true;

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

    return () => {
      unsubs.forEach((u) => u());
      subscribed.current = false;
    };
  }, [user, pathname, qc]);

  return null;
}

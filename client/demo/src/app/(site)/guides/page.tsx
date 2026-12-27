// /guides — session-aware dispatch (user-directed, 2026-10-11, §6.1aw).
//
// Two faces of one route:
//   role === 'student' → the existing Get Guidance console (StudentGuides),
//                        unchanged: credits card, request form, my-requests.
//   anyone else        → GuidesPublic, the psychology-led marketing page with
//                        the Ask a Guide CTAs. Before this split, a logged-out
//                        visitor arriving from the landing "Talk to a guide"
//                        CTA saw only a heading — every StudentGuides card is
//                        isStudent-gated.
//
// While /auth/me resolves, a layout-shaped loader shows (§3.8 loading rules).
// AppShell already covers the global loading case for this student route with
// a FullScreenLoader; this local check keeps the component honest standalone.
'use client';
import { Suspense } from 'react';
import { ConsoleRouteLoading } from '@/components/console-route-loading';
import { useAuth } from '@/lib/auth-context';
import { StudentGuides } from '@/features/student/guides';
import { GuidesPublic } from '@/features/student/guides-public';

export default function GuidesPage() {
  const { user, loading } = useAuth();

  return (
    <Suspense fallback={<ConsoleRouteLoading />}>
      {loading ? (
        <ConsoleRouteLoading />
      ) : user?.role === 'student' ? (
        <StudentGuides />
      ) : (
        <GuidesPublic />
      )}
    </Suspense>
  );
}


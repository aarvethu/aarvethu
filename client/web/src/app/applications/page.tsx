// Student applications — thin orchestrator. The full "Track your progress"
// redesign lives in features/student/applications.tsx (role feature module,
// AGENTS.md §6) so student code stays out of app/. RoleGate enforces the
// student role server-visible.
'use client';
import { Suspense } from 'react';
import { ApplicationsTracker } from '@/features/student/applications';

export default function ApplicationsPage() {
  return (
    <Suspense fallback={null}>
      <ApplicationsTracker />
    </Suspense>
  );
}

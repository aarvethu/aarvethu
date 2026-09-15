// Student profile — thin orchestrator. The full redesign lives in
// features/student/profile.tsx (role feature module, AGENTS.md §6) so student
// code stays out of app/. RoleGate enforces the student role server-visible.
'use client';
import { Suspense } from 'react';
import { RoleGate } from '@/components/need-login';
import { StudentProfile } from '@/features/student/profile';

export default function ProfilePage() {
  return (
    <RoleGate role="student">
      <Suspense fallback={null}>
        <StudentProfile />
      </Suspense>
    </RoleGate>
  );
}

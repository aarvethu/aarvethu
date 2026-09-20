// Student compare — thin orchestrator. The full redesign lives in
// features/student/compare.tsx (comparison builder §6.1s) so student
// code stays out of app/. RoleGate enforces the student role server-visible.
'use client';
import { RoleGate } from '@/components/need-login';
import { StudentCompare } from '@/features/student/compare';

export default function ComparePage() {
  return (
    <RoleGate role="student">
      <StudentCompare />
    </RoleGate>
  );
}

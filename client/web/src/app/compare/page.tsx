// Student compare — thin orchestrator. The full redesign lives in
// features/student/compare.tsx (role feature module, AGENTS.md §6) so student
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

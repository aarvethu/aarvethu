// Student dashboard — thin orchestrator. The full redesign lives in
// features/student/dashboard.tsx (role feature module, AGENTS.md §6) so student
// code stays out of app/. RoleGate enforces the student role server-visible.
'use client';
import { RoleGate } from '@/components/need-login';
import { StudentDashboard } from '@/features/student/dashboard';

export default function DashboardPage() {
  return (
    <RoleGate role="student">
      <StudentDashboard />
    </RoleGate>
  );
}

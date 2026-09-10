// College dashboard — home route for college partners (top-bar homeMap:
// college → /college/dashboard). The 16-tab college portal: thin orchestrator
// CollegeArea renders the tab matching ?tab= (default: overview — reference
// L1231). College-role only; real GET /college/portal payload.
'use client';
import { RoleGate } from '@/components/need-login';
import { CollegeArea } from '@/features/college/college-area';

export default function CollegeDashboardPage() {
  return (
    <RoleGate role="college">
      <CollegeArea />
    </RoleGate>
  );
}

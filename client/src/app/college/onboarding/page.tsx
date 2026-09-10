// College onboarding — the post-registration destination for a new college
// partner (reference nav("college-onboarding"), aarvethu-app-v8.html:1211).
// Maps to the CollegeArea "overview" tab (reference L1231) — same view as
// /college/dashboard. College-role only; renders the real GET /college/portal
// payload.
'use client';
import { RoleGate } from '@/components/need-login';
import { CollegeArea } from '@/features/college/college-area';

export default function CollegeOnboardingPage() {
  return (
    <RoleGate role="college">
      <CollegeArea />
    </RoleGate>
  );
}

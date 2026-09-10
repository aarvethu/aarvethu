 // College dashboard — home route for college partners (top-bar homeMap:
 // college → /college/dashboard). college-dashboard maps to the CollegeArea
 // "overview" tab (reference L1231) — same view as /college/onboarding.
 // College-role only; renders the real GET /college/portal payload.
 'use client';
 import { RoleGate } from '@/components/need-login';
 import { CollegeOverview } from '@/features/catalog/college-overview';
 
 export default function CollegeDashboardPage() {
   return (
     <RoleGate role="college">
       <CollegeOverview />
     </RoleGate>
   );
 }

(End of file - total 15 lines)
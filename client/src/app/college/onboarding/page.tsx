 // College onboarding — the post-registration destination for a new college
 // partner (reference nav("college-onboarding"), aarvethu-app-v8.html:1211).
 // college-onboarding maps to the CollegeArea "overview" tab (reference L1231).
 // College-role only; renders the real GET /college/portal payload.
 'use client';
 import { RoleGate } from '@/components/need-login';
 import { CollegeOverview } from '@/features/catalog/college-overview';
 
 export default function CollegeOnboardingPage() {
   return (
     <RoleGate role="college">
       <CollegeOverview />
     </RoleGate>
   );
 }

(End of file - total 15 lines)
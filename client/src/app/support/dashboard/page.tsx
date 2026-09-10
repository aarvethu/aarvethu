 // Support dashboard — home route for support staff (top-bar homeMap:
 // support → /support/dashboard). Renders the SupportArea console (reference
 // SupportArea L1376–1383). Support-role only.
 'use client';
 import { RoleGate } from '@/components/need-login';
 import { SupportArea } from '@/features/support/support-area';
 
 export default function SupportDashboardPage() {
   return (
     <RoleGate role="support">
       <SupportArea />
     </RoleGate>
   );
 }

(End of file - total 14 lines)
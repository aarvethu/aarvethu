 // My applications — ported from reference StudentArea student-applications
 // view (lines 756). Lists ApplicationCards with focus support (?focus=).
 'use client';
 import { useSearchParams } from 'next/navigation';
 import { Suspense } from 'react';
 import { T, C } from '@/lib/tokens';
 import { RoleGate } from '@/components/need-login';
 import { useApplications } from '@/features/admissions/hooks';
 import { ApplicationCard } from '@/components/application-card';
 
 function ApplicationsBody() {
   const params = useSearchParams();
   const focus = params?.get('focus');
   const { data, isLoading } = useApplications();
   const myApps = data?.applications || [];
 
   if (isLoading) {
     return (
       <p className="text-sm text-center py-20" style={{ color: C.faint }}>
         Loading…
       </p>
     );
   }
 
   return (
     <div className="max-w-4xl mx-auto px-5 py-8">
       <h1 className="text-2xl font-bold mb-5" style={{ color: T.midnight }}>
         My applications
       </h1>
       {myApps.length === 0 && (
         <p className="text-sm" style={{ color: C.faint }}>
           No applications yet.
         </p>
       )}
       <div className="space-y-4">
         {myApps.map((a) => (
           <ApplicationCard key={a.id} app={a} focused={focus === a.id} />
         ))}
       </div>
     </div>
   );
 }
 
 export default function ApplicationsPage() {
   return (
     <RoleGate role="student">
       <Suspense fallback={null}>
         <ApplicationsBody />
       </Suspense>
     </RoleGate>
   );
 }

(End of file - total 52 lines)
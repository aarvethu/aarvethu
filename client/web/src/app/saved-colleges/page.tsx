 // saved-colleges/page.tsx — Saved Colleges (student shell sidebar item).
 // Built on the exact real pattern the dashboard already uses:
 // profileData.saved_colleges + GET /colleges?limit=100 + useToggleSave/useToggleCompare.
 // No new backend.
 'use client';
 import { useRouter } from 'next/navigation';
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 import { useAuth } from '@/lib/auth-context';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, EmptyState, Skeleton } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { useStudentProfile, useToggleSave, useToggleCompare } from '@/features/student/hooks';
 import type { CollegeCard as CollegeCardType } from '@/hooks/use-colleges';
 
 function SavedCollegesBody() {
   const router = useRouter();
   const { user } = useAuth();
   const { data: profileData, isLoading } = useStudentProfile();
   const toggleSave = useToggleSave();
   const toggleCompare = useToggleCompare();
 
   const savedCollegeIds = profileData?.saved_colleges || [];
   const compareList = profileData?.compare_list || [];
 
   const { data: collegesData } = useQuery<{ colleges: CollegeCardType[] }>({
     queryKey: ['colleges', { limit: 100 }],
     queryFn: () => api(`/colleges?limit=100`),
   });
   const savedColleges = (collegesData?.colleges || []).filter((c) =>
     savedCollegeIds.includes(c.id),
   );
 
   return (
     <div className="max-w-[1600px] mx-auto px-4 sm:px-5 lg:px-6 py-8">
       <h1 className="text-2xl font-bold" style={{ color: T.ink }}>
         Saved colleges{user?.name ? ` — ${user.name.split(' ')[0]}` : ''}
       </h1>
       <p className="text-sm mt-1 mb-6" style={{ color: C.body }}>
         Colleges you have saved for later. Unsave or compare anytime.
       </p>
 
       {isLoading && !savedColleges.length ? (
         <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
           {[0, 1, 2].map((i) => (
             <Card key={i} className="p-4 sm:p-5 space-y-3">
               <Skeleton className="h-4 w-3/4" />
               <Skeleton className="h-3 w-1/2" />
               <Skeleton className="h-9 w-full" />
             </Card>
           ))}
         </div>
       ) : savedColleges.length ? (
         <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
           {savedColleges.map((c) => {
             const inCompare = compareList.includes(c.id);
             return (
               <Card key={c.id} className="p-4 sm:p-5 flex flex-col gap-3">
                 <p className="font-semibold text-sm">{c.name}</p>
                 <p className="text-xs flex items-center gap-1" style={{ color: T.body }}>
                   <I.MapPin size={11} />
                   {c.city}, {c.state}
                 </p>
                 <div className="flex flex-wrap gap-2 mt-auto">
                   <Btn className="flex-1 !text-xs" onClick={() => router.push(`/colleges/${c.id}`)}>
                     View profile
                   </Btn>
                    <button
                      onClick={() => toggleCompare.mutate(c.id)}
                      className="rounded-xl px-3 text-xs min-h-[44px] sm:min-h-0"
                      style={{
                        background: inCompare ? T.action : 'transparent',
                        color: inCompare ? '#fff' : T.trust,
                        border: `1px solid ${inCompare ? T.action : T.border}`,
                      }}
                    >
                      {inCompare ? 'In compare' : 'Compare'}
                    </button>
                    <button
                      onClick={() => toggleSave.mutate(c.id)}
                      className="rounded-xl px-3 text-xs min-h-[44px] sm:min-h-0"
                      style={{ background: T.action, color: '#fff' }}
                    >
                      Unsave
                    </button>
                 </div>
               </Card>
             );
           })}
         </div>
       ) : (
         <EmptyState
           title="No saved colleges"
           description="Tap the heart on any college to save it here for later."
           icon={<I.Heart size={22} />}
           action={<Btn tone="action" onClick={() => router.push('/search')}>Search colleges</Btn>}
         />
       )}
     </div>
   );
 }
 
 export default function SavedCollegesPage() {
   return (
     <RoleGate role="student">
       <SavedCollegesBody />
     </RoleGate>
   );
 }

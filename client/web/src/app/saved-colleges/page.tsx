 // saved-colleges/page.tsx — Saved Colleges (student shell sidebar item).
 // Built on the exact real pattern the dashboard already uses:
 // profileData.saved_colleges + GET /colleges?limit=100 + useToggleSave/useToggleCompare.
 // No new backend.
 'use client';
 import { useRouter } from 'next/navigation';
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 import { useAuth } from '@/lib/auth-context';
 import { Btn, EmptyState } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { useStudentProfile } from '@/features/student/hooks';
 import type { CollegeCard as CollegeCardType } from '@/hooks/use-colleges';
 import { CollegePhotoCard } from '@/components/college-photo-card';
 import { StudentPageShell } from '@/components/ui/student-page-shell';
 import { StudentSkeleton } from '@/components/ui/student-feedback';
 
 function SavedCollegesBody() {
   const router = useRouter();
   const { user } = useAuth();
   const { data: profileData, isLoading } = useStudentProfile();

   const savedCollegeIds = profileData?.saved_colleges || [];

   const { data: collegesData, isLoading: collegesLoading } = useQuery<{ colleges: CollegeCardType[] }>({
     queryKey: ['colleges', { limit: 100 }],
     queryFn: () => api(`/colleges?limit=100`),
   });
   const savedColleges = (collegesData?.colleges || []).filter((c) =>
     savedCollegeIds.includes(c.id),
   );
 
   return (
     <StudentPageShell className="space-y-6">
       <div>
       <h1 className="text-2xl font-bold text-lumina-foreground">
         Saved colleges{user?.name ? ` — ${user.name.split(' ')[0]}` : ''}
       </h1>
       <p className="mt-1 text-sm text-lumina-muted-foreground">
         Colleges you have saved for later. Unsave or compare anytime.
       </p>
       </div>
 
       {(isLoading || collegesLoading) && !savedColleges.length ? (
         <div className="aur-college-grid">
           {[0, 1, 2].map((i) => (
             <StudentSkeleton key={i} className="h-[340px] rounded-2xl" />
           ))}
         </div>
       ) : savedColleges.length ? (
         <div className="aur-college-grid">
           {savedColleges.map((c) => (
             <CollegePhotoCard key={c.id} college={c} showHeart />
           ))}
         </div>
       ) : (
         <EmptyState
           title="No saved colleges"
           description="Tap the heart on any college to save it here for later."
           icon={<I.Heart size={22} />}
           action={<Btn tone="action" onClick={() => router.push('/search')}>Search colleges</Btn>}
         />
       )}
     </StudentPageShell>
   );
 }
 
 export default function SavedCollegesPage() {
   return (
     <RoleGate role="student">
       <SavedCollegesBody />
     </RoleGate>
   );
 }

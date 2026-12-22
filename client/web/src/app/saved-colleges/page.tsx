 // saved-colleges/page.tsx — Saved Colleges (student shell sidebar item).
 // Built on profileData.saved_colleges + direct GET /colleges/{id} detail reads
 // for saved ids outside the first catalog page + useToggleSave/useToggleCompare.
 // No new backend.
 'use client';
 import { useRouter } from 'next/navigation';
 import { useQueries, useQuery } from '@tanstack/react-query';
 import { api, ApiError } from '@/lib/api-client';
 import { fetchCollegeDetail, type CollegeDetail } from '@/hooks/use-college-detail';
 import { useAuth } from '@/lib/auth-context';
 import { Btn, EmptyState } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { useStudentProfile, useToggleSave } from '@/features/student/hooks';
 import type { CollegeCard as CollegeCardType } from '@/hooks/use-colleges';
 import { CollegePhotoCard } from '@/components/college-photo-card';
 import { StudentCard } from '@/components/ui/student-card';
 import { StudentPageShell } from '@/components/ui/student-page-shell';
 import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
 
 function SavedCollegesBody() {
   const router = useRouter();
   const { user } = useAuth();
   const { data: profileData, isLoading } = useStudentProfile();

   const savedCollegeIds = profileData?.saved_colleges || [];

   const { data: collegesData, isLoading: collegesLoading } = useQuery<{ colleges: CollegeCardType[] }>({
     queryKey: ['colleges', { limit: 100 }],
     queryFn: () => api(`/colleges?limit=100`),
   });
   const cardById = new Map<string, CollegeCardType>();
   for (const c of collegesData?.colleges || []) cardById.set(c.id, c);
   const missingIds = savedCollegeIds.filter((id) => !cardById.has(id));
   const missingQueries = useQueries({
     queries: missingIds.map((id) => ({
       queryKey: ['college', id],
       queryFn: () => fetchCollegeDetail(id),
       staleTime: 5 * 60_000,
     })),
   });
   const missingLoading = missingQueries.some((q) => q.isLoading);
   // Saved ids whose detail returned 404 are unpublished/removed: keep them
   // visible with a one-tap Remove instead of silently dropping them.
   const unpublishedIds = missingQueries
     .map((q, index) => (q.error instanceof ApiError && q.error.status === 404 ? missingIds[index] : null))
     .filter((id): id is string => id !== null);
   for (const q of missingQueries) {
     const d = q.data as CollegeDetail | undefined;
     if (!d) continue;
     cardById.set(d.id, {
       id: d.id,
       seo_slug: d.seo_slug,
       name: d.name,
       short_name: d.short_name,
       city: d.city,
       state: d.state,
       ownership: d.ownership,
       institution_type: d.institution_type,
       listing_type: d.listing_type,
       is_published: d.is_published,
       rating: d.rating,
       reviews_count: d.reviews_count,
       score: d.score,
       sponsored: d.sponsored,
       min_tuition: d.min_tuition,
       image_url: d.image_url,
       logo_url: d.logo_url,
       updated_at: d.updated_at,
     });
   }
   const savedColleges = savedCollegeIds
     .map((id) => cardById.get(id))
     .filter((c): c is CollegeCardType => !!c);
   const toggleSave = useToggleSave();
 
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
 
       {(isLoading || collegesLoading || missingLoading) && !savedColleges.length ? (
         <div className="aur-college-grid">
           {[0, 1, 2].map((i) => (
             <StudentSkeleton key={i} className="h-[340px] rounded-2xl" />
           ))}
         </div>
       ) : savedColleges.length || unpublishedIds.length ? (
         <div className="space-y-4">
           {savedColleges.length ? (
             <div className="aur-college-grid">
               {savedColleges.map((c) => (
                 <CollegePhotoCard key={c.id} college={c} showHeart />
               ))}
             </div>
           ) : null}
           {unpublishedIds.length ? (
             <div className="space-y-2">
               <p className="text-sm font-semibold text-lumina-muted-foreground">Unpublished or removed colleges</p>
               {unpublishedIds.map((id) => (
                 <StudentCard key={id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                   <div className="flex flex-wrap items-center gap-2">
                     <StudentBadge variant="warning">Unpublished</StudentBadge>
                     <span className="text-sm text-lumina-muted-foreground">
                       This college is no longer published or has been removed.
                     </span>
                   </div>
                   <Btn variant="outline" tone="danger" size="sm" disabled={toggleSave.isPending} onClick={() => toggleSave.mutate(id)}>
                     Remove
                   </Btn>
                 </StudentCard>
               ))}
             </div>
           ) : null}
         </div>
       ) : (
         <EmptyState
           title="No saved colleges"
           description="Tap the heart on any college to save it here for later."
           icon={<I.Heart size={22} />}
           action={<Btn tone="trust" onClick={() => router.push('/search')}>Search colleges</Btn>}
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

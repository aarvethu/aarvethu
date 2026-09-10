 // Landing page — AARVETHU design system (Phase A/B).
 // Trust-blue hero, white search pill, action-colored "Explore Colleges" CTA.
 // Fetches verified colleges from GET /api/colleges.
 // implementation-plan.md §6.4.1 #1: search box → router.push('/search').
 'use client';
 import { useState } from 'react';
 import { useRouter } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, SectionHeader, CardRail, Skeleton, EmptyState } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { useColleges } from '@/hooks/use-colleges';
 
 export default function LandingPage() {
   const router = useRouter();
   const [q, setQ] = useState('');
   const { data, isLoading, error } = useColleges();
   const colleges = data?.colleges ?? [];
   const { data: stats } = usePlatformStats();
 
   const goSearch = () => {
     router.push(q.trim() ? `/search?query=${encodeURIComponent(q.trim())}` : '/search');
   };
 
   return (
     <>
       {/* Hero section — trust-blue bg */}
       <section style={{ background: T.trust }} className="pb-14">
         <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 pt-14 text-center">
           <h1 className="text-4xl md:text-6xl font-black tracking-tight text-white leading-tight">
             Choose What Shapes Your
             <br />
             <span style={{ color: '#FFD9A0' }}>Your Future.</span>
           </h1>
           <p className="mt-4 max-w-xl mx-auto text-base" style={{ color: 'rgba(255,255,255,0.85)' }}>
             Discover, compare, verify and apply to colleges across India — all in one trusted platform.
           </p>
           <div
             className="mt-8 max-w-xl mx-auto flex items-center gap-2 rounded-2xl p-2 shadow-lg bg-white"
             style={{ border: `1px solid ${T.border}` }}
           >
             <I.Search size={18} className="ml-2 shrink-0" color={C.muted} />
             <input
               value={q}
               onChange={(e) => setQ(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && goSearch()}
               placeholder="Search colleges, courses or cities…"
               className="flex-1 outline-none text-sm py-2 bg-transparent min-w-0"
               style={{ color: T.ink }}
             />
             <Btn tone="trust" className="shrink-0" onClick={goSearch}>
               Search
             </Btn>
           </div>
           <div className="mt-6 flex flex-wrap justify-center gap-3">
             <Btn tone="action" onClick={() => router.push('/search')}>
               Explore Colleges
             </Btn>
             <Btn
               variant="outline"
               tone="trust"
               className="!text-white !border-white/40"
               onClick={() => router.push('/search')}
             >
               Find My College
             </Btn>
           </div>
         </div>
       </section>
 
       {/* Trust strip — real platform numbers (Phase C) */}
       <div className="border-b" style={{ background: T.surface, borderColor: T.border }}>
         <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 py-5 flex flex-wrap items-center justify-center gap-x-10 gap-y-3">
           <div className="flex items-center gap-2 text-sm" style={{ color: T.body }}>
             <I.ShieldCheck size={16} color={T.trust} />
             <span>
               <b style={{ color: T.ink }}>{stats?.verified_colleges ?? '—'}</b> verified colleges
             </span>
           </div>
           <div className="flex items-center gap-2 text-sm" style={{ color: T.body }}>
             <I.File size={16} color={T.trust} />
             <span>
               <b style={{ color: T.ink }}>{stats?.applications_total ?? '—'}</b> applications processed
             </span>
           </div>
           <div className="flex items-center gap-2 text-sm" style={{ color: T.body }}>
             <I.Lock size={16} color={T.trust} />
             <span>Documents secured by DigiLocker · API Setu</span>
           </div>
         </div>
       </div>
 
       {/* Popular colleges section — responsive grid */}
       <section className="py-10">
         <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
           <SectionHeader title="Popular colleges" onViewAll={() => router.push('/search')} />
         </div>
         {isLoading ? (
           <div className="flex gap-4 px-4 sm:px-5 lg:px-6 max-w-6xl mx-auto">
             {[0, 1, 2].map((i) => (
               <Skeleton key={i} className="h-44 w-64 shrink-0" />
             ))}
           </div>
         ) : error ? (
           <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
             <EmptyState title="Unable to load colleges" description="Please try again later." />
           </div>
         ) : colleges.length === 0 ? (
           <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
             <EmptyState title="No verified colleges available yet" />
           </div>
         ) : (
           <CardRail>
             {colleges.map((c) => (
               <Card key={c.id} hover onClick={() => router.push(`/colleges/${c.id}`)} className="p-5 w-64 shrink-0 snap-start cursor-pointer flex flex-col gap-3">
                 <div className="flex items-center gap-2">
                   <div
                     className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                     style={{ background: T.trust }}
                   >
                     <I.Building size={16} color="#fff" />
                   </div>
                   <p className="font-semibold text-sm leading-tight line-clamp-1">{c.name}</p>
                 </div>
                 <p className="text-xs flex items-center gap-1" style={{ color: T.body }}>
                   <I.MapPin size={11} />
                   {c.city}, {c.state}
                 </p>
                 <Btn tone="action" className="w-full mt-auto" onClick={() => router.push(`/colleges/${c.id}`)}>
                   View College
                 </Btn>
               </Card>
             ))}
           </CardRail>
         )}
       </section>
     </>
   );
 }

(End of file - total 138 lines)
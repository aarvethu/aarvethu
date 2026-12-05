 // CollegeCardRow — AARVETHU metric card (Phase C).
 // Name + verified shield, location, metric row (rating · applied 30d · views 30d),
 // fee line, primary CTA + icon save/compare. Any metric that is zero is omitted
 // entirely (never fabricated — honest social proof from real DB aggregates).
 'use client';
 import Image from 'next/image';
import { useRouter } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { Card, Pill, Btn } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import type { CollegeCard as CollegeCardType } from '@/hooks/use-colleges';
 import { useStudentProfile, useToggleSave, useToggleCompare } from '@/features/student/hooks';
 import { useToast } from '@/lib/toast-context';
 import { collegeImage } from '@/lib/campus-photo';
 
 function fmtMoney(n: number | null | undefined): string {
   if (n === null || n === undefined) return '—';
   return '₹' + Number(n).toLocaleString('en-IN');
 }
 
 type CollegeCardRowProps = {
   c: CollegeCardType;
   onView: () => void;
   showActions?: boolean;
   mode?: 'default' | 'compare-picker';
   onAddCompare?: () => void;
   addPending?: boolean;
   addDisabled?: boolean;
 };

 function ComparePickerRow({
   c,
   onView,
   onAddCompare,
   addPending = false,
   addDisabled = false,
 }: CollegeCardRowProps) {
   const { data: profileData } = useStudentProfile();
   const inCompare = (profileData?.compare_list || []).includes(c.id);
   const disabled = addPending || (!inCompare && addDisabled) || !onAddCompare;

   return (
     <div className="flex min-h-[72px] items-center gap-3 rounded-2xl bg-lumina-secondary/55 p-2.5 sm:p-3">
       <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg">
         <Image
           src={collegeImage(c.id, c.image_url)}
           alt={c.name}
           fill
           sizes="56px"
           className="object-cover"
         />
       </div>
       <div className="min-w-0 flex-1">
         <p className="flex items-center gap-1.5 text-sm font-semibold leading-tight text-lumina-foreground">
           <span className="truncate">{c.name}</span>
           <I.ShieldCheck size={14} color={T.trust} className="shrink-0" />
         </p>
         <p className="mt-1 truncate text-[11px] text-lumina-muted-foreground">
           {c.city}, {c.state} · {c.ownership}
         </p>
         <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-lumina-muted-foreground">
           <span>from {fmtMoney(c.min_tuition)}/yr</span>
           <span className="rounded-full bg-lumina-card px-2 py-0.5 font-semibold text-lumina-foreground">
             {c.score}/100
           </span>
           {c.rating > 0 ? (
             <span className="flex items-center gap-1 font-medium">
               <I.Star size={11} fill="currentColor" className="text-lumina-warning" />
               {c.rating}
             </span>
           ) : null}
         </div>
       </div>
       <div className="flex shrink-0 flex-col items-end gap-1">
         <button
           type="button"
           onClick={onAddCompare}
           disabled={disabled}
           aria-pressed={inCompare}
           className={`inline-flex min-h-[44px] min-w-[76px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2 disabled:opacity-50 ${
             inCompare
               ? 'bg-lumina-primary/10 text-lumina-primary'
               : 'bg-aarvethu-trust text-white'
           }`}
         >
           {addPending ? <I.Rotate size={14} className="animate-spin" /> : null}
           {inCompare ? 'Added ✓' : 'Add'}
         </button>
         <button
           type="button"
           onClick={onView}
           className="min-h-[24px] text-[11px] font-medium text-aarvethu-trust underline-offset-2 hover:underline"
         >
           View profile
         </button>
       </div>
     </div>
   );
 }

 function DefaultCollegeCardRow({ c, onView, showActions = true }: CollegeCardRowProps) {
   const router = useRouter();
   const { data: profileData } = useStudentProfile();
   const toggleSave = useToggleSave();
   const toggleCompare = useToggleCompare();
   const { notify } = useToast();
 
   const saved = (profileData?.saved_colleges || []).includes(c.id);
   const inCompare = (profileData?.compare_list || []).includes(c.id);
   // V4.0 §13 (migration 097): same two CTA variants as the photo card — a
   // Verified Partner applies online, an Information Listing is guidance only.
   const isInfoListing = c.listing_type === 'information_listing';
   const goApply = () => router.push(`/apply?collegeId=${c.id}`);
   const goGuidance = () => router.push(`/guides?collegeId=${encodeURIComponent(c.id)}`);
 
   const onSave = showActions
     ? () => {
         toggleSave.mutate(c.id, {
           onSuccess: () => notify(saved ? 'Removed from saved colleges.' : 'College saved.'),
         });
       }
     : undefined;
 
   const onCompare = showActions
     ? () => {
         toggleCompare.mutate(c.id, {
           onSuccess: (res) => {
             if (res && 'full' in res && res.full) notify('Up to 5 colleges can be compared.');
             else if (res && 'removed' in res) notify('Removed from comparison.');
             else notify('Added to comparison.');
           },
         });
       }
     : undefined;
 
   const metrics: { icon: React.ReactNode; label: string; show: boolean }[] = [
     {
       icon: <I.Star size={12} fill={T.action} color={T.action} />,
       label: `${c.rating || '—'}${c.reviews_count ? ` (${c.reviews_count})` : ''}`,
       show: !!c.rating || !!c.reviews_count,
     },
     {
       icon: <I.Users size={12} />,
       label: `${c.applications_30d} applied 30d`,
       show: (c.applications_30d || 0) > 0,
     },
     {
       icon: <I.Eye size={12} />,
       label: `${c.views_30d} views 30d`,
       show: (c.views_30d || 0) > 0,
     },
   ];
 
   return (
     <Card hover className="p-4 sm:p-5 flex flex-col gap-3">
       {/* Header: building icon + name + verified shield */}
       <div className="flex items-start gap-2">
         <div
           className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
           style={{ background: T.trust }}
         >
           <I.Building size={18} color="#fff" />
         </div>
         <div className="min-w-0 flex-1">
           <p className="font-semibold text-sm leading-tight flex items-center gap-1.5">
             <span className="truncate">{c.name}</span>
             {isInfoListing ? (
               <span
                 className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                 style={{ background: `${T.trust}14`, color: T.trust }}
               >
                 Information Listing
               </span>
             ) : (
               <I.ShieldCheck size={14} color={T.growth} />
             )}
           </p>
           <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: T.body }}>
             <I.MapPin size={11} />
             {c.city}, {c.state}
           </p>
         </div>
       </div>
 
       {/* Pills: ownership, sponsored */}
       <div className="flex flex-wrap gap-1.5">
         <Pill color={C.muted}>{c.ownership}</Pill>
         {c.sponsored && <Pill color={T.action}>Sponsored</Pill>}
         {c.has_open_drive && <Pill color={T.growth}>Admission open</Pill>}
       </div>
 
       {/* Metric row — honest social proof, zero metrics omitted */}
       <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: T.body }}>
         {metrics
           .filter((m) => m.show)
           .map((m, i) => (
             <span key={i} className="flex items-center gap-1">
               {m.icon}
               {m.label}
             </span>
           ))}
         {!metrics.some((m) => m.show) && (
           <span style={{ color: T.muted }}>
             {c.courses_count ? `${c.courses_count} courses` : isInfoListing ? 'AARVETHU Information Listing' : 'Verified institution'}
           </span>
         )}
       </div>
 
       {/* Score + min tuition */}
       <div className="flex items-center justify-between text-xs pt-2 border-t" style={{ borderColor: T.border }}>
         <span className="flex items-center gap-1" style={{ color: T.body }}>
           <I.Wallet size={12} />
           from {fmtMoney(c.min_tuition)}/yr
         </span>
         <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `${T.trust}0f`, color: T.trust }}>
           {c.score}/100
         </span>
       </div>
 
       {/* Actions: the two V4 listing-type CTA variants (migration 097) */}
       <div className="space-y-2">
         <div className="flex gap-2">
           {isInfoListing ? (
             <Btn tone="action" className="flex-1" onClick={goGuidance}>
               Get Free Guidance
             </Btn>
           ) : (
             <>
               <Btn tone="action" className="flex-1" onClick={goApply}>
                 Apply Now
               </Btn>
               <Btn variant="outline" tone="trust" className="flex-1" onClick={goGuidance}>
                 Get Free Guidance
               </Btn>
             </>
           )}
         </div>
         {isInfoListing && (
           <p className="text-[11px] text-center leading-snug" style={{ color: T.muted }}>
             Direct online admission unavailable
           </p>
         )}
         <div className="flex gap-2">
            <Btn tone="trust" className="flex-1" onClick={onView}>
             View profile
           </Btn>
           {onSave && (
             <button
               onClick={onSave}
               title="Save"
               className="rounded-xl px-3 min-h-[44px]"
               style={{ background: saved ? T.action : `${T.border}66`, color: saved ? '#fff' : T.ink }}
             >
               <I.Heart size={15} fill={saved ? '#fff' : 'none'} />
             </button>
           )}
           {onCompare && (
             <button
               onClick={onCompare}
               className="text-xs font-medium rounded-lg px-2 min-h-[44px]"
               style={{
                 background: inCompare ? `${T.growth}22` : `${T.border}66`,
                 color: inCompare ? T.growth : T.ink,
               }}
             >
               {inCompare ? '✓ Compared' : '+ Compare'}
             </button>
           )}
         </div>
       </div>
     </Card>
   );
 }

 export function CollegeCardRow(props: CollegeCardRowProps) {
   if (props.mode === 'compare-picker') return <ComparePickerRow {...props} />;
   return <DefaultCollegeCardRow {...props} />;
 }

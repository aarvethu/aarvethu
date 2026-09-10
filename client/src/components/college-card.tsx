 // CollegeCardRow — AARVETHU metric card (Phase C).
 // Name + verified shield, location, metric row (rating · applied 30d · views 30d),
 // fee line, primary CTA + icon save/compare. Any metric that is zero is omitted
 // entirely (never fabricated — honest social proof from real DB aggregates).
 'use client';
 import { T, C } from '@/lib/tokens';
 import { Card, Pill, Btn } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import type { CollegeCard as CollegeCardType } from '@/hooks/use-colleges';
 import { useStudentProfile, useToggleSave, useToggleCompare } from '@/features/student/hooks';
 import { useToast } from '@/lib/toast-context';
 
 function fmtMoney(n: number | null | undefined): string {
   if (n === null || n === undefined) return '—';
   return '₹' + Number(n).toLocaleString('en-IN');
 }
 
 export const CollegeCardRow: React.FC<{
   c: CollegeCardType;
   onView: () => void;
   showActions?: boolean;
 }> = ({ c, onView, showActions = true }) => {
   const { data: profileData } = useStudentProfile();
   const toggleSave = useToggleSave();
   const toggleCompare = useToggleCompare();
   const { notify } = useToast();
 
   const saved = (profileData?.saved_colleges || []).includes(c.id);
   const inCompare = (profileData?.compare_list || []).includes(c.id);
 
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
             <I.ShieldCheck size={14} color={T.growth} />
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
             {c.courses_count ? `${c.courses_count} courses` : 'Verified institution'}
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
 
       {/* Actions row: view + save + compare (reference L727) */}
       <div className="flex gap-2">
         <Btn tone="action" className="flex-1" onClick={onView}>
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
     </Card>
   );
 };

(End of file - total 156 lines)
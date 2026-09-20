 // College profile — read-side, full vertical slice.
 // Renders ALL data returned by GET /api/colleges/:id (non-mocked, from PostgreSQL).
 // Themed with the navy + white tokens (T/C) from @/lib/tokens. Mirrors the
 // reference's read-side CollegeProfile (aarvethu-app-v8.html) tab structure.
 'use client';
 import { useState } from 'react';
 import Image from 'next/image';
 import { useRouter } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, ExpandableDescription, EmptyState } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useCollegeDetail, CollegeDetail } from '@/hooks/use-college-detail';
import { ApiError } from '@/lib/api-client';
import { collegeImage } from '@/lib/campus-photo';
 import { useStudentProfile, useToggleSave, useToggleCompare } from '@/features/student/hooks';
 import { usePostReview } from '@/features/catalog/hooks';
 import { useApplications } from '@/features/admissions/hooks';
 import { useToast } from '@/lib/toast-context';
 import { LuminaPageShell } from '@/components/ui/student-page-shell';
 import { PastelStatTile } from '@/components/ui/student-stats';
 
 function fmtMoney(n: number | null | undefined): string {
   if (n === null || n === undefined || n === 0) return '—';
   return '₹' + Number(n).toLocaleString('en-IN');
 }
 
 // Unavailable — grey placeholder for missing data (mirrors the reference).
 function Unavailable({ label = 'Information not available yet.' }: { label?: string }) {
   return (
     <Card className="p-4">
       <p className="text-sm" style={{ color: C.muted }}>
         {label}
       </p>
     </Card>
   );
 }
 
 // YesNo — jade when true, grey when false.
 function YesNo({ value }: { value?: boolean }) {
   if (value === undefined) return <span className="text-xs" style={{ color: C.muted }}>Not provided</span>;
   if (value) return <StudentBadge variant="success">Yes</StudentBadge>;
   return <StudentBadge variant="info">No</StudentBadge>;
 }
 
 // ToggleAvail — startup availability status pill.
 function ToggleAvail({ value }: { value?: string }) {
   const v = value || 'not_provided';
   const label = v === 'available' ? 'Startup support available' : v === 'not_available' ? 'Not available' : 'Not provided';
   return <StudentBadge variant={v === 'available' ? 'success' : 'info'}>{label}</StudentBadge>;
 }
 
 // FlagPills — renders a set of boolean flags as jade/grey pills.
 function FlagPills({ flags, items }: { flags?: Record<string, unknown>; items: [string, string][] }) {
   if (!flags) return <Unavailable />;
   const anyTrue = items.some(([, k]) => !!flags[k]);
   if (!anyTrue && Object.keys(flags).length === 0) return <Unavailable />;
   return (
     <Card className="p-4">
       <div className="flex flex-wrap gap-2">
         {items.map(([label, k]) => (
           <StudentBadge key={k} variant={flags[k] ? 'success' : 'info'}>
             {label}
           </StudentBadge>
         ))}
       </div>
     </Card>
   );
 }
 
 // InfoRows — renders label: value pairs, omitting empty values.
 function InfoRows({ rows }: { rows: [string, string | number | undefined][] }) {
   const present = rows.filter(([, v]) => v !== undefined && v !== null && v !== '');
   if (present.length === 0) return null;
   return (
     <div className="space-y-2 text-xs">
       {present.map(([l, v]) => (
         <p key={l}>
           <span className="font-semibold">{l}: </span>
           {v}
         </p>
       ))}
     </div>
   );
 }
 
 // SectionHeading — small uppercase label between stacked sections (overview).
 function SectionHeading({ children }: { children: React.ReactNode }) {
   return (
     <p className="text-xs font-bold uppercase tracking-wide mt-8 mb-3" style={{ color: C.muted }}>
       {children}
     </p>
   );
 }
 
 // MetricTile — hero metric tile (Phase E). Renders nothing when the value is
 // zero/absent — a metric that doesn't exist is never fabricated.
 function MetricTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | string | undefined }) {
   if (value === undefined || value === null || value === 0 || value === '') return null;
   return (
     <div
       className="rounded-xl p-3 flex items-center gap-2.5"
       style={{ background: '#F8FAFC', border: `1px solid ${T.border}` }}
     >
       <span className="inline-flex items-center justify-center rounded-lg h-8 w-8 shrink-0" style={{ background: `${T.trust}1a`, color: T.trust }}>
         {icon}
       </span>
       <div className="min-w-0">
         <p className="text-[11px] font-semibold uppercase tracking-wide leading-none" style={{ color: T.muted }}>
           {label}
         </p>
         <p className="text-base font-bold leading-tight mt-0.5" style={{ color: T.ink }}>
           {value}
         </p>
       </div>
     </div>
   );
 }
 
 const TABS = [
   'overview',
   'courses',
   'fees',
   'seats',
   'admission',
   'placement',
   'career',
   'startup',
   'industry',
   'hostel',
   'food',
   'infrastructure',
   'reviews',
   'scholarships',
   'legal',
   'representative',
 ];
 
 export default function CollegeProfilePage({
   params,
   initialCollege,
 }: {
   params: { id: string };
   initialCollege?: CollegeDetail;
 }) {
   return <CollegeProfileBody id={params.id} initialCollege={initialCollege} />;
 }
 
 function CollegeProfileBody({ id, initialCollege }: { id: string; initialCollege?: CollegeDetail }) {
   const router = useRouter();
   const { data: c, isLoading, error } = useCollegeDetail(id, initialCollege);
   const [tab, setTab] = useState('overview');
   const { data: profileData } = useStudentProfile();
   const toggleSave = useToggleSave();
   const toggleCompare = useToggleCompare();
   const { notify } = useToast();
 
   const saved = (profileData?.saved_colleges || []).includes(id);
   const inCompare = (profileData?.compare_list || []).includes(id);
 
    if (isLoading) {
      return (
        <LuminaPageShell maxWidth="page" dock={false}>
          <StudentSkeleton className="h-8 w-64 mb-4" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            {[0, 1, 2, 3].map((i) => <StudentSkeleton key={i} className="h-16 w-full" />)}
          </div>
          <StudentSkeleton className="h-72 w-full" />
        </LuminaPageShell>
      );
    }

    if (error || !c) {
      const notFound = error instanceof ApiError && error.status === 404;
      return (
        <LuminaPageShell maxWidth="page" dock={false}>
          <EmptyState
            title={notFound ? 'College not found' : 'Something went wrong'}
            description={
              notFound
                ? 'This college does not exist or is not yet verified.'
                : error instanceof Error ? error.message : 'Please try again.'
            }
            icon={<I.Info size={28} />}
            action={
              <Btn tone="trust" onClick={() => router.push('/search')}>
                Back to search
              </Btn>
            }
          />
        </LuminaPageShell>
      );
    }
 
   return (
     <LuminaPageShell maxWidth="page" dock={false}>
       <button
         onClick={() => router.push('/search')}
         className="flex items-center gap-1 text-xs font-medium mb-4"
         style={{ color: C.body }}
       >
         <I.ArrowL size={13} />
         Back to search
       </button>
 
        {/* Hero header card (Phase E restructure) */}
        <Card className="p-4 sm:p-6 mb-4">
          {c.image_url && (
            <div className="relative rounded-xl overflow-hidden mb-4 aur-hero-media">
              <Image
                src={collegeImage(c.id, c.image_url)}
                alt={`${c.name} building`}
                fill
                sizes="(max-width: 768px) 100vw, 896px"
                className="object-cover"
              />
            </div>
          )}
          <div className="flex items-start justify-between flex-wrap gap-3">
           <div className="min-w-0">
             <div className="flex items-center gap-2 flex-wrap">
               <h1 className="text-2xl font-bold" style={{ color: T.ink }}>
                 {c.name}
               </h1>
               {c.partner_status === 'verified' && (
                 <StudentBadge variant="success" className="gap-1">
                   <I.ShieldCheck size={14} /> Verified
                 </StudentBadge>
               )}
               {c.sponsored && <StudentBadge variant="warning">Sponsored</StudentBadge>}
             </div>
             <p className="text-sm mt-1 flex items-center gap-1" style={{ color: C.body }}>
               <I.MapPin size={13} />
               {c.city}, {c.state}
               {c.established_year ? ` · Est. ${c.established_year}` : ''}
               {c.ownership ? ` · ${c.ownership}` : ''}
             </p>
             <div className="flex items-center gap-3 mt-2 text-sm flex-wrap">
               <span className="flex items-center gap-1" style={{ color: C.body }}>
                 <I.Star fill={T.action} color={T.action} size={13} />
                 {c.rating || '—'} ({c.reviews_count} reviews)
               </span>
               <StudentBadge variant="info" appearance="solid">
                 ARV {c.score}/100
               </StudentBadge>
             </div>
           </div>
           <div className="aur-action-group md:flex-row flex-wrap md:shrink-0">
             <Btn
               variant="outline"
               tone="trust"
               onClick={() => {
                 toggleSave.mutate(id, { onSuccess: () => notify(saved ? 'Removed from saved colleges.' : 'College saved.') });
               }}
             >
               {saved ? '★ Saved' : '☆ Save'}
             </Btn>
             <Btn
               variant="outline"
               tone="growth"
               onClick={() => {
                 toggleCompare.mutate(id, {
                   onSuccess: (res) => {
                     if (res && 'full' in res && res.full) notify('Up to 5 colleges can be compared.');
                     else notify(inCompare ? 'Removed from comparison.' : 'Added to comparison.');
                   },
                 });
               }}
             >
               {inCompare ? '✓ Comparing' : '+ Compare'}
             </Btn>
             <Btn tone="action" onClick={() => router.push(`/apply?collegeId=${id}`)}>Apply Now</Btn>
           </div>
         </div>
 
         {/* Metric tiles — real numbers, omitted when zero/not set */}
         <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
           <MetricTile icon={<I.Eye size={15} />} label="Views (30d)" value={c.views_30d} />
           <MetricTile icon={<I.File size={15} />} label="Applied (30d)" value={c.applications_30d} />
           <MetricTile icon={<I.Building size={15} />} label="Courses" value={c.courses_count} />
           <MetricTile
             icon={<I.Wallet size={15} />}
             label="Min tuition / yr"
             value={c.min_tuition != null ? fmtMoney(c.min_tuition) : undefined}
           />
         </div>
       </Card>
 
        {/* Tabs */}
        <div className="aur-tab-strip gap-2 mt-6 border-b" style={{ borderColor: C.border }}>
         {TABS.map((t) => (
           <button
             key={t}
             onClick={() => setTab(t)}
             className="px-3 py-2 text-sm font-semibold capitalize whitespace-nowrap"
             style={{
               color: tab === t ? T.growth : C.muted,
               borderBottom: tab === t ? `2px solid ${T.growth}` : '2px solid transparent',
             }}
           >
             {t}
           </button>
         ))}
       </div>
 
       <div className="py-6">
         {tab === 'overview' && <Overview c={c} />}
         {tab === 'courses' && <Courses c={c} />}
         {tab === 'fees' && <Fees c={c} />}
         {tab === 'seats' && <Seats c={c} />}
         {tab === 'admission' && <Admission c={c} />}
         {tab === 'placement' && <Placement c={c} />}
         {tab === 'career' && <Career c={c} />}
         {tab === 'startup' && <Startup c={c} />}
         {tab === 'industry' && <Industry c={c} />}
         {tab === 'hostel' && <Hostel c={c} />}
         {tab === 'food' && <Food c={c} />}
         {tab === 'infrastructure' && <Infrastructure c={c} />}
         {tab === 'reviews' && <Reviews c={c} />}
         {tab === 'scholarships' && <Scholarships c={c} />}
         {tab === 'legal' && <Legal c={c} />}
         {tab === 'representative' && <Representative c={c} />}
       </div>
     </LuminaPageShell>
   );
 }
 
 /* ══════════ Sections ══════════ */
 
 function Overview({ c }: { c: CollegeDetail }) {
   const hostelAvail = c.hostel
     ? c.hostel.boys_available || c.hostel.girls_available
     : c.infra
       ? c.infra.hostel_boys || c.infra.hostel_girls
       : false;
   return (
     <div className="space-y-4">
       <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
         <PastelStatTile tone="indigo" icon={<I.Building size={18} />} label="Type" value={c.institution_type} />
         <PastelStatTile tone="violet" icon={<I.BadgeCheck size={18} />} label="Accreditation" value={c.legal?.naac || 'Not available'} />
         <PastelStatTile tone="sky" icon={<I.TrendingUp size={18} />} label="AARVETHU Score" value={`${c.score}/100`} />
         <PastelStatTile tone="teal" icon={<I.Home size={18} />} label="Hostel" value={hostelAvail ? 'Available' : 'Not available'} />
       </div>
 
       <SectionHeading>Profile</SectionHeading>
       <Card className="p-4">
         <InfoRows
           rows={[
             ['Address', c.address || (c.city && c.state ? `${c.city}, ${c.state}` : '')],
             ['District', c.district],
             ['Locality', c.locality],
             ['PIN', c.pin],
             ['Website', c.website],
             ['Official email', c.official_email],
             ['Official phone', c.official_phone],
             ['Alt phone', c.alt_phone],
             ['Min tuition', c.min_tuition ? fmtMoney(c.min_tuition) + '/yr' : undefined],
             ['Panorama scenes', c.panorama_scenes.length ? c.panorama_scenes.join(', ') : undefined],
           ]}
         />
       </Card>
 
       <SectionHeading>Courses</SectionHeading>
       {c.courses.length === 0 ? (
         <Unavailable label="No courses listed yet." />
       ) : (
         <div className="space-y-3">
           {c.courses.map((co) => (
             <Card key={co.id} className="p-4">
               <div className="flex justify-between items-start flex-wrap gap-2">
                 <div>
                   <p className="font-semibold text-sm">{co.name}</p>
                   <p className="text-xs mt-0.5" style={{ color: C.body }}>
                     {co.degree} · {co.duration} · Entrance: {co.exam || 'None'}
                   </p>
                 </div>
                 <StudentBadge variant={co.admission_open ? 'success' : 'info'}>
                   {co.admission_open ? 'Admission open' : 'Admission closed'}
                 </StudentBadge>
               </div>
               <div className="text-xs mt-2" style={{ color: C.body }}>
               <ExpandableDescription text={`Eligibility: ${co.eligibility || 'Information not available yet.'}`} lines={2} />
             </div>
               <div className="flex items-center justify-between mt-3">
                 <span className="text-sm font-bold">{fmtMoney(co.fees.tuition)}/yr</span>
               </div>
             </Card>
           ))}
         </div>
       )}
     </div>
   );
 }
 
 function Courses({ c }: { c: CollegeDetail }) {
   if (c.courses.length === 0) return <Unavailable label="No courses listed yet." />;
   return (
     <div className="space-y-3">
       {c.courses.map((co) => (
         <Card key={co.id} className="p-4">
           <div className="flex justify-between items-start flex-wrap gap-2">
             <div>
               <p className="font-semibold text-sm">{co.name}</p>
               <p className="text-xs mt-0.5" style={{ color: C.body }}>
                 {co.degree} · {co.duration} · {co.study_mode} · Entrance: {co.exam || 'None'}
               </p>
             </div>
             <StudentBadge variant={co.admission_open ? 'success' : 'info'}>
               {co.admission_open ? 'Admission open' : 'Admission closed'}
             </StudentBadge>
           </div>
           <div className="text-xs mt-2" style={{ color: C.body }}>
               <ExpandableDescription text={`Eligibility: ${co.eligibility || 'Information not available yet.'}`} lines={2} />
             </div>
           <p className="text-xs mt-1" style={{ color: C.body }}>
             Department: {co.department || '—'} · Admission route: {co.admission_route || '—'}
           </p>
           <div className="flex items-center justify-between mt-3">
             <span className="text-sm font-bold">{fmtMoney(co.fees.tuition)}/yr</span>
           </div>
         </Card>
       ))}
     </div>
   );
 }
 
 function Fees({ c }: { c: CollegeDetail }) {
   if (c.courses.length === 0) return <Unavailable label="No courses/fee structure listed yet." />;
   return (
     <div className="space-y-3">
       {c.courses.map((co) => {
         const f = co.fees;
         return (
           <Card key={co.id} className="p-4">
             <p className="font-semibold text-sm mb-2">{co.name}</p>
             <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
               {(
                 [
                   ['Tuition', f.tuition],
                   ['Admission', f.admission],
                   ['Examination', f.exam],
                   ['Hostel', f.hostel],
                   ['Mess', f.mess],
                   ['Other', f.other],
                 ] as [string, number][]
               ).map(([l, v]) => (
                 <div key={l}>
                   <p style={{ color: C.muted }}>{l}</p>
                   <p className="font-medium">{fmtMoney(v)}</p>
                 </div>
               ))}
             </div>
             <p className="text-xs mt-2 pt-2 border-t" style={{ borderColor: C.border, color: C.body }}>
               Total: <span className="font-semibold">{fmtMoney(f.total)}</span>
               {f.installments ? ` · Installments: ${f.installments}` : ''}
             </p>
             <p className="text-xs mt-1 pt-2 border-t" style={{ borderColor: C.border, color: C.body }}>
               Scholarship: {f.scholarship || 'Information not available yet.'}
             </p>
             {f.refund_policy && (
               <p className="text-xs mt-1" style={{ color: C.body }}>Refund policy: {f.refund_policy}</p>
             )}
           </Card>
         );
       })}
     </div>
   );
 }
 
 function Seats({ c }: { c: CollegeDetail }) {
   if (c.courses.length === 0) return <Unavailable label="No seats information yet." />;
   return (
     <div className="space-y-3">
       {c.courses.map((co) => (
         <Card key={co.id} className="p-4">
           <div className="flex items-center justify-between">
             <p className="font-semibold text-sm">{co.name}</p>
             <StudentBadge variant={co.seat_status === 'information_only' ? 'info' : 'success'}>
               {co.seat_status === 'information_only' ? 'Information only' : co.seat_status.replace('_', ' ')}
             </StudentBadge>
           </div>
           <p className="text-xs mt-2" style={{ color: C.body }}>
             {co.seat_status === 'information_only'
               ? `Sanctioned intake: ${co.seats_total} seats (live availability not yet verified)`
               : `${co.seats_remaining} of ${co.seats_total} seats remaining`}
           </p>
           {co.app_start && (
             <p className="text-xs mt-1" style={{ color: C.body }}>
               Applications: {co.app_start || '—'} → {co.app_deadline || '—'} · Course start: {co.course_start || '—'}
             </p>
           )}
         </Card>
       ))}
     </div>
   );
 }
 
 function Admission({ c }: { c: CollegeDetail }) {
   const a = c.admission;
   if (!a || !a.eligibility) return <Unavailable label="Admission information not available yet." />;
   return (
     <Card className="p-4 space-y-2 text-xs">
       <InfoRows
         rows={[
           ['Eligibility', a.eligibility],
           ['Entrance exam', a.entrance_exam],
           ['Merit criteria', a.merit_criteria],
           ['Cutoff', a.cutoff],
           ['Counselling', a.counselling],
           ['Required documents', a.required_documents],
           ['Application fee', a.application_fee ? fmtMoney(a.application_fee) : undefined],
           ['Selection process', a.selection_process],
           ['Interview', a.interview],
           ['Deadline', a.deadline],
           ['Refund/cancellation', a.refund_cancellation],
           ['Cancellation days', a.admission_cancellation_days != null ? `${a.admission_cancellation_days} days` : undefined],
         ]}
       />
     </Card>
   );
 }
 
 function Placement({ c }: { c: CollegeDetail }) {
   const p = c.placement;
   if (!p || !p.avg_package) return <Unavailable label="Placement data not available yet." />;
   return (
     <div className="space-y-3">
       <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
         {(
           [
             ['Placement %', p.percentage ? `${p.percentage}%` : '—'],
             ['Average package', fmtMoney(p.avg_package)],
             ['Highest package', fmtMoney(p.highest_package)],
             ['Students placed', p.students_placed != null ? String(p.students_placed) : '—'],
           ] as [string, string][]
         ).map(([l, v]) => (
           <Card key={l} className="p-3">
             <p className="text-xs" style={{ color: C.body }}>{l}</p>
             <p className="font-semibold text-sm">{v}</p>
           </Card>
         ))}
       </div>
       <Card className="p-4">
         <p className="text-xs font-semibold mb-1" style={{ color: C.body }}>
           Recruiters {p.year ? `(${p.year})` : ''}
         </p>
         <p className="text-xs" style={{ color: C.body }}>
           {p.recruiters && p.recruiters.length ? p.recruiters.join(', ') : 'Information not available yet.'}
         </p>
         {p.median_package != null && (
           <p className="text-xs mt-1" style={{ color: C.body }}>
             Median package: {fmtMoney(p.median_package)}
             {p.lowest_package != null ? ` · Lowest: ${fmtMoney(p.lowest_package)}` : ''}
           </p>
         )}
       </Card>
       <Card className="p-4">
         <p className="text-xs font-semibold mb-2" style={{ color: C.body }}>Placement training</p>
         <div className="flex flex-wrap gap-2">
           {(
             [
               ['Mock interviews', p.training_mock_interviews],
               ['Resume support', p.training_resume_support],
               ['Aptitude training', p.training_aptitude],
               ['Soft skills', p.training_soft_skills],
               ['Industry interaction', p.training_industry_interaction],
             ] as [string, boolean][]
           ).map(([l, v]) => (
             <StudentBadge key={l} variant={v ? 'success' : 'info'}>{l}</StudentBadge>
           ))}
         </div>
       </Card>
     </div>
   );
 }
 
 function Career({ c }: { c: CollegeDetail }) {
   return (
     <FlagPills
       flags={c.career_flags}
       items={[
         ['Career counselling', 'counselling'],
         ['Higher studies guidance', 'higherStudies'],
         ['Competitive exam support', 'examSupport'],
         ['Internship assistance', 'internshipAssistance'],
         ['Industry projects', 'industryProjects'],
         ['Alumni network', 'alumniNetwork'],
       ]}
     />
   );
 }
 
 function Startup({ c }: { c: CollegeDetail }) {
   const s = c.startup_flags;
   if (!s || Object.keys(s).length === 0) {
     return (
       <Card className="p-4">
         <ToggleAvail />
       </Card>
     );
   }
   return (
     <Card className="p-4">
       <div className="mb-3">
         <ToggleAvail value={s['available'] as string | undefined} />
       </div>
       {(s as { available?: string }).available === 'available' && (
         <div className="flex flex-wrap gap-2">
           {(
             [
               ['Incubation centre', 'incubation'],
               ['Innovation lab', 'lab'],
               ['Entrepreneurship cell', 'eCell'],
               ['Startup mentorship', 'mentorship'],
               ['Funding guidance', 'funding'],
               ['Hackathons', 'hackathons'],
               ['Innovation programs', 'programs'],
               ['Industry collaboration', 'collaboration'],
             ] as [string, string][]
           ).map(([l, k]) => (
             <StudentBadge key={k} variant={s[k] ? 'success' : 'info'}>{l}</StudentBadge>
           ))}
         </div>
       )}
     </Card>
   );
 }
 
 function Industry({ c }: { c: CollegeDetail }) {
   return (
     <FlagPills
       flags={c.industry_flags}
       items={[
         ['Industry partnerships', 'partnerships'],
         ['Corporate visits', 'corporateVisits'],
         ['Guest lectures', 'guestLectures'],
         ['Industry projects', 'projects'],
         ['Internship tie-ups', 'internshipTieups'],
         ['MoUs', 'mous'],
         ['Recruiter network', 'recruiterNetwork'],
       ]}
     />
   );
 }
 
 function Hostel({ c }: { c: CollegeDetail }) {
   const h = c.hostel;
   if (!h) return <Unavailable label="Hostel information not available yet." />;
   return (
     <div className="space-y-3">
       <div className="grid md:grid-cols-2 gap-3">
         <Card className="p-4">
           <p className="font-semibold text-sm mb-1">Boys hostel</p>
           <YesNo value={h.boys_available} />
           {h.boys_available && (
             <p className="text-xs mt-2" style={{ color: C.body }}>
               Capacity: {h.boys_capacity ?? '—'} · Room types: {h.boys_room_types.join(', ') || '—'}
             </p>
           )}
         </Card>
         <Card className="p-4">
           <p className="font-semibold text-sm mb-1">Girls hostel</p>
           <YesNo value={h.girls_available} />
           {h.girls_available && (
             <p className="text-xs mt-2" style={{ color: C.body }}>
               Capacity: {h.girls_capacity ?? '—'} · Room types: {h.girls_room_types.join(', ') || '—'}
             </p>
           )}
         </Card>
       </div>
       <Card className="p-4">
         <p className="font-semibold text-sm mb-2">Hostel fees</p>
         <div className="grid grid-cols-3 gap-2 text-xs">
           {(
             [
               ['Hostel fee', h.fee],
               ['Deposit', h.deposit],
               ['Mess fee', h.mess_fee],
             ] as [string, number | undefined][]
           ).map(([l, v]) => (
             <div key={l}>
               <p style={{ color: C.muted }}>{l}</p>
               <p className="font-medium">{fmtMoney(v)}</p>
             </div>
           ))}
         </div>
         {h.electricity && <p className="text-xs mt-2" style={{ color: C.body }}>Electricity: {h.electricity}</p>}
         <p className="text-xs mt-1" style={{ color: C.body }}>Laundry: {h.laundry ? 'Available' : 'Not available'}</p>
       </Card>
       <Card className="p-4">
         <p className="font-semibold text-sm mb-2">Amenities & rules</p>
         <div className="flex flex-wrap gap-1.5 mb-2">
           {(h.amenities || []).map((a) => (
             <StudentBadge key={a} variant="success">{a}</StudentBadge>
           ))}
           {(!h.amenities || h.amenities.length === 0) && (
             <p className="text-xs" style={{ color: C.muted }}>None listed yet.</p>
           )}
         </div>
         <p className="text-xs" style={{ color: C.body }}>
           Curfew: {h.curfew || 'Not specified'} · Visitors: {h.visitor_rules || 'Not specified'}
         </p>
         <p className="text-xs mt-1" style={{ color: C.body }}>
           Distance from academic block: {h.distance_from_academic || 'Not specified'}
         </p>
         <p className="text-[11px] mt-2" style={{ color: C.muted }}>
           Last updated {h.last_updated || '—'} · {h.verification_status || 'Status unknown'}
         </p>
       </Card>
     </div>
   );
 }
 
 function Food({ c }: { c: CollegeDetail }) {
   const f = c.food;
   if (!f) return <Unavailable label="Food & mess information not available yet." />;
   return (
     <div className="space-y-3">
       <Card className="p-4">
         <p className="font-semibold text-sm mb-2">Weekly menu</p>
         {f.menu.length === 0 ? (
           <p className="text-xs" style={{ color: C.muted }}>Menu not published yet.</p>
         ) : (
           f.menu.map((m) => (
             <div key={m.day} className="text-xs py-1.5 border-b" style={{ borderColor: C.border }}>
               <span className="font-semibold">{m.day}: </span>
               {m.breakfast || m.lunch || m.snacks || m.dinner
                 ? `Breakfast — ${m.breakfast || '—'}; Lunch — ${m.lunch || '—'}; Snacks — ${m.snacks || '—'}; Dinner — ${m.dinner || '—'}`
                 : <span style={{ color: C.muted }}>Information not available yet.</span>}
             </div>
           ))
         )}
         {f.last_updated && (
           <p className="text-[11px] mt-2" style={{ color: C.muted }}>Last updated {f.last_updated}</p>
         )}
       </Card>
       <Card className="p-4">
         <p className="font-semibold text-sm mb-2">Food options</p>
         <div className="flex flex-wrap gap-1.5">
           {(f.options || []).map((o) => (
             <StudentBadge key={o} variant="success">{o}</StudentBadge>
           ))}
           {(!f.options || f.options.length === 0) && (
             <p className="text-xs" style={{ color: C.muted }}>None listed yet.</p>
           )}
         </div>
       </Card>
     </div>
   );
 }
 
 function Infrastructure({ c }: { c: CollegeDetail }) {
   const inf = c.infra;
   if (!inf) return <Unavailable label="Infrastructure information not available yet." />;
   return (
     <div className="space-y-3">
       <Card className="p-4">
         <div className="flex flex-wrap gap-2">
           {(
             [
               ['Library', 'library'],
               ['Cafeteria', 'cafeteria'],
               ['Sports', 'sports'],
               ['Gym', 'gym'],
               ['Auditorium', 'auditorium'],
               ['Medical', 'medical'],
               ['Transport', 'transport'],
               ['Wi-Fi', 'wifi'],
               ['Accessibility', 'accessibility'],
               ['Parking', 'parking'],
             ] as [string, keyof NonNullable<CollegeDetail['infra']>][]
           ).map(([l, k]) => (
             <StudentBadge key={k} variant={inf[k] ? 'success' : 'info'}>{l}</StudentBadge>
           ))}
         </div>
       </Card>
       {inf.campus_area && (
         <Card className="p-4 text-xs">
           <p><span className="font-semibold">Campus area: </span>{inf.campus_area}</p>
           <p className="mt-1">
             <span className="font-semibold">Buildings: </span>{inf.buildings ?? '—'} ·{' '}
             <span className="font-semibold">Classrooms: </span>{inf.classrooms ?? '—'} ·{' '}
             <span className="font-semibold">Labs: </span>{inf.labs ?? '—'}
           </p>
         </Card>
       )}
     </div>
   );
 }
 
 function Reviews({ c }: { c: CollegeDetail }) {
   return (
     <div className="space-y-3">
       <ReviewForm collegeId={c.id} />
       {c.reviews.length === 0 && <Unavailable label="No reviews yet." />}
       {c.reviews.map((r) => {
         const vals = [
           r.rating_academics,
           r.rating_faculty,
           r.rating_infrastructure,
           r.rating_hostel,
           r.rating_food,
           r.rating_placement,
           r.rating_campus_life,
           r.rating_value,
         ];
         const overall = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
         return (
           <Card key={r.id} className="p-4">
             <div className="flex gap-0.5 mb-2">
               {Array.from({ length: 5 }).map((_, i) => (
                 <I.Star key={i} fill={i < overall ? T.action : 'none'} color={T.action} size={13} />
               ))}
             </div>
             <p className="text-xs" style={{ color: C.muted }}>
               Rating {overall}/5 · {r.date || '—'}
             </p>
             {/* Per-dimension rating bars (Phase E) */}
             <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1 mt-2">
               {[
                 ['Academics', r.rating_academics],
                 ['Faculty', r.rating_faculty],
                 ['Infrastructure', r.rating_infrastructure],
                 ['Hostel', r.rating_hostel],
                 ['Food', r.rating_food],
                 ['Placement', r.rating_placement],
                 ['Campus life', r.rating_campus_life],
                 ['Value', r.rating_value],
               ].map(([label, v]) => (
                 <div key={label as string} className="flex items-center gap-2">
                   <span className="text-[11px] w-20 shrink-0" style={{ color: C.body }}>{label}</span>
                   <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: '#F1F5F9' }}>
                     <div className="h-full rounded-full" style={{ width: `${((v as number) / 5) * 100}%`, background: T.action }} />
                   </div>
                   <span className="text-[11px] w-3 shrink-0" style={{ color: C.muted }}>{v as number}</span>
                 </div>
               ))}
             </div>
             <ExpandableDescription text={r.text} lines={3} className="mt-3" />
             {r.college_response && (
               <p className="text-xs mt-3 pt-2 border-t" style={{ borderColor: C.border, color: C.body }}>
                 <span className="font-semibold">College response: </span>
                 {r.college_response}
               </p>
             )}
           </Card>
         );
       })}
     </div>
   );
 }
 
 function Scholarships({ c }: { c: CollegeDetail }) {
   if (!c.scholarships) return <Unavailable label="Scholarship information not available yet." />;
   return (
     <Card className="p-4">
       <p className="text-sm">{c.scholarships}</p>
     </Card>
   );
 }
 
 function Legal({ c }: { c: CollegeDetail }) {
   const l = c.legal;
   if (!l) return <Unavailable label="Legal & recognition information not available yet." />;
   return (
     <Card className="p-4 space-y-2 text-xs">
       <InfoRows
         rows={[
           ['AISHE', l.aishe],
           ['UGC', l.ugc],
           ['AICTE', l.aicte],
           ['NAAC', l.naac],
           ['NBA', l.nba],
           ['NIRF', l.nirf],
           ['Affiliation number', l.affiliation_number],
           ['Validity', l.validity],
         ]}
       />
     </Card>
   );
 }
 
 function Representative({ c }: { c: CollegeDetail }) {
   const rep = c.representative;
   if (!rep || !rep.name) return <Unavailable label="Official representative information not available yet." />;
   return (
     <Card className="p-4 space-y-2 text-xs">
       <InfoRows
         rows={[
           ['Name', rep.name],
           ['Designation', rep.designation],
           ['Department', rep.department],
           ['Email', rep.email],
           ['Mobile', rep.mobile],
         ]}
       />
     </Card>
   );
 }
 
 // ReviewForm — reference L1072–1085. Eligibility: student has an application
 // at this college. Ratings default 4/5 across 8 dimensions; text required.
 function ReviewForm({ collegeId }: { collegeId: string }) {
   const [open, setOpen] = useState(false);
   const [text, setText] = useState('');
   const [ratings, setRatings] = useState<Record<string, number>>({
     academics: 4, faculty: 4, infrastructure: 4, hostel: 4,
     food: 4, placement: 4, campusLife: 4, value: 4,
   });
   const { data: appsData } = useApplications();
   const postReview = usePostReview();
   const { notify } = useToast();
 
   const eligible = (appsData?.applications || []).some((a) => a.college_id === collegeId);
 
   function submit() {
     postReview.mutate(
       { collegeId, ratings, text },
       {
         onSuccess: () => {
           notify('Review submitted.');
           setOpen(false);
           setText('');
         },
         onError: (err) => notify(err.message),
       },
     );
   }
 
   if (!open) {
     return (
       <Btn variant="outline" tone="jade" onClick={() => setOpen(true)}>
         Write a review
       </Btn>
     );
   }
 
   return (
     <Card className="p-4">
       {eligible && <StudentBadge variant="success">Verified Student</StudentBadge>}
       <textarea
         value={text}
         onChange={(e) => setText(e.target.value)}
         placeholder="Share your experience…"
         className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none mt-2"
         style={{ minHeight: 80 }}
       />
       <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
         {Object.entries(ratings).map(([k, v]) => (
           <label key={k} className="text-xs flex items-center justify-between gap-1">
             <span className="capitalize" style={{ color: C.body }}>{k.replace(/([A-Z])/g, ' $1')}</span>
             <select
               value={v}
               onChange={(e) => setRatings({ ...ratings, [k]: Number(e.target.value) })}
               className="aur-input rounded-lg px-2 py-1 text-xs"
             >
               {[1, 2, 3, 4, 5].map((n) => (
                 <option key={n} value={n}>{n}</option>
               ))}
             </select>
           </label>
         ))}
       </div>
       <div className="flex gap-2 mt-3">
         <Btn onClick={submit} disabled={!text.trim() || postReview.isPending}>
           {postReview.isPending ? 'Submitting…' : 'Submit review'}
         </Btn>
         <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
       </div>
     </Card>
   );
 }

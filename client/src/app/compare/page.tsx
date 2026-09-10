 // Compare page — ported from reference ComparePage (lines 1005–1035).
 // Side-by-side comparison of up to 5 colleges with a downloadable report.
 'use client';
 import { useRouter } from 'next/navigation';
 import { useQueries } from '@tanstack/react-query';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { useStudentProfile, useToggleCompare } from '@/features/student/hooks';
 import { useCollegeDetail, CollegeDetail } from '@/hooks/use-college-detail';
 import { useToast } from '@/lib/toast-context';
 import { downloadPDF } from '@/lib/pdf';
 import { fmtMoney } from '@/lib/admissions-constants';
 import { api } from '@/lib/api-client';
 
 const NA = 'Information not available yet.';
 
 function na(v: string | number | null | undefined): string {
   if (v === undefined || v === null || v === '') return NA;
   return String(v);
 }
 
 type RowFn = (c: CollegeDetail) => string;
 const rows: [string, RowFn][] = [
   ['Institution type', (c) => na(c.institution_type)],
   ['Ownership', (c) => na(c.ownership)],
   ['Fees (from)', (c) => fmtMoney(Math.min(...c.courses.map((x) => x.fees.tuition))) + '/yr'],
   ['Rating', (c) => (c.rating ? `${c.rating} ★ (${c.reviews_count})` : NA)],
   ['AARVETHU Score', (c) => `${c.score}/100`],
   ['Accreditation', (c) => na(c.legal?.naac)],
   [
     'Hostel',
     (c) => (c.infra?.hostel_boys || c.infra?.hostel_girls ? 'Available' : 'Not available'),
   ],
   ['Placement %', (c) => (c.placement?.percentage ? c.placement.percentage + '%' : NA)],
   ['Average package', (c) => (c.placement?.avg_package ? fmtMoney(c.placement.avg_package) : NA)],
   [
     'Startup support',
     (c) => {
       const v = (c.startup_flags?.available as string) || '';
       if (v === 'available') return 'Available';
       if (v === 'not_available') return 'Not available';
       return NA;
     },
   ],
   [
     'Career support',
     (c) => (c.career_flags && Object.values(c.career_flags).some((v) => v) ? 'Available' : NA),
   ],
   ['Location', (c) => `${c.city}, ${c.state}`],
   ['Established', (c) => String(c.established_year ?? NA)],
 ];
 
 function CompareBody() {
   const router = useRouter();
   const { data: profileData, isLoading } = useStudentProfile();
   const toggleCompare = useToggleCompare();
   const { notify } = useToast();
 
   const compareList = profileData?.compare_list || [];
 
   // useQueries for a dynamic list of college details (hooks-in-loop workaround).
   const collegeQueries = useQueries({
     queries: compareList.map((id) => ({
       queryKey: ['college', id],
       queryFn: async () => {
         const res = await api<{ college: CollegeDetail }>(`/colleges/${encodeURIComponent(id)}`);
         return res.college;
       },
     })),
   });
   const colleges = collegeQueries
     .map((q) => q.data)
     .filter((c): c is CollegeDetail => !!c);
 
   if (isLoading) {
     return (
       <p className="text-sm text-center py-20" style={{ color: C.faint }}>
         Loading…
       </p>
     );
   }
 
   if (compareList.length === 0) {
     return (
       <div className="max-w-md mx-auto text-center py-20 px-5">
         <p className="font-bold mb-2" style={{ color: T.midnight }}>
           Nothing to compare yet
         </p>
         <p className="text-sm mb-4" style={{ color: C.body }}>
           Add up to 5 colleges from search to compare them side by side.
         </p>
         <Btn onClick={() => router.push('/search')}>Search colleges</Btn>
       </div>
     );
   }
 
   function remove(id: string) {
     toggleCompare.mutate(id, { onSuccess: () => notify('Removed from comparison.') });
   }
 
   function downloadReport() {
     const lines = ['AARVETHU — College Comparison Report (Demo/Sandbox)', ''];
     colleges.forEach((c) => {
       lines.push(`${c.name} (${c.city}, ${c.state})`);
       rows.forEach(([label, fn]) => {
         lines.push(`  ${label}: ${fn(c)}`);
       });
       lines.push('');
     });
     downloadPDF('AARVETHU_Comparison_Report.pdf', 'AARVETHU — Comparison Report', lines);
   }
 
   return (
     <div className="max-w-6xl mx-auto px-5 py-8 overflow-x-auto">
       <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
         <h1 className="text-2xl font-bold" style={{ color: T.midnight }}>
           Compare colleges
         </h1>
         <Btn
           variant="outline"
           tone="jade"
           className="!text-xs"
           onClick={downloadReport}
         >
           <I.Download size={12} className="inline mr-1" />
           Download comparison report
         </Btn>
       </div>
       <table className="w-full text-sm border-separate" style={{ borderSpacing: 0 }}>
         <thead>
           <tr>
             <th className="text-left p-2" />
             {colleges.map((c) => (
               <th key={c.id} className="p-3 text-left align-top">
                 <p className="font-bold text-sm">{c.name}</p>
                 <button
                   onClick={() => remove(c.id)}
                   className="text-[11px] mt-1 underline"
                   style={{ color: C.danger }}
                 >
                   Remove
                 </button>
               </th>
             ))}
           </tr>
         </thead>
         <tbody>
           {rows.map(([label, fn], i) => (
             <tr key={label} style={{ background: i % 2 ? '#fff' : 'transparent' }}>
               <td className="p-3 text-xs font-semibold" style={{ color: C.body }}>
                 {label}
               </td>
               {colleges.map((c) => (
                 <td key={c.id} className="p-3 text-xs">
                   {fn(c)}
                 </td>
               ))}
             </tr>
           ))}
           <tr>
             <td />
             {colleges.map((c) => (
               <td key={c.id} className="p-3">
                 <Btn
                   className="!text-xs !py-1.5"
                   onClick={() => router.push(`/colleges/${c.id}`)}
                 >
                   View profile
                 </Btn>
               </td>
             ))}
           </tr>
         </tbody>
       </table>
     </div>
   );
 }
 
 export default function ComparePage() {
   return (
     <RoleGate role="student">
       <CompareBody />
     </RoleGate>
   );
 }

(End of file - total 187 lines)
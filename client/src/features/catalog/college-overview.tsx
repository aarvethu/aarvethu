 // features/catalog/college-overview.tsx — college portal "overview" tab.
 // Ported from reference CollegeArea overview (aarvethu-app-v8.html:1254) and the
 // header + completion banner. Backed by the real GET /college/portal payload
 // (useCollegePortal) and POST /college/submit-verification (useSubmitVerification).
 // College-role only; rendered by /college/onboarding and /college/dashboard.
 'use client';
 import { useState } from 'react';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, Pill, Unavailable } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { COLLEGE_STATUS_LABEL, COLLEGE_STATUS_COLOR, fmtMoney } from '@/lib/admissions-constants';
 import { downloadPDF } from '@/lib/pdf';
 import { useCollegePortal, useSubmitVerification } from '@/features/catalog/hooks';
 import { useAuth } from '@/lib/auth-context';
 
 export function CollegeOverview() {
   const { user } = useAuth();
   const { data, isLoading, error } = useCollegePortal();
   const submit = useSubmitVerification();
   const [submitting, setSubmitting] = useState(false);
 
   if (isLoading) {
     return (
       <div className="max-w-6xl mx-auto px-5 py-8">
         <p className="text-sm" style={{ color: C.faint }}>
           Loading your portal…
         </p>
       </div>
     );
   }
 
   if (error || !data) {
     return (
       <div className="max-w-6xl mx-auto px-5 py-8">
         <Card className="p-6">
           <p className="font-bold mb-2" style={{ color: T.midnight }}>
             Unable to load your college portal
           </p>
           <p className="text-sm mb-4" style={{ color: C.body }}>
             {error instanceof Error ? error.message : 'Please try again.'}
           </p>
           <Btn onClick={() => window.location.reload()}>Retry</Btn>
         </Card>
       </div>
     );
   }
 
   const c = data.college;
   const status = c.partner_status;
   const notVerified = status !== 'verified';
   const missing = data.completion.missing_sections || [];
   const legalNaac = c.legal?.naac || 'Not available';
   const hostel = c.infra?.hostel_boys || c.infra?.hostel_girls;
 
   function handleSubmit() {
     setSubmitting(true);
     submit.mutate(undefined, {
       onSettled: () => setSubmitting(false),
     });
   }
 
   function downloadProspectus() {
     downloadPDF(
       `${c.name.replace(/\s+/g, '_')}_Prospectus.pdf`,
       `${c.name} — Prospectus (Demo/Sandbox)`,
       [
         `Institution type: ${c.institution_type}`,
         `Ownership: ${c.ownership}`,
         `Established: ${c.established_year ?? '—'}`,
         `Location: ${c.city}, ${c.state}`,
         '',
         'Courses:',
         ...(c.courses || []).map((co) => `  • ${co.name} — ${fmtMoney(co.fees.tuition)}/yr`),
         '',
         'This prospectus is generated from AARVETHU sandbox data for demonstration purposes.',
       ],
     );
   }
 
   return (
     <div className="max-w-6xl mx-auto px-5 py-8">
       {/* Header */}
       <div className="flex items-center justify-between flex-wrap gap-3 mb-1">
         <h1 className="text-2xl font-bold" style={{ color: T.midnight }}>
           {c.name} — College Portal
         </h1>
         <Pill color={COLLEGE_STATUS_COLOR[status]}>{COLLEGE_STATUS_LABEL[status] || status}</Pill>
       </div>
       <p className="text-sm mb-5" style={{ color: '#75705f' }}>
         Logged in as {user?.name} · College ID:{' '}
         <span className="font-mono font-semibold" style={{ color: T.midnight }}>
           {c.college_code || '—'}
         </span>
       </p>
 
       {/* Completion banner (only while not verified) */}
       {notVerified && (
         <Card
           className="p-4 mb-5 flex items-center justify-between flex-wrap gap-3"
           style={{ background: `${T.copper}14`, borderColor: T.copper }}
         >
           <div>
             <p className="text-sm font-medium">
               Profile completion: {data.completion.percent}%
             </p>
             {missing.length > 0 && (
               <p className="text-xs mt-1" style={{ color: '#75705f' }}>
                 Missing: {missing.join(', ')}
               </p>
             )}
             {c.correction_note && (
               <p className="text-xs mt-1" style={{ color: '#c0553f' }}>
                 Correction requested: {c.correction_note}
               </p>
             )}
           </div>
           <Btn tone="copper" className="!text-xs" onClick={handleSubmit} disabled={submitting || submit.isPending}>
             {submitting || submit.isPending
               ? 'Submitting…'
               : status === 'correction_required'
                 ? 'Resubmit for verification'
                 : 'Submit for verification'}
           </Btn>
         </Card>
       )}
 
       {/* Overview stat cards */}
       <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#75705f' }}>
             Type
           </p>
           <p className="font-semibold text-sm">{c.institution_type}</p>
         </Card>
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#75705f' }}>
             Accreditation
           </p>
           <p className="font-semibold text-sm">{legalNaac}</p>
         </Card>
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#75705f' }}>
             AARVETHU Score
           </p>
           <p className="font-semibold text-sm">
             {c.score}/100
           </p>
         </Card>
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#75705f' }}>
             Hostel
           </p>
           <p className="font-semibold text-sm">{hostel ? 'Available' : 'Not available'}</p>
         </Card>
       </div>
 
       {/* Value insight */}
       <Card className="p-4 mt-4">
         <p className="font-semibold text-sm mb-2 flex items-center gap-1.5">
           AARVETHU Value Insight
           <Pill color={T.copper}>Not a ranking</Pill>
         </p>
         {c.placement?.avg_package ? (
           <p className="text-xs" style={{ color: '#75705f' }}>
             Estimated total course cost of {fmtMoney(c.courses?.[0]?.fees.total)}, against a verified
             average placement package of {fmtMoney(c.placement.avg_package)}. This does not guarantee
             employment or return on investment.
           </p>
         ) : (
           <Unavailable label="Not enough verified cost and outcome data yet to compute a Value Insight." />
         )}
       </Card>
 
       {/* Explore campus / prospectus */}
       <Card className="p-4 mt-4 flex items-center justify-between flex-wrap gap-2">
         <div>
           <p className="font-semibold text-sm">Prospectus</p>
           <p className="text-xs" style={{ color: '#948f7d' }}>
             Demo/sandbox summary compiled from listed college data.
           </p>
         </div>
         <Btn variant="outline" tone="jade" className="!text-xs" onClick={downloadProspectus}>
           <I.Download size={12} className="inline mr-1" />
           Download prospectus
         </Btn>
       </Card>
     </div>
   );
 }

(End of file - total 189 lines)
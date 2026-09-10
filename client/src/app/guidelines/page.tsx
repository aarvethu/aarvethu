 // guidelines/page.tsx — Support Guidelines (student shell sidebar item).
 // Real content page: how the application process works (real statuses from
 // lib/admissions-constants.ts), real refund/cancellation rules, document rules,
 // and links to the two real legal docs (GET /legal/terms?type=terms|refund_policy).
 // NOTE: there is NO student-facing ticket-creation API (engagement.support_tickets
 // has only the support console's endpoints) — so no ticket form is built here;
 // this page points students to the legal docs for the authoritative rules.
 'use client';
 import { useRouter } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { Card } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { STATUS_FLOW, STATUS_LABEL } from '@/lib/admissions-constants';
 import { useLegalDoc } from '@/hooks/use-legal-doc';
 
 function GuidelinesBody() {
   const router = useRouter();
   const { data: termsDoc } = useLegalDoc('terms');
   const { data: refundDoc } = useLegalDoc('refund_policy');
 
   return (
     <div className="max-w-3xl mx-auto px-4 sm:px-5 lg:px-6 py-8">
       <h1 className="text-2xl font-bold" style={{ color: T.ink }}>
         Support Guidelines
       </h1>
       <p className="text-sm mt-1 mb-6" style={{ color: C.body }}>
         How the AARVETHU application process works, what documents you need, and
         where the rules come from.
       </p>
 
       {/* Application lifecycle */}
       <Card className="p-5 mb-4">
         <h2 className="font-bold text-base mb-3" style={{ color: T.ink }}>
           Application lifecycle
         </h2>
         <p className="text-sm mb-3" style={{ color: C.body }}>
           Every application moves through these real statuses:
         </p>
         <div className="flex flex-wrap gap-2">
           {STATUS_FLOW.map((s) => (
             <span
               key={s}
               className="text-xs font-medium px-2.5 py-1 rounded-full border"
               style={{ color: T.body, borderColor: T.border, background: T.surface }}
             >
               {STATUS_LABEL[s]}
             </span>
           ))}
         </div>
         <p className="text-xs mt-3" style={{ color: C.muted }}>
           Statuses like &quot;Correction Required&quot; or &quot;Offer Issued&quot; are set by the
           college and reflected in your Applications dashboard in real time.
         </p>
       </Card>
 
       {/* Documents */}
       <Card className="p-5 mb-4">
         <h2 className="font-bold text-base mb-3" style={{ color: T.ink }}>
           Documents you&apos;ll need
         </h2>
         <ul className="space-y-2 text-sm" style={{ color: C.body }}>
           <li className="flex items-start gap-2">
             <I.Check size={15} color={T.growth} className="mt-0.5 shrink-0" />
             10th and 12th mark sheets (or your DigiLocker copy).
           </li>
           <li className="flex items-start gap-2">
             <I.Check size={15} color={T.growth} className="mt-0.5 shrink-0" />
             Identity proof (Aadhaar / DigiLocker), where the college requires it.
           </li>
           <li className="flex items-start gap-2">
             <I.Check size={15} color={T.growth} className="mt-0.5 shrink-0" />
             Entrance-exam score card, if your chosen course needs one.
           </li>
           <li className="flex items-start gap-2">
             <I.Check size={15} color={T.growth} className="mt-0.5 shrink-0" />
             Any additional documents the college lists for your course.
           </li>
         </ul>
         <p className="text-xs mt-3" style={{ color: C.muted }}>
           Uploads are stored in secure object storage and tied to your
           application. Verified documents carry a trust badge.
         </p>
       </Card>
 
       {/* Refunds & cancellations */}
       <Card className="p-5 mb-4">
         <h2 className="font-bold text-base mb-1" style={{ color: T.ink }}>
           Fees, refunds &amp; cancellations
         </h2>
         <p className="text-sm" style={{ color: C.body }}>
           Admission fees and refund/cancellation windows follow the college&apos;s
           published policy and AARVETHU&apos;s refund policy. The authoritative text
           is in the legal documents below.
         </p>
         {refundDoc && (
           <p className="text-xs mt-2" style={{ color: C.muted }}>
             Refund Policy v{refundDoc.version} · effective {refundDoc.effective_date}
           </p>
         )}
       </Card>
 
       {/* Legal docs */}
       <Card className="p-5">
         <h2 className="font-bold text-base mb-3" style={{ color: T.ink }}>
           Authoritative rules
         </h2>
         <p className="text-sm mb-3" style={{ color: C.body }}>
           For the complete, current rules:
         </p>
         <div className="flex flex-col sm:flex-row gap-2">
           <button
             onClick={() => router.push('/terms')}
             className="rounded-xl px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2"
             style={{ background: `${T.trust}12`, color: T.trust }}
           >
             <I.File size={15} />
             Terms &amp; Conditions
             {termsDoc ? ` · v${termsDoc.version}` : ''}
           </button>
           <button
             onClick={() => router.push('/refund-policy')}
             className="rounded-xl px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2"
             style={{ background: `${T.trust}12`, color: T.trust }}
           >
             <I.File size={15} />
             Refund Policy
             {refundDoc ? ` · v${refundDoc.version}` : ''}
           </button>
         </div>
         <p className="text-xs mt-3" style={{ color: C.muted }}>
           For account-specific help, contact support from your college&apos;s portal
           or write to us through the platform.
         </p>
       </Card>
     </div>
   );
 }
 
 export default function GuidelinesPage() {
   return (
     <RoleGate role="student">
       <GuidelinesBody />
     </RoleGate>
   );
 }

(End of file - total 146 lines)
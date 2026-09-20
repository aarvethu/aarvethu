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
 import { Card, SectionHeader } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { StudentBadge } from '@/components/ui/student-feedback';
 import { RoleGate } from '@/components/need-login';
 import { STATUS_FLOW, STATUS_LABEL } from '@/lib/admissions-constants';
 import { useLegalDoc } from '@/hooks/use-legal-doc';
 import { StudentPageShell } from '@/components/ui/student-page-shell';
 
 function GuidelinesBody() {
   const router = useRouter();
   const { data: termsDoc } = useLegalDoc('terms');
   const { data: refundDoc } = useLegalDoc('refund_policy');
 
   return (
     <StudentPageShell className="space-y-4">
       <h1 className="text-2xl font-bold" style={{ color: T.ink }}>
         Support Guidelines
       </h1>
       <p className="text-sm mt-1 mb-6" style={{ color: C.body }}>
         How the AARVETHU application process works, what documents you need, and
         where the rules come from.
       </p>
 
        {/* Application lifecycle */}
        <Card className="p-5 mb-4">
          <SectionHeader title="Application lifecycle" subtitle="Every application moves through these real statuses" />
          <div className="flex flex-wrap items-center gap-y-2">
            {STATUS_FLOW.map((s, i) => (
              <div key={s} className="flex items-center">
                {i > 0 && (
                  <span className="mx-1.5" style={{ color: C.muted }}>
                    <I.ArrowR size={13} />
                  </span>
                )}
                <StudentBadge variant={i === STATUS_FLOW.length - 1 ? 'success' : 'info'}>
                  {STATUS_LABEL[s]}
                </StudentBadge>
              </div>
            ))}
          </div>
          <p className="text-xs mt-3" style={{ color: C.muted }}>
            Statuses like &quot;Correction Required&quot; or &quot;Offer Issued&quot; are set by the
            college and reflected in your Applications dashboard in real time.
          </p>
        </Card>
 
        {/* Documents */}
        <Card className="p-5 mb-4">
          <SectionHeader title="Documents you'll need" />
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
          <SectionHeader
            title="Fees, refunds & cancellations"
            subtitle="Admission fees and refund/cancellation windows follow the college's published policy and AARVETHU's refund policy. The authoritative text is in the legal documents below."
          />
          {refundDoc && (
            <p className="text-xs mt-1" style={{ color: C.muted }}>
              Refund Policy v{refundDoc.version} · effective {refundDoc.effective_date}
            </p>
          )}
        </Card>
 
        {/* Legal docs */}
        <Card className="p-5">
          <SectionHeader title="Authoritative rules" subtitle="For the complete, current rules:" />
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
     </StudentPageShell>
   );
 }
 
 export default function GuidelinesPage() {
   return (
     <RoleGate role="student">
       <GuidelinesBody />
     </RoleGate>
   );
 }

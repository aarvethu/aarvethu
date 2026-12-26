// guidelines/page.tsx — Support Guidelines (student shell sidebar item).
// Real content page: how the application process works (real statuses from
// lib/admissions-constants.ts), real refund/cancellation rules,
// and links to the five real legal docs (GET /legal/terms?type=<doc_type>).
// NOTE: there is NO student-facing ticket-creation API (engagement.support_tickets
// has only the support console's endpoints) — so no ticket form is built here;
// this page points students to the legal docs for the authoritative rules.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api-client';
import { useColleges } from '@/hooks/use-colleges';
import { SearchSelect, Btn } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';
import { T, C } from '@/lib/tokens';
import { Card, SectionHeader } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { RoleGate } from '@/components/need-login';
import { STATUS_FLOW, STATUS_LABEL } from '@/lib/admissions-constants';
import { useLegalDoc, type LegalDocType } from '@/hooks/use-legal-doc';
import { LEGAL_DOC_ROUTES } from '@/components/legal-doc-page';
import { StudentPageShell } from '@/components/ui/student-page-shell';

// The published documents surfaced in the "Authoritative rules" card, in the
// order a student meets them: what the agreement is, what it costs, how long
// things take, what happens to the money, and what happens to their data. Adding
// a document type to the enum means adding one line here.
const LEGAL_DOC_GUIDELINES: { docKey: LegalDocType; label: string }[] = [
  { docKey: 'terms', label: 'Terms & Conditions' },
  { docKey: 'fee_schedule', label: 'Fee & Charges' },
  { docKey: 'service_levels', label: 'Service Levels' },
  { docKey: 'refund_policy', label: 'Refund Policy' },
  { docKey: 'privacy', label: 'Privacy Notice' },
];

function GuidelinesBody() {
  const router = useRouter();
  const { data: termsDoc } = useLegalDoc('terms');
  const { data: refundDoc } = useLegalDoc('refund_policy');
  // The three added by 081 (privacy, fee_schedule, service_levels). A student
  // reading "what will this cost" and "how long does a review take" on this page
  // should reach the published answer, not only the Refund Policy's account of
  // money coming back. Fetched in parallel and rendered only when the row exists,
  // so a database that has not published one yet degrades instead of erroring.
  const { data: privacyDoc } = useLegalDoc('privacy');
  const { data: feesDoc } = useLegalDoc('fee_schedule');
  const { data: slaDoc } = useLegalDoc('service_levels');

  // Version lookup for the version badge on each button. A document that is not
  // yet published renders without a version rather than as an error, so this page
  // still works on a database where only 081 has run.
  const versions: Partial<Record<LegalDocType, string>> = {
    terms: termsDoc?.version,
    refund_policy: refundDoc?.version,
    privacy: privacyDoc?.version,
    fee_schedule: feesDoc?.version,
    service_levels: slaDoc?.version,
  };
  const guidelineDocVersion = (docKey: LegalDocType) => versions[docKey];
 
   return (
     <StudentPageShell className="space-y-4">
       <h1 className="text-2xl font-bold" style={{ color: T.ink }}>
         Support Guidelines
       </h1>
       <p className="text-sm mt-1 mb-6" style={{ color: C.body }}>
         How the AARVETHU application process works and where the rules come from.
       </p>
 
        {/* Numbered checklist */}
        <Card className="p-5 mb-4">
          <SectionHeader title="Before you apply" subtitle="Work through these steps in order; each one is free unless a college's published fee says otherwise" />
          <ol className="mt-3 space-y-2">
            {[
              'Verify your email and mobile number so colleges can contact you.',
              'Complete your profile and upload your KYC document in the vault.',
              'Shortlist the colleges and courses you want to apply to.',
              'Submit each application online and pay only the listed application fee.',
              'Track every status in Applications and respond to any correction request.',
            ].map((step, idx) => (
              <li key={step} className="flex items-start gap-3 rounded-2xl bg-lumina-muted/40 p-3">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                  style={{ background: T.trust, color: '#fff' }}
                >
                  {idx + 1}
                </span>
                <span className="text-sm" style={{ color: C.body }}>{step}</span>
              </li>
            ))}
          </ol>
        </Card>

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
 
        {/* Refunds & cancellations */}
        <Card className="p-5 mb-4">
          <SectionHeader
            title="Fees, refunds & cancellations"
            subtitle="Admission fees and refund/cancellation windows follow the college's published policy and AARVETHU's refund policy. The authoritative text is in the legal policies below."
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
           <div className="flex flex-col sm:flex-row flex-wrap gap-2">
            {/* Every published document, not just Terms + Refund: a student asking
                "what does this cost", "how long will a college take" or "what do
                you do with my data" needs the real published answer. Routes come
                from LEGAL_DOC_ROUTES so a doc type and its URL cannot drift. */}
            {LEGAL_DOC_GUIDELINES.map(({ docKey, label }) => {
              const version = guidelineDocVersion(docKey);
              return (
             <button
               key={docKey}
               onClick={() => router.push(LEGAL_DOC_ROUTES[docKey])}
               className="min-h-[40px] rounded-xl px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2"
               style={{ background: `${T.trust}12`, color: T.trust }}
             >
               <I.File size={15} />
               {label}
               {version ? ` · v${version}` : ''}
             </button>
              );
            })}
           </div>
           <p className="text-xs mt-3" style={{ color: C.muted }}>
             For account-specific help, use the{' '}
             <button
               type="button"
               onClick={() => router.push('/contact')}
               className="underline font-medium"
               style={{ color: T.trust }}
             >
               Contact page
             </button>{' '}
             or the{' '}
             <button
               type="button"
               onClick={() => router.push('/faqs')}
               className="underline font-medium"
               style={{ color: T.trust }}
             >
               FAQs
             </button>
             .
           </p>
         </Card>
         <ExploreHelpCard />
     </StudentPageShell>
   );
 }
 
function ExploreHelpCard() {
  const { data } = useColleges({ limit: 100 });
  const colleges = (data?.colleges ?? []).map((c: any) => ({ value: c.id, label: c.name }));
  const [collegeId, setCollegeId] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!collegeId) return setError('Select a college first.');
    if (!consent) return setError('Tick consent to share your request with the college.');
    setBusy(true);
    try {
      const res = await api<{ id?: string; status?: string }>('/student/guide-requests', {
        method: 'POST',
        body: JSON.stringify({ college_id: collegeId, student_note: note, consent: true }),
      });
      setStatus(res.status ?? 'open');
      setNote('');
      setConsent(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send your request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-3.5 sm:p-4 mb-4">
      <SectionHeader title="Request course assistance" subtitle="Free, consent-based help for a college you are exploring" />
      {status ? (
        <div className="flex items-center gap-2 text-sm">
          <StatusBadge status={status} label="Request sent" />
          <span style={{ color: C.body }}>Your request is in the qualified queue.</span>
        </div>
      ) : (
        <div className="space-y-3">
          <SearchSelect
            id="explore-help-college"
            value={collegeId}
            onChange={setCollegeId}
            options={colleges}
            placeholder="Select a college"
          />
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What course help do you need? (optional)"
            className="w-full min-h-[72px] rounded-xl border border-slate-200 p-3 text-sm"
          />
          <label className="flex items-start gap-2 text-sm" style={{ color: C.body }}>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <span>I consent to share this request with the selected college.</span>
          </label>
          {error && <p className="text-sm text-[#991B1B]">{error}</p>}
          <Btn className="min-h-[40px]" onClick={submit} disabled={busy}>
            {busy ? 'Sending…' : 'Request course assistance'}
          </Btn>
        </div>
      )}
    </Card>
  );
}

 export default function GuidelinesPage() {
   return (
     <RoleGate role="student">
       <GuidelinesBody />
     </RoleGate>
   );
 }

// features/guide/wave3-guide-ops.tsx — Wave 3 (migration 146) guide ops:
// GUIDE-LEAD-REPLY (meaningful reply on an acquired lead) and
// GUIDE-CRM-CONVERT (verified conversion outcome), plus GUIDE-KYC-REPLACE
// (replace rejected/outdated evidence; invalid files are quarantined).
'use client';
import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { Btn, EmptyState, TInput, TSelect } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  StudentInlineError,
  StudentSkeleton,
} from '@/components/ui/student-feedback';
import { api, apiErrorMessage, apiUploadForm } from '@/lib/api-client';

type LeadOp = {
  lead_id: string;
  student_name: string;
  student_city: string;
  stage: string;
  status: string;
  college_name: string;
  acquisition_id: string | null;
  acquired_at: string;
  last_reply: string;
  conversion_outcome: string | null;
  conversion_reference: string;
  reply_count: number;
};

const OUTCOMES = [
  { value: 'admission_confirmed', label: 'Admission confirmed' },
  { value: 'not_converted', label: 'Not converted' },
];

export function GuideLeadOpsSection() {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [outcome, setOutcome] = useState('admission_confirmed');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['guide-lead-ops'],
    queryFn: () => api<{ leads: LeadOp[] }>('/guide/lead-ops'),
  });
  const leads = data?.leads ?? [];

  const reply = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      await api(`/guide/lead-ops/${id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      setMessage('');
      await qc.invalidateQueries({ queryKey: ['guide-lead-ops'] });
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not record the reply.'));
    } finally {
      setBusy(false);
    }
  };

  const convert = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      await api(`/guide/lead-ops/${id}/conversion`, {
        method: 'POST',
        body: JSON.stringify({ outcome, reference, notes }),
      });
      setReference('');
      setNotes('');
      await qc.invalidateQueries({ queryKey: ['guide-lead-ops'] });
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not record the conversion.'));
    } finally {
      setBusy(false);
    }
  };

  if (loadError) return <StudentInlineError>{apiErrorMessage(loadError, 'Could not load your leads.')}</StudentInlineError>;
  if (isLoading) return <StudentSkeleton className="h-48 rounded-[32px]" />;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold text-lumina-foreground">Lead replies &amp; conversions</h2>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Record replies and verified admission outcomes for your acquired leads.
        </p>
      </div>
      {error ? <StudentInlineError>{error}</StudentInlineError> : null}
      {leads.length === 0 ? (
        <EmptyState title="No acquired leads" description="Acquired leads and their reply history appear here." />
      ) : null}
      {leads.map((l) => (
        <StudentCard key={l.lead_id} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-lumina-foreground">
                {l.student_name}
                {l.student_city ? ` · ${l.student_city}` : ''}
              </p>
              <p className="text-[11px] text-lumina-muted-foreground">
                {l.college_name || 'College enquiry'} · {l.reply_count} replies
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={l.status} />
              {l.conversion_outcome ? <StatusBadge status={l.conversion_outcome} /> : null}
              <Btn size="sm" variant="outline" onClick={() => setOpenId(openId === l.lead_id ? null : l.lead_id)}>
                {openId === l.lead_id ? 'Close' : 'Open'}
              </Btn>
            </div>
          </div>
          {l.last_reply ? <p className="text-xs text-[#475569]">Last reply: {l.last_reply}</p> : null}
          {l.conversion_reference ? (
            <p className="text-xs text-[#0A5C3D]">Verified reference: {l.conversion_reference}</p>
          ) : null}
          {openId === l.lead_id && (
            <div className="space-y-3 border-t pt-3">
              <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                <label className="text-xs font-semibold text-[#0F1B3D]" htmlFor={`reply-${l.lead_id}`}>
                  Reply to lead
                </label>
                <TInput
                  id={`reply-${l.lead_id}`}
                  placeholder="Describe the reply you had with the student"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <Btn size="sm" disabled={busy || !message.trim()} onClick={() => reply(l.lead_id)}>
                  Record reply
                </Btn>
              </div>
              <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                <label className="text-xs font-semibold text-[#0F1B3D]" htmlFor={`outcome-${l.lead_id}`}>
                  Record conversion
                </label>
                <TSelect
                  id={`outcome-${l.lead_id}`}
                  size="sm"
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                >
                  {OUTCOMES.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </TSelect>
                <TInput
                  placeholder="Admission reference (required when confirmed)"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
                <TInput placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <Btn size="sm" disabled={busy} onClick={() => convert(l.lead_id)}>
                  Save conversion
                </Btn>
              </div>
            </div>
          )}
        </StudentCard>
      ))}
    </div>
  );
}

const DOC_TYPES = ['identity', 'registration', 'authorisation', 'agreement', 'selfie', 'location', 'other'];

export function ReplaceEvidenceCard() {
  const qc = useQueryClient();
  const [docType, setDocType] = useState('identity');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError('');
    setResult('');
    try {
      const res = await apiUploadForm<{ quarantined: boolean; quarantine_reason?: string }>(
        '/guide/kyc/evidence',
        { document_type: docType },
        file,
      );
      setResult(
        res.quarantined
          ? `File quarantined${res.quarantine_reason ? `: ${res.quarantine_reason}` : ''}. Your previous document stays as-is; please upload a clear PDF, JPG or PNG.`
          : 'Replacement uploaded. It is now your current document and awaits review; the previous version is superseded.',
      );
      await qc.invalidateQueries({ queryKey: ['guide-onboarding'] });
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not replace the document.'));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <StudentCard className="space-y-3">
      <div>
        <h2 className="text-2xl font-semibold text-lumina-foreground">Replace verification evidence</h2>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Replace a rejected or outdated document; the new file becomes current version.
        </p>
      </div>
      {error ? <StudentInlineError>{error}</StudentInlineError> : null}
      {result ? <p className="rounded-xl bg-[#DDE8FF] px-3 py-2 text-sm text-[#0052CC]">{result}</p> : null}
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
        <TSelect
          aria-label="Document type to replace"
          size="sm"
          className="max-w-[200px]"
          value={docType}
          onChange={(e) => setDocType(e.target.value)}
        >
          {DOC_TYPES.map((d) => (
            <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>
          ))}
        </TSelect>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
        <Btn size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
          Upload replacement
        </Btn>
      </div>
    </StudentCard>
  );
}

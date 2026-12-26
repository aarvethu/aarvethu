// features/college/wave3-college-panels.tsx — Wave 3 (migration 146)
// COLL-KYC-SUBMIT (institutional evidence upload) and COLL-LEAD-ACQUIRE
// (consented student enquiry lead acquisition). Real college endpoints only.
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

type ComplianceItem = { code: string; label: string; description?: string };
type ComplianceSubmission = {
  id: string;
  item_code: string;
  file_name: string;
  status: string;
  quarantine_reason: string;
  agreement_version: string;
  submitted_at: string;
};

export function ComplianceEvidenceSection() {
  const qc = useQueryClient();
  const [itemCode, setItemCode] = useState('');
  const [agreementVersion, setAgreementVersion] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const items = useQuery({
    queryKey: ['college-compliance'],
    queryFn: () => api<{ items: ComplianceItem[] }>('/college/compliance'),
  });
  const subs = useQuery({
    queryKey: ['wave3-college-compliance-submissions'],
    queryFn: () => api<{ submissions: ComplianceSubmission[] }>('/college/compliance-submissions'),
  });

  const list = items.data?.items ?? [];
  const submissions = subs.data?.submissions ?? [];

  const submit = async (file: File) => {
    setError('');
    setMessage('');
    if (!itemCode) {
      setError('Select a compliance item first.');
      return;
    }
    if (!accepted || !agreementVersion.trim()) {
      setError('Accept the compliance agreement and enter its version before uploading.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiUploadForm<{ quarantined: boolean; status: string }>(
        '/college/compliance-submissions',
        { item_code: itemCode, agreement_accepted: 'true', agreement_version: agreementVersion.trim() },
        file,
      );
      setMessage(res.quarantined ? 'Upload quarantined — the file could not be verified.' : 'Evidence submitted.');
      await qc.invalidateQueries({ queryKey: ['wave3-college-compliance-submissions'] });
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not submit the evidence file.'));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <StudentCard className="space-y-3">
      <div>
        <h2 className="text-2xl font-semibold text-lumina-foreground">Institutional evidence</h2>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Upload registration, affiliation and authority documents for verification.
        </p>
      </div>
      {error ? <StudentInlineError>{error}</StudentInlineError> : null}
      {message ? <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p> : null}
      <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#0F1B3D]" htmlFor="compliance-item">
            Compliance item
          </label>
          <TSelect id="compliance-item" value={itemCode} onChange={(e) => setItemCode(e.target.value)}>
            <option value="">Select an item</option>
            {list.map((i) => (
              <option key={i.code} value={i.code}>{i.label || i.code}</option>
            ))}
          </TSelect>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#0F1B3D]" htmlFor="agreement-version">
            Agreement version
          </label>
          <TInput
            id="agreement-version"
            placeholder="e.g. 2026-1"
            value={agreementVersion}
            onChange={(e) => setAgreementVersion(e.target.value)}
          />
        </div>
        <label className="flex items-start gap-2 text-sm text-[#475569] sm:col-span-2">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span>I confirm this evidence is authentic and accept the compliance agreement.</span>
        </label>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void submit(f);
          }}
        />
        <div className="sm:col-span-2">
          <Btn disabled={busy} onClick={() => fileRef.current?.click()}>
            Upload evidence
          </Btn>
        </div>
      </div>
      {subs.isLoading ? <StudentSkeleton className="h-20 rounded-2xl" /> : null}
      {!subs.isLoading && submissions.length === 0 ? (
        <p className="text-sm text-lumina-muted-foreground">No institutional evidence submitted yet.</p>
      ) : null}
      {submissions.map((s) => (
        <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs">
          <span>
            {s.item_code} · {s.file_name} · v{s.agreement_version} · {s.submitted_at}
            {s.quarantine_reason ? ` · ${s.quarantine_reason}` : ''}
          </span>
          <StatusBadge status={s.status} />
        </div>
      ))}
    </StudentCard>
  );
}

type LeadRequest = {
  id: string;
  message: string;
  status: string;
  created_at: string;
  student_name: string;
  student_email: string;
  charge_credits: number;
  acquired_at: string;
};

export function CollegeLeadsTab() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['college-lead-requests'],
    queryFn: () => api<{ requests: LeadRequest[] }>('/college/lead-requests'),
  });
  const requests = data?.requests ?? [];

  const acquire = async (id: string) => {
    setBusy(id);
    setError('');
    try {
      await api(`/college/lead-requests/${id}/acquire`, { method: 'POST' });
      await qc.invalidateQueries({ queryKey: ['college-lead-requests'] });
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not acquire the enquiry.'));
    } finally {
      setBusy(null);
    }
  };

  if (loadError) return <StudentInlineError>{apiErrorMessage(loadError, 'Could not load enquiries.')}</StudentInlineError>;
  if (isLoading) return <StudentSkeleton className="h-64 rounded-[32px]" />;

  return (
    <div className="space-y-4">
      {error ? <StudentInlineError>{error}</StudentInlineError> : null}
      {requests.length === 0 ? (
        <EmptyState title="No student enquiries" description="Consented student enquiries for your college appear here." />
      ) : null}
      {requests.map((r) => (
        <StudentCard key={r.id} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-lumina-foreground">{r.student_name}</p>
              <p className="text-[11px] text-lumina-muted-foreground">Enquiry {r.created_at}</p>
            </div>
            <StatusBadge status={r.status} />
          </div>
          <p className="max-w-[72ch] text-sm text-[#475569]">{r.message}</p>
          {r.status === 'open' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <p className="text-xs text-lumina-muted-foreground">
                Acquiring shares the student&apos;s contact details and uses credits from your wallet.
              </p>
              <Btn size="sm" disabled={busy === r.id} onClick={() => acquire(r.id)}>
                Acquire enquiry
              </Btn>
            </div>
          ) : (
            <p className="text-xs text-[#0A5C3D]">
              Acquired {r.acquired_at} · {r.student_email || 'Contact shared'} ({r.charge_credits} credits)
            </p>
          )}
        </StudentCard>
      ))}
    </div>
  );
}

// features/support/partner-kyc-review-panel.tsx — Wave 3 (migration 146)
// SUP-PARTNER-KYC-REVIEW: support reviews partner evidence, uploads any
// supporting document for the partner and records a recommendation that the
// Super Admin turns into the final verification decision.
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

type KycCase = {
  id: string;
  partner_kind: string;
  partner_email: string;
  status: string;
  application_id: string;
  correction_note: string;
  support_recommendation: string | null;
  support_note: string;
  decision_note: string;
  created_at: string;
  updated_at: string;
  evidence_count: number;
};

type KycEvidence = {
  id: string;
  document_type: string;
  file_name: string;
  file_size: number;
  is_current: boolean;
  is_verified: boolean;
  quarantine: boolean;
  quarantine_reason: string;
  created_at: string;
};

const DOC_TYPES = ['identity', 'registration', 'authorisation', 'agreement', 'selfie', 'location', 'other'];
const RECOMMENDATIONS = [
  { value: 'approve', label: 'Recommend approval' },
  { value: 'reject', label: 'Recommend rejection' },
  { value: 'correction', label: 'Request correction' },
];

function fmtDate(v: string) {
  return new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function PartnerKycReviewPanel() {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState('approve');
  const [note, setNote] = useState('');
  const [docType, setDocType] = useState('identity');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['wave3-partner-kyc', 'support'],
    queryFn: () => api<{ cases: KycCase[] }>('/support/partner-kyc/'),
  });
  const detail = useQuery({
    queryKey: ['wave3-partner-kyc-detail', openId],
    enabled: Boolean(openId),
    queryFn: () => api<{ case: KycCase; evidence: KycEvidence[] }>(`/support/partner-kyc/${openId}`),
  });
  const cases = data?.cases ?? [];

  const recommend = async (id: string) => {
    setBusy(true);
    setActionError('');
    try {
      await api(`/support/partner-kyc/${id}/recommend`, {
        method: 'POST',
        body: JSON.stringify({ recommendation, note }),
      });
      setNote('');
      setOpenId(null);
      await qc.invalidateQueries({ queryKey: ['wave3-partner-kyc'] });
    } catch (e) {
      setActionError(apiErrorMessage(e, 'Could not record the recommendation.'));
    } finally {
      setBusy(false);
    }
  };

  const uploadEvidence = async (id: string, file: File) => {
    setBusy(true);
    setActionError('');
    try {
      await apiUploadForm(`/support/partner-kyc/${id}/evidence`, { document_type: docType }, file);
      await qc.invalidateQueries({ queryKey: ['wave3-partner-kyc-detail', id] });
      await qc.invalidateQueries({ queryKey: ['wave3-partner-kyc'] });
    } catch (e) {
      setActionError(apiErrorMessage(e, 'Could not upload the evidence file.'));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4">
      {error ? <StudentInlineError>{apiErrorMessage(error, 'Could not load verification cases.')}</StudentInlineError> : null}
      {isLoading ? <StudentSkeleton className="h-64 rounded-[32px]" /> : null}
      {!isLoading && cases.length === 0 ? (
        <EmptyState title="No partner cases" description="Partner verification cases appear here when applications are approved." />
      ) : null}
      {cases.map((c) => (
        <StudentCard key={c.id} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">
                {c.partner_kind.charAt(0).toUpperCase() + c.partner_kind.slice(1)} partner · {c.partner_email}
              </p>
              <p className="text-[11px] text-lumina-muted-foreground">
                Opened {fmtDate(c.created_at)} · {c.evidence_count} evidence file{c.evidence_count === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={c.status} />
              <Btn size="sm" variant="outline" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                {openId === c.id ? 'Close' : 'Review'}
              </Btn>
            </div>
          </div>
          {openId === c.id && (
            <div className="space-y-3 border-t pt-3">
              {actionError ? <StudentInlineError>{actionError}</StudentInlineError> : null}
              {detail.isLoading ? <StudentSkeleton className="h-24 rounded-2xl" /> : null}
              {detail.error ? (
                <StudentInlineError>{apiErrorMessage(detail.error, 'Could not load case detail.')}</StudentInlineError>
              ) : null}
              {(detail.data?.evidence ?? []).map((e) => (
                <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-2 text-xs">
                  <span>
                    {e.document_type} · {e.file_name} · {fmtDate(e.created_at)}
                    {e.quarantine_reason ? ` · ${e.quarantine_reason}` : ''}
                  </span>
                  {e.quarantine ? (
                    <StatusBadge status="quarantined" />
                  ) : e.is_current ? (
                    <StatusBadge status="current" />
                  ) : (
                    <StatusBadge status="superseded" />
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
                <TSelect aria-label="Evidence document type" size="sm" value={docType} onChange={(e) => setDocType(e.target.value)}>
                  {DOC_TYPES.map((d) => (
                    <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>
                  ))}
                </TSelect>
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadEvidence(c.id, f);
                  }}
                />
                <Btn size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
                  Upload evidence
                </Btn>
              </div>
              <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-semibold">Recommendation to Super Admin</p>
                <TSelect aria-label="Recommendation" size="sm" value={recommendation} onChange={(e) => setRecommendation(e.target.value)}>
                  {RECOMMENDATIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </TSelect>
                <TInput
                  aria-label="Recommendation note"
                  placeholder="Note for the Super Admin"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Btn size="sm" disabled={busy} onClick={() => recommend(c.id)}>
                  Submit recommendation
                </Btn>
              </div>
            </div>
          )}
        </StudentCard>
      ))}
    </div>
  );
}

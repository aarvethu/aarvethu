// features/admin/wave3-partner-panels.tsx — Wave 3 (migration 146) partner
// verification decisions (ADM-PARTNER-KYC-DECIDE) and publication moderation
// (ADM-PARTNER-PUBLISH). Reads GET /partner-kyc and /partner-publications;
// writes through POST decide/decision. Support recommends, admin decides.
'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { Btn, EmptyState, TInput } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  StudentInlineError,
  StudentSkeleton,
} from '@/components/ui/student-feedback';
import { api, apiErrorMessage } from '@/lib/api-client';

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

function fmtDate(v: string) {
  return new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function PartnerKycDecisionPanel() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ['wave3-partner-kyc', status],
    queryFn: () =>
      api<{ cases: KycCase[] }>(`/admin/partner-kyc/${status ? `?status=${status}` : ''}`),
  });
  const detail = useQuery({
    queryKey: ['wave3-partner-kyc-detail', openId],
    enabled: Boolean(openId),
    queryFn: () => api<{ case: KycCase; evidence: KycEvidence[] }>(`/admin/partner-kyc/${openId}`),
  });
  const cases = data?.cases ?? [];

  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    setBusy(true);
    try {
      await api(`/admin/partner-kyc/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      });
      setNote('');
      setOpenId(null);
      await qc.invalidateQueries({ queryKey: ['wave3-partner-kyc'] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <TInput
          aria-label="Filter cases by status"
          className="max-w-xs"
          placeholder="Filter by status (pending, recommended…)"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        />
      </div>
      {error ? <StudentInlineError>{apiErrorMessage(error, 'Could not load verification cases.')}</StudentInlineError> : null}
      {isLoading ? <StudentSkeleton className="h-64 rounded-[32px]" /> : null}
      {!isLoading && cases.length === 0 ? (
        <EmptyState title="No verification cases" description="Partner verification cases appear here once applications are approved." />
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
          {c.support_recommendation ? (
            <p className="text-[11px] text-lumina-muted-foreground">
              Support recommendation: {c.support_recommendation}
              {c.support_note ? ` — ${c.support_note}` : ''}
            </p>
          ) : null}
          {openId === c.id && (
            <div className="space-y-2 border-t pt-3">
              {detail.isLoading ? <StudentSkeleton className="h-24 rounded-2xl" /> : null}
              {detail.error ? (
                <StudentInlineError>{apiErrorMessage(detail.error, 'Could not load case detail.')}</StudentInlineError>
              ) : null}
              {detail.data?.evidence.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-2 text-xs">
                  <span>
                    {e.document_type} · {e.file_name} · {fmtDate(e.created_at)}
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
              {c.correction_note ? (
                <p className="rounded-xl bg-amber-50 p-2 text-xs">Correction requested: {c.correction_note}</p>
              ) : null}
              <TInput
                aria-label="Decision note"
                placeholder="Decision note (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="flex gap-2">
                <Btn size="sm" disabled={busy} onClick={() => decide(c.id, 'approved')}>
                  Approve verification
                </Btn>
                <Btn size="sm" variant="outline" tone="danger" disabled={busy} onClick={() => decide(c.id, 'rejected')}>
                  Reject
                </Btn>
              </div>
            </div>
          )}
        </StudentCard>
      ))}
    </div>
  );
}

type Publication = {
  id: string;
  partner_kind: string;
  partner_email: string;
  content_version: string;
  status: string;
  is_public: boolean;
  review_note: string;
  reviewed_at: string;
};

export function PartnerPublicationsPanel() {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string>('');
  const { data, isLoading } = useQuery({
    queryKey: ['wave3-partner-publications'],
    queryFn: () => api<{ publications: Publication[] }>('/admin/partner-publications/'),
  });
  const pubs = data?.publications ?? [];

  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    setBusy(id);
    setError('');
    try {
      await api(`/admin/partner-publications/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      });
      setNote('');
      await qc.invalidateQueries({ queryKey: ['wave3-partner-publications'] });
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not record the decision.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {error ? <StudentInlineError>{error}</StudentInlineError> : null}
      {isLoading ? <StudentSkeleton className="h-64 rounded-[32px]" /> : null}
      {!isLoading && pubs.length === 0 ? (
        <EmptyState title="No publications waiting" description="Partner listing submissions appear here for review." />
      ) : null}
      {pubs.map((p) => (
        <StudentCard key={p.id} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">
                {p.partner_kind.charAt(0).toUpperCase() + p.partner_kind.slice(1)} partner · {p.partner_email}
              </p>
              <p className="text-[11px] text-lumina-muted-foreground">Version {p.content_version}</p>
            </div>
            <StatusBadge status={p.status} />
          </div>
          {p.status === 'pending' && (
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <TInput
                aria-label="Review note"
                className="max-w-xs"
                placeholder="Review note (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Btn size="sm" disabled={busy === p.id} onClick={() => decide(p.id, 'approved')}>
                Publish
              </Btn>
              <Btn size="sm" variant="outline" tone="danger" disabled={busy === p.id} onClick={() => decide(p.id, 'rejected')}>
                Reject
              </Btn>
            </div>
          )}
        </StudentCard>
      ))}
    </div>
  );
}

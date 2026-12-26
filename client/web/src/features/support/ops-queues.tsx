// features/support/ops-queues.tsx — V4.0 Batch 2 support queues: KYC review,
// college SLA escalations and refund recommendations. Backed by
// GET /support/queues/{kyc,sla,refunds} and the two POST actions.
'use client';
import { useState } from 'react';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { StatusBadge } from '@/components/ui/status-badge';
import { Btn, TInput } from '@/components/ui';
import { T, C } from '@/lib/tokens';
import { api, apiErrorMessage } from '@/lib/api-client';
import { formatAgeHours, STALE_AGE_HOURS } from '@/lib/durations';
import { useQuery, useQueryClient } from '@tanstack/react-query';

const cardClass = 'space-y-3';

export function KycQueuePanel() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState('');
  const [openDoc, setOpenDoc] = useState<any | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['support-kyc-queue'],
    queryFn: () => api<{ documents: any[] }>('/support/queues/kyc'),
  });
  const docs = data?.documents ?? [];

  const act = async (id: string, kind: string, verified: boolean) => {
    setBusy(id);
    try {
      await api(`/support/queues/kyc/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ kind, verified, notes: '' }),
      });
      await qc.invalidateQueries({ queryKey: ['support-kyc-queue'] });
    } finally {
      setBusy('');
    }
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className={cardClass}>
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
        KYC review queue
      </h2>
      {docs.length === 0 ? (
        <EmptyState title="No documents waiting" description="Submitted student and guide IDs appear here." />
      ) : (
        docs.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{d.owner_email}</p>
              <p className="text-[11px] capitalize" style={{ color: C.faint }}>
                {d.kind} · {String(d.document_type).replace(/_/g, ' ')} · {d.created_at}
              </p>
            </div>
            <div className="flex gap-2">
              <Btn size="sm" onClick={() => setOpenDoc(d)}>Review</Btn>
              <Btn size="sm" disabled={busy === d.id} onClick={() => act(d.id, d.kind, true)}>Verify</Btn>
              <Btn size="sm" tone="danger" disabled={busy === d.id} onClick={() => act(d.id, d.kind, false)}>Reject</Btn>
            </div>
          </div>
        ))
      )}
      {openDoc && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" role="dialog" aria-modal="true" aria-label="KYC document details">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-2">
              <p className="text-sm font-bold" style={{ color: T.trust }}>Document details</p>
              <Btn size="sm" onClick={() => setOpenDoc(null)}>Close</Btn>
            </div>
            <dl className="space-y-3 text-sm">
              <div><dt className="text-xs" style={{ color: C.faint }}>Owner</dt><dd className="font-medium break-all">{openDoc.owner_email}</dd></div>
              <div><dt className="text-xs" style={{ color: C.faint }}>Side</dt><dd className="capitalize">{openDoc.kind}</dd></div>
              <div><dt className="text-xs" style={{ color: C.faint }}>Document type</dt><dd className="capitalize">{String(openDoc.document_type).replace(/_/g, ' ')}</dd></div>
              <div><dt className="text-xs" style={{ color: C.faint }}>Submitted</dt><dd>{openDoc.created_at}</dd></div>
              <div><dt className="text-xs" style={{ color: C.faint }}>Status</dt><dd><StatusBadge status={openDoc.status ?? 'pending'} /></dd></div>
            </dl>
            <div className="mt-5 flex gap-2">
              <Btn size="sm" disabled={busy === openDoc.id} onClick={async () => { await act(openDoc.id, openDoc.kind, true); setOpenDoc(null); }}>Verify</Btn>
              <Btn size="sm" tone="danger" disabled={busy === openDoc.id} onClick={async () => { await act(openDoc.id, openDoc.kind, false); setOpenDoc(null); }}>Reject</Btn>
            </div>
          </div>
        </div>
      )}
    </StudentCard>
  );
}

export function SlaQueuePanel() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [finding, setFinding] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['support-sla-breaches'],
    queryFn: () => api<{ breaches: any[] }>('/support/sla/breaches'),
  });
  const rows = (data?.breaches ?? []).filter((b) => ['open', 'verified', 'finding_submitted'].includes(b.status));

  const act = async (id: string, path: string, body: Record<string, string>, done: string) => {
    setBusy(id + path);
    setError('');
    setMessage('');
    try {
      await api(`/support/sla/breaches/${id}/${path}`, { method: 'POST', body: JSON.stringify(body) });
      setMessage(done);
      await qc.invalidateQueries({ queryKey: ['support-sla-breaches'] });
    } catch (e) {
      setError(apiErrorMessage(e, 'The decision could not be saved'));
    } finally {
      setBusy('');
    }
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className={cardClass}>
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
        SLA Queue
      </h2>
      <p className="text-sm" style={{ color: C.body }}>
        Verify the deadline and evidence; only an admin remedy decision records compensation.
      </p>
      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {rows.length === 0 ? (
        <EmptyState
          title="No breaches"
          description="Applications older than 24h without a college decision appear here."
        />
      ) : (
        rows.map((b) => (
          <div key={b.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold" style={{ color: T.trust }}>
                {b.task_type} · due {b.due_at || '—'}
              </p>
              <StatusBadge status={b.status} />
            </div>
            {b.claim_note && <p className="text-sm" style={{ color: C.body }}>{b.claim_note}</p>}
            {b.support_note && <p className="text-xs" style={{ color: C.faint }}>Note: {b.support_note}</p>}
            {b.finding && <p className="text-xs" style={{ color: C.faint }}>Finding: {b.finding}</p>}
            {b.status === 'open' && (
              <>
                <TInput
                  value={notes[b.id] ?? ''}
                  onChange={(e: any) => setNotes((n) => ({ ...n, [b.id]: e.target.value }))}
                  placeholder="Verification or rejection reason"
                />
                <div className="flex flex-wrap gap-2">
                  <Btn
                    size="sm"
                    disabled={busy !== ''}
                    onClick={() =>
                      act(b.id, 'verify', { note: notes[b.id] ?? '' }, 'Claim marked as a verified breach.')
                    }
                  >
                    Verify
                  </Btn>
                  <Btn
                    size="sm"
                    variant="outline"
                    disabled={busy !== ''}
                    onClick={() =>
                      act(b.id, 'reject', { reason: notes[b.id] ?? '' }, 'Claim rejected with no compensation.')
                    }
                  >
                    Reject
                  </Btn>
                </div>
              </>
            )}
            {b.status === 'verified' && (
              <>
                <TInput
                  value={finding[b.id] ?? ''}
                  onChange={(e: any) => setFinding((f) => ({ ...f, [b.id]: e.target.value }))}
                  placeholder="Reasoned finding for Super Admin"
                />
                <Btn
                  size="sm"
                  disabled={busy !== ''}
                  onClick={() =>
                    act(b.id, 'finding', { finding: finding[b.id] ?? '', evidence_note: '' }, 'Finding sent to Super Admin.')
                  }
                >
                  Send finding
                </Btn>
              </>
            )}
          </div>
        ))
      )}
    </StudentCard>
  );
}

export function RefundQueuePanel() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { data, isLoading } = useQuery({
    queryKey: ['support-refund-queue'],
    queryFn: () => api<{ refunds: any[] }>('/support/queues/refunds'),
  });
  const rows = data?.refunds ?? [];

  const recommend = async (id: string) => {
    await api(`/support/queues/refunds/${id}/recommend`, {
      method: 'POST',
      body: JSON.stringify({ note: notes[id] ?? '' }),
    });
    await qc.invalidateQueries({ queryKey: ['support-refund-queue'] });
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className={cardClass}>
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
        Refund recommendations
      </h2>
      <p className="text-sm" style={{ color: C.body }}>
        Support records a recommendation; the finance path settles the refund.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="No refund requests" description="Student refund requests appear here." />
      ) : (
        rows.map((r) => (
          <div key={r.id} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{r.app_number} · ₹{r.amount}</p>
              <StatusBadge status={r.status} />
            </div>
            <p className="text-[11px]" style={{ color: C.faint }}>{r.reason}</p>
            <div className="flex gap-2">
              <TInput
                value={notes[r.id] ?? ''}
                onChange={(e: any) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                placeholder="Recommendation note"
              />
              <Btn size="sm" onClick={() => recommend(r.id)}>Record</Btn>
            </div>
          </div>
        ))
      )}
    </StudentCard>
  );
}

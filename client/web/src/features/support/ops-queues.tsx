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
import { api } from '@/lib/api-client';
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
  const [staleOnly, setStaleOnly] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['support-sla-queue'],
    queryFn: () => api<{ applications: any[] }>('/support/queues/sla'),
  });
  const all = data?.applications ?? [];
  const rows = staleOnly ? all.filter((a) => Number(a.age_hours) > STALE_AGE_HOURS) : all;

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
          SLA escalations
        </h2>
        <button
          type="button"
          onClick={() => setStaleOnly((v) => !v)}
          aria-pressed={staleOnly}
          className="min-h-[40px] rounded-xl border px-3 text-sm font-medium sm:min-h-[32px]"
          style={{ borderColor: C.border, color: T.trust }}
        >
          {staleOnly ? 'Showing stale (>30d)' : 'Stale only (>30d)'}
        </button>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title={staleOnly ? 'No stale breaches' : 'No breaches'}
          description="Applications older than 24h without a college decision appear here."
        />
      ) : (
        rows.map((a) => (
          <div key={a.application_id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{a.app_number} · {a.college_name}</p>
              <p className="text-[11px]" style={{ color: C.faint }}>
                {formatAgeHours(Number(a.age_hours) || 0)} open
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={a.status} />
              <StatusBadge status={a.bucket} label={a.bucket === 'overdue' ? 'Overdue (48h+)' : 'Due (24h+)'} />
            </div>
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

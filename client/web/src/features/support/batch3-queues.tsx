// features/support/batch3-queues.tsx — creative moderation, credit disputes and
// guide external-admission verification.
'use client';
import { useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput } from '@/components/ui';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api } from '@/lib/api-client';

export function CreativeQueuePanel() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['support-creatives'],
    queryFn: () => api<{ assets: any[] }>('/support/queues/creatives'),
  });
  const rows = data?.assets ?? [];
  const review = async (id: string, approved: boolean) => {
    await api(`/support/queues/creatives/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ approved, note: '' }),
    });
    await qc.invalidateQueries({ queryKey: ['support-creatives'] });
  };
  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Creative moderation</h2>
      {rows.length === 0 ? (
        <EmptyState title="Nothing to review" description="College and guide artwork waiting for approval appears here." />
      ) : (
        rows.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold" style={{ color: T.trust }}>{a.owner} · {a.slot}</p>
              <a className="truncate text-[11px] underline" style={{ color: C.faint }} href={a.file_url} target="_blank" rel="noreferrer">{a.file_url}</a>
            </div>
            <div className="flex gap-2">
              <Btn size="sm" onClick={() => review(a.id, true)}>Approve</Btn>
              <Btn size="sm" tone="danger" onClick={() => review(a.id, false)}>Reject</Btn>
            </div>
          </div>
        ))
      )}
    </StudentCard>
  );
}

export function DisputeQueuePanel() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['support-disputes'],
    queryFn: () => api<{ disputes: any[] }>('/support/queues/disputes'),
  });
  const rows = data?.disputes ?? [];
  const [notes, setNotes] = useState<Record<string, string>>({});
  const resolve = async (id: string, status: string) => {
    await api(`/support/queues/disputes/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ status, note: notes[id] ?? '' }),
    });
    await qc.invalidateQueries({ queryKey: ['support-disputes'] });
  };
  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Credit disputes</h2>
      <p className="text-sm" style={{ color: C.body }}>Support recommends; admin settles.</p>
      {rows.length === 0 ? (
        <EmptyState title="No open disputes" description="Student credit complaints appear here." />
      ) : (
        rows.map((d) => (
          <div key={d.id} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{d.email} · ₹{d.amount}</p>
              <StudentBadge variant="info">{d.status}</StudentBadge>
            </div>
            <p className="text-[11px]" style={{ color: C.faint }}>{d.reference} · {d.reason}</p>
            <div className="flex gap-2">
              <TInput
                value={notes[d.id] ?? ''}
                onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))}
                placeholder="Finding"
              />
              <Btn size="sm" onClick={() => resolve(d.id, 'recommended')}>Recommend</Btn>
            </div>
          </div>
        ))
      )}
    </StudentCard>
  );
}

export function ExternalQueuePanel({ mode = 'support' }: { mode?: 'support' | 'admin' }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState(mode === 'admin' ? 'support_verified' : '');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['support-external', mode, status],
    initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: '30' });
      if (status) qs.set('status', status);
      if (pageParam) qs.set('cursor', pageParam);
      return api<{ admissions: any[]; next_cursor?: string }>(`/support/queues/external-admissions?${qs.toString()}`);
    },
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  const rows = data?.pages.flatMap((p) => p.admissions) ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ['support-external'] });

  const viewProof = async (id: string) => {
    setError('');
    try {
      const res = await api<{ url: string }>(`/support/queues/external-admissions/${id}/proof-url`, { method: 'POST' });
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the proof file.');
    }
  };
  const verify = async (id: string) => {
    setError('');
    try {
      await api(`/support/queues/external-admissions/${id}/verify`, { method: 'POST' });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not verify the proof.');
    }
  };
  const review = async (id: string, verified: boolean) => {
    setError('');
    try {
      await api(`/support/queues/external-admissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ verified, reason: (reasons[id] ?? '').trim() }),
      });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the review. Please try again.');
    }
  };
  if (isLoading) return <StudentSkeleton />;
  const filters = mode === 'admin'
    ? ['support_verified', 'pending', 'needs_proof', 'all']
    : ['', 'pending', 'needs_proof', 'support_verified', 'all'];
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
        {mode === 'admin' ? 'External approvals' : 'External admissions — Step 1 verification'}
      </h2>
      <div className="flex flex-wrap gap-2">
        {filters.map((s) => (
          <button
            key={s || 'active'}
            type="button"
            onClick={() => setStatus(s)}
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{ background: status === s ? T.action : 'var(--lumina-muted)', color: status === s ? '#fff' : T.trust }}
          >
            {s ? s.replace(/_/g, ' ') : 'active'}
          </button>
        ))}
      </div>
      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState title="Nothing to verify" description="Guide-submitted evidence appears here." />
      ) : (
        rows.map((a) => (
          <div key={a.id} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold" style={{ color: T.trust }}>{a.college_name} · {a.course_label}</p>
                <p className="text-[11px]" style={{ color: C.faint }}>
                  {a.student_mobile} · {a.status?.replace(/_/g, ' ')} · {a.credit_amount ?? 500} credits {a.credit_state || 'held'}
                </p>
                {a.review_reason ? <p className="text-[11px]" style={{ color: C.faint }}>Reason: {a.review_reason}</p> : null}
                {a.proof_size_bytes ? (
                  <p className="text-[11px]" style={{ color: C.faint }}>
                    Proof: {a.proof_mime} · {(a.proof_size_bytes / 1024).toFixed(0)} KB
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" variant="ghost" onClick={() => viewProof(a.id)}>View proof</Btn>
                {(a.status === 'pending' || a.status === 'needs_proof') && (
                  <Btn size="sm" onClick={() => verify(a.id)}>Verify (Step 1)</Btn>
                )}
                {mode === 'admin' && a.status === 'support_verified' && (
                  <>
                    <Btn size="sm" onClick={() => review(a.id, true)}>Approve</Btn>
                    <Btn size="sm" tone="danger" onClick={() => review(a.id, false)}>Reject</Btn>
                  </>
                )}
              </div>
            </div>
            {mode === 'admin' && a.status === 'support_verified' && (
              <TInput
                value={reasons[a.id] ?? ''}
                onChange={(e) => setReasons((rs) => ({ ...rs, [a.id]: e.target.value }))}
                placeholder="Decision reason (optional)"
              />
            )}
          </div>
        ))
      )}
      {hasNextPage ? (
        <Btn size="sm" variant="ghost" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Btn>
      ) : null}
    </StudentCard>
  );
}

export function ExternalDisputeQueuePanel({ mode = 'admin' }: { mode?: 'support' | 'admin' }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['external-disputes'],
    queryFn: () => api<{ disputes: any[] }>('/support/queues/external-disputes'),
  });
  const rows = data?.disputes ?? [];
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const resolve = async (id: string, upheld: boolean) => {
    setError('');
    try {
      await api(`/admin/external-disputes/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ upheld, note: (notes[id] ?? '').trim() }),
      });
      await qc.invalidateQueries({ queryKey: ['external-disputes'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resolve the dispute.');
    }
  };
  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>External admission disputes</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Upholding a dispute revokes the wrong link and membership, refunds 500 credits and does not auto-relink.
      </p>
      {error ? <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {rows.length === 0 ? (
        <EmptyState title="No open disputes" description="Student wrong-link disputes appear here." />
      ) : (
        rows.map((d) => (
          <div key={d.id} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold" style={{ color: T.trust }}>{d.college_name} · {d.course_label}</p>
                <p className="text-[11px]" style={{ color: C.faint }}>{d.student_mobile} · disputed: {d.dispute_reason || 'no reason supplied'}</p>
              </div>
              <StudentBadge variant="warning">{d.status?.replace(/_/g, ' ')}</StudentBadge>
            </div>
            {mode === 'admin' ? (
              <>
                <TInput value={notes[d.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} placeholder="Resolution note" />
                <div className="flex gap-2">
                  <Btn size="sm" onClick={() => resolve(d.id, true)}>Uphold dispute</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => resolve(d.id, false)}>Reject dispute</Btn>
                </div>
              </>
            ) : (
              <p className="text-[11px]" style={{ color: C.faint }}>
                Support investigation view — final resolution is recorded by Super Admin.
              </p>
            )}
          </div>
        ))
      )}
    </StudentCard>
  );
}

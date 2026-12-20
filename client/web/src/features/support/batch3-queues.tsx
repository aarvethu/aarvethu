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

export function ExternalQueuePanel() {
  const qc = useQueryClient();
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['support-external'],
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      api<{ admissions: any[]; next_cursor?: string }>(
        `/support/queues/external-admissions?limit=30${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  const rows = data?.pages.flatMap((p) => p.admissions) ?? [];
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const review = async (id: string, verified: boolean) => {
    setError('');
    try {
      await api(`/support/queues/external-admissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ verified, reason: (reasons[id] ?? '').trim() }),
      });
      await qc.invalidateQueries({ queryKey: ['support-external'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the review. Please try again.');
    }
  };
  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>External admissions</h2>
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
                <p className="text-[11px]" style={{ color: C.faint }}>{a.student_mobile} · 500 credits held</p>
                {a.evidence_url && /^https?:\/\//i.test(a.evidence_url) ? (
                  <a
                    href={a.evidence_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] underline"
                    style={{ color: T.trust }}
                  >
                    View evidence
                  </a>
                ) : (
                  <p className="text-[11px]" style={{ color: C.faint }}>No evidence link</p>
                )}
              </div>
              <div className="flex gap-2">
                <Btn size="sm" onClick={() => review(a.id, true)}>Verify</Btn>
                <Btn size="sm" tone="danger" onClick={() => review(a.id, false)}>Reject</Btn>
              </div>
            </div>
            <TInput
              value={reasons[a.id] ?? ''}
              onChange={(e) => setReasons((rs) => ({ ...rs, [a.id]: e.target.value }))}
              placeholder="Reason (optional)"
            />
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

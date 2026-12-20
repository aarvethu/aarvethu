// features/student/my-campus.tsx — V4.0 Batch 2 student surfaces: the original
// certificate return tracker, the pre/post-admission My Campus split, and the
// verified external-admission memberships (A-2 D-3: decided rows, web only).
'use client';
import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn } from '@/components/ui';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api } from '@/lib/api-client';

type ExternalAdmissionRow = {
  id: string;
  college_name: string;
  course_label: string;
  status: 'verified' | 'rejected' | string;
  reviewed_at: string;
  review_reason: string;
  membership_status: string;
};

// ExternalAdmissionsCard shows the student the outcome of external-admission
// verifications linked to their mobile (A-2 D-3/D-13). Hidden entirely when
// nothing has been decided, so the dashboard stays uncluttered.
export function ExternalAdmissionsCard() {
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['student-external-admissions'],
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      api<{ admissions: ExternalAdmissionRow[]; next_cursor?: string }>(
        `/student/external-admissions?limit=30${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  const rows = data?.pages.flatMap((p) => p.admissions) ?? [];
  if (isLoading) return <StudentSkeleton className="h-24 rounded-2xl" />;
  if (rows.length === 0) return null;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Verified admissions</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Admissions a guide recorded for you and AARVETHU verified.
      </p>
      {rows.map((a) => (
        <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
          <div>
            <p className="text-sm font-semibold" style={{ color: T.trust }}>{a.college_name} · {a.course_label}</p>
            <p className="text-[11px]" style={{ color: C.faint }}>
              {a.reviewed_at}{a.review_reason ? ` · ${a.review_reason}` : ''}
              {a.status === 'verified' && a.membership_status === 'active' ? ' · membership active' : ''}
            </p>
          </div>
          <StudentBadge variant={a.status === 'verified' ? 'success' : 'danger'}>{a.status}</StudentBadge>
        </div>
      ))}
      {hasNextPage ? (
        <Btn size="sm" variant="ghost" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Btn>
      ) : null}
    </StudentCard>
  );
}

type Admission = { status: string };

export function CertificateTracker({ applications }: { applications: Admission[] }) {
  const { data, isLoading } = useQuery({
    queryKey: ['student-certificates'],
    queryFn: () => api<{ certificates: any[] }>('/student/certificates'),
  });
  const rows = data?.certificates ?? [];
  if (isLoading) return <StudentSkeleton className="h-24 rounded-2xl" />;
  if (rows.length === 0 && applications.length === 0) return null;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Original certificate returns</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Where your originals are: held by the college, dispatched, or received back.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="No documents in transit" description="Returns appear here once a college records your originals." />
      ) : (
        rows.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{c.app_number}</p>
              {c.courier_ref && <p className="text-[11px]" style={{ color: C.faint }}>Courier {c.courier_ref}</p>}
            </div>
            <StudentBadge variant={c.status === 'received' ? 'success' : c.status === 'dispatched' ? 'info' : 'warning'}>
              {c.status}
            </StudentBadge>
          </div>
        ))
      )}
    </StudentCard>
  );
}

export function MyCampusCard({ applications }: { applications: Admission[] }) {
  const admitted = applications.some((a) => a.status === 'confirmed');
  const [mode, setMode] = useState<'pre' | 'post'>(admitted ? 'post' : 'pre');
  return (
    <StudentCard className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>My Campus</h2>
        <div className="flex gap-2">
          <Btn size="sm" variant={mode === 'pre' ? 'solid' : 'outline'} onClick={() => setMode('pre')}>Before admission</Btn>
          <Btn size="sm" variant={mode === 'post' ? 'solid' : 'outline'} disabled={!admitted} onClick={() => setMode('post')}>After admission</Btn>
        </div>
      </div>
      {mode === 'pre' ? (
        <p className="text-sm" style={{ color: C.body }}>
          Compare colleges, shortlist courses and track applications from the dashboard and search.
        </p>
      ) : admitted ? (
        <p className="text-sm" style={{ color: C.body }}>
          You are enrolled: fee schedule, hostel and campus guides are in your college profile,
          and original documents are tracked above.
        </p>
      ) : (
        <p className="text-sm" style={{ color: C.body }}>
          This view unlocks once an application is confirmed.
        </p>
      )}
    </StudentCard>
  );
}

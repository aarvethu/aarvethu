// features/student/my-campus.tsx — V4.0 Batch 2 student surfaces: the original
// certificate return tracker, the pre/post-admission My Campus split, and the
// verified external-admission memberships (A-2 D-3: decided rows, web only).
'use client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn } from '@/components/ui';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api, ApiError } from '@/lib/api-client';

// Older deployed APIs predate the V4 external-admissions route; a 404 means
// the feature is unavailable there, not that the read failed.
async function readExternalAdmissions<T>(path: string, fallback: T): Promise<T> {
  try {
    return await api<T>(path);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return fallback;
    throw e;
  }
}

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
      readExternalAdmissions<{ admissions: ExternalAdmissionRow[]; next_cursor?: string }>(
        `/student/external-admissions?limit=30${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`,
        { admissions: [] },
      ),
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  const rows = data?.pages.flatMap((p) => p.admissions) ?? [];
  if (isLoading) return <StudentSkeleton className="h-24 rounded-2xl" />;
  if (rows.length === 0) return null;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Verified admissions</h2>
      <p className="text-sm" style={{ color: C.body }}>Guide-recorded admissions verified by AARVETHU.</p>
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

type CertificateRow = {
  id: string;
  app_number: string;
  courier_ref?: string;
  status: string;
};

export function CertificateTracker({ applications }: { applications: Admission[] }) {
  const { data, isLoading } = useQuery({
    queryKey: ['student-certificates'],
    queryFn: () => api<{ certificates: CertificateRow[] }>('/student/certificates'),
  });
  const rows = data?.certificates ?? [];
  if (isLoading) return <StudentSkeleton className="h-24 rounded-2xl" />;
  if (rows.length === 0 && applications.length === 0) return null;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Certificate returns</h2>
      <p className="text-sm" style={{ color: C.body }}>Track originals held or returned.</p>
      {rows.length === 0 ? (
        <EmptyState title="No documents in transit" description="Returns appear once recorded." />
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
  if (!admitted) return null;
  return (
    <StudentCard className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>My Campus</h2>
        <StudentBadge variant="success">Admitted</StudentBadge>
      </div>
      <p className="text-sm" style={{ color: C.body }}>Enrolled — campus guides are in your college profile.</p>
    </StudentCard>
  );
}

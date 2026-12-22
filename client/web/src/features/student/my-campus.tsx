// features/student/my-campus.tsx — V4.0 Batch 2 student surfaces: the original
// certificate return tracker, the pre/post-admission My Campus split, and the
// verified external-admission memberships (A-2 D-3: decided rows, web only).
'use client';
import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput } from '@/components/ui';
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
  link_confirmed?: boolean;
  dispute_status?: string;
  dispute_reason?: string;
};

// ExternalAdmissionsCard shows the student the outcome of external-admission
// verifications linked to their mobile (A-2 D-3/D-13). Hidden entirely when
// nothing has been decided, so the dashboard stays uncluttered.
export function ExternalAdmissionsCard() {
  const qc = useQueryClient();
  const [disputeFor, setDisputeFor] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [claimMsg, setClaimMsg] = useState('');
  const claims = useQuery({
    queryKey: ['student-external-claims'],
    queryFn: () =>
      readExternalAdmissions<{ claims: ExternalAdmissionRow[] }>('/student/external-admissions/claims', { claims: [] }),
  });
  const confirmLink = useMutation({
    mutationFn: (id: string) => api(`/student/external-admissions/${id}/confirm-link`, { method: 'POST' }),
    onSuccess: async () => {
      setClaimMsg('Admission linked to your account.');
      await qc.invalidateQueries({ queryKey: ['student-external-claims'] });
      await qc.invalidateQueries({ queryKey: ['student-external-admissions'] });
    },
    onError: (e: Error) => setClaimMsg(e.message || 'Could not confirm the link.'),
  });
  const disputeLink = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api(`/student/external-admissions/${id}/dispute`, { method: 'POST', body: JSON.stringify({ reason }) }),
    onSuccess: async () => {
      setClaimMsg('Dispute submitted. This admission has not been linked to your account.');
      setDisputeFor(null);
      setDisputeReason('');
      await qc.invalidateQueries({ queryKey: ['student-external-claims'] });
    },
    onError: (e: Error) => setClaimMsg(e.message || 'Could not submit the dispute.'),
  });
  const pendingClaims = (claims.data?.claims ?? []).filter(
    (a) => !a.link_confirmed && (!a.dispute_status || a.dispute_status === 'none'),
  );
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
  if (isLoading && claims.isLoading) return <StudentSkeleton className="h-24 rounded-2xl" />;
  if (rows.length === 0 && pendingClaims.length === 0) return null;
  return (
    <div className="space-y-4">
    {pendingClaims.length > 0 && (
      <StudentCard className="space-y-3">
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>External admission claim</h2>
        <p className="text-sm" style={{ color: C.body }}>
          A guide or college partner submitted an admission claim for your mobile. Confirm the correct admission or mark it as the wrong link.
        </p>
        {claimMsg && <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{claimMsg}</p>}
        {pendingClaims.map((a) => (
          <div key={a.id} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold" style={{ color: T.trust }}>{a.college_name} · {a.course_label}</p>
                <p className="text-[11px]" style={{ color: C.faint }}>Status: {a.status.replace(/_/g, ' ')}</p>
              </div>
              <div className="flex gap-2">
                <Btn size="sm" disabled={confirmLink.isPending} onClick={() => confirmLink.mutate(a.id)}>Confirm link</Btn>
                <Btn size="sm" tone="danger" onClick={() => setDisputeFor(disputeFor === a.id ? null : a.id)}>Wrong link</Btn>
              </div>
            </div>
            {disputeFor === a.id && (
              <div className="space-y-2">
                <TInput
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Why is this the wrong admission? (optional)"
                />
                <Btn
                  size="sm"
                  tone="danger"
                  disabled={disputeLink.isPending}
                  onClick={() => disputeLink.mutate({ id: a.id, reason: disputeReason.trim() })}
                >
                  Submit dispute
                </Btn>
              </div>
            )}
          </div>
        ))}
      </StudentCard>
    )}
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
    </div>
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

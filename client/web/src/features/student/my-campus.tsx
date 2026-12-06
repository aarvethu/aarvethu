// features/student/my-campus.tsx — V4.0 Batch 2 student surfaces: the original
// certificate return tracker and the pre/post-admission My Campus split.
'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn } from '@/components/ui';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api } from '@/lib/api-client';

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

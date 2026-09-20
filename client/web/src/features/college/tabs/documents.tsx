// features/college/tabs/documents.tsx — the college portal Documents tab
// (view-only student documents).
'use client';
import { Card } from '@/components/ui';
import { StudentBadge, studentStatusVariant } from '@/components/ui/student-feedback';
import { useCollegeApplications, useDocumentView } from '@/features/college/hooks';
import { T } from '@/lib/tokens';

export function DocumentsTab() {
  const { data } = useCollegeApplications();
  const view = useDocumentView();
  const apps = data?.applications || [];
  const docs: { name: string; student?: string; id: string; status: string }[] = [];
  for (const a of apps) {
    // The college apps list carries documents_count but not the individual docs;
    // per-app document list is fetched on demand. For the view-only tab we
    // expose a "View documents" entry per application when docs exist.
    if (a.documents_count > 0) {
      docs.push({ name: `${a.student_name}'s documents`, student: a.student_name, id: a.id, status: 'uploaded' });
    }
  }
  if (docs.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No documents submitted yet.</p>;
  return (
    <div className="space-y-2">
      {docs.map((d, i) => (
        <Card key={d.id + i} className="p-3 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs min-w-0">{d.name} — {d.student}</span>
          <div className="flex items-center gap-2">
            <button onClick={() => view.mutate(d.id, { onError: () => { /* view is R2-signed; fall back to open */ } })} className="text-xs underline font-medium" style={{ color: T.growth }}>View</button>
            <StudentBadge variant={studentStatusVariant(d.status)}>{d.status}</StudentBadge>
          </div>
        </Card>
      ))}
      <p className="text-[11px] mt-3" style={{ color: '#94A3B8' }}>
        View-only — bulk student document export is not permitted on AARVETHU. Every view is recorded in the platform audit log.
      </p>
    </div>
  );
}

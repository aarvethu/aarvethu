// features/college/tabs/applications.tsx — the college portal Applications
// (review) tab.
'use client';
import { useToast } from '@/lib/toast-context';
import { useCollegeApplications, useChangeApplicationStatus } from '@/features/college/hooks';
import { Card, Btn } from '@/components/ui';
import { StudentBadge, studentStatusVariant } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { STATUS_LABEL, maskMobile } from '@/lib/admissions-constants';

export function ApplicationsTab() {
  const { notify } = useToast();
  const { data, isLoading } = useCollegeApplications();
  const change = useChangeApplicationStatus();
  const apps = data?.applications || [];

  function changeStatus(id: string, status: string) {
    change.mutate({ id, status }, { onSuccess: () => notify(`Application updated to ${STATUS_LABEL[status]}.`) });
  }

  if (isLoading) return <p className="text-sm" style={{ color: C.faint }}>Loading applications…</p>;

  if (apps.length === 0) {
    return <p className="text-sm" style={{ color: '#94A3B8' }}>No applications submitted yet.</p>;
  }

  return (
    <div className="space-y-3">
      {apps.map((a) => {
        const sla = a.sla;
        return (
          <Card key={a.id} className="p-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <p className="font-semibold text-sm">{a.student_name}</p>
                <p className="text-xs" style={{ color: '#475569' }}>
                  {a.course_name} · {a.documents_count} docs · Mobile: {maskMobile(a.student_mobile)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {sla && (
                  <StudentBadge variant={sla.overdue ? 'danger' : 'warning'}>
                    {sla.overdue
                      ? `⚠ SLA overdue (${sla.hours_elapsed}h)`
                      : `${Math.max(0, sla.hours_remaining)}h left to review`}
                  </StudentBadge>
                )}
                <StudentBadge variant={studentStatusVariant(a.status)}>
                  {STATUS_LABEL[a.status] || a.status}
                </StudentBadge>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              {a.status === 'submitted' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'under_review')}>Start review</Btn>}
              {a.status === 'under_review' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'document_verification')}>Verify documents</Btn>}
              {a.status === 'document_verification' && (
                <>
                  <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'shortlisted')}>Shortlist</Btn>
                  <Btn variant="outline" tone="copper" className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'correction_required')}>Request correction</Btn>
                </>
              )}
              {a.status === 'correction_required' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'document_verification')}>Mark corrected</Btn>}
              {a.status === 'shortlisted' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'offer')}>Issue offer</Btn>}
              {a.status !== 'confirmed' && a.status !== 'rejected' && (
                <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'rejected')}>Reject</Btn>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

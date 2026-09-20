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
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-sm">{a.student_name}</p>
                <p className="text-xs" style={{ color: '#475569' }}>
                  {a.course_name} · Mobile: {maskMobile(a.student_mobile)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {a.status === 'submitted' && <Btn className="w-full !text-xs sm:w-auto" onClick={() => changeStatus(a.id, 'under_review')}>Start review</Btn>}
              {a.status === 'under_review' && (
                <>
                  <Btn className="w-full !text-xs sm:w-auto" onClick={() => changeStatus(a.id, 'shortlisted')}>Shortlist</Btn>
                  <Btn variant="outline" tone="copper" className="w-full !text-xs sm:w-auto" onClick={() => changeStatus(a.id, 'correction_required')}>Request correction</Btn>
                </>
              )}
              {a.status === 'correction_required' && <Btn className="w-full !text-xs sm:w-auto" onClick={() => changeStatus(a.id, 'under_review')}>Mark corrected</Btn>}
              {a.status === 'shortlisted' && <Btn className="w-full !text-xs sm:w-auto" onClick={() => changeStatus(a.id, 'offer')}>Issue offer</Btn>}
              {a.status !== 'confirmed' && a.status !== 'rejected' && (
                <Btn variant="outline" tone="danger" className="w-full !text-xs sm:w-auto" onClick={() => changeStatus(a.id, 'rejected')}>Reject</Btn>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

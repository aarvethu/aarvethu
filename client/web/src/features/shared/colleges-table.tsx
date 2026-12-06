'use client';

import type { CollegeRow } from '@/features/admin/hooks';
import { Btn, EmptyState } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentBadge, StudentSkeleton, studentStatusVariant } from '@/components/ui/student-feedback';
import { I } from '@/components/ui/icons';
import { COLLEGE_STATUS_LABEL } from '@/lib/admissions-constants';

export function CollegesTable({ colleges, loading, onEdit, onResetPassword, onDelete, onViewDetails, onVerify, onCorrect, onSuspend, onRestore, onPublish }: {
  colleges?: CollegeRow[];
  loading?: boolean;
  onEdit?: (college: CollegeRow) => void;
  onResetPassword?: (college: CollegeRow) => void;
  onDelete?: (college: CollegeRow) => void;
  onViewDetails?: (college: CollegeRow) => void;
  onVerify?: (college: CollegeRow) => void;
  onCorrect?: (college: CollegeRow) => void;
  onSuspend?: (college: CollegeRow) => void;
  onRestore?: (college: CollegeRow) => void;
  onPublish?: (college: CollegeRow, publish: boolean) => void;
}) {
  if (loading) return <div className="space-y-3">{[0, 1, 2].map((item) => <StudentSkeleton key={item} className="h-28 rounded-[32px]" />)}</div>;
  if (!colleges?.length) return <EmptyState title="No colleges yet" description="Create the first college account to begin profile setup." icon={<I.Building size={26} />} />;
  return (
    <div className="space-y-3">
      {colleges.map((college) => (
        <StudentCard key={college.id} className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-lumina-foreground">{college.name}</p>
              <p className="mt-1 text-xs text-lumina-muted-foreground">{college.city}, {college.state} · {college.completion ?? 0}% complete</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StudentBadge variant={studentStatusVariant(college.partner_status)}>{COLLEGE_STATUS_LABEL[college.partner_status] || college.partner_status}</StudentBadge>
              {onViewDetails ? <Btn variant="outline" tone="trust" size="sm" onClick={() => onViewDetails(college)}>View details</Btn> : null}
              {onEdit ? <Btn variant="outline" tone="trust" size="sm" onClick={() => onEdit(college)}>Edit profile</Btn> : null}
              {onResetPassword ? <Btn variant="outline" className="!text-xs !py-1.5" onClick={() => onResetPassword(college)}>Reset password</Btn> : null}
              {(college.partner_status === 'submitted' || college.partner_status === 'under_verification') && onVerify ? <Btn className="!text-xs !py-1.5" onClick={() => onVerify(college)}>Approve</Btn> : null}
              {(college.partner_status === 'submitted' || college.partner_status === 'under_verification') && onCorrect ? <Btn variant="outline" tone="trust" className="!text-xs !py-1.5" onClick={() => onCorrect(college)}>Request correction</Btn> : null}
              {college.partner_status === 'verified' && onPublish ? (
                <Btn variant="outline" tone="trust" className="!text-xs !py-1.5" onClick={() => onPublish(college, !(college as { is_published?: boolean }).is_published)}>
                  {(college as { is_published?: boolean }).is_published ? 'Unpublish' : 'Publish'}
                </Btn>
              ) : null}
              {college.partner_status === 'verified' && onSuspend ? <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => onSuspend(college)}>Suspend</Btn> : null}
              {college.partner_status === 'suspended' && onRestore ? <Btn className="!text-xs !py-1.5" onClick={() => onRestore(college)}>Restore</Btn> : null}
              {onDelete ? <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => onDelete(college)}>Delete</Btn> : null}
            </div>
          </div>
        </StudentCard>
      ))}
    </div>
  );
}

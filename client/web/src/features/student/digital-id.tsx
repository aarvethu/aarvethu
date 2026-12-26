// features/student/digital-id.tsx — Digital Student ID card (ADR-0003).
'use client';
import { useQuery } from '@tanstack/react-query';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn } from '@/components/ui';
import { StudentBadge } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api } from '@/lib/api-client';
import { I } from '@/components/ui/icons';
import { QrCode } from '@/components/ui/qr-code';

interface DigitalStudentID {
  student_name: string;
  student_code: string;
  college: string;
  course: string;
  academic_year: string;
  membership_status: string;
  verify_token: string;
  qr_payload: string;
}

export function DigitalStudentIdCard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-digital-id'],
    queryFn: () => api<DigitalStudentID>('/student/digital-id'),
  });

  if (isLoading) return <LuminaPageShell className="p-6">Loading your student ID…</LuminaPageShell>;
  if (error || !data) {
    return (
      <LuminaPageShell className="space-y-4">
        <StudentCard className="p-6">
          <EmptyState title="Student ID unavailable" description="Sign in as a student to view your Digital Student ID." />
          <div className="mt-4"><Btn size="sm" onClick={() => refetch()}>Try again</Btn></div>
        </StudentCard>
      </LuminaPageShell>
    );
  }

  const active = data.membership_status === 'active';
  return (
    <LuminaPageShell className="space-y-4">
      <StudentCard className="p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>AARVETHU Digital Student ID</p>
            <h1 className="text-2xl font-semibold" style={{ color: T.trust }}>{data.student_name || 'Student'}</h1>
          </div>
          <StudentBadge variant={active ? 'success' : 'info'}>{active ? 'Active member' : 'Not linked'}</StudentBadge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <p className="text-[10px] uppercase tracking-wide" style={{ color: C.muted }}>Student code</p>
            <p className="font-mono text-sm font-semibold" style={{ color: T.ink }}>{data.student_code || '—'}</p>
          </div>
          <div className="rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <p className="text-[10px] uppercase tracking-wide" style={{ color: C.muted }}>College</p>
            <p className="text-sm font-semibold" style={{ color: T.ink }}>{data.college || '—'}</p>
          </div>
          <div className="rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <p className="text-[10px] uppercase tracking-wide" style={{ color: C.muted }}>Course</p>
            <p className="text-sm font-semibold" style={{ color: T.ink }}>{data.course || '—'}</p>
          </div>
          <div className="rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <p className="text-[10px] uppercase tracking-wide" style={{ color: C.muted }}>Academic year</p>
            <p className="text-sm font-semibold" style={{ color: T.ink }}>{data.academic_year || '—'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 rounded-xl p-4" style={{ background: '#F8FAFC' }}>
          <QrCode value={data.qr_payload || data.verify_token || ''} size={112} label="Student ID verification QR code" />
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <I.BadgeCheck size={16} color={T.trust} />
              <p className="text-sm font-semibold" style={{ color: T.ink }}>Verification</p>
            </div>
            <p className="text-[11px]" style={{ color: C.body }}>
              {data.verify_token ? 'Scan to verify this student ID.' : 'Not assigned yet'}
            </p>
          </div>
        </div>
      </StudentCard>
    </LuminaPageShell>
  );
}

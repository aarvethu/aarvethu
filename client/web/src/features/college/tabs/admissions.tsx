// features/college/tabs/admissions.tsx — the Admissions register (WS5).
// Lists the college's admitted/confirmed students with masked phone + a paid
// 100-credit reveal, and exports the register to a real .xlsx via SheetJS.
'use client';
import { useMemo, useState } from 'react';
import { useToast } from '@/lib/toast-context';
import { useCollegeApplications } from '@/features/college/hooks';
import { useRevealCollegeContact } from '@/features/admissions/hooks';
import { Btn, EmptyState } from '@/components/ui';
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
  studentStatusVariant,
} from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { I } from '@/components/ui/icons';
import { STATUS_LABEL, fmtDateShort, maskMobile } from '@/lib/admissions-constants';
import { AdmissionsTrends } from './admissions-trends';

const ADMITTED = new Set(['offer', 'confirmed']);

export function AdmissionsTab() {
  const { notify } = useToast();
  const { data, isLoading, error } = useCollegeApplications();
  const reveal = useRevealCollegeContact();
  const [exporting, setExporting] = useState(false);

  const admitted = useMemo(() => (data?.applications || []).filter((a) => ADMITTED.has(a.status)), [data]);

  const counts = useMemo(
    () => ({
      confirmed: admitted.filter((a) => a.status === 'confirmed').length,
      offers: admitted.filter((a) => a.status === 'offer').length,
      collegeFees: admitted.reduce((sum, a) => sum + (a.application_fee_college || 0), 0),
    }),
    [admitted],
  );

  async function exportXlsx() {
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const rows = admitted.map((a) => ({
        'Application No': a.app_number,
        Student: a.student_name || '',
        Email: a.student_email || '',
        Phone: a.mobile_revealed ? (a.student_mobile || '') : maskMobile(a.student_mobile || ''),
        Course: a.course_name,
        Status: STATUS_LABEL[a.status] || a.status,
        'Admission No': a.admission_number || '',
        'Admitted On': fmtDateShort(a.offer_accepted_at || a.updated_at || a.created_at),
        'App Fee (total)': a.application_fee_amount || 0,
        'App Fee (college)': a.application_fee_college || 0,
        'App Fee (platform)': a.application_fee_platform || 0,
      }));
      const sheet = XLSX.utils.json_to_sheet(rows);
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, 'Admissions');
      XLSX.writeFile(book, `admissions-${new Date().toISOString().slice(0, 10)}.xlsx`);
      notify('Admissions register exported.');
    } catch {
      notify('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
          {[0, 1, 2].map((item) => <StudentSkeleton key={item} className="h-24 rounded-2xl" />)}
        </div>
        <StudentSkeleton className="h-44 rounded-[32px]" />
      </div>
    );
  }

  if (error) {
    return <StudentInlineError>{error instanceof Error ? error.message : 'Unable to load admissions.'}</StudentInlineError>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-lumina-muted-foreground">Enrolled students</p>
          <h2 className="mt-1 text-2xl font-semibold text-lumina-foreground">Admissions</h2>
        </div>
        <Btn
          className="!text-xs"
          disabled={exporting || admitted.length === 0}
          onClick={exportXlsx}
        >
          <I.Download size={15} /> {exporting ? 'Exporting…' : 'Export Excel'}
        </Btn>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <PrimaryStatTile icon={<I.ShieldCheck size={20} />} value={counts.confirmed} label="Confirmed admissions" />
        <PrimaryStatTile icon={<I.CheckCircle size={20} />} value={counts.offers} label="Offers awaiting acceptance" />
        <PrimaryStatTile icon={<I.Wallet size={20} />} value={`₹${counts.collegeFees.toLocaleString('en-IN')}`} label="College app-fee share" />
      </div>

      <AdmissionsTrends applications={data?.applications || []} />

      {reveal.error && (
        <StudentInlineError>
          {reveal.error instanceof Error ? reveal.error.message : 'The contact could not be revealed.'}
        </StudentInlineError>
      )}

      {admitted.length === 0 ? (
        <EmptyState
          title="No admissions yet"
          description="Issue an offer from the Applications tab; accepted students appear here."
          icon={<I.Users size={28} />}
        />
      ) : (
        <div className="space-y-4">
          {admitted.map((a) => (
            <StudentCard key={a.id} className="p-5" hover>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-lumina-foreground">{a.student_name || 'Student'}</h3>
                    <StudentBadge variant={studentStatusVariant(a.status)}>{STATUS_LABEL[a.status] || a.status}</StudentBadge>
                    {a.admission_number && <StudentBadge variant="info">{a.admission_number}</StudentBadge>}
                  </div>
                  <p className="mt-1 text-sm text-lumina-muted-foreground">
                    {a.course_name} · {a.app_number}
                    {a.student_id ? ` · ID ${a.student_id}` : ''}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-lumina-muted-foreground">
                    <span>{a.student_email}</span>
                    {a.student_mobile && <span>· {maskMobile(a.student_mobile)}</span>}
                    {a.mobile_revealed && a.student_mobile ? (
                      <StudentBadge variant="success">{a.student_mobile}</StudentBadge>
                    ) : (
                      <button
                        type="button"
                        className="font-semibold text-lumina-primary underline-offset-2 hover:underline disabled:opacity-60"
                        disabled={reveal.isPending}
                        onClick={() => reveal.mutate(a.id, { onSuccess: () => notify('Contact revealed.') })}
                      >
                        Reveal for 100 credits
                      </button>
                    )}
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs text-lumina-muted-foreground">
                  <p>{fmtDateShort(a.offer_accepted_at || a.updated_at || a.created_at)}</p>
                  {a.application_fee_amount ? (
                    <p className="mt-1">
                      ₹{a.application_fee_college || 0} college · ₹{a.application_fee_platform || 0} platform
                    </p>
                  ) : null}
                </div>
              </div>
            </StudentCard>
          ))}
        </div>
      )}
    </div>
  );
}

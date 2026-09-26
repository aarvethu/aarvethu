// features/college/tabs/admissions.tsx — the Admissions register (WS5).
// Lists the college's CONFIRMED admissions by default; unaccepted offers are
// shown only behind an explicit "Show offers awaiting fee" toggle (user-directed
// fix 2026-09-26 — the register must not present unaccepted offers as
// admissions). Renders 3-up ≥1280px / 4-up ≥1536px like the Applications tab;
// the full applicant detail lives in the shared lazy dialog.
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
import { StudentDetailsDialog } from '@/features/college/student-details-dialog';

export function AdmissionsTab() {
  const { notify } = useToast();
  const { data, isLoading, error } = useCollegeApplications();
  const reveal = useRevealCollegeContact();
  const [exporting, setExporting] = useState(false);
  const [showOffers, setShowOffers] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const all = useMemo(() => data?.applications || [], [data]);
  const admitted = useMemo(() => all.filter((a) => a.status === 'confirmed'), [all]);
  const offers = useMemo(() => all.filter((a) => a.status === 'offer'), [all]);
  const visible = showOffers ? [...admitted, ...offers] : admitted;
  const selectedApp = useMemo(() => all.find((a) => a.id === selected) || null, [all, selected]);

  const counts = useMemo(
    () => ({
      confirmed: admitted.length,
      offers: offers.length,
      collegeFees: admitted.reduce((sum, a) => sum + (a.application_fee_college || 0), 0),
    }),
    [admitted, offers],
  );

  async function exportXlsx() {
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const rows = visible.map((a) => ({
        'Application No': a.app_number,
        'Student code': a.student_code || '',
        Student: a.student_name || '',
        Email: a.student_email || '',
        Phone: a.mobile_revealed ? (a.student_mobile || '') : maskMobile(a.student_mobile || ''),
        Course: a.course_name,
        Status: STATUS_LABEL[a.status] || a.status,
        'Admission No': a.admission_number || '',
        'Admitted On': a.offer_accepted_at ? fmtDateShort(a.offer_accepted_at) : '',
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
          <h2 className="type-h2 mt-1 text-lumina-foreground">Admissions</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn
            size="sm"
            variant={showOffers ? 'outline' : 'solid'}
            onClick={() => setShowOffers((value) => !value)}
          >
            {showOffers ? 'Confirmed only' : `Show offers awaiting fee (${counts.offers})`}
          </Btn>
          <Btn size="sm" disabled={exporting || visible.length === 0} onClick={exportXlsx}>
            <I.Download size={15} /> {exporting ? 'Exporting...' : 'Export Excel'}
          </Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <PrimaryStatTile icon={<I.ShieldCheck size={20} />} value={counts.confirmed} label="Confirmed admissions" />
        <PrimaryStatTile icon={<I.CheckCircle size={20} />} value={counts.offers} label="Offers awaiting fee" />
        <PrimaryStatTile icon={<I.Wallet size={20} />} value={`₹${counts.collegeFees.toLocaleString('en-IN')}`} label="College app-fee share" />
      </div>

      <AdmissionsTrends applications={all} />

      {reveal.error && (
        <StudentInlineError>
          {reveal.error instanceof Error ? reveal.error.message : 'The contact could not be revealed.'}
        </StudentInlineError>
      )}

      {visible.length === 0 ? (
        <EmptyState
          title="No admissions yet"
          description="Issue an offer from the Applications tab; confirmed students appear here."
          icon={<I.Users size={28} />}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((a) => (
            <StudentCard
              key={a.id}
              className="flex min-w-0 cursor-pointer flex-col p-5"
              hover
              onClick={() => setSelected(a.id)}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 truncate text-lg font-semibold text-lumina-foreground">{a.student_name || 'Student'}</h3>
                <StudentBadge variant={studentStatusVariant(a.status)}>{STATUS_LABEL[a.status] || a.status}</StudentBadge>
              </div>
              {a.admission_number && <StudentBadge className="mt-2 self-start" variant="info">{a.admission_number}</StudentBadge>}
              <p className="mt-2 min-w-0 truncate text-sm text-lumina-muted-foreground">
                {a.course_name} · {a.app_number}
              </p>
              {a.student_code && <p className="min-w-0 truncate text-xs text-lumina-muted-foreground">{a.student_code}</p>}
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-lumina-muted-foreground">
                <span className="min-w-0 truncate">{a.student_email}</span>
                {a.mobile_revealed && a.student_mobile ? (
                  <StudentBadge variant="success">{a.student_mobile}</StudentBadge>
                ) : a.student_mobile ? (
                  <>
                    <span>· {maskMobile(a.student_mobile)}</span>
                    <button
                      type="button"
                      className="font-semibold text-lumina-primary underline-offset-2 hover:underline disabled:opacity-60"
                      disabled={reveal.isPending}
                      onClick={(event) => {
                        event.stopPropagation();
                        reveal.mutate(a.id, { onSuccess: () => notify('Contact revealed.') });
                      }}
                    >
                      Reveal 100
                    </button>
                  </>
                ) : null}
              </p>
              <p className="mt-2 text-xs text-lumina-muted-foreground">
                {a.status === 'confirmed'
                  ? a.offer_accepted_at
                    ? `Admitted on ${fmtDateShort(a.offer_accepted_at)}`
                    : 'Admitted (date not recorded)'
                  : 'Offer issued — awaiting admission fee'}
              </p>
              {a.application_fee_amount ? (
                <p className="mt-1 text-xs text-lumina-muted-foreground">
                  ₹{a.application_fee_college || 0} college · ₹{a.application_fee_platform || 0} platform
                </p>
              ) : null}

              <div className="mt-4 border-t border-lumina-border pt-4">
                <Btn size="sm" onClick={() => setSelected(a.id)}>View details</Btn>
              </div>
            </StudentCard>
          ))}
        </div>
      )}

      <StudentDetailsDialog app={selectedApp} open={selected !== null} onClose={() => setSelected(null)} />
    </div>
  );
}
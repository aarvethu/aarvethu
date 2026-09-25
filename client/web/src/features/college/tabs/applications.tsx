// features/college/tabs/applications.tsx — college application review queue.
// The parent college-area owns LuminaPageShell; this tab uses only shared
// Lumina cards, stats, badges, loading, empty, and error primitives (§3.8).
'use client';
import { useMemo, useState } from 'react';
import { useToast } from '@/lib/toast-context';
import { useCollegeApplications, useChangeApplicationStatus } from '@/features/college/hooks';
import { useRevealCollegeContact } from '@/features/admissions/hooks';
import { Btn, EmptyState, Modal, TInput, TSelect } from '@/components/ui';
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

type SortKey = 'latest' | 'oldest' | 'student';

function fmtAgo(value: string): string {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return 'date unavailable';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function ApplicationsTab() {
  const { notify } = useToast();
  const { data, isLoading, error } = useCollegeApplications();
  const change = useChangeApplicationStatus();
  const reveal = useRevealCollegeContact();
  const apps = useMemo(() => data?.applications || [], [data]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('latest');
  const [correctionAppId, setCorrectionAppId] = useState<string | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const [exporting, setExporting] = useState(false);

  const counts = useMemo(
    () => ({
      total: apps.length,
      review: apps.filter((app) => ['submitted', 'under_review', 'correction_required'].includes(app.status)).length,
      shortlisted: apps.filter((app) => app.status === 'shortlisted').length,
      outcomes: apps.filter((app) => ['offer', 'confirmed'].includes(app.status)).length,
    }),
    [apps],
  );

  const visibleApps = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = normalizedQuery
      ? apps.filter((app) =>
          [app.student_name, app.student_email, app.course_name, app.app_number, app.status]
            .filter(Boolean)
            .some((value) => value!.toLowerCase().includes(normalizedQuery)),
        )
      : apps;
    return [...filtered].sort((left, right) => {
      if (sort === 'student') return (left.student_name || '').localeCompare(right.student_name || '');
      const leftTime = new Date(left.created_at).getTime();
      const rightTime = new Date(right.created_at).getTime();
      return sort === 'oldest' ? leftTime - rightTime : rightTime - leftTime;
    });
  }, [apps, query, sort]);

  async function exportXlsx() {
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const rows = visibleApps.map((app) => ({
        'Application No': app.app_number,
        'Student ID': app.student_id || '',
        Student: app.student_name || '',
        Email: app.student_email || '',
        Phone: app.mobile_revealed ? (app.student_mobile || '') : maskMobile(app.student_mobile || ''),
        Course: app.course_name,
        Status: STATUS_LABEL[app.status] || app.status,
        'Payment status': app.payment_status || '',
        'Txn ID': app.payment_txn_id || '',
        'App Fee (total)': app.application_fee_amount || 0,
        'App Fee (college)': app.application_fee_college || 0,
        'App Fee (platform)': app.application_fee_platform || 0,
        Submitted: fmtDateShort(app.created_at),
      }));
      const sheet = XLSX.utils.json_to_sheet(rows);
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, 'Applications');
      XLSX.writeFile(book, `applications-${new Date().toISOString().slice(0, 10)}.xlsx`);
      notify('Applications exported.');
    } catch {
      notify('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  function changeStatus(id: string, status: string, note?: string) {
    change.mutate(
      { id, status, note },
      {
        onSuccess: () => {
          notify(`Application updated to ${STATUS_LABEL[status]}.`);
          setCorrectionAppId(null);
          setCorrectionNote('');
        },
      },
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => <StudentSkeleton key={item} className="h-24 rounded-2xl" />)}
        </div>
        <StudentSkeleton className="h-44 rounded-[32px]" />
        <StudentSkeleton className="h-44 rounded-[32px]" />
      </div>
    );
  }

  if (error) {
    return <StudentInlineError>{error instanceof Error ? error.message : 'Unable to load applications.'}</StudentInlineError>;
  }

  if (apps.length === 0) {
    return (
      <EmptyState
        title="No applications yet"
        description="Share your public profile to get discovered by students."
        icon={<I.File size={28} />}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-lumina-muted-foreground">Admissions pipeline</p>
          <h2 className="mt-1 text-2xl font-semibold text-lumina-foreground">Applications</h2>
        </div>
        <Btn className="!text-xs" disabled={exporting || visibleApps.length === 0} onClick={exportXlsx}>
          <I.Download size={15} /> {exporting ? 'Exporting…' : 'Export Excel'}
        </Btn>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <PrimaryStatTile icon={<I.File size={20} />} value={counts.total} label="Total applications" />
        <PrimaryStatTile icon={<I.Alert size={20} />} value={counts.review} label="Needs review" />
        <PrimaryStatTile icon={<I.Users size={20} />} value={counts.shortlisted} label="Shortlisted" />
        <PrimaryStatTile icon={<I.CheckCircle size={20} />} value={counts.outcomes} label="Offers & admissions" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-lumina-muted-foreground"><I.Search size={15} /></span>
          <TInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search student, course or status…" className="pl-9" />
        </div>
        <TSelect value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="sm:w-auto" aria-label="Sort applications">
          <option value="latest">Latest first</option>
          <option value="oldest">Oldest first</option>
          <option value="student">Student A–Z</option>
        </TSelect>
      </div>

      {change.error && (
        <StudentInlineError>
          {change.error instanceof Error ? change.error.message : 'The application could not be updated.'}
        </StudentInlineError>
      )}
      {reveal.error && (
        <StudentInlineError>
          {reveal.error instanceof Error ? reveal.error.message : 'The contact could not be revealed.'}
        </StudentInlineError>
      )}

      {visibleApps.length === 0 ? (
        <EmptyState title="No matching applications" description="Try a different student, course, or status search." icon={<I.Search size={28} />} />
      ) : (
        <div className="space-y-4">
          {visibleApps.map((app) => {
            const sla = app.sla;
            const absoluteDate = fmtDateShort(app.created_at);
            return (
              <StudentCard key={app.id} className="p-5" hover>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-lumina-foreground">{app.student_name || 'Student'}</h3>
                      <StudentBadge variant={studentStatusVariant(app.status)}>{STATUS_LABEL[app.status] || app.status}</StudentBadge>
                      {sla && (
                        <StudentBadge variant={sla.overdue ? 'danger' : 'warning'}>
                          {sla.overdue ? `SLA overdue · ${sla.hours_elapsed}h` : `${Math.max(0, sla.hours_remaining)}h to review`}
                        </StudentBadge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-lumina-muted-foreground">
                      {app.course_name} · {app.app_number}
                      {app.student_id ? ` · ID ${app.student_id}` : ''}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-lumina-muted-foreground">
                      <span>{app.student_email}</span>
                      {app.mobile_revealed && app.student_mobile ? (
                        <StudentBadge variant="success">{app.student_mobile}</StudentBadge>
                      ) : app.student_mobile ? (
                        <>
                          <span>· {maskMobile(app.student_mobile)}</span>
                          <button
                            type="button"
                            className="font-semibold text-lumina-primary underline-offset-2 hover:underline disabled:opacity-60"
                            disabled={reveal.isPending}
                            onClick={() => reveal.mutate(app.id, { onSuccess: () => notify('Contact revealed.') })}
                          >
                            Reveal for 100 credits
                          </button>
                        </>
                      ) : null}
                      {app.application_fee_amount ? (
                        <span>· ₹{app.application_fee_college || 0} college · ₹{app.application_fee_platform || 0} platform</span>
                      ) : null}
                    </p>
                  </div>
                  <time dateTime={app.created_at} title={absoluteDate} className="shrink-0 text-xs text-lumina-muted-foreground">
                    Submitted {fmtAgo(app.created_at)} · {absoluteDate}
                  </time>
                </div>

                <div className="mt-4 flex flex-col gap-2 border-t border-lumina-border pt-4 sm:flex-row sm:flex-wrap">
                  {app.status === 'submitted' && <Btn className="w-full !text-xs sm:w-auto" disabled={change.isPending} onClick={() => changeStatus(app.id, 'under_review')}>Start review</Btn>}
                  {app.status === 'under_review' && (
                    <>
                      <Btn className="w-full !text-xs sm:w-auto" disabled={change.isPending} onClick={() => changeStatus(app.id, 'shortlisted')}>Shortlist</Btn>
                      <Btn variant="outline" tone="copper" className="w-full !text-xs sm:w-auto" disabled={change.isPending} onClick={() => setCorrectionAppId(app.id)}>Request correction</Btn>
                    </>
                  )}
                  {app.status === 'correction_required' && <Btn className="w-full !text-xs sm:w-auto" disabled={change.isPending} onClick={() => changeStatus(app.id, 'under_review')}>Mark corrected</Btn>}
                  {app.status === 'shortlisted' && <Btn className="w-full !text-xs sm:w-auto" disabled={change.isPending} onClick={() => changeStatus(app.id, 'offer')}>Issue offer</Btn>}
                  {!['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(app.status) && (
                    <Btn variant="outline" tone="danger" className="w-full !text-xs sm:w-auto" disabled={change.isPending} onClick={() => changeStatus(app.id, 'rejected')}>Reject</Btn>
                  )}
                </div>
              </StudentCard>
            );
          })}
        </div>
      )}

      <Modal open={correctionAppId !== null} onClose={() => { setCorrectionAppId(null); setCorrectionNote(''); }} title="Request a correction">
        <label htmlFor="correction-note" className="text-sm font-semibold text-lumina-foreground">What should the student update?</label>
        <textarea
          id="correction-note"
          value={correctionNote}
          onChange={(event) => setCorrectionNote(event.target.value)}
          rows={4}
          maxLength={1000}
          className="aur-input mt-2 w-full rounded-xl px-3 py-2.5 text-sm outline-none"
          placeholder="For example: Please update your 12th percentage."
        />
        <p className="mt-2 text-xs text-lumina-muted-foreground">This reason appears in the student&apos;s timeline and correction banner.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => { setCorrectionAppId(null); setCorrectionNote(''); }}>Cancel</Btn>
          <Btn
            tone="copper"
            disabled={!correctionNote.trim() || change.isPending}
            onClick={() => correctionAppId && changeStatus(correctionAppId, 'correction_required', correctionNote.trim())}
          >
            {change.isPending ? 'Sending…' : 'Send request'}
          </Btn>
        </div>
      </Modal>
    </div>
  );
}

// features/college/tabs/applications.tsx — college application review queue.
// The parent college-area owns LuminaPageShell; this tab uses only shared
// Lumina cards, stats, badges, loading, empty, and error primitives (§3.8).
// Cards render 3-up ≥1280px / 4-up ≥1536px; the full applicant detail lives in
// a lazy "View details" dialog so the card face stays minimal and fast.
'use client';
import { useMemo, useState } from 'react';
import { useToast } from '@/lib/toast-context';
import { useCollegeApplications } from '@/features/college/hooks';
import { useRevealCollegeContact } from '@/features/admissions/hooks';
import { Btn, EmptyState, TInput, TSelect } from '@/components/ui';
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
import { StudentDetailsDialog } from '@/features/college/student-details-dialog';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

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

const STATUS_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'under_review', label: 'Under review' },
  { id: 'correction_required', label: 'Correction' },
  { id: 'shortlisted', label: 'Shortlisted' },
  { id: 'offer', label: 'Offer' },
  { id: 'confirmed', label: 'Confirmed' },
];

export function ApplicationsTab() {
  const reduceMotion = useReducedMotion();
  const { notify } = useToast();
  const { data, isLoading, error } = useCollegeApplications();
  const reveal = useRevealCollegeContact();
  const apps = useMemo(() => data?.applications || [], [data]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('latest');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<string | null>(null);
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
    let filtered = statusFilter === 'all' ? apps : apps.filter((app) => app.status === statusFilter);
    if (normalizedQuery) {
      filtered = filtered.filter((app) =>
        [app.student_name, app.student_email, app.student_code, app.course_name, app.app_number, app.status]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(normalizedQuery)),
      );
    }
    return [...filtered].sort((left, right) => {
      if (sort === 'student') return (left.student_name || '').localeCompare(right.student_name || '');
      const leftTime = new Date(left.created_at).getTime();
      const rightTime = new Date(right.created_at).getTime();
      return sort === 'oldest' ? leftTime - rightTime : rightTime - leftTime;
    });
  }, [apps, query, sort, statusFilter]);

  const selectedApp = useMemo(() => apps.find((app) => app.id === selected) || null, [apps, selected]);

  async function exportXlsx() {
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const rows = visibleApps.map((app) => ({
        'Application No': app.app_number,
        'Student code': app.student_code || '',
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

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => <StudentSkeleton key={item} className="h-24 rounded-2xl" />)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5].map((item) => <StudentSkeleton key={item} className="h-56 rounded-[32px]" />)}
        </div>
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
          <h2 className="type-h2 mt-1 text-lumina-foreground">Applications</h2>
        </div>
        <Btn size="sm" disabled={exporting || visibleApps.length === 0} onClick={exportXlsx}>
          <I.Download size={15} /> {exporting ? 'Exporting...' : 'Export Excel'}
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
          <TInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search student, course or status..." className="pl-9" />
        </div>
        <TSelect value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="sm:w-auto" aria-label="Sort applications">
          <option value="latest">Latest first</option>
          <option value="oldest">Oldest first</option>
          <option value="student">Student A–Z</option>
        </TSelect>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_CHIPS.map((chip) => {
          const count = chip.id === 'all' ? apps.length : apps.filter((app) => app.status === chip.id).length;
          const active = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStatusFilter(chip.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                active ? 'bg-lumina-primary text-white' : 'bg-lumina-secondary text-lumina-muted-foreground hover:text-lumina-foreground'
              }`}
            >
              {chip.label} · {count}
            </button>
          );
        })}
      </div>

      {reveal.error && (
        <StudentInlineError>
          {reveal.error instanceof Error ? reveal.error.message : 'The contact could not be revealed.'}
        </StudentInlineError>
      )}

      {visibleApps.length === 0 ? (
        <EmptyState title="No matching applications" description="Try a different student, course, or status search." icon={<I.Search size={28} />} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          <AnimatePresence initial={false}>
          {visibleApps.map((app) => {
            const sla = app.sla;
            const absoluteDate = fmtDateShort(app.created_at);
            return (
              <motion.div
                key={app.id}
                layout
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 34 }}
                className="min-w-0"
              >
              <StudentCard
                className="flex h-full min-w-0 cursor-pointer flex-col p-5"
                hover
                onClick={() => setSelected(app.id)}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="min-w-0 truncate text-lg font-semibold text-lumina-foreground">
                    {app.student_name || 'Student'}
                  </h3>
                  <StudentBadge variant={studentStatusVariant(app.status)}>
                    {STATUS_LABEL[app.status] || app.status}
                  </StudentBadge>
                </div>
                {sla && (
                  <StudentBadge className="mt-2 self-start" variant={sla.overdue ? 'danger' : 'warning'}>
                    {sla.overdue ? `SLA overdue · ${sla.hours_elapsed}h` : `${Math.max(0, sla.hours_remaining)}h to review`}
                  </StudentBadge>
                )}

                <p className="mt-2 min-w-0 truncate text-sm text-lumina-muted-foreground">
                  {app.course_name} · {app.app_number}
                </p>
                {app.student_code && (
                  <p className="min-w-0 truncate text-xs text-lumina-muted-foreground">{app.student_code}</p>
                )}
                {app.application_fee_amount ? (
                  <p className="mt-1 text-xs text-lumina-muted-foreground">
                    ₹{app.application_fee_college || 0} college · ₹{app.application_fee_platform || 0} platform
                  </p>
                ) : null}

                <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-lumina-muted-foreground">
                  <span className="min-w-0 truncate">{app.student_email}</span>
                  {app.mobile_revealed && app.student_mobile ? (
                    <StudentBadge variant="success">{app.student_mobile}</StudentBadge>
                  ) : app.student_mobile ? (
                    <>
                      <span>· {maskMobile(app.student_mobile)}</span>
                      <button
                        type="button"
                        className="font-semibold text-lumina-primary underline-offset-2 hover:underline disabled:opacity-60"
                        disabled={reveal.isPending}
                        onClick={(event) => {
                          event.stopPropagation();
                          reveal.mutate(app.id, { onSuccess: () => notify('Contact revealed.') });
                        }}
                      >
                        Reveal 100
                      </button>
                    </>
                  ) : null}
                </p>

                <time dateTime={app.created_at} title={absoluteDate} className="mt-2 text-xs text-lumina-muted-foreground">
                  Submitted {fmtAgo(app.created_at)} · {absoluteDate}
                </time>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-lumina-border pt-4">
                  <Btn size="sm" onClick={() => setSelected(app.id)}>View details</Btn>
                  {app.status === 'submitted' && <Btn size="sm" variant="outline" onClick={() => setSelected(app.id)}>Review</Btn>}
                  {app.status === 'shortlisted' && <Btn size="sm" variant="outline" onClick={() => setSelected(app.id)}>Offer</Btn>}
                </div>
              </StudentCard>
              </motion.div>
            );
          })}
          </AnimatePresence>
        </div>
      )}

      <StudentDetailsDialog app={selectedApp} open={selected !== null} onClose={() => setSelected(null)} />
    </div>
  );
}
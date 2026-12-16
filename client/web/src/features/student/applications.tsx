// features/student/applications.tsx — "Track your progress" tracker (doc §6.1i).
// Student applications page body. Header + toolbar (tabs / search / sort) + the
// redesigned StudentApplicationCard list. Tabs are deep-linkable via ?tab=
// (useTabParam, §6.1a) and every count is REAL (filtered from useApplications).
// Deep links: ?tab= (active tab) and ?focus={id} (scrollIntoView + trust ring).
'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { T, C } from '@/lib/tokens';
import { Btn, EmptyState, TInput, TSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { useApplications, type ApplicationListItem } from '@/features/admissions/hooks';
import { APP_TABS, STATUS_GROUP } from '@/lib/admissions-constants';
import { useTabParam } from '@/lib/use-tab-param';
import { useSearchParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import { StudentApplicationCard } from '@/features/student/application-card';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { StudentCard } from '@/components/ui/student-card';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { SlidingTabStrip } from '@/components/ui/sliding-tabs';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useRoleGate } from '@/components/need-login';
import { hasSessionCookie } from '@/lib/session-cookie';
import { useStudentGuide } from '@/features/guide/hooks';

type SortKey = 'latest' | 'oldest' | 'az';

function groupOf(app: ApplicationListItem): string {
  return STATUS_GROUP[app.status] || 'all';
}

export function ApplicationsTracker() {
  const reduceMotion = useReducedMotion();
  const gate = useRoleGate('student');
  const queryEnabled = hasSessionCookie() || gate.user?.role === 'student';
  const router = useRouter();
  const searchParams = useSearchParams();
  const focus = searchParams?.get('focus');
  const autoPay = searchParams?.get('pay') === '1';
  const { data, isLoading } = useApplications(queryEnabled);
  const guide = useStudentGuide(queryEnabled);

  const myApps = useMemo(() => data?.applications || [], [data]);
  const tabIds = APP_TABS.map((t) => t.id);
  const { active, setTab } = useTabParam(tabIds, 'all');

  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('latest');
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const focusRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (focus) {
      const t = setTimeout(() => {
        focusRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 250);
      return () => clearTimeout(t);
    }
  }, [focus]);

  // Real tab counts over the full list.
  // Confirmation closes every competing offer (offer_unavailable). Name them
  // explicitly here so the switch is never silent.
  const switchNotice = useMemo(() => {
    const confirmed = myApps.find((a) => a.status === 'confirmed');
    if (!confirmed) return null;
    const closed = myApps.filter((a) => a.id !== confirmed.id && a.status === 'offer_unavailable');
    if (!closed.length) return null;
    const names = closed.map((a) => `${a.college_name} – ${a.course_name}`);
    return {
      confirmed: `${confirmed.college_name} – ${confirmed.course_name}`,
      names,
      verb: closed.length === 1 ? 'has' : 'have',
    };
  }, [myApps]);

  const counts: Record<string, number> = { all: myApps.length };
  for (const t of APP_TABS) if (t.id !== 'all') counts[t.id] = 0;
  for (const a of myApps) counts[groupOf(a)] = (counts[groupOf(a)] || 0) + 1;

  const filtered = useMemo(() => {
    let list = myApps.filter((a) => (active === 'all' ? true : groupOf(a) === active));
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.college_name.toLowerCase().includes(q) ||
          a.course_name.toLowerCase().includes(q) ||
          a.app_number.toLowerCase().includes(q),
      );
    }
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === 'az') return a.college_name.localeCompare(b.college_name);
      if (sort === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return sorted;
  }, [myApps, active, query, sort]);

  if (!gate.ready && !gate.checking) return gate.gateNode;

  return (
    <StudentPageShell className="space-y-5">
      {/* Header */}
      <div>
        <p
          className="text-[11px] font-bold uppercase tracking-widest"
          style={{ color: C.muted }}
        >
          My Applications
        </p>
        <h1 className="mt-1 text-2xl font-bold text-lumina-foreground sm:text-3xl">
          Track your progress
        </h1>
        <p className="mt-1.5 text-sm text-lumina-muted-foreground">
          Stay on top of all your college applications in one place.
        </p>
      </div>

      {switchNotice && !noticeDismissed && (
        <StudentCard className="border border-green-200 bg-green-50 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-green-800">Offer confirmed</p>
              <p className="mt-1.5 text-sm text-green-900">
                You confirmed <strong>{switchNotice.confirmed}</strong>. {switchNotice.names.join(', ')}{' '}
                {switchNotice.verb} been automatically withdrawn.
              </p>
            </div>
            <Btn variant="outline" onClick={() => setNoticeDismissed(true)}>Dismiss</Btn>
          </div>
        </StudentCard>
      )}

      {guide.data?.enrollment?.stage === 'payment_pending' && (
        <StudentCard className="bg-lumina-warning/10 p-5">
          <p className="text-sm font-bold uppercase tracking-wide">Ready for your review</p>
          <h2 className="mt-1 text-2xl font-semibold">Your guide has completed an application</h2>
          <p className="mt-2 text-sm text-lumina-muted-foreground">Review the application below and complete the existing mock payment step yourself to lock your seat.</p>
          {guide.data.enrollment.active_application_id && (
            <Btn
              className="mt-4"
              onClick={() => router.push(`/applications?focus=${guide.data!.enrollment!.active_application_id}&pay=1`)}
            >
              Review & pay application fee
            </Btn>
          )}
        </StudentCard>
      )}

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <SlidingTabStrip
          ariaLabel="Application status"
          active={active}
          onChange={setTab}
          tabs={APP_TABS.map((t) => ({ id: t.id, label: `${t.label} (${counts[t.id] ?? 0})` }))}
        />
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1 lg:w-64">
            <div className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: C.muted }}>
              <I.Search size={14} />
            </div>
            <TInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search applications…"
              className="pl-9 !py-2 !min-h-[40px]"
            />
          </div>
          <TSelect
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="!py-2 !min-h-[40px] w-full sm:w-auto"
            aria-label="Sort by"
          >
            <option value="latest">Sort by: Latest</option>
            <option value="oldest">Sort by: Oldest</option>
            <option value="az">Sort by: College A–Z</option>
          </TSelect>
        </div>
      </div>

      {/* Content */}
      {gate.checking || isLoading ? (
        <div className="space-y-4">
          <StudentSkeleton className="h-40 rounded-2xl" />
          <StudentSkeleton className="h-40 rounded-2xl" />
        </div>
      ) : filtered.length === 0 ? (
        myApps.length === 0 ? (
          <EmptyState
            title="No applications yet"
            description="Explore colleges and start an application to track its progress here."
            icon={<I.File size={28} />}
            action={
              <Btn tone="trust" onClick={() => router.push('/search')}>
                Explore colleges
              </Btn>
            }
          />
        ) : (
          <StudentCard className="p-8 text-center">
            <p className="text-sm" style={{ color: C.faint }}>
              No applications match this filter.
            </p>
          </StudentCard>
        )
      ) : (
        <div className="space-y-4">
          <AnimatePresence initial={false}>
            {filtered.map((a) => (
              <motion.div
                key={a.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }}
                ref={focus === a.id ? focusRef : undefined}
              >
                <StudentApplicationCard
                  app={a}
                  focused={focus === a.id}
                  autoOpenFee={autoPay && focus === a.id}
                  hasConfirmedElsewhere={myApps.some(
                    (candidate) => candidate.status === 'confirmed' && candidate.id !== a.id,
                  )}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </StudentPageShell>
  );
}

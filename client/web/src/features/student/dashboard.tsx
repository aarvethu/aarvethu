// features/student/dashboard.tsx — student dashboard (role feature module, §6).
//
// Compact post-login dashboard: header row, KPI tiles, then content (§6.1e record in
// docs/client-web-architecture.md). Every number is a REAL count or REAL data from a
// traced endpoint — no fabricated figures:
//
//   Hero            → real first name + time-of-day eyebrow; CTAs → real routes
//   Stat cards      → active apps, saved colleges, offers, profile completeness
//                     (all derived from useStudentProfile / useApplications)
//   Applications    → useApplications() rows with real status pills
//   Recommended     → useColleges({limit:3,sort:'rating'}) real cards + stock
//                     campus photos (lib/campus-photo.ts §6.1e) + heart-save
//   Journey         → progress ring derived from REAL data (no DB table)
//
// Single mutation path: heart-save goes through useToggleSave → api() → server.
'use client';
import { useRouter } from 'next/navigation';
import { T, C } from '@/lib/tokens';
import { Btn, Card, EmptyState } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { FlowGuide } from '@/components/flow-guide';
import { StudentCard } from '@/components/ui/student-card';
import { MyCampusCard, CertificateTracker, ExternalAdmissionsCard } from './my-campus';
import { CAMPUS_MODULES, isCampusModuleEnabled, type CampusModule } from '@/lib/campus-modules';
import { useModuleFlags } from '@/lib/use-module-flags';
import { StudentBadge, StudentSkeleton, studentStatusVariant } from '@/components/ui/student-feedback';
import { PastelStatTile } from '@/components/ui/student-stats';
import { useRoleGate } from '@/components/need-login';
import { hasSessionCookie } from '@/lib/session-cookie';
import { useStudentProfile, useImportantDates } from '@/features/student/hooks';
import { useApplications, type ApplicationListItem, useDrafts } from '@/features/admissions/hooks';
import { STATUS_LABEL } from '@/lib/admissions-constants';
import { profileCompletionPct } from '@/lib/profile-completion';
import { useColleges, type CollegeCard } from '@/hooks/use-colleges';
import { CollegePhotoCard } from '@/components/college-photo-card';


function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ─── Hero band ───────────────────────────────────────────────────────────────

function DashboardHero({
  firstName,
  hasDraft,
  draftCollegeId,
  draftCourseId,
}: {
  firstName: string;
  hasDraft: boolean;
  draftCollegeId?: string;
  draftCourseId?: string;
}) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="type-h1 font-medium" style={{ color: T.ink }}>
        Welcome back, {firstName || 'Student'}
      </h1>
      {hasDraft ? (
        <button
          onClick={() =>
            router.push(`/apply?collegeId=${draftCollegeId}&courseId=${draftCourseId || ''}`)
          }
          className="text-sm font-medium rounded-lg px-5 py-2.5 min-h-[44px] flex items-center gap-2"
          style={{ background: T.action, color: '#fff' }}
        >
          Continue application
          <I.ArrowR size={15} />
        </button>
      ) : (
        <button
          onClick={() => router.push('/search')}
          className="text-sm font-medium rounded-lg px-5 py-2.5 min-h-[44px] flex items-center gap-2"
          style={{ background: T.action, color: '#fff' }}
        >
          Explore colleges
          <I.ArrowR size={15} />
        </button>
      )}
    </div>
  );
}

// ─── Stat cards ──────────────────────────────────────────────────────────────

function StatCards({
  activeApps,
  savedCount,
  offers,
  completion,
}: {
  activeApps: number;
  savedCount: number;
  offers: number;
  completion: number;
}) {
  const router = useRouter();
  const cards: { label: string; value: string; icon: React.ReactNode; tone: 'indigo' | 'teal' | 'violet' | 'orange'; action: string; href: string }[] = [
    { label: 'Active Applications', value: String(activeApps), icon: <I.File size={18} />, tone: 'indigo', action: 'View all', href: '/applications' },
    { label: 'Saved Colleges', value: String(savedCount), icon: <I.Heart size={18} />, tone: 'teal', action: 'Browse', href: '/saved-colleges' },
    { label: 'Offers Received', value: String(offers), icon: <I.Tag size={18} />, tone: 'violet', action: 'View details', href: '/applications' },
    { label: 'Profile Completeness', value: `${completion}%`, icon: <I.PieChart size={18} />, tone: 'orange', action: 'Complete now', href: '/profile?tab=personal' },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {cards.map((c) => (
        <PastelStatTile
          key={c.label}
          tone={c.tone}
          icon={c.icon}
          value={c.value}
          label={c.label}
          action={c.action}
          onClick={() => router.push(c.href)}
        />
      ))}
    </div>
  );
}

// ─── Your Applications ───────────────────────────────────────────────────────

function ApplicationRow({ app }: { app: ApplicationListItem }) {
  const router = useRouter();
  return (
    <button
      onClick={() => router.push(`/applications?focus=${app.id}`)}
      className="w-full text-left px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors rounded-xl border"
      style={{ borderColor: C.border }}
    >
      <div className="min-w-0">
        <p className="font-semibold text-sm truncate" style={{ color: T.ink }}>{app.college_name}</p>
        <p className="text-xs mt-0.5 truncate" style={{ color: C.body }}>{app.course_name}</p>
        <p className="text-[11px] mt-0.5" style={{ color: C.faint }}>{fmtDate(app.created_at)}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <StudentBadge variant={studentStatusVariant(app.status)}>
          {STATUS_LABEL[app.status]}
        </StudentBadge>
        <I.ChevronDown size={14} style={{ transform: 'rotate(-90deg)' }} color={C.faint} />
      </div>
    </button>
  );
}

function ApplicationsCard({ apps }: { apps: ApplicationListItem[] }) {
  const router = useRouter();
  return (
    <StudentCard className="p-1">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="text-lg font-medium" style={{ color: T.ink }}>Your Applications</h2>
        <button onClick={() => router.push('/applications')} className="text-xs font-semibold hover:opacity-80" style={{ color: T.trust }}>
          View all →
        </button>
      </div>
      {apps.length ? (
        <div className="space-y-1.5 px-4 pb-4">
          {apps.slice(0, 4).map((a) => <ApplicationRow key={a.id} app={a} />)}
        </div>
      ) : (
        <EmptyState
          title="No applications yet"
          description="Start an application to track it here."
          icon={<I.File size={28} />}
          action={<Btn tone="trust" className="!text-xs" onClick={() => router.push('/search')}>Explore colleges</Btn>}
        />
      )}
    </StudentCard>
  );
}

// ─── Top-rated colleges ──────────────────────────────────────────────────────

function RecommendedGrid({ colleges }: { colleges: CollegeCard[] }) {
  const router = useRouter();
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-medium" style={{ color: T.ink }}>Top-rated colleges</h2>
        <button onClick={() => router.push('/search')} className="text-xs font-semibold hover:opacity-80" style={{ color: T.trust }}>
          See more →
        </button>
      </div>
      {colleges.length ? (
        <div className="aur-college-grid">
          {colleges.slice(0, 3).map((c) => (
            <CollegePhotoCard key={c.id} college={c} showHeart sizes="(max-width:768px) 100vw, 33vw" />
          ))}
        </div>
      ) : (
        <Card className="p-8 text-center">
          <p className="text-sm" style={{ color: C.faint }}>No colleges to recommend yet.</p>
        </Card>
      )}
    </div>
  );
}

// ─── Your Journey (derived progress ring + checklist) ────────────────────────

function JourneyRing({ pct }: { pct: number }) {
  const r = 26;
  const circ = 2 * Math.PI * r;
  return (
    <div className="relative w-20 h-20">
      <svg viewBox="0 0 64 64" className="w-20 h-20 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke={C.bubble} strokeWidth="7" />
        <circle
          cx="32" cy="32" r={r} fill="none"
          stroke={T.trust} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-sm font-medium" style={{ color: T.trust }}>{pct}%</span>
      </div>
    </div>
  );
}

interface JourneyStep {
  label: string;
  done: boolean;
  href: string;
}

function DeadlinesCard() {
  const { data } = useImportantDates();
  const dates = (data?.important_dates ?? [])
    .filter((d) => !Number.isNaN(new Date(d.due_date).getTime()) && new Date(d.due_date).getTime() >= Date.now() - 86400000)
    .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime())
    .slice(0, 4);
  if (dates.length === 0) return null;
  return (
    <StudentCard className="p-6">
      <h2 className="text-sm font-bold uppercase tracking-wide">Key dates</h2>
      <ul className="mt-3 divide-y divide-lumina-border">
        {dates.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 py-2 text-sm">
            <span className="min-w-0 truncate">
              {d.link ? (
                <a href={d.link} className="underline-offset-2 hover:underline">{d.title}</a>
              ) : d.title}
            </span>
            <span className="shrink-0 text-xs" style={{ color: C.faint }}>{fmtDate(d.due_date)}</span>
          </li>
        ))}
      </ul>
    </StudentCard>
  );
}

function JourneyCard({ steps }: { steps: JourneyStep[] }) {
  const router = useRouter();
  const pct = Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
  return (
    <StudentCard className="p-5">
      <h2 className="text-base font-bold" style={{ color: T.ink }}>Your Journey</h2>
      <p className="text-xs mt-0.5" style={{ color: C.body }}>Track your admission progress</p>
      <div className="flex items-center gap-4 mt-4">
        <JourneyRing pct={pct} />
        <div className="flex-1 space-y-2">
          {steps.map((s) => (
            <button
              key={s.label}
              onClick={() => router.push(s.href)}
              className="w-full flex items-center gap-2 text-left group"
            >
              {s.done ? (
                <I.CheckCircle size={16} color={T.growth} />
              ) : (
                <I.Circle size={16} color={C.muted} />
              )}
              <span
                className={`text-xs ${s.done ? '' : 'font-medium'}`}
                style={{ color: s.done ? C.muted : T.ink, textDecoration: s.done ? 'line-through' : 'none', textDecorationColor: C.muted }}
              >
                {s.label}
              </span>
              <I.ArrowR size={11} color={C.faint} className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          ))}
        </div>
      </div>
    </StudentCard>
  );
}

function CampusModulesCard() {
  const router = useRouter();
  const { data: moduleFlags } = useModuleFlags();
  const iconFor = (m: CampusModule) => I[m.icon];
  return (
    <StudentCard className="p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold" style={{ color: T.ink }}>Student Modules</h2>
        <p className="text-xs mt-0.5" style={{ color: C.body }}>Everything your AARVETHU student account unlocks</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {CAMPUS_MODULES.map((m) => {
          const live = isCampusModuleEnabled(m, moduleFlags);
          const Icon = iconFor(m);
          return (
            <button
              key={m.key}
              type="button"
              disabled={!live}
              onClick={() => live && m.href && router.push(m.href)}
              className={`text-left rounded-2xl border p-3 transition-opacity ${live ? 'hover:opacity-80' : 'cursor-default opacity-60'}`}
              style={{ borderColor: C.border }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-xl p-2 inline-flex" style={{ backgroundColor: C.bubble }}>
                  <Icon size={18} color={live ? T.trust : C.muted} />
                </span>
                {live ? (
                  <I.ChevronRight size={14} color={C.faint} />
                ) : (
                  <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.muted }}>Coming soon</span>
                )}
              </div>
              <p className="text-sm font-semibold mt-2" style={{ color: live ? T.ink : C.body }}>{m.label}</p>
              <p className="text-[11px] mt-0.5" style={{ color: C.faint }}>{m.description}</p>
            </button>
          );
        })}
      </div>
    </StudentCard>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function StudentDashboard() {
  const gate = useRoleGate('student');
  const queryEnabled = hasSessionCookie() || gate.user?.role === 'student';
  const { data: profileData, isLoading: profileLoading } = useStudentProfile(queryEnabled);
  const { data: appsData, isLoading: appsLoading } = useApplications(queryEnabled);
  const { data: recData } = useColleges({ limit: 3, sort: 'rating' });
  const { data: draftData } = useDrafts(queryEnabled);

  const profile = profileData?.profile;
  const myApps = appsData?.applications || [];
  const recommended = recData?.colleges || [];
  const savedCount = profileData?.saved_colleges?.length ?? 0;
  const drafts = draftData?.drafts || [];
  const latestDraft = drafts[0];

  const activeApps = myApps.filter((a) => !['confirmed', 'rejected'].includes(a.status)).length;
  const offers = myApps.filter((a) => a.status === 'offer' || a.status === 'confirmed').length;
  const completion = profileCompletionPct(profile);

  const firstName = gate.user?.name?.split(' ')[0] || '';

  const journeySteps: JourneyStep[] = [
    { label: 'Create your profile', done: !!profile, href: '/profile?tab=personal' },
    { label: 'Add academic details', done: !!(profile?.academic?.tenth && profile?.academic?.twelfth), href: '/profile?tab=academic' },
    { label: 'Explore colleges', done: savedCount > 0, href: '/search' },
    { label: 'Submit an application', done: myApps.length > 0, href: '/search' },
    { label: 'Track your status', done: myApps.some((a) => a.status !== 'submitted'), href: '/applications' },
  ];

  const loading = gate.checking || profileLoading || appsLoading;

  if (!gate.ready && !gate.checking) return gate.gateNode;

  if (loading) {
    return (
      <StudentPageShell className="space-y-4">
        <StudentSkeleton className="h-40 rounded-[32px]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StudentSkeleton className="h-28 rounded-2xl" />
          <StudentSkeleton className="h-28 rounded-2xl" />
          <StudentSkeleton className="h-28 rounded-2xl" />
          <StudentSkeleton className="h-28 rounded-2xl" />
        </div>
      </StudentPageShell>
    );
  }

  return (
    <StudentPageShell className="space-y-6">
      <FlowGuide scene="student" />
      <DashboardHero
        firstName={firstName}
        hasDraft={!!latestDraft}
        draftCollegeId={latestDraft?.college_id}
        draftCourseId={latestDraft?.course_id}
      />

      <StatCards activeApps={activeApps} savedCount={savedCount} offers={offers} completion={completion} />

      {myApps.some((a) => a.status === 'confirmed') ? (
        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          <MyCampusCard applications={myApps} />
          <CertificateTracker applications={myApps} />
        </div>
      ) : (
        <CertificateTracker applications={myApps} />
      )}

      <ExternalAdmissionsCard />

      <CampusModulesCard />

      <div className="grid md:grid-cols-2 lg:grid-cols-8 gap-6">
        <div className="md:col-span-1 lg:col-span-5 space-y-6">
          <ApplicationsCard apps={myApps} />
        </div>
        <div className="md:col-span-1 lg:col-span-3 space-y-6">
          <JourneyCard steps={journeySteps} />
          <DeadlinesCard />
        </div>
      </div>
      <RecommendedGrid colleges={recommended} />
    </StudentPageShell>
  );
}

// features/student/dashboard.tsx — student dashboard (role feature module, §6).
//
// Redesign mirroring the reference dashboard image (§6.1e deviation record in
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
import { MyCampusCard, CertificateTracker } from './my-campus';
import { StudentBadge, StudentSkeleton, studentStatusVariant } from '@/components/ui/student-feedback';
import { PastelStatTile } from '@/components/ui/student-stats';
import { useRoleGate } from '@/components/need-login';
import { hasSessionCookie } from '@/lib/session-cookie';
import { useStudentProfile } from '@/features/student/hooks';
import { useApplications, type ApplicationListItem, useDrafts } from '@/features/admissions/hooks';
import { STATUS_LABEL } from '@/lib/admissions-constants';
import { profileCompletionPct } from '@/lib/profile-completion';
import { useColleges, type CollegeCard } from '@/hooks/use-colleges';
import { CollegePhotoCard } from '@/components/college-photo-card';

const HERO_BG = `url('/images/dashboard-hero.webp')`;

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
    <div
      className="rounded-2xl overflow-hidden relative"
      style={{
        backgroundImage: `${HERO_BG}`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div
        className="px-5 sm:px-8 py-7 sm:py-12 max-w-xl"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(10,16,50,0.88) 0%, rgba(10,16,50,0.6) 55%, rgba(10,16,50,0) 100%)',
        }}
      >
        <h1 className="type-h1" style={{ color: '#fff' }}>
          Welcome back, {firstName || 'Student'}
          <span className="ml-1">👋</span>
        </h1>
        <p className="text-sm mt-2" style={{ color: 'rgba(255,255,255,0.85)' }}>
          Find the right college for a brighter you — pick up where you left off.
        </p>
        <div className="flex flex-wrap gap-3 mt-6">
          <button
            onClick={() => router.push('/search')}
            className="text-sm font-semibold rounded-xl px-5 py-2.5 min-h-[44px] flex items-center gap-2"
            style={{ background: '#fff', color: T.trust }}
          >
            Explore Colleges
            <I.ArrowR size={15} />
          </button>
          {hasDraft ? (
            <button
              onClick={() =>
                router.push(`/apply?collegeId=${draftCollegeId}&courseId=${draftCourseId || ''}`)
              }
              className="text-sm font-semibold rounded-xl px-5 py-2.5 min-h-[44px]"
              style={{ background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.6)' }}
            >
              Continue Application
            </button>
          ) : (
            <button
              onClick={() => router.push('/search')}
              className="text-sm font-semibold rounded-xl px-5 py-2.5 min-h-[44px]"
              style={{ background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.6)' }}
            >
              Browse Categories
            </button>
          )}
        </div>
      </div>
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
        <h2 className="text-lg font-extrabold" style={{ color: T.ink }}>Your Applications</h2>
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
          description="Explore colleges and start an application to see them here."
          icon={<I.File size={28} />}
          action={<Btn tone="trust" className="!text-xs" onClick={() => router.push('/search')}>Explore colleges</Btn>}
        />
      )}
    </StudentCard>
  );
}

// ─── Recommended For You ─────────────────────────────────────────────────────

function RecommendedGrid({ colleges }: { colleges: CollegeCard[] }) {
  const router = useRouter();
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-extrabold" style={{ color: T.ink }}>Recommended For You</h2>
        <button onClick={() => router.push('/search')} className="text-xs font-semibold hover:opacity-80" style={{ color: T.trust }}>
          See more →
        </button>
      </div>
      {colleges.length ? (
        <div className="aur-college-grid lg:max-w-[960px]">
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
        <span className="text-sm font-extrabold" style={{ color: T.trust }}>{pct}%</span>
      </div>
    </div>
  );
}

interface JourneyStep {
  label: string;
  done: boolean;
  href: string;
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

      <div className="grid md:grid-cols-2 gap-6">
        <MyCampusCard applications={myApps} />
        <CertificateTracker applications={myApps} />
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-8 gap-6">
        <div className="md:col-span-1 lg:col-span-5 space-y-6">
          <ApplicationsCard apps={myApps} />
        </div>
        <div className="md:col-span-1 lg:col-span-3 space-y-6">
          <JourneyCard steps={journeySteps} />
        </div>
      </div>
      <RecommendedGrid colleges={recommended} />
    </StudentPageShell>
  );
}

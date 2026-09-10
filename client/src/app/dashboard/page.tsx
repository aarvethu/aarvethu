// Student dashboard — ported from reference StudentArea student-dashboard view
// (lines 744–750). Stat cards, draft-resume banner, quick links, applications
// and saved colleges lists.
'use client';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { T, C } from '@/lib/tokens';
import { Btn, Card, Pill } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { RoleGate } from '@/components/need-login';
import { useStudentProfile, useToggleSave } from '@/features/student/hooks';
import { useApplications, ApplicationListItem, useDraft } from '@/features/admissions/hooks';
import { STATUS_COLOR, STATUS_LABEL, fmtMoney } from '@/lib/admissions-constants';
import { profileCompletionPct } from '@/lib/profile-completion';
import type { CollegeCard as CollegeCardType } from '@/hooks/use-colleges';

function DashboardBody() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: profileData } = useStudentProfile();
  const { data: appsData } = useApplications();
  const toggleSave = useToggleSave();

  const profile = profileData?.profile;
  const myApps = appsData?.applications || [];
  const userName = user?.name || '';

  // Draft for the resume banner (latest draft).
  const { data: draft } = useDraft(undefined, undefined);
  const draftData = draft as { college_id?: string; course_id?: string } | undefined;

  const savedCollegeIds = profileData?.saved_colleges || [];

  // Saved colleges details (parallel queries via useQueries pattern would be
  // needed for a dynamic list; using a light list query here).
  const { data: savedCollegesData } = useQuery<{ colleges: CollegeCardType[] }>({
    queryKey: ['colleges', { limit: 100 }],
    queryFn: () => api(`/colleges?limit=100`),
  });
  const savedColleges = (savedCollegesData?.colleges || []).filter((c) =>
    savedCollegeIds.includes(c.id),
  );

  const activeApps = myApps.filter(
    (a) => !['confirmed', 'rejected'].includes(a.status),
  ).length;
  const offers = myApps.filter(
    (a) => a.status === 'offer' || a.status === 'confirmed',
  ).length;

  return (
    <div className="max-w-6xl mx-auto px-5 py-8">
      <h1 className="text-2xl font-bold" style={{ color: T.midnight }}>
        Welcome back{userName ? `, ${userName.split(' ')[0]}` : ''}
      </h1>

      {/* Resume-draft banner (reference L744 draftKeys) */}
      {draftData?.college_id && (
        <Card
          className="p-4 mt-4 flex items-center justify-between flex-wrap gap-2"
          style={{ background: `${T.copper}14`, borderColor: T.copper }}
        >
          <p className="text-sm font-medium">
            You have a saved application draft.
          </p>
          <Btn
            tone="copper"
            className="!text-xs !py-1.5"
            onClick={() =>
              router.push(
                `/apply?collegeId=${draftData.college_id}&courseId=${draftData.course_id || ''}`,
              )
            }
          >
            Resume application
          </Btn>
        </Card>
      )}

      {/* 4 stat cards */}
      <div className="grid md:grid-cols-4 gap-3 mt-5">
        <Card className="p-4">
          <p className="text-xs" style={{ color: C.body }}>
            Profile
          </p>
          <p className="text-xl font-bold mt-1">{profileCompletionPct(profile)}%</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs" style={{ color: C.body }}>
            Active applications
          </p>
          <p className="text-xl font-bold mt-1">{activeApps}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs" style={{ color: C.body }}>
            Saved colleges
          </p>
          <p className="text-xl font-bold mt-1">{savedCollegeIds.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs" style={{ color: C.body }}>
            Offers received
          </p>
          <p className="text-xl font-bold mt-1">{offers}</p>
        </Card>
      </div>

      {/* Quick links */}
      <div className="grid md:grid-cols-4 gap-3 mt-4">
        {(
          [
            ['Find Colleges', '/search', I.Search],
            ['Compare', '/compare', I.Layers],
            ['Applications', '/applications', I.File],
            ['My Profile', '/profile?tab=personal', I.Users],
          ] as [string, string, (p: { size?: number; color?: string }) => React.ReactElement][]
        ).map(([label, path, Icn]) => (
          <button
            key={path}
            onClick={() => router.push(path)}
            className="rounded-2xl p-4 flex items-center gap-3 text-left"
            style={{ background: '#fff', border: `1px solid ${C.border}` }}
          >
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: `${T.jade}1a` }}
            >
              <Icn size={16} color={T.jade} />
            </div>
            <span className="text-sm font-semibold">{label}</span>
          </button>
        ))}
      </div>

      {/* Applications list */}
      <h2 className="text-lg font-bold mt-8 mb-3" style={{ color: T.midnight }}>
        Your applications
      </h2>
      {myApps.length ? (
        <div className="space-y-2">
          {myApps.map((a: ApplicationListItem) => (
            <Card
              key={a.id}
              className="p-4 flex items-center justify-between cursor-pointer"
              onClick={() => router.push(`/applications?focus=${a.id}`)}
            >
              <div>
                <p className="font-semibold text-sm">{a.college_name}</p>
                <p className="text-xs" style={{ color: C.body }}>
                  {a.course_name}
                </p>
              </div>
              <Pill color={STATUS_COLOR[a.status]}>{STATUS_LABEL[a.status]}</Pill>
            </Card>
          ))}
        </div>
      ) : (
        <p className="text-sm" style={{ color: C.faint }}>
          No applications yet —{' '}
          <button className="underline" onClick={() => router.push('/search')}>
            start exploring colleges
          </button>
          .
        </p>
      )}

      {/* Saved colleges list */}
      {savedColleges.length > 0 && (
        <>
          <h2 className="text-lg font-bold mt-8 mb-3" style={{ color: T.midnight }}>
            Saved colleges
          </h2>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
            {savedColleges.map((c) => (
              <Card key={c.id} className="p-5 flex flex-col gap-3">
                <p className="font-semibold text-sm">{c.name}</p>
                <p className="text-xs flex items-center gap-1" style={{ color: C.body }}>
                  <I.MapPin size={11} />
                  {c.city}, {c.state}
                </p>
                <div className="flex gap-2">
                  <Btn className="flex-1 !text-xs" onClick={() => router.push(`/colleges/${c.id}`)}>
                    View profile
                  </Btn>
                  <button
                    onClick={() => toggleSave.mutate(c.id)}
                    className="rounded-xl px-3 text-xs"
                    style={{ background: T.copper, color: '#fff' }}
                  >
                    Unsave
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <RoleGate role="student">
      <DashboardBody />
    </RoleGate>
  );
}

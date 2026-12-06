// features/student/profile.tsx — student "My Profile" page (redesign §6.1h).
// Image-ditto 12-col layout: a header band, a left rail (avatar, completion
// ring, section nav), a center panel (the active section), and a right rail
// (location, "why this matters", data-safety, support). Reuses the existing
// cascade logic (state→district→city, degree→course from the live course
// taxonomy, college→course),
// the Nominatim GeoLocateButton, profileCompletionPct, and the single
// mutation path (§3.5) via useSavePersonal/Academic/Preferences.
//
// Deliberate honesty deviations (AGENTS.md §3.4), per doc §6.1h:
//   • "Account Settings" replaces "Applications" (which has its own /applications
//     page); it is honest-minimal — email/role/ID/suspended + Log out.
//   • Full name is read-only prefilled from users.name (no name-update endpoint).
//   • No camera/upload badge on the avatar (no photo storage exists — a dead
//     button would be a fake action).
'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { T, C, HERO_BG, SAFE_TOP } from '@/lib/tokens';
import { Btn, Field, TInput, TSelect, SearchSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, studentStatusVariant } from '@/components/ui/student-feedback';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import {
  useStudentProfile,
  useSavePersonal,
  useSaveAcademic,
  useSavePreferences,
  PersonalInfo,
  AcademicInfo,
  PreferenceInfo,
} from '@/features/student/hooks';
import { useCollegeDetail } from '@/hooks/use-college-detail';
import { api } from '@/lib/api-client';
import { INDIA_STATES, DISTRICTS_BY_STATE } from '@/lib/india';
import {
  branchesForDegree, degreesIn, disciplinesIn, useCourseDefinitions,
  type CourseDefinition,
} from '@/hooks/use-course-definitions';
import { profileCompletionPct } from '@/lib/profile-completion';
import { useTabParam } from '@/lib/use-tab-param';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { StudentCard } from '@/components/ui/student-card';
import { KycDocumentsCard } from '@/features/student/kyc-upload';

const SECTIONS = ['personal', 'academic', 'preferences', 'kyc', 'account'] as const;
type Section = (typeof SECTIONS)[number];

const SECTION_META: Record<Section, { label: string; mobileLabel: string; icon: React.ReactNode }> = {
  personal: { label: 'Personal Information', mobileLabel: 'Personal', icon: <I.UserRound size={18} /> },
  academic: { label: 'Academic Information', mobileLabel: 'Academic', icon: <I.GraduationCap size={18} /> },
  preferences: { label: 'Preferences', mobileLabel: 'Preferences', icon: <I.Sliders size={18} /> },
  kyc: { label: 'KYC Documents', mobileLabel: 'KYC', icon: <I.ShieldCheck size={18} /> },
  account: { label: 'Account Settings', mobileLabel: 'Account', icon: <I.Settings size={18} /> },
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function fmtDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const date = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${date}, ${time}`;
}

function CompletionRing({ pct }: { pct: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const filled = (pct / 100) * c;
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke={C.bubble} strokeWidth="7" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke={T.growth}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-lg font-extrabold" style={{ color: T.growth }}>{pct}%</span>
      </div>
    </div>
  );
}

function ProfileBody() {
  const router = useRouter();
  const { user } = useAuth();
  const { notify } = useToast();
  const { active, setTab } = useTabParam(SECTIONS, 'personal');
  const activeMobileTabRef = useRef<HTMLButtonElement>(null);

  const { data: profileData } = useStudentProfile();
  const profile = profileData?.profile;
  const savePersonal = useSavePersonal();
  const saveAcademic = useSaveAcademic();
  const savePreferences = useSavePreferences();

  const [personal, setPersonal] = useState<PersonalInfo>({});
  const [academic, setAcademic] = useState<AcademicInfo>({});
  const [prefs, setPrefs] = useState<PreferenceInfo>({});

  useEffect(() => {
    if (profile) {
      setPersonal(profile.personal || {});
      setAcademic(profile.academic || {});
      setPrefs(profile.preferences || {});
    }
  }, [profile]);

  useEffect(() => {
    activeMobileTabRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }, [active]);

  const completion = profileCompletionPct(profile);
  const missingAcademic = !profile?.academic?.tenth || !profile?.academic?.twelfth;
  const completionHint = missingAcademic
    ? 'Add academic details to get better college recommendations.'
    : 'Looks great! Add preferences to get more tailored recommendations.';

  function save(section: 'personal' | 'academic' | 'preferences') {
    const mutation =
      section === 'personal' ? savePersonal : section === 'academic' ? saveAcademic : savePreferences;
    const data = section === 'personal' ? personal : section === 'academic' ? academic : prefs;
    mutation.mutate(data, {
      onSuccess: () => notify('Profile saved.'),
      onError: (err) => notify(err.message),
    });
  }

  // Verified colleges for the preferred-college cascade.
  const { data: collegesData } = useQuery<{ colleges: Array<{ id: string; name: string; city: string; state: string }> }>({
    queryKey: ['colleges', 'for-prefs'],
    queryFn: () => api(`/colleges?limit=100`),
  });
  const collegeOptions = (collegesData?.colleges || []).map((c) => ({
    value: c.id,
    label: `${c.name} — ${c.city}, ${c.state}`,
  }));

  // Preferred college's courses cascade. The stored value stays the derived
  // course name (migration 086 makes it platform-owned rather than college-typed,
  // so it is now consistent across colleges) — the server never interprets this
  // column, so there is nothing to migrate and no orphan risk.
  const { data: prefCollege } = useCollegeDetail(prefs.college_id || '');
  const prefCourseOptions = ((prefCollege?.courses || []).filter((co) => !co.archived) || []).map(
    (co) => ({ value: co.name, label: `${co.degree} ${co.shortform}` }),
  );

  // The live course taxonomy drives the degree → course cascade below.
  const { data: taxonomy } = useCourseDefinitions();
  const definitions = useMemo(() => taxonomy?.definitions ?? [], [taxonomy]);

  return (
    <StudentPageShell className="space-y-5">
      {/* Header band */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-lumina-foreground">My Profile</h1>
          <p className="mt-0.5 text-sm text-lumina-muted-foreground">
            Manage your details, preferences and account settings.
          </p>
        </div>
        <p className="text-xs font-medium" style={{ color: C.body }}>
          Dashboard <span style={{ color: C.body }}>/</span> Profile
        </p>
      </div>

      {/* Mobile section chips (<lg) — the horizontal chip-strip pattern every
          mobile app uses for section switching (G10). Desktop keeps the left-rail
          vertical nav (hidden below lg). */}
      <div
        className="sticky z-10 -mx-1 rounded-2xl border border-lumina-border bg-lumina-card/95 p-1.5 shadow-sm backdrop-blur lg:hidden"
        style={{ top: `calc(3.75rem + ${SAFE_TOP})` }}
      >
        <div className="aur-tab-strip gap-1" role="tablist" aria-label="Profile sections">
          {SECTIONS.map((s) => {
            const activeSec = active === s;
            return (
              <button
                key={s}
                ref={activeSec ? activeMobileTabRef : undefined}
                type="button"
                role="tab"
                aria-selected={activeSec}
                onClick={() => setTab(s)}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold"
                style={{
                  color: activeSec ? T.trust : C.body,
                  background: activeSec ? `${T.trust}14` : 'transparent',
                  border: activeSec ? `1px solid ${T.trust}33` : '1px solid transparent',
                }}
              >
                <span aria-hidden="true">{SECTION_META[s].icon}</span>
                {SECTION_META[s].mobileLabel}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ═══ Left rail (3 cols) — order 2 on phones (form first), 1 on lg ═══ */}
        <div className="lg:col-span-3 order-2 lg:order-1 space-y-4">
          {/* Avatar + completion two-up on tablet (sm), stacked phone/desktop */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <StudentCard className="p-5 text-center">
              <div
                className="h-20 w-20 rounded-full mx-auto flex items-center justify-center text-white font-extrabold text-2xl"
                style={{ background: HERO_BG, backgroundSize: 'cover' }}
              >
                {initials(user?.name || '')}
              </div>
              <p className="font-bold mt-3" style={{ color: T.ink }}>{user?.name || '—'}</p>
              <p className="text-xs mt-0.5" style={{ color: C.body }}>Student</p>
              <p className="text-xs mt-1 truncate" style={{ color: C.muted }}>{user?.email}</p>
              <p className="text-[11px] mt-1 font-mono font-semibold" style={{ color: T.trust }}>
                ID: {user?.student_id || '—'}
              </p>
            </StudentCard>

            <StudentCard className="p-5 flex gap-3 items-center">
              <CompletionRing pct={completion} />
              <div>
                <p className="font-bold text-sm" style={{ color: T.ink }}>Complete your profile</p>
                <p className="text-xs mt-1" style={{ color: C.body }}>{completionHint}</p>
                <button
                  onClick={() => setTab('academic')}
                  className="text-xs font-semibold mt-2 hover:opacity-80"
                  style={{ color: T.trust }}
                >
                  Go to Academic →
                </button>
              </div>
            </StudentCard>
          </div>

          {/* Section nav — desktop only (<lg uses the chip strip above) */}
          <StudentCard className="p-2 hidden lg:block">
            {SECTIONS.map((s) => {
              const activeSec = active === s;
              return (
                <button
                  key={s}
                  onClick={() => setTab(s)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-left"
                  style={{
                    background: activeSec ? `${T.trust}14` : 'transparent',
                    color: activeSec ? T.trust : T.ink,
                  }}
                >
                  {SECTION_META[s].icon}
                  {SECTION_META[s].label}
                </button>
              );
            })}
          </StudentCard>
        </div>

        {/* ═══ Center panel (6 cols) — order 1 on phones (form first) ═══ */}
        <div className="lg:col-span-6 order-1 lg:order-2">
          {active === 'personal' && (
            <PersonalSection
              userName={user?.name || ''}
              userEmail={user?.email || ''}
              personal={personal}
              setPersonal={setPersonal}
              updatedAt={profile?.personal_updated_at}
              onSave={() => save('personal')}
              onCancel={() => profile && setPersonal(profile.personal || {})}
            />
          )}
          {active === 'academic' && (
            <AcademicSection academic={academic} setAcademic={setAcademic} onSave={() => save('academic')} />
          )}
          {active === 'preferences' && (
            <PreferencesSection
              prefs={prefs}
              setPrefs={setPrefs}
              collegeOptions={collegeOptions}
              prefCourseOptions={prefCourseOptions}
              definitions={definitions}
              onSave={() => save('preferences')}
            />
          )}
          {active === 'kyc' && <KycDocumentsCard />}
          {active === 'account' && <AccountSection />}
        </div>

        {/* ═══ Right rail (3 cols) — order 3; two-up on tablet, stacked desktop ═══ */}
        <div className="lg:col-span-3 order-3">
          <div className="grid sm:grid-cols-2 lg:block lg:space-y-4 gap-4">
            <LocationCard onResolve={(loc) => setPersonal((p) => ({ ...p, ...loc }))} />
            <WhyImportant />
            <DataSafe />
            <NeedHelp />
          </div>
        </div>
      </div>
    </StudentPageShell>
  );
}

// ═══ Personal ═══
function PersonalSection({
  userName,
  userEmail,
  personal,
  setPersonal,
  updatedAt,
  onSave,
  onCancel,
}: {
  userName: string;
  userEmail: string;
  personal: PersonalInfo;
  setPersonal: React.Dispatch<React.SetStateAction<PersonalInfo>>;
  updatedAt?: string;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <StudentCard className="p-5">
      <h2 className="text-lg font-bold" style={{ color: T.ink }}>Personal Information</h2>
      <p className="text-sm mt-0.5" style={{ color: C.body }}>
        This information helps colleges and counselors understand you better.
      </p>

      <div className="grid md:grid-cols-2 gap-3 mt-5">
        <Field label="Full name">
          <TInput value={userName} disabled />
        </Field>
        <Field label="Email address">
          <TInput value={userEmail} disabled className="!bg-white" style={{ background: C.bubble }} />
        </Field>
        <Field label="Date of birth">
          <TInput
            type="date"
            value={personal.dob || ''}
            onChange={(e) => setPersonal({ ...personal, dob: e.target.value })}
          />
        </Field>
        <Field label="Gender (optional)">
          <TSelect
            value={personal.gender || ''}
            onChange={(e) => setPersonal({ ...personal, gender: e.target.value })}
          >
            {['', 'Male', 'Female', 'Other', 'Prefer not to say'].map((g) => (
              <option key={g} value={g}>{g || 'Select'}</option>
            ))}
          </TSelect>
        </Field>
        <div className="md:col-span-2">
          <Field label="Address">
            <TInput
              value={personal.address || ''}
              onChange={(e) => setPersonal({ ...personal, address: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Country">
          <TSelect value="India" disabled>
            <option>India</option>
          </TSelect>
        </Field>
        <Field label="State">
          <SearchSelect
            options={INDIA_STATES.map((s) => ({ value: s, label: s }))}
            value={personal.state}
            onChange={(v) => setPersonal({ ...personal, state: v, district: '', city: '' })}
            placeholder="Search state…"
          />
        </Field>
        <Field label="District">
          {DISTRICTS_BY_STATE[personal.state || ''] ? (
            <SearchSelect
              options={DISTRICTS_BY_STATE[personal.state || ''].map((d) => ({ value: d, label: d }))}
              value={personal.district}
              onChange={(v) => setPersonal({ ...personal, district: v, city: '' })}
              placeholder="Search district…"
              disabled={!personal.state}
              emptyText="No districts available yet."
            />
          ) : (
            <TInput
              value={personal.district || ''}
              disabled={!personal.state}
              onChange={(e) => setPersonal({ ...personal, district: e.target.value })}
              placeholder={personal.state ? 'Type your district' : 'Select a state first'}
            />
          )}
        </Field>
        <Field label="City / Town">
          <TInput
            value={personal.city || ''}
            onChange={(e) => setPersonal({ ...personal, city: e.target.value })}
          />
        </Field>
        <Field label="PIN code">
          <TInput
            value={personal.pin || ''}
            onChange={(e) => setPersonal({ ...personal, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
          />
        </Field>
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap mt-5 pt-4" style={{ borderTop: `1px solid ${C.border}` }}>
        <div className="flex gap-2">
          <Btn tone="trust" onClick={onSave}>Save changes</Btn>
          <Btn variant="outline" tone="trust" onClick={onCancel}>Cancel</Btn>
        </div>
        <p className="text-xs" style={{ color: C.muted }}>
          Last updated: <span className="font-medium" style={{ color: T.ink }}>{fmtDateTime(updatedAt)}</span>
        </p>
      </div>
    </StudentCard>
  );
}

// ═══ Academic ═══
function AcademicSection({
  academic,
  setAcademic,
  onSave,
}: {
  academic: AcademicInfo;
  setAcademic: React.Dispatch<React.SetStateAction<AcademicInfo>>;
  onSave: () => void;
}) {
  return (
    <StudentCard className="p-5">
      <h2 className="text-lg font-bold" style={{ color: T.ink }}>Academic Information</h2>
      <p className="text-sm mt-0.5" style={{ color: C.body }}>
        Add your academic details to get better college recommendations.
      </p>
      <div className="grid md:grid-cols-2 gap-3 mt-5">
        <Field label="10th percentage (%)">
          <TInput
            type="number"
            min={0}
            max={100}
            value={academic.tenth || ''}
            onChange={(e) => setAcademic({ ...academic, tenth: e.target.value })}
          />
        </Field>
        <Field label="10th passing year">
          <TInput
            value={academic.tenth_year || ''}
            onChange={(e) => setAcademic({ ...academic, tenth_year: e.target.value.replace(/\D/g, '').slice(0, 4) })}
          />
        </Field>
        <Field label="12th percentage (%)">
          <TInput
            type="number"
            min={0}
            max={100}
            value={academic.twelfth || ''}
            onChange={(e) => setAcademic({ ...academic, twelfth: e.target.value })}
          />
        </Field>
        <Field label="12th passing year">
          <TInput
            value={academic.twelfth_year || ''}
            onChange={(e) => setAcademic({ ...academic, twelfth_year: e.target.value.replace(/\D/g, '').slice(0, 4) })}
          />
        </Field>
        <Field label="Diploma (if any)">
          <TInput
            value={academic.diploma || ''}
            onChange={(e) => setAcademic({ ...academic, diploma: e.target.value })}
          />
        </Field>
        <Field label="Degree (if any)">
          <TInput
            value={academic.degree || ''}
            onChange={(e) => setAcademic({ ...academic, degree: e.target.value })}
          />
        </Field>
        <Field label="Entrance exam">
          <TInput
            value={academic.entrance_exam || ''}
            onChange={(e) => setAcademic({ ...academic, entrance_exam: e.target.value })}
          />
        </Field>
        <Field label="Entrance exam marks/rank">
          <TInput
            value={academic.marks || ''}
            onChange={(e) => setAcademic({ ...academic, marks: e.target.value })}
          />
        </Field>
      </div>
      <div className="flex items-center justify-between gap-3 flex-wrap mt-5 pt-4" style={{ borderTop: `1px solid ${C.border}` }}>
        <div className="flex gap-2">
          <Btn tone="trust" onClick={onSave}>Save changes</Btn>
          <Btn variant="outline" tone="trust" onClick={onSave}>Cancel</Btn>
        </div>
      </div>
    </StudentCard>
  );
}

// ═══ Preferences ═══
function PreferencesSection({
  prefs,
  setPrefs,
  collegeOptions,
  prefCourseOptions,
  definitions,
  onSave,
}: {
  prefs: PreferenceInfo;
  setPrefs: React.Dispatch<React.SetStateAction<PreferenceInfo>>;
  collegeOptions: { value: string; label: string }[];
  prefCourseOptions: { value: string; label: string }[];
  /** Live taxonomy rows powering the degree → course cascade (migration 086). */
  definitions: CourseDefinition[];
  onSave: () => void;
}) {
  // Discipline → degree → course (migrations 086 + 109). The stored value may
  // predate the discipline column, so an unknown one reads as unset.
  const disciplines = disciplinesIn(definitions);
  const disciplineIsCurrent = !prefs.discipline || disciplines.includes(prefs.discipline);
  const disciplineValue = disciplineIsCurrent ? prefs.discipline : '';
  const degrees = degreesIn(definitions, disciplineValue || undefined);
  const branchOptions = branchesForDegree(definitions, prefs.degree ?? '');
  // A stored preference can name something the catalogue no longer offers (the
  // column predates the taxonomy, so it may hold "Btech" or "Computer Science
  // Engg"). Treat that as unset rather than leaving an option selected that is
  // not in the list — and say so, instead of silently discarding their choice.
  const degreeIsCurrent = !prefs.degree || degrees.includes(prefs.degree);
  const degreeValue = degreeIsCurrent ? prefs.degree : '';
  return (
    <StudentCard className="p-5">
      <h2 className="text-lg font-bold" style={{ color: T.ink }}>Preferences</h2>
      <p className="text-sm mt-0.5" style={{ color: C.body }}>
        Tell us what you&apos;re looking for so we can recommend the right colleges.
      </p>
      <div className="mt-5 space-y-4">
        <div>
          <p className="text-xs font-semibold mb-2" style={{ color: T.trust }}>Academic interest</p>
          <div className="grid md:grid-cols-2 gap-3">
            {/* Discipline → degree → course off the live taxonomy
                (migrations 086 + 109), the same rows the college console and
                the search filters read. */}
            {disciplines.length > 1 && (
              <Field label="Preferred discipline">
                <TSelect
                  value={disciplineValue}
                  onChange={(e) => setPrefs({
                    ...prefs, discipline: e.target.value, degree: '', interest_course: '',
                  })}
                >
                  <option value="">Any discipline</option>
                  {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
                </TSelect>
              </Field>
            )}
            <Field label="Preferred degree">
              <SearchSelect
                options={degrees.map((d) => ({ value: d, label: d }))}
                value={degreeValue}
                onChange={(v) => setPrefs({ ...prefs, degree: v, interest_course: '' })}
                placeholder="Search degree…"
                emptyText="No degrees available yet."
              />
            </Field>
            <Field label="Preferred course/specialization">
              {prefs.degree ? (
                <SearchSelect
                  options={branchOptions.map((b) => ({ value: b, label: b }))}
                  value={prefs.interest_course}
                  onChange={(v) => setPrefs({ ...prefs, interest_course: v })}
                  placeholder="Search course…"
                  emptyText="No courses available under this degree yet."
                />
              ) : (
                <p className="text-xs italic py-2.5" style={{ color: C.faint }}>Select a degree first.</p>
              )}
            </Field>
          </div>
          {prefs.degree && !degreeIsCurrent && (
            <p className="text-xs italic mt-2" style={{ color: C.faint }}>
              We no longer offer {prefs.degree} in our course catalogue — please pick a current degree.
            </p>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold mb-2 pt-2 border-t" style={{ color: T.trust, borderColor: C.border }}>
            A specific college you&apos;re eyeing (optional)
          </p>
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Preferred college">
              <SearchSelect
                options={collegeOptions}
                value={prefs.college_id}
                onChange={(v) => setPrefs({ ...prefs, college_id: v, course: '' })}
                placeholder="Search college…"
                emptyText="No colleges available yet."
              />
            </Field>
            <Field label="Preferred course at that college">
              {prefs.college_id ? (
                <SearchSelect
                  options={prefCourseOptions}
                  value={prefs.course}
                  onChange={(v) => setPrefs({ ...prefs, course: v })}
                  placeholder="Search course…"
                  emptyText="No courses available for this college yet."
                />
              ) : (
                <p className="text-xs italic py-2.5" style={{ color: C.faint }}>Select a college to see available courses.</p>
              )}
            </Field>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold mb-2 pt-2 border-t" style={{ color: T.trust, borderColor: C.border }}>
            Your admission plans
          </p>
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Admission year">
              <TSelect
                value={prefs.admission_year || ''}
                onChange={(e) => setPrefs({ ...prefs, admission_year: e.target.value })}
              >
                <option value="">Select</option>
                {[0, 1, 2, 3].map((n) => {
                  const y = String(new Date().getFullYear() + n);
                  return <option key={y} value={y}>{y}</option>;
                })}
              </TSelect>
            </Field>
            <Field label="Highest qualification">
              <TSelect
                value={prefs.qualification || ''}
                onChange={(e) => setPrefs({ ...prefs, qualification: e.target.value })}
              >
                {['', 'Class 12', 'Diploma', 'Undergraduate', 'Postgraduate'].map((o) => (
                  <option key={o} value={o}>{o || 'Select'}</option>
                ))}
              </TSelect>
            </Field>
            <Field label="Marks in last exam (%)">
              <TInput
                type="number"
                min={0}
                max={100}
                value={prefs.marks || ''}
                onChange={(e) => setPrefs({ ...prefs, marks: e.target.value })}
                placeholder="e.g. 82.5"
              />
            </Field>
            <Field label="Entrance exam (optional)">
              <TInput
                value={prefs.entrance_exam || ''}
                onChange={(e) => setPrefs({ ...prefs, entrance_exam: e.target.value })}
                placeholder="JEE, NEET, KCET…"
              />
            </Field>
            <Field label="Entrance score / rank">
              <TInput
                type="number"
                min={0}
                value={prefs.entrance_score || ''}
                onChange={(e) => setPrefs({ ...prefs, entrance_score: e.target.value })}
              />
            </Field>
            <Field label="Preferred district">
              <TInput
                value={prefs.district || ''}
                onChange={(e) => setPrefs({ ...prefs, district: e.target.value })}
                placeholder="Coimbatore"
              />
            </Field>
            <Field label="Transport needed">
              <TSelect
                value={prefs.transport || ''}
                onChange={(e) => setPrefs({ ...prefs, transport: e.target.value })}
              >
                {['', 'Required', 'Not required', 'No preference'].map((o) => (
                  <option key={o} value={o}>{o || 'Select'}</option>
                ))}
              </TSelect>
            </Field>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-3 pt-2 border-t" style={{ borderColor: C.border }}>
          <Field label="Budget (per year)">
            <TInput value={prefs.budget || ''} onChange={(e) => setPrefs({ ...prefs, budget: e.target.value })} />
          </Field>
          <Field label="Hostel preference">
            <TSelect value={prefs.hostel || ''} onChange={(e) => setPrefs({ ...prefs, hostel: e.target.value })}>
              {['', 'Required', 'Not required', 'No preference'].map((o) => (
                <option key={o} value={o}>{o || 'Select'}</option>
              ))}
            </TSelect>
          </Field>
          <Field label="Placement priority">
            <TSelect value={prefs.placement || ''} onChange={(e) => setPrefs({ ...prefs, placement: e.target.value })}>
              {['', 'Very important', 'Somewhat important', 'Not a priority'].map((o) => (
                <option key={o} value={o}>{o || 'Select'}</option>
              ))}
            </TSelect>
          </Field>
          <Field label="Study mode">
            <TSelect value={prefs.study_mode || 'Full-time'} onChange={(e) => setPrefs({ ...prefs, study_mode: e.target.value })}>
              {['Full-time', 'Part-time', 'Distance'].map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </TSelect>
          </Field>
          <div className="md:col-span-2">
            <Field label="Career interests">
              <TInput value={prefs.career_interests || ''} onChange={(e) => setPrefs({ ...prefs, career_interests: e.target.value })} />
            </Field>
          </div>
          <Field label="Preferred states (comma separated)">
            <TInput
              value={(prefs.states || []).join(', ')}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  states: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                })
              }
              placeholder="Tamil Nadu, Karnataka"
            />
          </Field>
          <Field label="Preferred cities (comma separated)">
            <TInput
              value={(prefs.cities || []).join(', ')}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  cities: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                })
              }
              placeholder="Coimbatore, Chennai"
            />
          </Field>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 flex-wrap mt-5 pt-4" style={{ borderTop: `1px solid ${C.border}` }}>
        <div className="flex gap-2">
          <Btn tone="trust" onClick={onSave}>Save changes</Btn>
          <Btn variant="outline" tone="trust" onClick={onSave}>Cancel</Btn>
        </div>
      </div>
    </StudentCard>
  );
}

// ═══ Account Settings (honest-minimal) ═══
function AccountSection() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const handleLogout = async () => {
    await logout();
    router.push('/');
  };
  const rows: { label: string; value: string }[] = [
    { label: 'Email', value: user?.email || '—' },
    { label: 'Role', value: user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : '—' },
    { label: 'Student ID', value: user?.student_id || '—' },
    { label: 'Account status', value: user?.suspended ? 'Suspended' : 'Active' },
  ];
  return (
    <StudentCard className="p-5">
      <h2 className="text-lg font-bold" style={{ color: T.ink }}>Account Settings</h2>
      <p className="text-sm mt-0.5" style={{ color: C.body }}>
        Your account details and session controls.
      </p>
      <div className="mt-5 space-y-3">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between py-2.5" style={{ borderBottom: `1px solid ${C.border}` }}>
            <span className="text-sm" style={{ color: C.body }}>{r.label}</span>
            <span className="text-sm font-medium" style={{ color: T.ink }}>{r.value}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 pt-4" style={{ borderTop: `1px solid ${C.border}` }}>
        <Btn tone="danger" variant="outline" onClick={handleLogout}>
          <I.LogOut size={14} className="inline mr-1" /> Log out
        </Btn>
      </div>
    </StudentCard>
  );
}

// ═══ Right rail cards ═══
function LocationCard({ onResolve }: { onResolve: (loc: { state: string; district: string; city: string }) => void }) {
  const [status, setStatus] = useState<'idle' | 'locating' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  function locate() {
    if (!navigator.geolocation) {
      setStatus('error');
      setMsg('Geolocation is not supported on this device.');
      return;
    }
    setStatus('locating');
    setMsg('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&zoom=10&addressdetails=1`,
          );
          const data = await res.json();
          const addr = data.address || {};
          const matchedState = INDIA_STATES.find((s) => s.toLowerCase() === String(addr.state || '').toLowerCase());
          const loc = {
            state: matchedState || addr.state || '',
            district: addr.state_district || addr.county || '',
            city: addr.city || addr.town || addr.village || addr.county || '',
          };
          onResolve(loc);
          setStatus('done');
          setMsg('Location detected — review and save below.');
        } catch {
          setStatus('error');
          setMsg('Could not resolve your location automatically.');
        }
      },
      () => {
        setStatus('error');
        setMsg('Location permission denied.');
      },
      { timeout: 10000 },
    );
  }

  return (
    <StudentCard className="p-5">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${T.trust}14`, color: T.trust }}>
          <I.LocateFixed size={18} />
        </span>
        <div>
          <p className="font-bold text-sm" style={{ color: T.ink }}>Use my current location</p>
          <p className="text-xs mt-1" style={{ color: C.body }}>
            Automatically fill your city, state and PIN code.
          </p>
        </div>
      </div>
      <Btn variant="outline" tone="trust" full className="mt-3" onClick={locate} disabled={status === 'locating'}>
        {status === 'locating' ? 'Detecting…' : 'Detect my location'}
      </Btn>
      {msg && <p className="text-xs mt-2" style={{ color: status === 'error' ? C.danger : T.growth }}>{msg}</p>}
    </StudentCard>
  );
}

function WhyImportant() {
  const items = [
    { icon: <I.GraduationCap size={16} />, text: 'Relevant college recommendations' },
    { icon: <I.Zap size={16} />, text: 'Faster application process' },
    { icon: <I.Bell size={16} />, text: 'Stay updated on opportunities' },
  ];
  return (
    <StudentCard className="p-5">
      <p className="font-bold text-sm mb-3" style={{ color: T.ink }}>Why is this important?</p>
      <div className="space-y-3">
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${T.trust}14`, color: T.trust }}>
              {it.icon}
            </span>
            <p className="text-xs" style={{ color: C.body }}>{it.text}</p>
          </div>
        ))}
      </div>
    </StudentCard>
  );
}

function DataSafe() {
  const router = useRouter();
  return (
    <StudentCard className="p-5" style={{ background: 'rgba(0,82,204,0.06)', borderColor: `${T.trust}2e` }}>
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${T.trust}14`, color: T.trust }}>
          <I.BadgeCheck size={18} />
        </span>
        <div>
          <p className="font-bold text-sm" style={{ color: T.ink }}>Your data is safe</p>
          <p className="text-xs mt-1" style={{ color: C.body }}>
            We use industry-standard security measures to protect your information.
          </p>
          <button onClick={() => router.push('/terms')} className="text-xs font-semibold mt-2 hover:opacity-80" style={{ color: T.trust }}>
            Learn more →
          </button>
        </div>
      </div>
    </StudentCard>
  );
}

function NeedHelp() {
  const router = useRouter();
  return (
    <StudentCard className="p-5">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${T.trust}14`, color: T.trust }}>
          <I.Headphones size={18} />
        </span>
        <div>
          <p className="font-bold text-sm" style={{ color: T.ink }}>Need help?</p>
          <p className="text-xs mt-1" style={{ color: C.body }}>
            Have questions? Our support team is here to help.
          </p>
          <Btn variant="outline" tone="trust" className="!text-xs mt-2" onClick={() => router.push('/guidelines')}>
            Contact Support ↗
          </Btn>
        </div>
      </div>
    </StudentCard>
  );
}

export function StudentProfile() {
  return <ProfileBody />;
}

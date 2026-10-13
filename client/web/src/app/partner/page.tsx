// /partner — the public "Partner with us" hub (user-directed 2026-10-13).
//
// The page explains what AARVETHU is and why partners join, then offers four
// partner tracks through one deep-linkable tabbed section (?type=):
//   · college  — the real PartnerRegistrationForm (POST /auth/register role=college)
//   · guide / learning / career — a lightweight interest form that POSTs to the
//     new public /api/partner-requests intake (migration 080), triaged by the
//     Super Admin in the Partner Requests tab.
//
// The college track keeps the real onboarding path (single mutation path §3.5);
// the three lightweight tracks collect demand without creating accounts. All
// composition is the shared public block library (§6.1ar) + Lumina primitives.
'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Btn, Field, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { FeatureGrid, type FeatureItem } from '@/components/marketing/feature-grid';
import { PartnerRegistrationForm } from '@/components/partner-registration-form';
import { EmailOtpField } from '@/components/email-otp-field';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { usePartnerRequest, type PartnerTrack } from '@/hooks/use-partner-request';
import { isEmailShape } from '@/lib/email';

const TRACK_IDS: PartnerTrack[] = ['college', 'guide', 'learning', 'career'];

const WHY: FeatureItem[] = [
  {
    icon: <I.GraduationCap size={20} />,
    title: 'Reach active applicants',
    description: 'Appear in front of students who are already comparing and applying to colleges across India.',
  },
  {
    icon: <I.ShieldCheck size={20} />,
    title: 'Verified trust',
    description: 'Your public listing goes live only once its verified profile fields are complete — and every review is real.',
  },
  {
    icon: <I.Clipboard size={20} />,
    title: 'One review console',
    description: 'Read applications, request corrections and shortlist candidates from a single operations dashboard.',
  },
  {
    icon: <I.TrendingUp size={20} />,
    title: 'Growth, sponsorship & billing',
    description: 'Level-up your placement, sponsor your profile as a paid placement, and track fees and payouts in one place.',
  },
];

const TRACKS: { id: PartnerTrack; label: string; blurb: string; icon: React.ReactNode }[] = [
  {
    id: 'college',
    label: 'College Partner',
    blurb: 'Register your institution, publish courses and seats, and manage applications end to end.',
    icon: <I.Building size={20} />,
  },
  {
    id: 'guide',
    label: 'Student Guide',
    blurb: 'Offer paid guidance to students as an independent consultant and earn AARVETHU Credits.',
    icon: <I.Users size={20} />,
  },
  {
    id: 'learning',
    label: 'Learning Partner',
    blurb: 'Bring your courses, coaching or skilling programs to students who are choosing a path.',
    icon: <I.BookOpen size={20} />,
  },
  {
    id: 'career',
    label: 'Career Partner',
    blurb: 'Connect graduating students with internships, placements and career opportunities.',
    icon: <I.Briefcase size={20} />,
  },
];

const TRACK_CTA_LABEL: Record<PartnerTrack, string> = {
  college: 'College Partner',
  guide: 'Student Guide',
  learning: 'Learning Partner',
  career: 'Career Partner',
};

export default function PartnerPage() {
  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="Partner with us"
        title="Grow with AARVETHU."
        lead="AARVETHU is one transparent platform where students discover, compare, verify and apply to colleges — and where partners reach them with real, verified trust. Choose the track that fits you and tell us a little about yourself."
      />

      <Suspense fallback={null}>
        <PartnerHubBody />
      </Suspense>
    </LuminaPageShell>
  );
}

function PartnerHubBody() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const raw = searchParams.get('type');
  const initial = TRACK_IDS.includes(raw as PartnerTrack) ? (raw as PartnerTrack) : 'college';
  const [track, setTrack] = useState<PartnerTrack>(initial);

  const goToTrack = (t: PartnerTrack) => {
    setTrack(t);
    router.replace(`/partner?type=${t}`, { scroll: false });
    document.getElementById('partner-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <MarketingSection
        eyebrow="Why partner"
        title="What partners get on AARVETHU"
        lead="Every partner — college, guide, learning provider or recruiter — joins the same trusted network."
      >
        <FeatureGrid items={WHY} columns={4} />
      </MarketingSection>

      <MarketingSection
        eyebrow="Tracks"
        title="Four ways to partner"
        lead="Pick one to read what it makes, then jump straight to its form."
      >
        <FeatureGrid
          items={TRACKS.map((t) => ({ icon: t.icon, title: t.label, description: t.blurb }))}
          columns={4}
        />
        <div className="mt-6 flex flex-wrap gap-3">
          {TRACKS.map((t) => (
            <Btn key={t.id} onClick={() => goToTrack(t.id)}>
              {TRACK_CTA_LABEL[t.id]}
            </Btn>
          ))}
        </div>
      </MarketingSection>

      <MarketingSection>
        <div id="partner-form" className="scroll-mt-28">
          <div className="mx-auto mb-5 flex max-w-3xl flex-wrap gap-2">
            {TRACKS.map((t) => (
              <button
                key={t.id}
                onClick={() => goToTrack(t.id)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                  track === t.id
                    ? 'border-lumina-primary bg-lumina-primary text-white'
                    : 'border-lumina-border bg-lumina-card text-lumina-muted-foreground hover:text-lumina-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {track === 'college' ? (
            <PartnerRegistrationForm />
          ) : (
            <LightweightPartnerForm kind={track} onSeeFullGuide={() => router.push('/guide-register')} />
          )}
        </div>
      </MarketingSection>
    </>
  );
}

function LightweightPartnerForm({
  kind,
  onSeeFullGuide,
}: {
  kind: Exclude<PartnerTrack, 'college'>;
  onSeeFullGuide: () => void;
}) {
  const request = usePartnerRequest();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [org, setOrg] = useState('');
  const [website, setWebsite] = useState('');
  const [message, setMessage] = useState('');
  const [trap, setTrap] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const needsOrg = kind === 'learning' || kind === 'career';
  const heading =
    kind === 'guide' ? 'Register interest as a Student Guide' : needsOrg ? 'Register your interest' : 'Tell us about you';

  const submit = () => {
    setError('');
    if (!name.trim()) return setError('Please enter your name.');
    if (!isEmailShape(email)) return setError('Please enter a valid email.');
    if (!emailToken) return setError('Please verify your email before sending.');
    if (phone && !/^[6-9]\d{9}$/.test(phone)) return setError('Enter a valid 10-digit mobile number.');
    if (needsOrg && !org.trim()) return setError('Please enter your organisation name.');
    request.mutate(
      { kind, name, email, phone, org, website, message, trap, emailVerificationToken: emailToken || undefined },
      {
        onSuccess: () => setDone(true),
        onError: (e) => setError(e.message || 'Something went wrong. Please try again.'),
      },
    );
  };

  return (
    <StudentCard className="mx-auto max-w-3xl p-6 md:p-8">
      {done ? (
        <div className="space-y-4 text-center">
          <h2 className="text-2xl font-semibold text-lumina-foreground">Thank you</h2>
          <p className="text-sm leading-relaxed text-lumina-muted-foreground">
            We&apos;ve received your interest. Our partnerships team will reach out to you at{' '}
            <span className="font-medium text-lumina-foreground">{email}</span> shortly.
          </p>
          {kind === 'guide' && (
            <Btn onClick={onSeeFullGuide}>Create your guide account</Btn>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold text-lumina-foreground">{heading}</h2>
          <p className="text-sm leading-relaxed text-lumina-muted-foreground">
            Share a few details and our team will get in touch. No account is created yet.
          </p>
          {error && <StudentInlineError>{error}</StudentInlineError>}
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={needsOrg ? 'Contact name' : 'Your name'} required>
              <TInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </Field>
            <EmailOtpField
              label="Email"
              value={email}
              onChange={setEmail}
              purpose="verify:partner-request"
              onVerified={setEmailToken}
              hint="We verify this so we can reach you"
            />
            <Field label="Mobile number">
              <TInput
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                inputMode="numeric"
                maxLength={10}
                autoComplete="tel"
              />
            </Field>
            {needsOrg && (
              <Field label={kind === 'learning' ? 'Organisation / institute' : 'Organisation'} required>
                <TInput value={org} onChange={(e) => setOrg(e.target.value)} />
              </Field>
            )}
            {needsOrg && (
              <Field label="Website">
                <TInput value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
              </Field>
            )}
            <div className="md:col-span-2">
              <Field label="Message">
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                  placeholder="Tell us what you'd like to offer on AARVETHU."
                />
              </Field>
            </div>
          </div>

          {/* Honeypot: hidden from humans, tempting to bots. Any value => server no-op. */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={trap}
            onChange={(e) => setTrap(e.target.value)}
            className="hidden"
          />

          <Btn full onClick={submit} disabled={request.isPending || !emailToken}>
            {request.isPending ? 'Sending…' : 'Send request'}
          </Btn>
          {kind === 'guide' && (
            <button
              onClick={onSeeFullGuide}
              className="w-full text-center text-sm font-medium text-lumina-primary underline-offset-2 hover:underline"
            >
              Prefer to start now? Create your guide account →
            </button>
          )}
        </div>
      )}
    </StudentCard>
  );
}
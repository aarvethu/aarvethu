// /how-it-works — the standalone, shareable version of the six-step journey that
// until now existed only as a band on the home page and a grid on /about.
//
// The step content is the same six stages the product actually implements
// (discover → compare → verify → apply → track → enrol), so the page cannot
// drift into describing a flow that does not exist. The band's copy on `/` and
// the grid on `/about` are unchanged: this route exists so the journey has an
// indexable URL to link, share and print, which neither of those surfaces can
// offer.
'use client';
import { useRouter } from 'next/navigation';
import { I } from '@/components/ui/icons';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { FeatureGrid, type FeatureItem } from '@/components/marketing/feature-grid';
import { TrustPanel, type TrustProof } from '@/components/marketing/trust-panel';
import { CtaBand } from '@/components/marketing/cta-band';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

// Ordered by the step number, so the rendered order is the journey order.
const STEPS: { step: number; icon: React.ReactNode; title: string; description: string }[] = [
  {
    step: 1,
    icon: <I.Search size={20} />,
    title: 'Discover',
    description:
      'Search a catalog of verified colleges by course, city or state. Every result is a real record, not a paid listing that looks like one.',
  },
  {
    step: 2,
    icon: <I.Columns size={20} />,
    title: 'Compare',
    description:
      'Shortlist up to five colleges and weigh fees, seats, placements and the AARVETHU Score against each other on one screen.',
  },
  {
    step: 3,
    icon: <I.ShieldCheck size={20} />,
    title: 'Verify',
    description:
      'Every seat figure carries its verification status — live, recently verified, or information only. The label is enforced server-side, so it cannot be softened to look better.',
  },
  {
    step: 4,
    icon: <I.Clipboard size={20} />,
    title: 'Apply',
    description:
      'Submit one guided application with document uploads and autosave. You enter your details once; they follow you to every college you apply to.',
  },
  {
    step: 5,
    icon: <I.File size={20} />,
    title: 'Track',
    description:
      'Follow each application through review, correction and decision on a visible timeline. Nothing happens to your application silently.',
  },
  {
    step: 6,
    icon: <I.BadgeCheck size={20} />,
    title: 'Enrol',
    description:
      'Accept an offer and confirm your seat, with the admission fee handled inside the same flow and itemised on your receipt.',
  },
];

const FOR_STUDENTS: FeatureItem[] = [
  {
    icon: <I.Heart size={20} />,
    title: 'Save without a commitment',
    description:
      'Saving a college and building a comparison list cost nothing and ask for nothing.',
  },
  {
    icon: <I.Lock size={20} />,
    title: 'Your contact details stay private',
    description:
      'A college sees a masked mobile number and a college-scoped student code, never your account identity.',
  },
  {
    icon: <I.Wallet size={20} />,
    title: 'Know the fee before you pay',
    description:
      'Each college lists its own application and admission fee. The admission fee is credited to that college in full.',
  },
  {
    icon: <I.Chat size={20} />,
    title: 'Ask a Guide',
    description:
      'Stuck on a choice? Ask a registered Guide a question. Every account starts with free credits.',
  },
];

const FOR_COLLEGES: FeatureItem[] = [
  {
    icon: <I.Building size={20} />,
    title: 'Publish a verified profile',
    description:
      'Courses, fees, seats, hostel, food and placements, all maintained by your admissions desk in one console.',
  },
  {
    icon: <I.Layers size={20} />,
    title: 'Own your admissions pipeline',
    description:
      'Review applications, request corrections and shortlist candidates without waiting on an account manager.',
  },
  {
    icon: <I.Calendar size={20} />,
    title: 'Publish your review timeline',
    description:
      'Your service level is shown on your public profile, so applicants know how long a review takes before they apply.',
  },
  {
    icon: <I.TrendingUp size={20} />,
    title: 'Track growth transparently',
    description:
      'Confirmed admissions and profile completion against admin-defined levels with published benefits.',
  },
];

const TRUST_PROOFS: TrustProof[] = [
  {
    icon: <I.Tag size={18} />,
    title: 'Sponsored placements are labelled',
    description:
      'Paid placements always carry a "Sponsored" label wherever the card renders. A college can buy visibility, never rank.',
  },
  {
    icon: <I.Scale size={18} />,
    title: 'The score is never sold',
    description:
      'The AARVETHU Score is built from published factors. No college can buy a rank or remove a deduction.',
  },
  {
    icon: <I.Lock size={18} />,
    title: 'Data is disclosed, not hoarded',
    description:
      'What we collect, why, who sees it and how long we keep it is published in one Privacy Notice.',
  },
  {
    icon: <I.Info size={18} />,
    title: 'Timelines are commitments',
    description:
      'Review, support, refund and appeal timelines are published, and missing one is something you can hold us to.',
  },
];

export default function HowItWorksPage() {
  const router = useRouter();

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="How it works"
        title="From first search to a confirmed seat, in six steps."
        lead="AARVETHU is an admissions marketplace: students discover and apply, colleges publish and review, and the rules that hold both sides are published rather than negotiated."
      />

      <MarketingSection size="md">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((s) => (
            <div
              key={s.step}
              className="h-full rounded-2xl border border-lumina-border bg-lumina-card p-5"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-lumina-primary/10 text-lumina-primary">
                  {s.icon}
                </span>
                <span className="text-xs font-bold uppercase tracking-widest text-lumina-muted-foreground">
                  Step {s.step}
                </span>
              </div>
              <p className="mt-4 text-base font-semibold text-lumina-foreground">
                {s.title}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-lumina-muted-foreground">
                {s.description}
              </p>
            </div>
          ))}
        </div>
      </MarketingSection>

      <MarketingSection eyebrow="For students" title="What it costs you: nothing, to start.">
        <FeatureGrid items={FOR_STUDENTS} />
      </MarketingSection>

      <MarketingSection eyebrow="For colleges" title="A self-service admissions desk.">
        <FeatureGrid items={FOR_COLLEGES} />
      </MarketingSection>

      <MarketingSection>
        <TrustPanel
          headline="The rules both sides are held to"
          lead="A marketplace only works if its rules are visible to the people it affects. Each of these is enforced in the product, not just promised on this page."
          proofs={TRUST_PROOFS}
        />
      </MarketingSection>

      <MarketingSection>
        <CtaBand
          title="Start at step one"
          lead="Search verified colleges, compare them on the facts, and apply in one guided flow."
          actionLabel="Explore Colleges"
          onAction={() => router.push('/')}
        />
      </MarketingSection>
    </LuminaPageShell>
  );
}
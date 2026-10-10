// About page — assembled from the public block library (§6.1ar):
// PageHero → real StatRow → three FeatureGrid sections → TrustPanel → CtaBand.
// All content colors are Lumina tokens; no inline T/C color styles in page code
// (AGENTS.md §3.8). Copy names a mechanism or a real number — no filler.
'use client';
import { useRouter } from 'next/navigation';
import { DemoTag } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { FeatureGrid, type FeatureItem } from '@/components/marketing/feature-grid';
import { StatRow } from '@/components/marketing/stat-row';
import { TrustPanel, type TrustProof } from '@/components/marketing/trust-panel';
import { CtaBand } from '@/components/marketing/cta-band';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

const STUDENT_FEATURES: FeatureItem[] = [
  {
    icon: <I.Search size={20} />,
    title: 'College discovery',
    description: 'Search verified institutions by course, city or state — every result is a real catalog record.',
  },
  {
    icon: <I.Columns size={20} />,
    title: 'Side-by-side comparison',
    description: 'Shortlist up to five colleges and compare fees, seats and placements on one screen.',
  },
  {
    icon: <I.Clipboard size={20} />,
    title: 'Guided application',
    description: 'One autosaving flow from shortlist to submission — no re-entering the same details twice.',
  },
  {
    icon: <I.File size={20} />,
    title: 'Status tracking',
    description: 'Follow each application through review, correction and decision with a visible timeline.',
  },
  {
    icon: <I.Card size={20} />,
    title: 'Sandbox payments',
    description: 'Pay application and admission fees through the built-in gateway and keep an itemised receipt.',
  },
  {
    icon: <I.Chat size={20} />,
    title: 'Assistant support',
    description: 'Ask the AARVETHU Assistant whenever a step is unclear.',
  },
];

const COLLEGE_FEATURES: FeatureItem[] = [
  {
    icon: <I.Settings size={20} />,
    title: 'Self-service onboarding',
    description: 'Register your institution and build your verified profile without an account manager.',
  },
  {
    icon: <I.Layers size={20} />,
    title: 'Catalog management',
    description: 'Maintain courses, fees, seats and placement records in one dashboard.',
  },
  {
    icon: <I.Clipboard size={20} />,
    title: 'Application review',
    description: 'Review applications, request corrections and shortlist candidates inside the console.',
  },
  {
    icon: <I.Chat size={20} />,
    title: 'Student queries',
    description: 'Answer questions through the platform without exposing personal contact details.',
  },
  {
    icon: <I.BadgeCheck size={20} />,
    title: 'Completion tracking',
    description: 'See exactly which profile fields still gate your public visibility.',
  },
  {
    icon: <I.TrendingUp size={20} />,
    title: 'Growth engine',
    description: 'Track confirmed admissions and profile completion against transparent, admin-defined levels.',
  },
];

const HOW_FEATURES: FeatureItem[] = [
  {
    icon: <I.Search size={20} />,
    title: 'Discover',
    description: 'Browse a catalog of verified colleges with transparent seat and fee data.',
  },
  {
    icon: <I.Columns size={20} />,
    title: 'Compare',
    description: 'Weigh institutions against each other before you commit.',
  },
  {
    icon: <I.ShieldCheck size={20} />,
    title: 'Verify',
    description: 'Every seat figure carries its verification status, never presented as certainty it does not have.',
  },
  {
    icon: <I.Clipboard size={20} />,
    title: 'Apply',
    description: 'Submit one guided application with document uploads and autosave.',
  },
  {
    icon: <I.File size={20} />,
    title: 'Track',
    description: 'Watch every step from under review to a final decision.',
  },
  {
    icon: <I.BadgeCheck size={20} />,
    title: 'Enrol',
    description: 'Confirm your seat with the fee handled inside the same flow.',
  },
];

const TRUST_PROOFS: TrustProof[] = [
  {
    icon: <I.Tag size={18} />,
    title: 'Sponsored placements are labelled',
    description:
      'Paid placements are always marked "Sponsored" wherever their card renders, and may appear first as paid placements. Sponsorship never affects the AARVETHU Score.',
  },
  {
    icon: <I.Scale size={18} />,
    title: 'The AARVETHU Score is never sold',
    description:
      'The score is a transparent, published measure built from fixed factors; colleges cannot buy rank or remove deductions.',
  },
  {
    icon: <I.CheckCircle size={18} />,
    title: 'Verification is explicit',
    description:
      'Every seat status is labelled live, recently verified, or information only — the label is enforced server-side.',
  },
  {
    icon: <I.Lock size={18} />,
    title: 'Student contact stays private',
    description:
      'Colleges see a masked mobile number and a college-scoped student code, never the student account identity.',
  },
];

export default function AboutPage() {
  const router = useRouter();

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="About AARVETHU"
        title="A trusted admissions marketplace for students and colleges."
        lead="Discover, compare, verify and apply to accredited colleges across India — with transparent data and a rule that sponsored listings are always labelled and disclosed."
      />

      <MarketingSection size="md">
        <StatRow />
      </MarketingSection>

      <MarketingSection
        eyebrow="For students"
        title="Everything you need to go from shortlist to seat."
      >
        <FeatureGrid items={STUDENT_FEATURES} />
      </MarketingSection>

      <MarketingSection
        eyebrow="For colleges"
        title="A self-service console for your whole admissions desk."
      >
        <FeatureGrid items={COLLEGE_FEATURES} />
      </MarketingSection>

      <MarketingSection
        eyebrow="How it works"
        title="One connected journey, from search to enrolment."
      >
        <FeatureGrid items={HOW_FEATURES} />
      </MarketingSection>

      <MarketingSection>
        <TrustPanel
          headline="Why AARVETHU is different"
          lead="Most listing sites are funded by whichever college pays the most. AARVETHU's rules are structural — built into how listings, scores and student data are served."
          proofs={TRUST_PROOFS}
          badge={<DemoTag />}
        />
      </MarketingSection>

      <MarketingSection>
        <CtaBand
          title="Start your college journey today"
          lead="Search verified colleges, compare outcomes and apply in one guided flow."
          actionLabel="Explore Colleges"
          onAction={() => router.push('/search')}
        />
      </MarketingSection>
    </LuminaPageShell>
  );
}

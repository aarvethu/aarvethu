// Partner With Us — public route (no RoleGate). Registers a college partner via
// POST /auth/register with role=college — the server creates the draft
// catalog.colleges row + college_representative and links college_id to the user
// (migration 020). On success the partner is redirected to /college/onboarding.
//
// The 19-field form + validation + the real register() mutation live in the
// shared <PartnerRegistrationForm> (components/partner-registration-form.tsx),
// reused by /partner/founding100. This page supplies only the header and the
// §6.1d benefits strip, both assembled from the public block library (§6.1ar).
'use client';
import { I } from '@/components/ui/icons';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { FeatureGrid, type FeatureItem } from '@/components/marketing/feature-grid';
import { PartnerRegistrationForm } from '@/components/partner-registration-form';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

const BENEFITS: FeatureItem[] = [
  {
    icon: <I.GraduationCap size={20} />,
    title: 'Reach active applicants',
    description: 'Appear in front of students who are already comparing and applying to colleges.',
  },
  {
    icon: <I.ShieldCheck size={20} />,
    title: 'A verified profile',
    description: 'Your public listing goes live only once its verified profile fields are complete.',
  },
  {
    icon: <I.Clipboard size={20} />,
    title: 'One review console',
    description: 'Read applications, request corrections and shortlist candidates in a single dashboard.',
  },
];

export default function PartnerPage() {
  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="Partner with us"
        title="Bring your institution to AARVETHU."
        lead="Register your college in minutes and manage courses, seats and applications from one trusted dashboard."
      />

      <MarketingSection size="sm">
        <FeatureGrid items={BENEFITS} />
      </MarketingSection>

      <MarketingSection>
        <PartnerRegistrationForm />
      </MarketingSection>
    </LuminaPageShell>
  );
}

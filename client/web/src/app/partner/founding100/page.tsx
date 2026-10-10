// /partner/founding100 — the temporary "Founding 100+ Partners" campaign page
// (user-directed deviation, see docs/client-web-architecture.md §6.1f). Campaign
// copy only: it reuses the existing authenticated college-registration mutation
// via the shared <PartnerRegistrationForm> — the exact same POST /auth/register
// with role=college as /partner, with the same validation and the same redirect
// to /college/onboarding. No new API, no new database table, no mock submission.
//
// Header is the shared PageHero (campaign variant: the orange temporary-program
// notice rides its slot). See §6.1ar.
'use client';
import { T } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { PartnerRegistrationForm } from '@/components/partner-registration-form';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

export default function Founding100Page() {
  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="Founding 100+ Partners"
        title="Be among the first 100+ institutions on AARVETHU."
        lead="Join as a college partner and establish your place on the platform from day one. Registration is the same college-partner flow as always — no separate sign-up."
      >
        <div
          className="mt-6 flex items-start gap-3 rounded-2xl px-5 py-4"
          style={{ background: `${T.action}14`, border: `1px solid ${T.action}33` }}
        >
          <I.Zap size={18} style={{ color: T.action, marginTop: 2 }} />
          <div>
            <p className="text-sm font-bold text-lumina-foreground">Temporary founding program</p>
            <p className="mt-1 text-xs leading-relaxed text-lumina-muted-foreground">
              The &ldquo;Founding 100+&rdquo; campaign is a limited-time program. Submitting this
              form registers your institution through the standard college-partner flow;
              founding placement is confirmed as the campaign finalizes its partner list.
            </p>
          </div>
        </div>
      </PageHero>

      <MarketingSection>
        <PartnerRegistrationForm submitLabel="Join as a Founding Partner" />
      </MarketingSection>
    </LuminaPageShell>
  );
}

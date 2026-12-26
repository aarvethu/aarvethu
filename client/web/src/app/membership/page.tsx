'use client';
// /membership — the confirmed-student membership and partner plans (v4 §14).
//
// Public explanation page; activation itself happens on the authenticated
// dashboard once an admission is verified. No payment is collected here.

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { EdButton, EdContainer, EdHeading } from '@/components/editorial/kit';
import { I } from '@/components/ui/icons';
import { api } from '@/lib/api-client';

type PublicPricing = {
  guide_free_leads_per_month: number;
  credit_validity_days: number;
  cancellation_refund_pct: number;
  min_credit_purchase: number;
  application_service_charge: number;
  confirmed_admission_charge: number;
  ad_click_prices: Record<string, number>;
  lead_credit_tiers: Record<string, number>;
};

const AD_LABELS: Record<string, string> = {
  sponsored_search: 'Sponsored search',
  course_promotion: 'Course promotion',
  regional_promotion: 'Regional promotion',
  homepage_featured: 'Homepage featured',
  premium_homepage_banner: 'Premium homepage banner',
};

const TIER_LABELS: Record<string, string> = {
  standard: 'Standard',
  high_intent: 'High intent',
  exclusive: 'Exclusive',
  priority_exclusive: 'Priority exclusive',
};

export default function MembershipPage() {
  const router = useRouter();
  const pricingQuery = useQuery({
    queryKey: ['public-pricing'],
    queryFn: () => api<{ pricing: PublicPricing }>('/legal/pricing'),
  });
  const pricing = pricingQuery.data?.pricing;
  const guidePlans = pricing
    ? [
        { plan: 'Free leads each month', price: `${pricing.guide_free_leads_per_month} leads`, detail: 'Included for guides' },
        { plan: 'Credit validity', price: `${pricing.credit_validity_days} days`, detail: `Refund ${pricing.cancellation_refund_pct}% on cancellation` },
      ]
    : [];
  const adRates = pricing
    ? Object.entries(pricing.ad_click_prices).map(([k, v]) => [AD_LABELS[k] ?? k, `₹${v} / click`] as [string, string])
    : [];
  const leadRates = pricing
    ? Object.entries(pricing.lead_credit_tiers).map(([k, v]) => [TIER_LABELS[k] ?? k, `₹${v}`] as [string, string])
    : [];

  return (
    <>
      <EdHeading
        label="Membership"
        title="Free once your admission is verified."
        lead="Students never pay for membership. Partners subscribe to work with them."
      >
        <EdButton onClick={() => router.push('/login?tab=student')}>Student sign in</EdButton>
      </EdHeading>

      <section className="py-10 md:py-14">
        <EdContainer className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold leading-tight text-ed-ink">
              A free record of your verified admission.
            </h2>
            <p className="mt-3 max-w-md text-ed-body">
              When a direct or external admission is verified, AARVETHU records a free student
              membership on your account. No membership card is issued today and no paid benefit is
              attached to it.
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              {[
                ['Cost', 'Free for students'],
                ['Recorded when', 'An admission is verified'],
                ['Status', 'Shown on your dashboard'],
                ['Benefits', 'Not yet published'],
              ].map(([term, value]) => (
                <div key={term}>
                  <dt className="text-xs text-ed-muted">{term}</dt>
                  <dd className="font-medium text-ed-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <EdButton
              variant="secondary"
              className="mt-6"
              onClick={() => router.push('/dashboard')}
            >
              Check my status
            </EdButton>
          </div>

          <div className="relative mx-auto w-full max-w-md p-3">
            <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-ed-peach" aria-hidden />
            <div className="relative rounded-2xl bg-ed-ink p-6 text-ed-paper shadow-lg">
              <div className="flex items-start justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ed-paper/60">
                  AARVETHU
                </p>
                <I.ShieldCheck size={22} className="text-ed-mint" />
              </div>
              <p className="mt-8 text-xs uppercase tracking-widest text-ed-paper/60">
                Student membership
              </p>
              <p className="mt-1 text-2xl font-bold">Recorded on verified admission</p>
              <div className="mt-6 flex items-end justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-ed-paper/50">Cost</p>
                  <p className="text-sm font-medium">Free</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-widest text-ed-paper/50">Benefits</p>
                  <p className="text-sm font-medium">Not yet published</p>
                </div>
              </div>
            </div>
          </div>
        </EdContainer>
      </section>

      <section className="border-y border-ed-line bg-ed-sand/50 py-10 md:py-14">
        <EdContainer>
          <h2 className="text-2xl font-bold text-ed-ink">What membership means today</h2>
          <p className="mt-3 max-w-2xl text-ed-body">
            A verified membership is a free record on your student account: your admission status
            appears on your dashboard. Other student modules described in the product roadmap are
            not live yet and are not part of any purchase or free offer.
          </p>
          <p className="mt-5 text-sm text-ed-body">
            Internships and placements are not guaranteed. Selection is the company&apos;s decision.
          </p>
        </EdContainer>
      </section>

      <section className="py-10 md:py-14">
        <EdContainer>
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <div>
              <h2 className="text-2xl font-bold text-ed-ink">Partner plans</h2>
              <p className="mt-1 text-sm text-ed-body">
                Launch rates. Pay in AARVETHU Credits; no direct bank transfer.
              </p>
            </div>
            <EdButton variant="secondary" onClick={() => router.push('/partner')}>
              Apply as a partner
            </EdButton>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-ed-line bg-ed-paper p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ed-muted">Guides</h3>
              <ul className="mt-3 divide-y divide-ed-line">
                {guidePlans.map((row) => (
                  <li key={row.plan} className="flex items-center justify-between gap-3 py-3">
                    <span>
                      <span className="block text-sm font-semibold text-ed-ink">{row.plan}</span>
                      <span className="block text-xs text-ed-muted">{row.detail}</span>
                    </span>
                    <span className="text-sm font-bold tabular-nums text-ed-ink">{row.price}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-ed-line bg-ed-paper p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-ed-muted">
                Placement and advertising
              </h3>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {adRates.map(([label, rate]) => (
                  <li key={label} className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-ed-body">{label}</span>
                    <span className="font-semibold tabular-nums text-ed-ink">{rate}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-ed-line bg-ed-paper">
            <table className="w-full text-left text-sm">
              <caption className="border-b border-ed-line px-3 py-3 text-left text-sm font-semibold text-ed-ink sm:px-5">
                Qualified lead rates
              </caption>
              <thead className="bg-ed-cream text-xs uppercase tracking-wide text-ed-muted">
                <tr>
                  <th scope="col" className="px-3 py-3 font-semibold sm:px-5">Tier</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold sm:px-5">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-line">
                {leadRates.map(([tier, price]) => (
                  <tr key={tier}>
                    <th scope="row" className="px-3 py-3 font-medium text-ed-ink sm:px-5">{tier}</th>
                    <td className="px-3 py-3 text-right tabular-nums text-ed-body sm:px-5">{price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-xs text-ed-muted">
            Deducted once per authorised qualified lead. Repeated contact with the same student is
            not charged again.
          </p>
        </EdContainer>
      </section>

      <section className="border-t border-ed-line bg-ed-cream py-10">
        <EdContainer className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-ed-ink">₹250 application service charge</h2>
            <p className="mt-1 text-sm text-ed-body">
              Deducted from the college&apos;s own application fee when a student pays it — the
              student pays the college&apos;s listed fee only. Non-refundable after delivery; duplicate, failed or
              statutory cases are refunded.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <EdButton variant="secondary" onClick={() => router.push('/fees')}>
              Fees
            </EdButton>
            <EdButton variant="secondary" onClick={() => router.push('/refund-policy')}>
              Refund policy
            </EdButton>
          </div>
        </EdContainer>
      </section>
    </>
  );
}

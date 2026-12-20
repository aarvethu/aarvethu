'use client';
// /membership — the confirmed-student membership and partner plans (v4 §14).
//
// Public explanation page; activation itself happens on the authenticated
// dashboard once an admission is verified. No payment is collected here.

import { useRouter } from 'next/navigation';
import { EdButton, EdContainer, EdHeading } from '@/components/editorial/kit';
import { I } from '@/components/ui/icons';

const MODULES: { icon: keyof typeof I; label: string; note: string }[] = [
  { icon: 'GraduationCap', label: 'My admission', note: 'Status, reference and evidence' },
  { icon: 'BookOpen', label: 'Learning hub', note: 'Courses matched to your year' },
  { icon: 'Briefcase', label: 'Career hub', note: 'Internships and openings' },
  { icon: 'Award', label: 'My benefits', note: 'Scholarships and offers' },
  { icon: 'BadgeCheck', label: 'My certificates', note: 'Issued and publicly checkable' },
  { icon: 'UserRound', label: 'Career profile', note: 'Résumé, skills and portfolio' },
  { icon: 'Send', label: 'Requests', note: 'Support tickets and follow-ups' },
  { icon: 'Bell', label: 'Notifications', note: 'Deadlines and updates' },
  { icon: 'Headphones', label: 'Support', note: 'Named grievance officer' },
];

const GUIDE_PLANS = [
  { plan: 'Guide membership', price: '₹999 / month', detail: 'Monthly' },
  { plan: 'Guide CRM', price: '₹2,499 / quarter', detail: 'Optional team plan' },
];

const AD_RATES = [
  ['College profile', '₹300 / day'],
  ['Regional college placement', '₹500 / day'],
  ['Homepage premium', '₹500 / day'],
  ['Guide profile', '₹200 / day'],
  ['Learning course', '₹200 / day'],
  ['Learning partner', '₹300 / day'],
  ['Career opportunity', '₹200 / day'],
  ['Career company', '₹300 / day'],
];

const LEAD_RATES = [
  ['College', '₹150', '₹250', '₹300'],
  ['Guide', '₹100', '₹100', '₹100'],
  ['Learning partner', '₹150', '₹250', '₹300'],
  ['Career partner', '₹150', '₹250', '₹300'],
];

export default function MembershipPage() {
  const router = useRouter();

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
              One card. Admission to career.
            </h2>
            <p className="mt-3 max-w-md text-ed-body">
              Your membership starts after a direct or external admission is verified. It keeps
              your Student ID and adds a public-safe certificate alias.
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              {[
                ['Student ID', 'Permanent, unchanged'],
                ['Membership ID', 'Issued on activation'],
                ['Certificate alias', 'Safe to share publicly'],
                ['Validity', 'Through your course'],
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

          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -right-3 -top-3 h-24 w-24 rounded-full bg-ed-peach" aria-hidden />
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
              <p className="mt-1 text-2xl font-bold tabular-nums">ARV-MEM-••••-••••</p>
              <div className="mt-6 flex items-end justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-ed-paper/50">Holder</p>
                  <p className="text-sm font-medium">Your name</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-widest text-ed-paper/50">Valid</p>
                  <p className="text-sm font-medium tabular-nums">Course duration</p>
                </div>
              </div>
            </div>
          </div>
        </EdContainer>
      </section>

      <section className="border-y border-ed-line bg-ed-sand/50 py-10 md:py-14">
        <EdContainer>
          <h2 className="text-2xl font-bold text-ed-ink">What opens after activation</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map(({ icon, label, note }) => {
              const Icon = I[icon];
              return (
                <li
                  key={label}
                  className="flex items-start gap-3 rounded-2xl border border-ed-line bg-ed-paper p-4"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ed-sky text-ed-blue">
                    <Icon size={20} />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-ed-ink">{label}</span>
                    <span className="mt-0.5 block text-xs text-ed-muted">{note}</span>
                  </span>
                </li>
              );
            })}
          </ul>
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
                {GUIDE_PLANS.map((row) => (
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
                {AD_RATES.map(([label, rate]) => (
                  <li key={label} className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-ed-body">{label}</span>
                    <span className="font-semibold tabular-nums text-ed-ink">{rate}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-ed-line bg-ed-paper">
            <table className="w-full text-left text-sm">
              <caption className="border-b border-ed-line px-5 py-3 text-left text-sm font-semibold text-ed-ink">
                Qualified lead rates
              </caption>
              <thead className="bg-ed-cream text-xs uppercase tracking-wide text-ed-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Partner</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Standard</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Priority</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Premium</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-line">
                {LEAD_RATES.map(([partner, standard, priority, premium]) => (
                  <tr key={partner}>
                    <th scope="row" className="px-5 py-3 font-medium text-ed-ink">{partner}</th>
                    <td className="px-5 py-3 text-right tabular-nums text-ed-body">{standard}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-ed-body">{priority}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-ed-body">{premium}</td>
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

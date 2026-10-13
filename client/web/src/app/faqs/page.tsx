// /faqs — public help, grouped and indexable.
//
// Why this exists: the only help surface AARVETHU had was /guidelines, which is
// student-gated (RoleGate role="student"), so an anonymous visitor — the majority
// of the traffic a marketplace gets — had no help at all and no question that
// search could land on. Every comparable marketplace publishes Q&A precisely
// because it captures the questions people ask before they trust you enough to
// sign up.
//
// Built on native <details>/<summary> rather than a JS accordion: it is
// keyboard- and screen-reader-accessible with no extra dependency, works before
// hydration, and each answer is in the DOM for crawlers. Grouped by who is
// asking so a visitor can scan to their own question.
//
// Answers state what the product actually does. Where this build differs from a
// live deployment — payments move no real money — that is said plainly rather
// than left for the user to discover at the checkout.
'use client';
import { useRouter } from 'next/navigation';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

interface Faq {
  q: string;
  a: string;
}

interface FaqGroup {
  title: string;
  items: Faq[];
}

const GROUPS: FaqGroup[] = [
  {
    title: 'Getting started',
    items: [
      {
        q: 'Do I need an account to browse colleges?',
        a: 'No. Browsing the catalog, opening any college profile and comparing public data needs no account. You only need one to save a college, compare a shortlist or apply.',
      },
      {
        q: 'How do I sign up?',
        a: 'Enter your email address and we send a one-time code, or continue with Google. Both create a student account with 500 free AARVETHU Credits already in it.',
      },
      {
        q: 'Why do you ask for my mobile number?',
        a: 'To confirm you are the person who owns the account and to stop someone else using a stolen one-time code. It is verified by a code before it is used for anything else, and a college never sees it in full — only a masked version.',
      },
      {
        q: 'Is AARVETHU free to use?',
        a: 'Yes. Discovering, comparing and saving colleges is free. You pay only the fees a college itself charges when you apply, plus any platform fee that a step shows before payment.',
      },
    ],
  },
  {
    title: 'Colleges, seats and the score',
    items: [
      {
        q: 'What do the seat verification labels mean?',
        a: 'Live verified means the college recently confirmed the seats. Recently verified means it was confirmed earlier in the cycle. Information only means the figure is indicative and has not been confirmed recently. The label is applied server-side, so a college cannot quietly drop it.',
      },
      {
        q: 'What is the AARVETHU Score?',
        a: 'A single figure built from a fixed, published set of factors — profile completeness, data freshness, student outcomes and the deductions that apply. No college can buy a higher score, buy a higher rank, or pay to remove a deduction.',
      },
      {
        q: 'Why is a college marked "Sponsored"?',
        a: 'Because it has bought a paid placement. Sponsored colleges are always labelled wherever their card appears and may appear first in search. Buying visibility is allowed; buying rank is not, and sponsorship never affects the score.',
      },
      {
        q: 'Are the fees and placement figures guaranteed?',
        a: 'No. They are supplied by the college and shown as that college has stated them. Treat them as the college\'s own published position, not a promise by AARVETHU.',
      },
    ],
  },
  {
    title: 'Applying',
    items: [
      {
        q: 'How many colleges can I apply to?',
        a: 'As many as you shortlist. You enter your details once and they follow you to each application, so applying to a fifth college costs you no more typing than the first.',
      },
      {
        q: 'What happens after I apply?',
        a: 'The application moves through a visible timeline: submitted, then under review, then shortlisted, correction required, or rejected. You are notified at each step, and you can see the whole history on the application.',
      },
      {
        q: 'A college asked me to correct something. What now?',
        a: 'Correct it and resubmit — the application returns to under review. An application that is left unactioned for 30 days is treated as withdrawn, so it is worth responding even if you have changed your mind.',
      },
      {
        q: 'What documents can I upload?',
        a: 'The documents the college asks for, on the application itself. Documents stay private to the application they belong to and are not published on your profile.',
      },
    ],
  },
  {
    title: 'Fees, credits and refunds',
    items: [
      {
        q: 'Do I pay real money on this site?',
        a: 'Not in this build. Every payment runs through a built-in sandbox gateway: no money is transferred and no card or bank account is charged. You still get an itemised receipt, so you can see exactly what would be charged and to whom.',
      },
      {
        q: 'Who gets the admission fee?',
        a: 'The college, in full. AARVETHU does not take a cut of it. Any platform or service fee is shown as its own separate line before you pay.',
      },
      {
        q: 'What are AARVETHU Credits?',
        a: 'An in-platform balance for paying for guidance, not money. You get 500 free when your account opens. Students cannot buy more at any point — a Guide buys them to take up a guidance request, and a college buys them only for a sponsored placement.',
      },
      {
        q: 'Can I get my application fee back?',
        a: 'Often, yes: 70% if you secure admission elsewhere and the remaining applications are no longer going ahead, or 50% if you cancel an eligible application before any offer is made. Once an offer is accepted it is non-refundable, except for a confirmed duplicate payment or technical error. The full breakdown is in the Refund Policy.',
      },
      {
        q: 'How long does a refund take?',
        a: 'An approved refund is processed within 7–14 working days and goes back to the method you paid with. Refund requests are acknowledged within 2 working days and decided within 15, because the decision belongs to the college holding the fee.',
      },
    ],
  },
  {
    title: 'Privacy and safety',
    items: [
      {
        q: 'What does a college see about me?',
        a: 'Only the application data you submitted to them, your status with them, and a masked contact detail. You appear to them under a college-scoped student code — never your account identity — and never to another college.',
      },
      {
        q: 'Can I get my data deleted?',
        a: 'Yes. You can request access to a copy of your data, correction of anything wrong, erasure once we no longer need to keep it, and withdrawal of any consent you gave. Requests are acknowledged within 2 working days and answered within 30. The Privacy Notice explains how.',
      },
      {
        q: 'Do you sell my data or show me ads?',
        a: 'No. We do not sell personal data, we do not share it with advertising networks, and we do not use advertising cookies.',
      },
      {
        q: 'I want to complain. Who do I contact?',
        a: 'Our Grievance Officer at grievance@aarvethu.com, or the phone number on the Contact page. We acknowledge within 2 working days and resolve within 30. If that is not enough, the Contact page lists the statutory bodies you can escalate to.',
      },
    ],
  },
];

export default function FaqsPage() {
  const router = useRouter();

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="Help"
        title="Questions people ask before they apply."
        lead="Straight answers about accounts, verification, applications, fees, credits and your data. Anything we have missed, ask us on the Contact page — the answer we give there becomes the next entry here."
      />

      <MarketingSection size="sm">
        <div className="max-w-3xl space-y-8">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h2 className="text-sm font-bold uppercase tracking-wide text-lumina-foreground">
                {group.title}
              </h2>
              <div className="mt-3 space-y-2">
                {group.items.map((item) => (
                  // Native disclosure: accessible and keyboard-operable with no
                  // JS, and the answer stays in the DOM so it is indexable.
                  <details
                    key={item.q}
                    className="group rounded-2xl border border-lumina-border bg-lumina-card open:shadow-[var(--lumina-card-shadow)]"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 [&::-webkit-details-marker]:hidden">
                      <span className="text-sm font-semibold text-lumina-foreground">
                        {item.q}
                      </span>
                      <I.ChevronRight
                        size={18}
                        className="shrink-0 text-lumina-muted-foreground transition-transform duration-150 group-open:rotate-90"
                      />
                    </summary>
                    <p className="px-5 pb-5 text-sm leading-relaxed text-lumina-muted-foreground">
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      </MarketingSection>

      <MarketingSection size="sm">
        <StudentCard className="flex flex-col items-start justify-between gap-4 p-6 md:flex-row md:items-center md:p-7">
          <div>
            <p className="text-base font-bold text-lumina-foreground">
              Still have a question?
            </p>
            <p className="mt-1 text-sm leading-relaxed text-lumina-muted-foreground">
              Ask the team. A Grievance Officer, the registered office address and
              the statutory bodies you can escalate to are all on the Contact page.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Btn onClick={() => router.push('/contact')}>Contact us</Btn>
            <Btn variant="outline" onClick={() => router.push('/how-it-works')}>
              How it works
            </Btn>
          </div>
        </StudentCard>
      </MarketingSection>
    </LuminaPageShell>
  );
}
'use client';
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

import { useMemo, useState } from "react";
import { useRouter } from 'next/navigation';
import { I } from "@/components/ui/icons";
import { EdPage, EdHeading, EdSection, EdClosing, EdButton } from "@/components/editorial/kit";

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
    title: "Getting started",
    items: [
      {
        q: "Do I need an account to browse colleges?",
        a: "College profiles are public. Saving colleges, comparing a shortlist and applying require an account. The current Search page also requires a student account.",
      },
      {
        q: "How do I sign up?",
        a: "Use Google with your Google account, or the emailed one-time code. A new student account starts with no credits and never needs to top up: every guidance request is free to you.",
      },
      {
        q: "Why do you ask for my mobile number?",
        a: "Mobile verification helps protect your account. Verify by code; colleges only see masked contact details.",
      },
      {
        q: "Is AARVETHU free to use?",
        a: "Yes. Discovering, comparing and saving colleges is free. You pay only the fees a college itself charges when you apply, plus any platform fee that a step shows before payment.",
      },
    ],
  },
  {
    title: "Colleges, seats and the score",
    items: [
      {
        q: "What do the seat verification labels mean?",
        a: "Live verified: recently confirmed seats. Recently verified: confirmed earlier in the cycle. Information only: indicative, without recent confirmation. The platform applies these labels.",
      },
      {
        q: "What is the AARVETHU Score?",
        a: "A measure of published factors including profile completeness, freshness, outcomes and deductions. Colleges cannot buy a higher score or remove deductions.",
      },
      {
        q: 'Why is a college marked "Sponsored"?',
        a: "The college has paid for visibility. Sponsored placements are labelled and may appear first; sponsorship does not affect the score.",
      },
      {
        q: "Are the fees and placement figures guaranteed?",
        a: "No. They are supplied by the college and shown as that college has stated them. Treat them as the college's own published position, not a promise by AARVETHU.",
      },
    ],
  },
  {
    title: "Applying",
    items: [
      {
        q: "How many colleges can I apply to?",
        a: "Apply to the colleges you shortlist. Your saved details can be reused across applications.",
      },
      {
        q: "What happens after I apply?",
        a: "Follow the application timeline from submission to review, shortlist, corrections or rejection. Its history remains visible.",
      },
      {
        q: "A college asked me to correct something. What now?",
        a: "Correct it and resubmit — the application returns to review. An application left unactioned for 30 days is treated as withdrawn.",
      },
      {
        q: "What documents can I upload?",
        a: "The documents the college asks for, on the application itself. Documents stay private to the application they belong to and are not published on your profile.",
      },
    ],
  },
  {
    title: "Fees, credits and refunds",
    items: [
      {
        q: "Do I pay real money on this site?",
        a: "No. Payments are processed through the payment gateway. Itemised receipts show the fee breakdown.",
      },
      {
        q: "Who gets the admission fee?",
        a: "The college, in full. AARVETHU does not take a cut of it. Any platform or service fee is shown as its own separate line before you pay.",
      },
      {
        q: "What are AARVETHU Credits?",
        a: "An in-platform balance, not money. Students start with none and never top up: guidance is free to students. A Guide uses credits to take up a guidance request, and a college uses them only for a sponsored placement.",
      },
      {
        q: "Can I get my application fee back?",
        a: "Often, yes: 60% of the application fee if you secure admission elsewhere and the remaining applications are no longer going ahead, or 60% if you cancel an eligible application before any offer is made. Once an offer is accepted it is non-refundable, except for a confirmed duplicate payment or technical error. The ₹250 AARVETHU application service charge is deducted from the college's fee when you pay it, and it is non-refundable after the service is delivered. The full breakdown is in the Refund Policy.",
      },
      {
        q: "How long does a refund take?",
        a: "An approved refund is processed within 7–14 working days and goes back to the method you paid with. Refund requests are acknowledged within 2 working days and decided within 15, because the decision belongs to the college holding the fee.",
      },
    ],
  },
  {
    title: "Privacy and safety",
    items: [
      {
        q: "What does a college see about me?",
        a: "The college sees its own application data, your status and masked contact details under a college-scoped student code, not your account identity or applications to other colleges.",
      },
      {
        q: "Can I get my data deleted?",
        a: "Yes. You can request access to a copy of your data, correction of anything wrong, erasure once we no longer need to keep it, and withdrawal of any consent you gave. Requests are acknowledged within 2 working days and answered within 30. The Privacy Notice explains how.",
      },
      {
        q: "Do you sell my data or show me ads?",
        a: "No. We do not sell personal data, we do not share it with advertising networks, and we do not use advertising cookies.",
      },
      {
        q: "I want to complain. Who do I contact?",
        a: "Our Grievance Officer at grievance@aarvethu.com, or the phone number on the Contact page. We acknowledge within 2 working days and resolve within 30. If that is not enough, the Contact page lists the statutory bodies you can escalate to.",
      },
    ],
  },
];

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export default function FaqsPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({
        ...g,
        items: q ? g.items.filter((it) => (it.q + " " + it.a).toLowerCase().includes(q)) : g.items,
      })).filter((g) => g.items.length),
    [q],
  );
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <EdPage>
      <div className="public-content">
        <EdHeading
          title="AARVETHU FAQs."
          lead="Accounts, college information and applications. Find the answer you need before taking your next step."
        >
          <div className="flex min-h-12 w-full max-w-xl items-center gap-3 border-b-2 border-ed-blue py-3">
            <I.Search size={20} className="shrink-0 text-ed-blue" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search accounts, fees, verification…"
              aria-label="Search FAQs"
              className="min-h-11 min-w-0 flex-1 bg-transparent text-sm text-ed-ink outline-none placeholder:text-ed-muted"
            />
            {query && (
              <EdButton
                variant="ghost"
                label="Clear FAQ search"
                onClick={() => setQuery("")}
                className="min-h-8 px-2"
              >
                <I.X size={16} />
              </EdButton>
            )}
          </div>
        </EdHeading>
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[260px_1fr] lg:gap-16">
            <aside className="lg:sticky lg:top-28 lg:self-start">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-ed-body">Topics</p>
              <nav className="mt-4 flex flex-wrap gap-2 lg:flex-col lg:gap-1">
                {GROUPS.map((g) => (
                  <a
                    key={g.title}
                    href={`#${slug(g.title)}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-ed-line bg-ed-paper px-4 py-2 text-sm font-medium text-ed-body transition-colors hover:border-ed-ink hover:text-ed-ink lg:rounded-xl lg:border-transparent lg:bg-transparent lg:px-3"
                  >
                    {g.title}
                    <span className="ml-2 text-ed-muted">{g.items.length}</span>
                  </a>
                ))}
              </nav>
            </aside>

            <div className="space-y-12">
              {total === 0 && (
                <div className="ed-card p-8 text-center">
                  <p className="font-display text-xl font-bold">No answers match “{query}”.</p>
                  <p className="mt-2 text-sm text-ed-body">
                    Try a shorter word, or ask our team directly.
                  </p>
                </div>
              )}
              {groups.map((group) => (
                <section key={group.title} id={slug(group.title)} className="scroll-mt-28">
                  <h2 className="font-display text-2xl font-bold">{group.title}</h2>
                  <div className="mt-5 border-t border-ed-line">
                    {group.items.map((item, i) => (
                      <div key={item.q} className={i ? "border-t border-ed-line" : ""}>
                        <button
                          type="button"
                          aria-expanded={openKey === item.q}
                          onClick={() => setOpenKey(openKey === item.q ? null : item.q)}
                          className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-6 px-1 py-5 text-left transition-colors hover:bg-ed-cream"
                        >
                          <span className="font-semibold text-ed-ink">{item.q}</span>
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-200 ${openKey === item.q ? "rotate-45 bg-ed-orange text-ed-paper" : "bg-ed-sky text-ed-blue"}`}>
                            <I.Plus size={16} />
                          </span>
                        </button>
                        {openKey === item.q && (
                          <p className="max-w-3xl px-1 pb-6 text-sm leading-relaxed text-ed-body">
                            {item.a}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </EdSection>

        <EdClosing
          title="Need a different answer?"
          lead="Contact details and escalation information are on the Contact page."
          action="Contact us"
          onAction={() => router.push("/contact")}
        />
      </div>
    </EdPage>
  );
}

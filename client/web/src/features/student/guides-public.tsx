// GuidesPublic — the public, non-student view of /guides (user-directed,
// 2026-10-11; docs/client-web-architecture.md §6.1aw).
//
// Why this exists: the landing "Talk to a guide" CTA (how-it-works.tsx) routes to
// /guides, but every card in features/student/guides.tsx is isStudent-gated — a
// logged-out visitor landed on a heading and nothing else. This component is
// that missing content: an orange-themed, psychology-first page that meets the
// student where the anxiety actually lives (one irreversible-feeling choice,
// family pressure, comparison, fear of a wasted year) BEFORE it sells anything.
// Signed-in students never see this — app/guides/page.tsx dispatches to the
// existing StudentGuides console for role === 'student'.
//
// Copy rules (anti-slop contract, §3.6 traceability applied to prose):
//   - name the specific feeling first, pitch second; one reframe per card
//   - every claim names a real mechanism (escrow, reveal-on-grant, 500 free
//     credits, idempotent free enquiry) or a real StatRow aggregate — no
//     fabricated numbers, no "unlock your potential" vocabulary
//   - state the limit out loud ("a guide won't decide for you", "nobody can
//     buy a seat") — the honesty IS the persuasion
//
// Color: orange identity moments only — the hero band tint + section eyebrows +
// quote accents use T.action (alpha-suffixed, `${T.action}14`, same vocabulary
// as §6.1ao; no new hex, §3.8) and every CTA is the orange Btn default (§3.8a).
// All other content sits on Lumina tokens; radii follow §3.8b (32 page card /
// 16 inner tile / 12 icon box / full pill). Outer cards are StudentCard, inner
// tiles rounded-2xl (§3.8).
//
// One AskAGuideDialog instance lives at the page root; hero, mid-page and
// closing CTAs all open it (single mutation path, §3.5).
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { T, PAGE_CONTAINER } from '@/lib/tokens';
import { Btn, DemoTag } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { MarketingSection } from '@/components/marketing/section';
import { FeatureGrid, type FeatureItem } from '@/components/marketing/feature-grid';
import { TrustPanel, type TrustProof } from '@/components/marketing/trust-panel';
import { StatRow } from '@/components/marketing/stat-row';
import { CtaBand } from '@/components/marketing/cta-band';
import { AskAGuideDialog } from '@/components/ask-a-guide-dialog';
// ─── The empathy section: four thoughts students have and rarely say aloud ───
// Each is the student's own inner sentence, followed by the honest reframe.
const THOUGHTS: { title: string; description: string }[] = [
  {
    title: '“Everyone wants an answer I don’t have.”',
    description:
      'Relatives, parents, the group chat. But nobody else lives with this choice for the next four years. Their urgency is not information about you.',
  },
  {
    title: '“I keep reopening the same five college tabs.”',
    description:
      'You have already seen everything those pages can show you. Re-reading will not manufacture certainty — it just feels like work.',
  },
  {
    title: '“Everyone else seems sure.”',
    description:
      'Certainty is loud and mostly performed. You are comparing your private doubts with everyone else’s public answers.',
  },
  {
    title: '“What if I pick wrong and waste a year?”',
    description:
      'A wrong start is something you correct; it is not something that follows you. The thing that actually follows you is deciding in a panic.',
  },
];

const GUIDE_PROOFS: TrustProof[] = [
  {
    icon: <I.BadgeCheck size={20} />,
    title: 'A verified consultant — not a bot',
    description:
      'Every guide on AARVETHU is verified and works with real applications. A person reads your request and answers as themselves.',
  },
  {
    icon: <I.Lock size={20} />,
    title: 'Your phone stays sealed',
    description:
      'Your number and profile stay private until you grant access — on your schedule. You are not handing details to a call list.',
  },
  {
    icon: <I.Wallet size={20} />,
    title: 'Held, not spent',
    description:
      'Signed-in requests lock 100 credits in escrow. Cancel while pending and the credits return. Credits are a sandbox ledger — no real money moves here.',
  },
  {
    icon: <I.Scale size={20} />,
    title: 'What a guide will NOT do',
    description:
      'They will not pick for you, and nobody can buy a seat. What they will do: read your actual scores and budget, kill the options that cannot work, and say plainly what is still open.',
  },
];
const STEPS: FeatureItem[] = [
  {
    icon: <I.Chat size={20} />,
    title: 'Say it in thirty seconds',
    description:
      'Name, mobile, one line about what is eating at you. No account, no payment, no form essay.',
  },
  {
    icon: <I.Users size={20} />,
    title: 'A consultant picks it up',
    description:
      'Your question reaches verified consultants who do this daily. First to take it is assigned to you.',
  },
  {
    icon: <I.Lock size={20} />,
    title: 'You open the door',
    description:
      'Profile and phone stay sealed until you grant access. You decide when the conversation starts.',
  },
  {
    icon: <I.IndianRupee size={20} />,
    title: 'Asking costs nothing',
    description:
      'The enquiry itself is free. Signed-in students send requests from the 500 free credits they got at signup — no top-up exists, cancel returns the hold.',
  },
];

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: 'Is someone going to keep calling me?',
    a: 'No. Your number stays private until you grant access, and contact runs through the platform. That privacy rule is the entire reason this works.',
  },
  {
    q: 'What does this actually cost?',
    a: 'Asking is free. Signed-in students hold 100 of their 500 signup credits against a request — cancel while pending and it comes back. Credits are a sandbox ledger; no real money is collected.',
  },
  {
    q: 'Is this just AI?',
    a: 'No. The AARVETHU Assistant in the app is AI and says so itself. A guide is a verified consultant — a human who picks up your request and answers as a person.',
  },
];

// Orange-accented section header (page-local): MarketingSection owns the
// container/rhythm, this owns the header so every eyebrow on this page speaks in
// the action token — the page's one deliberate non-Lumina content color.
function GuideHead({ kicker, title, lead }: { kicker: string; title: string; lead?: string }) {
  return (
    <header className="mb-6 max-w-3xl">
      <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.action }}>
        {kicker}
      </p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-lumina-foreground md:text-3xl">
        {title}
      </h2>
      {lead && (
        <p className="mt-2 text-sm leading-relaxed text-lumina-muted-foreground md:text-base">
          {lead}
        </p>
      )}
    </header>
  );
}

export function GuidesPublic() {
  const router = useRouter();
  const [askOpen, setAskOpen] = useState(false);

  const scrollToSteps = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById('guides-how')
      ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      {/* ── Hero: the orange identity moment. The H1 names the state, not the
          feature; the lead immediately lowers the stakes. */}
      <section className={PAGE_CONTAINER}>
        <div
          className="mt-2 overflow-hidden rounded-[32px] px-6 py-10 sm:px-10 sm:py-12 lg:px-14 lg:py-16"
          style={{
            background: `linear-gradient(135deg, ${T.action}1A, ${T.action}0A 55%, ${T.action}14)`,
          }}
        >
          <div className="max-w-3xl">
            <p
              className="text-xs font-bold uppercase tracking-widest"
              style={{ color: T.action }}
            >
              Talk to a guide
            </p>
            <h1 className="mt-3 text-3xl font-black leading-tight tracking-tight text-lumina-foreground sm:text-4xl lg:text-5xl">
              Choosing a college shouldn&apos;t feel like{' '}
              <span style={{ color: T.action }}>closing every other door.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-lumina-muted-foreground sm:text-base">
              It does, though — that is the trap. One decision at seventeen feels like
              it locks the next fifty years. A guide won&apos;t pick for you. They will
              sit with your actual scores, your actual budget and the options that are
              genuinely open — until this stops feeling like a cliff.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Btn size="lg" onClick={() => setAskOpen(true)}>
                <span className="inline-flex items-center gap-2">
                  Ask a Guide
                  <I.ArrowR size={16} />
                </span>
              </Btn>
              <Btn size="lg" variant="outline" onClick={scrollToSteps}>
                How this works
              </Btn>
            </div>
            <p className="mt-4 text-xs font-medium text-lumina-muted-foreground">
              Free · no account needed · your number stays private
            </p>
          </div>
        </div>
      </section>

      {/* ── The empathy core: their inner monologue first, the reframe second. */}
      <MarketingSection>
        <GuideHead
          kicker="The honest part"
          title="What is actually going on"
          lead="Four thoughts most students have and almost nobody says out loud."
        />
        <StudentCard className="p-6 md:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            {THOUGHTS.map((t) => (
              <div
                key={t.title}
                className="rounded-2xl p-5"
                style={{ background: `${T.action}0F` }}
              >
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl"
                  style={{ background: `${T.action}1A`, color: T.action }}
                >
                  <I.Quote size={18} />
                </span>
                <p className="mt-3 text-sm font-semibold text-lumina-foreground">
                  {t.title}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-lumina-muted-foreground">
                  {t.description}
                </p>
              </div>
            ))}
          </div>
          <p
            className="mt-6 rounded-2xl p-5 text-sm leading-relaxed text-lumina-foreground"
            style={{ background: `${T.action}0A` }}
          >
            This is what a real decision looks like when the stakes are high and you
            cannot test-drive either option: no choice dominates, the information
            never feels complete, and waiting feels like falling behind. It does not
            mean you are unprepared — it means it matters to you. What does not fix it
            is another ranking list at 1&nbsp;a.m. What fixes it is talking it through
            with someone who has watched a thousand students walk this same line.
          </p>
        </StudentCard>
      </MarketingSection>

      {/* ── Trust: the mechanism list, with the limits stated out loud. */}
      <MarketingSection>
        <TrustPanel
          headline="A guide is a person with a checklist, not a fortune teller."
          lead="Here is exactly what you are getting — and what you are not."
          proofs={GUIDE_PROOFS}
          badge={<DemoTag />}
        />
      </MarketingSection>

      {/* ── Mechanics: four steps, every one a real flow (§6.1ap / §6.1z). */}
      <div id="guides-how" className="scroll-mt-28">
        <MarketingSection>
          <GuideHead
            kicker="How it works"
            title="From a knot in your stomach to a straight answer"
            lead="Four steps, and only the first one is yours to take."
          />
          <FeatureGrid items={STEPS} columns={2} />
        </MarketingSection>
      </div>

      {/* ── Real aggregates only (migration 028) — never fabricated figures. */}
      <MarketingSection>
        <GuideHead
          kicker="Real numbers"
          title="The platform behind the conversation"
          lead="Live catalogue aggregates, not marketing figures."
        />
        <StatRow />
      </MarketingSection>

      {/* ── Objections, answered before they become the reason to leave. */}
      <MarketingSection>
        <GuideHead kicker="Before you ask" title="What students ask first" />
        <div className="grid gap-4 md:grid-cols-3">
          {QUESTIONS.map((item) => (
            <StudentCard key={item.q} className="p-5">
              <p className="text-sm font-semibold text-lumina-foreground">{item.q}</p>
              <p className="mt-2 text-sm leading-relaxed text-lumina-muted-foreground">
                {item.a}
              </p>
            </StudentCard>
          ))}
        </div>
      </MarketingSection>

      {/* ── Closing CTA: the same popup, third entry point. */}
      <MarketingSection size="lg">
        <CtaBand
          title="One conversation beats another night of tabs."
          lead="Thirty seconds to write down what is actually worrying you. A verified consultant takes it from there."
          actionLabel="Ask a Guide"
          onAction={() => setAskOpen(true)}
        >
          <p className="mt-4 text-sm text-lumina-muted-foreground">
            Already have an account?{' '}
            <button
              type="button"
              className="font-semibold underline-offset-4 hover:underline"
              style={{ color: T.trust }}
              onClick={() => router.push('/login')}
            >
              Log in
            </button>{' '}
            — your requests live in Get Guidance.
          </p>
        </CtaBand>
      </MarketingSection>

      {/* One dialog, three triggers (hero / band / CTA). */}
      <AskAGuideDialog open={askOpen} onClose={() => setAskOpen(false)} />
    </LuminaPageShell>
  );
}

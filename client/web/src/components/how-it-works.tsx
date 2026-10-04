// HowItWorks — landing "How it works" band (user-directed, 2026-09-30;
// rewritten to the 7-stage admission flow, user-directed 2026-10-04;
// description cards + action buttons added, user-directed 2026-10-04).
//
// Static section (no data fetch, no props) inserted directly below the hero. The
// stages are not hand-authored copy: they map one-to-one onto the real admission
// lifecycle constants (STATUS_FLOW / STATUS_LABEL in lib/admissions-constants.ts),
// so the labels can never drift from the enum the applications tracker uses.
// Each stage carries a short, second-person description written for reassurance
// (psychology: concrete benefit + next action, no hype), and the band closes with
// real-route CTAs. As a visual simplification the flow is rendered inline; the
// real lifecycle branches (correction_required → under_review on re-submission)
// remain the server's source of truth.
//
// Color: every content color is a `--lumina-*` channel or Tailwind white — no
// hex. The whole band is scoped to royal blue (mirrors T.trust) by the
// `.hiw-trust` class (§3.8), exactly the way `.college-canvas` scopes its
// content palette. 3D icon tiles are CSS-composited depth slabs (offset block +
// gradient face + gloss + tilt-on-hover) built from the existing stroke icons.
// framer-motion (user-directed deviation; see docs §6.1am) is imported only from
// this 'use client' file and is inert under prefers-reduced-motion.
//
// See docs/client-web-architecture.md §6.1am and the §6.1c region table.
'use client';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { I } from '@/components/ui/icons';
import { Btn } from '@/components/ui';
import { STATUS_FLOW, STATUS_LABEL } from '@/lib/admissions-constants';

// Icons are positional over the canonical STATUS_FLOW, all existing in ui/icons.tsx:
// submitted · under_review · correction_required · shortlisted · offer · fee_pending · confirmed.
const STAGE_ICONS: ReactNode[] = [
  <I.Send key="send" size={22} />,
  <I.Search key="search" size={22} />,
  <I.Rotate key="rotate" size={22} />,
  <I.Star key="star" size={22} />,
  <I.Mail key="mail" size={22} />,
  <I.IndianRupee key="rupee" size={22} />,
  <I.GraduationCap key="cap" size={22} />,
];

// Description copy keyed by the real status, not by position, so labels and
// bodies stay pinned to the enum even if STATUS_FLOW is reordered.
const STAGE_DESCRIPTION: Record<string, string> = {
  submitted:
    'You submit in minutes. We log your application the moment it lands and start tracking it for you.',
  under_review:
    'The college reviews your profile and documents. Watch the status update right here.',
  correction_required:
    'Need to fix something? We show you exactly what, so you can correct and resubmit in a tap.',
  shortlisted:
    'Your profile makes the shortlist — the college has noticed you and wants to know you better.',
  offer:
    'Your offer arrives with clear next steps, all in one place, so you always know what comes next.',
  fee_pending:
    'Pay the admission fee to lock in your seat — no running around, no guesswork.',
  confirmed:
    'You are in. Your admission is confirmed and your journey at the college begins.',
};

const STAGES = STATUS_FLOW.map((key, i) => ({
  key,
  label: STATUS_LABEL[key],
  description: STAGE_DESCRIPTION[key],
  icon: STAGE_ICONS[i],
}));

const REVEAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

// IconTile — the CSS-composited "3D" tile: an offset extruded slab behind a
// gradient face with a gloss highlight, plus the stage number badge (the final
// stage shows a check as the outcome). Tilt-on-hover is skipped entirely under
// reduced motion.
function IconTile({
  index,
  total,
  reduced,
  children,
}: {
  index: number;
  total: number;
  reduced: boolean;
  children: ReactNode;
}) {
  const last = index === total - 1;
  return (
    <div className="relative [perspective:800px]">
      <motion.div
        className="relative h-14 w-14"
        whileHover={reduced ? undefined : { rotateX: -8, rotateY: 10, y: -4 }}
        whileTap={reduced ? undefined : { scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      >
        <span
          aria-hidden
          className={`absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-xl ${
            last ? 'bg-lumina-primary/40' : 'bg-lumina-primary/25'
          }`}
        />
        <span
          className={`relative grid h-14 w-14 place-items-center rounded-xl text-white shadow-lg ${
            last ? 'ring-2 ring-lumina-primary ring-offset-2 ring-offset-lumina-background' : ''
          }`}
          style={{
            background:
              'linear-gradient(145deg, hsl(var(--lumina-primary)), hsl(var(--lumina-primary) / 0.72))',
          }}
        >
          <span aria-hidden className="absolute inset-x-1 top-1 h-3 rounded-full bg-white/25" />
          {children}
        </span>
      </motion.div>
      <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-white text-[11px] font-bold text-lumina-primary shadow ring-1 ring-lumina-primary/30">
        {last ? <I.Check size={12} /> : index + 1}
      </span>
    </div>
  );
}

export function HowItWorks() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const reduced = reduce === true;
  const total = STAGES.length;

  const reveal = (i: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 28 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.25 },
          transition: { delay: i * 0.08, duration: 0.5, ease: REVEAL_EASE },
        };

  return (
    <section aria-labelledby="hiw-title" className="hiw-trust py-4 md:py-6">
      <div
        className="overflow-hidden rounded-3xl px-5 py-8 sm:px-8 sm:py-10 md:px-10 md:py-12"
        style={{
          background:
            'linear-gradient(135deg, hsl(var(--lumina-primary) / 0.14), hsl(var(--lumina-primary) / 0.05) 55%, hsl(var(--lumina-primary) / 0.10))',
          border: '1px solid hsl(var(--lumina-primary) / 0.18)',
        }}
      >
        <motion.header
          className="mx-auto max-w-2xl text-center"
          {...(reduced
            ? {}
            : {
                initial: { opacity: 0, y: 20 },
                whileInView: { opacity: 1, y: 0 },
                viewport: { once: true, amount: 0.4 },
                transition: { duration: 0.5, ease: REVEAL_EASE },
              })}
        >
          <p className="text-xs font-bold uppercase tracking-widest text-lumina-primary">
            How it works
          </p>
          <h2 id="hiw-title" className="type-h2 mt-2 text-lumina-foreground">
            From application to admission — every step, clearly tracked.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-lumina-muted-foreground">
            Seven clear stages, from the moment you apply to the day your seat is confirmed.
            Follow your progress in real time and get a student guide whenever you need one.
          </p>
        </motion.header>

        <ol className="relative mt-10 grid list-none grid-cols-1 gap-6 md:grid-cols-4 md:gap-4 xl:grid-cols-7 xl:gap-3">
          {/* Mobile vertical timeline rail (<768px, nodes are the icon tiles). */}
          <span
            aria-hidden
            className="absolute bottom-7 left-[27px] top-7 w-0.5 rounded-full bg-lumina-primary/25 md:hidden"
          />
          {/* Desktop dashed connector rail behind the ≥1280px icon row. */}
          <div
            aria-hidden
            className="pointer-events-none absolute left-[7.14%] right-[7.14%] top-[27px] hidden h-0.5 xl:block"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, hsl(var(--lumina-primary) / 0.45) 0 8px, transparent 8px 16px)',
            }}
          >
            {!reduced && (
              <motion.span
                className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lumina-primary"
                animate={{ left: ['0%', '100%'] }}
                transition={{ repeat: Infinity, duration: 3.4, ease: 'linear' }}
              />
            )}
          </div>

          {STAGES.map((stage, i) => (
            <motion.li
              key={stage.key}
              className="relative flex items-start gap-4 md:flex-col md:items-stretch md:gap-0"
              {...reveal(i)}
            >
              <div className="shrink-0 md:flex md:justify-center">
                <IconTile index={i} total={total} reduced={reduced}>
                  {stage.icon}
                </IconTile>
              </div>
              {/* Inner description card (rounded-2xl tile inside the band, §3.8b). */}
              <div className="min-w-0 flex-1 rounded-2xl bg-lumina-card p-4 shadow-[var(--lumina-card-shadow)] md:mt-4">
                <p className="text-sm font-semibold text-lumina-foreground md:text-center">
                  {stage.label}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-lumina-muted-foreground md:text-center">
                  {stage.description}
                </p>
              </div>
            </motion.li>
          ))}
        </ol>

        <motion.div
          className="mt-10 flex flex-wrap items-center justify-center gap-3"
          {...(reduced
            ? {}
            : {
                initial: { opacity: 0, y: 20 },
                whileInView: { opacity: 1, y: 0 },
                viewport: { once: true, amount: 0.4 },
                transition: { duration: 0.5, ease: REVEAL_EASE },
              })}
        >
          <Btn size="lg" onClick={() => router.push('/search')}>
            <span className="inline-flex items-center gap-2">
              Find your college
              <I.ArrowR size={16} />
            </span>
          </Btn>
          <Btn size="lg" variant="outline" onClick={() => router.push('/guides')}>
            Talk to a guide
          </Btn>
          <Btn size="lg" variant="outline" onClick={() => router.push('/applications')}>
            Track admission
          </Btn>
        </motion.div>
      </div>
    </section>
  );
}
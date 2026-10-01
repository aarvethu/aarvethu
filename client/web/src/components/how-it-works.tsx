// HowItWorks — landing "How it works" band (user-directed, 2026-09-30).
//
// Static, ISR-safe section (no data fetch, no props) inserted inside the partner
// section's container, between the Career Partners rail and the future-starts
// CTA. Four honest steps, each routing to a REAL page or scrolling back up to the
// two partner rails; the guide step describes the as-built broadcast lead
// (guide-agnostic request, escrow-held credits) — never "pick your guide".
//
// Color: every content color is a `--lumina-*` channel or Tailwind white — green
// led per AGENTS §3.8/§3.8a; no hex. 3D icon tiles are CSS-composited depth
// slabs (offset block + gradient face + gloss + tilt-on-hover) built from the
// existing stroke icons — no fabricated artwork. framer-motion is a first use
// in the repo (user-directed deviation; see docs §6.1am); it is imported only
// from this 'use client' file and is inert under prefers-reduced-motion.
//
// See docs/client-web-architecture.md §6.1am and the §6.1c region table.
'use client';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';

type Step = {
  title: string;
  body: string;
  chip: string;
  icon: ReactNode;
  // `route` starts with '#' → in-page anchor; otherwise a real app route.
  route: string;
};

const STEPS: Step[] = [
  {
    title: 'Explore college details',
    body: 'Browse verified colleges — courses, fees, ratings, reviews and placement data — and shortlist your favourites.',
    chip: 'Browse colleges',
    icon: <I.Search size={24} />,
    route: '/search',
  },
  {
    title: 'Request a student guide',
    body: 'One guide-agnostic request holds 100 of your 500 free credits in escrow. No searching, no pressure — the right guide comes to you.',
    chip: 'Get guidance',
    icon: <I.Users size={24} />,
    route: '/guides',
  },
  {
    title: 'Your guide connects & helps you apply',
    body: 'The first available consultant acquires your request, connects with you, and personally guides eligibility, applications and admission in your favourite college.',
    chip: 'Track admission',
    icon: <I.ShieldCheck size={24} />,
    route: '/applications',
  },
  {
    title: 'Secure admission & learn better',
    body: 'AARVETHU helps you secure admission with partnered colleges and gives you a better learning experience with our Learning Partners.',
    chip: 'See our partners',
    icon: <I.Building size={24} />,
    route: '#learning-partners',
  },
];

const REVEAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

// IconTile — the CSS-composited "3D" tile: an offset extruded slab behind a
// gradient face with a gloss highlight, plus the step number badge. Tilt-on-hover
// is skipped entirely under reduced motion.
function IconTile({ index, reduced, children }: { index: number; reduced: boolean; children: ReactNode }) {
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
          className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-xl bg-lumina-primary/25"
        />
        <span
          className="relative grid h-14 w-14 place-items-center rounded-xl text-white shadow-lg"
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
        {index + 1}
      </span>
    </div>
  );
}

export function HowItWorks() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const reduced = reduce === true;

  const reveal = (i: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 28 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.4 },
          transition: { delay: i * 0.12, duration: 0.5, ease: REVEAL_EASE },
        };

  const go = (step: Step) => {
    if (step.route.startsWith('#')) {
      document
        .getElementById(step.route.slice(1))
        ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    router.push(step.route);
  };

  return (
    <section aria-labelledby="hiw-title" className="py-4 md:py-6">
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
            From first search to your favourite college — with a guide beside you.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-lumina-muted-foreground">
            Four clear steps — browse, request a guide, apply together, and settle in
            with our partners.
          </p>
        </motion.header>

        <div className="relative mt-10 grid grid-cols-1 gap-6 md:grid-cols-4 md:gap-4">
          {/* Mobile vertical timeline rail (nodes are the icon tiles). */}
          <span
            aria-hidden
            className="absolute bottom-8 left-[27px] top-20 w-0.5 rounded-full bg-lumina-primary/25 md:hidden"
          />
          {/* Desktop dashed connector rail behind the icon row. */}
          <div
            aria-hidden
            className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[27px] hidden h-0.5 md:block"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, hsl(var(--lumina-primary) / 0.45) 0 8px, transparent 8px 16px)',
            }}
          >
            {!reduced && (
              <motion.span
                className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lumina-primary"
                animate={{ left: ['0%', '100%'] }}
                transition={{ repeat: Infinity, duration: 2.6, ease: 'linear' }}
              />
            )}
          </div>

          {STEPS.map((step, i) => (
            <motion.div
              key={step.title}
              className="relative flex gap-4 md:flex-col md:gap-0"
              {...reveal(i)}
            >
              <div className="shrink-0 md:mb-4 md:flex md:justify-center">
                <IconTile index={i} reduced={reduced}>
                  {step.icon}
                </IconTile>
              </div>
              <div className="min-w-0 flex-1">
                <StudentCard className="flex h-full flex-col p-5 md:p-6">
                  <h3 className="text-base font-semibold text-lumina-foreground md:text-lg">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-lumina-muted-foreground">
                    {step.body}
                  </p>
                  <button
                    type="button"
                    onClick={() => go(step)}
                    className="mt-4 inline-flex w-fit items-center gap-1 rounded-full bg-lumina-primary/10 px-3 py-1 text-xs font-semibold text-lumina-primary transition hover:bg-lumina-primary/20"
                  >
                    {step.chip}
                    <I.ArrowR size={13} />
                  </button>
                </StudentCard>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

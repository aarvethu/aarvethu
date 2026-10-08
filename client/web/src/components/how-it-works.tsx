// HowItWorks — landing "How it works" band (user-directed, 2026-09-30;
// rewritten to the 7-stage admission flow, user-directed 2026-10-04;
// rewritten again to a 6-step student journey, user-directed 2026-10-08).
//
// Static section (no data fetch, no props) inserted directly below the hero. The
// steps are now hand-authored marketing copy for the STUDENT JOURNEY
// (Explore → Compare → Submit → Offer → Pay → Secured), NOT the application-status
// enum — a user-directed deviation from the former "stages are the enum" rule of
// docs §6.1am. The enum (STATUS_FLOW/STATUS_LABEL in lib/admissions-constants.ts)
// is untouched and still powers the applications tracker; the tracker, not this
// band, is the source of truth for lifecycle statuses. The one number that is a
// real figure is the 24-hour turnaround: it is the college review SLA
// (SLA_HOURS, app-config sla_hours; server SLAHours = 24) and is worded as a fast
// review, never a guaranteed offer. The band closes with real-route CTAs.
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
import { SLA_HOURS } from '@/lib/admissions-constants';

// The six journey steps: authored marketing copy, each with an existing stroke
// icon from ui/icons.tsx. The route column of the design is intentionally not
// wired here (steps 4–6 point at auth-gated routes and would mostly bounce
// visitors to /login); the single bottom CTA pair carries the navigation.
const STAGES: { key: string; title: string; description: string; icon: ReactNode }[] = [
  {
    key: 'explore',
    title: 'Explore',
    description: 'Browse verified colleges, courses, fees and cutoffs — all in one place.',
    icon: <I.Globe size={20} />,
  },
  {
    key: 'compare',
    title: 'Compare',
    description: 'Put up to 5 colleges side by side and pick with confidence.',
    icon: <I.Columns size={20} />,
  },
  {
    key: 'submit',
    title: 'Submit Application',
    description: 'Apply in minutes and track every step in real time.',
    icon: <I.File size={20} />,
  },
  {
    key: 'offer',
    // 24 is the real college review SLA (SLA_HOURS), not a guaranteed offer.
    title: `Offer Letter in ${SLA_HOURS} Hours`,
    description: 'Colleges review fast — your offer arrives with clear next steps.',
    icon: <I.Mail size={20} />,
  },
  {
    key: 'pay',
    title: 'Pay Admission Fee',
    description: 'Pay online, get an instant receipt — no running around.',
    icon: <I.IndianRupee size={20} />,
  },
  {
    key: 'secured',
    title: 'Admission Secured',
    description: 'Your seat is confirmed. Your journey begins.',
    icon: <I.GraduationCap size={20} />,
  },
];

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
        className="relative h-10 w-10 lg:h-12 lg:w-12"
        whileHover={reduced ? undefined : { rotateX: -8, rotateY: 10, y: -4 }}
        whileTap={reduced ? undefined : { scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      >
        <span
          aria-hidden
          className={`absolute inset-0 translate-x-1 translate-y-1 rounded-xl ${
            last ? 'bg-lumina-primary/40' : 'bg-lumina-primary/25'
          }`}
        />
        <span
          className={`relative grid h-10 w-10 place-items-center rounded-xl text-white shadow-lg lg:h-12 lg:w-12 ${
            last ? 'ring-2 ring-lumina-primary ring-offset-2 ring-offset-lumina-background' : ''
          }`}
          style={{
            background:
              'linear-gradient(145deg, hsl(var(--lumina-primary)), hsl(var(--lumina-primary) / 0.72))',
          }}
        >
          <span aria-hidden className="absolute inset-x-1 top-1 h-2.5 rounded-full bg-white/25" />
          {children}
        </span>
      </motion.div>
      <span className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-[10px] font-bold text-lumina-primary shadow ring-1 ring-lumina-primary/30">
        {last ? <I.Check size={11} /> : index + 1}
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
        className="overflow-hidden rounded-3xl px-5 py-7 sm:px-6 sm:py-8 md:px-8 md:py-8"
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
            From explore to admission — in six simple steps.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-lumina-muted-foreground">
            Find, compare, apply, get your offer, pay the fee — we track every step for you.
          </p>
        </motion.header>

        <ol className="relative mt-8 grid list-none grid-cols-1 gap-y-5 sm:gap-y-6 lg:grid-cols-6 lg:gap-y-0 lg:gap-x-4">
          {/* Vertical timeline rail (<lg, nodes are the icon tiles). */}
          <span
            aria-hidden
            className="absolute bottom-5 left-[19px] top-5 w-0.5 rounded-full bg-lumina-primary/25 lg:hidden"
          />
          {/* Horizontal dashed connector rail behind the lg+ icon row (1/12
              inset = centre of the first/last of 6 columns). */}
          <div
            aria-hidden
            className="pointer-events-none absolute left-[8.33%] right-[8.33%] top-[23px] hidden h-0.5 lg:block"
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
              className="relative flex items-start gap-4 lg:flex-col lg:items-center lg:gap-0 lg:text-center"
              {...reveal(i)}
            >
              <div className="shrink-0">
                <IconTile index={i} total={total} reduced={reduced}>
                  {stage.icon}
                </IconTile>
              </div>
              {/* No per-stage card: title + one short line sit directly on the band. */}
              <div className="min-w-0 flex-1 lg:mt-3 lg:flex-none">
                <p className="text-sm font-semibold text-lumina-foreground">{stage.title}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-lumina-muted-foreground">
                  {stage.description}
                </p>
              </div>
            </motion.li>
          ))}
        </ol>

        <motion.div
          className="mt-8 flex flex-wrap items-center justify-center gap-3"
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
              Start exploring
              <I.ArrowR size={16} />
            </span>
          </Btn>
          <Btn size="lg" variant="outline" onClick={() => router.push('/guides')}>
            Talk to a guide
          </Btn>
        </motion.div>
      </div>
    </section>
  );
}

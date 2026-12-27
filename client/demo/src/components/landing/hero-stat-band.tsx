// hero-stat-band.tsx — landing hero's continuous platform-stats card.
//
// One combined card (not six independent tiles; user-directed 2026-10-23c) that
// sits inside the cream hero and reports the four aggregates the public
// `GET /colleges/stats` endpoint owns (migrations 028/063, extended by 090):
// verified colleges, courses, career partners and applications. The inner grid
// uses `gap-px bg-ed-line`
// so the card's own border colour draws every divider — the row reads as one
// continuous surface, and no per-tile border/gap is invented.
//
// While the aggregate fetch is in flight (no ISR seed yet) the card lays out the
// same four cells as StudentSkeleton placeholders; on failure each value renders
// an em dash rather than a fabricated figure.
'use client';

import type { ReactNode } from 'react';
import { usePlatformStats } from '@/hooks/use-platform-stats';
import type { PlatformStats } from '@/hooks/use-platform-stats';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { I } from '@/components/ui/icons';

const FIVE_MINUTES = 5 * 60 * 1000;

function fmtCount(n: number): string {
  return n.toLocaleString('en-IN');
}

interface HeroStatBandProps {
  initialStats?: PlatformStats | null;
}

interface Stat {
  icon: ReactNode;
  value: string;
  label: string;
}

const CELL_CLASS = 'flex items-center gap-2.5 bg-ed-paper px-3 py-4 sm:gap-3 sm:px-4 md:px-6 md:py-6';

export function HeroStatBand({ initialStats }: HeroStatBandProps) {
  const { data: stats, isError } = usePlatformStats(initialStats ?? undefined, FIVE_MINUTES);

  // No ISR seed and no failure — still loading (SSR/hydration included), so
  // mirror the real card shape. On an error we fall through to the honest `—`
  // cells instead of pulsing forever.
  if (!stats && !isError) {
    return (
      <section aria-label="Platform at a glance" aria-busy="true" className="relative mt-10 md:mt-12">
        <div className="ed-card overflow-hidden">
          <div className="grid grid-cols-2 gap-px bg-ed-line md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={CELL_CLASS}>
                <StudentSkeleton className="h-10 w-10 shrink-0 rounded-xl md:h-11 md:w-11" />
                <div className="min-w-0 flex-1 space-y-2">
                  <StudentSkeleton className="h-7 w-16" />
                  <StudentSkeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const count = (n: number | undefined) => (typeof n === 'number' ? fmtCount(n) : '—');

  const items: Stat[] = [
    { icon: <I.Building size={20} />, value: count(stats?.verified_colleges), label: 'Colleges & Institutions' },
    { icon: <I.BookOpen size={20} />, value: count(stats?.courses), label: 'Courses' },
    { icon: <I.Briefcase size={20} />, value: count(stats?.career_partners), label: 'Career Partners' },
    { icon: <I.File size={20} />, value: count(stats?.applications), label: 'Applications Tracked' },
  ];

  return (
    <section aria-label="Platform at a glance" className="relative mt-10 md:mt-12">
      <div className="ed-card overflow-hidden">
        <ul className="grid grid-cols-2 gap-px bg-ed-line md:grid-cols-4">
          {items.map((stat) => (
            <li key={stat.label} className={CELL_CLASS}>
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ed-sky text-ed-blue md:h-11 md:w-11"
              >
                {stat.icon}
              </span>
              <span className="min-w-0">
                <span className="block font-display text-2xl font-extrabold leading-none tracking-tight text-ed-blue md:text-[1.75rem]">
                  {stat.value}
                </span>
                <span className="mt-1 block text-[10px] font-semibold uppercase leading-snug tracking-normal text-ed-body sm:text-[11px] sm:tracking-wide md:text-xs">
                  {stat.label}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

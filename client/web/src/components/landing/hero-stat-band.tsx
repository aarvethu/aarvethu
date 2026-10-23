// hero-stat-band.tsx — landing-page blue trust band (six tiles).
//
// A full-width `bg-ed-blue` band directly below the cream hero (user-directed
// 2026-10-23b), with translucent white tiles so the whole strip reads royal blue
// and still keeps white text legible.
//
// Three tiles are real platform aggregates from usePlatformStats()
// (GET /colleges/stats, migration 028): verified colleges, courses and students.
// The other three are fixed platform claims, not counters — no number is
// invented for them. While the aggregate fetch is in flight the band lays out as
// StudentSkeleton tiles shaped like the real ones; on failure the dynamic values
// render an em dash rather than a fabricated figure.
'use client';

import type { ReactNode } from 'react';
import { usePlatformStats } from '@/hooks/use-platform-stats';
import type { PlatformStats } from '@/hooks/use-platform-stats';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { I } from '@/components/ui/icons';
import { PAGE_CONTAINER } from '@/lib/tokens';

const FIVE_MINUTES = 5 * 60 * 1000;

function fmtCount(n: number): string {
  return n.toLocaleString('en-IN');
}

interface HeroStatBandProps {
  initialStats?: PlatformStats | null;
}

interface StatTile {
  icon: ReactNode;
  value?: string;
  label: string;
}

export function HeroStatBand({ initialStats }: HeroStatBandProps) {
  const { data: stats, isError } = usePlatformStats(initialStats ?? undefined, FIVE_MINUTES);

  // No ISR seed and no failure — still loading (SSR/hydration included), so
  // mirror the real tile shape. On an error we fall through to the honest `—`
  // tiles instead of pulsing forever.
  if (!stats && !isError) {
    return (
      <section aria-label="Platform at a glance" className="bg-ed-blue">
        <div className={`${PAGE_CONTAINER} py-6 md:py-8`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <StudentSkeleton key={i} className="h-[92px] w-full rounded-2xl" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  const count = (n: number | undefined) => (typeof n === 'number' ? fmtCount(n) : '—');

  const tiles: StatTile[] = [
    { icon: <I.Building size={20} />, value: count(stats?.verified_colleges), label: 'Colleges & Institutions' },
    { icon: <I.BookOpen size={20} />, value: count(stats?.courses), label: 'Courses' },
    { icon: <I.Users size={20} />, value: count(stats?.students), label: 'Students Supported' },
    { icon: <I.CheckCircle size={20} />, label: 'Verified Information' },
    { icon: <I.Zap size={20} />, label: 'No Paid Rankings' },
    { icon: <I.Shield size={20} />, label: 'Trusted by Students & Institutions' },
  ];

  return (
    <section aria-label="Platform at a glance" className="bg-ed-blue">
      <div className={`${PAGE_CONTAINER} py-6 md:py-8`}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
          {tiles.map((tile) => (
            <li
              key={tile.label}
              className="flex h-full min-h-[92px] items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-4"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                {tile.icon}
              </span>
              <span className="min-w-0">
                {tile.value && (
                  <span className="block text-2xl font-bold leading-none tracking-tight text-white">
                    {tile.value}
                  </span>
                )}
                <span
                  className={
                    tile.value
                      ? 'mt-1.5 block text-xs font-medium leading-snug text-white/80'
                      : 'block text-sm font-semibold leading-snug text-white'
                  }
                >
                  {tile.label}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

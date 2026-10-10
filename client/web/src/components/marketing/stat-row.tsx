// stat-row.tsx — the real platform-stat row for public pages (user-directed
// decision, 2026-10-10; §6.1ar). Delivers the stat row §6.1d promised but never
// built. Counts come from usePlatformStats() (GET /colleges/stats, migration 028)
// — real aggregates, never fabricated figures. While the fetch is in flight the
// row lays out as StudentSkeleton tiles shaped like the real ones.
//
// "Verified Data" is a fixed structural claim (every public listing is a verified
// catalog record), not a counter.
'use client';
import type { ReactNode } from 'react';
import { usePlatformStats } from '@/hooks/use-platform-stats';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { I } from '@/components/ui/icons';

function fmtCount(n: number): string {
  return n.toLocaleString('en-IN');
}

export function StatRow() {
  const { data: stats, isLoading } = usePlatformStats();

  if (isLoading || !stats) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <StudentSkeleton key={i} className="h-[92px] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  const tiles: { icon: ReactNode; value: string; label: string }[] = [
    { icon: <I.Building size={20} />, value: fmtCount(stats.verified_colleges), label: 'Verified Colleges' },
    { icon: <I.Users size={20} />, value: fmtCount(stats.students), label: 'Students Reached' },
    { icon: <I.ShieldCheck size={20} />, value: '100%', label: 'Verified Data' },
    { icon: <I.File size={20} />, value: fmtCount(stats.applications), label: 'Applications Tracked' },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map((t) => (
        <PrimaryStatTile key={t.label} icon={t.icon} value={t.value} label={t.label} />
      ))}
    </div>
  );
}

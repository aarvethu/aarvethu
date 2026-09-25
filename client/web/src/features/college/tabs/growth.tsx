// features/college/tabs/growth.tsx — Growth Levels (WS6).
// Leads = profile views + applications + student questions (user-directed
// definition 2026-09-24). Monochrome enterprise canvas, Lumina primitives only.
'use client';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentProgress } from '@/components/ui/student-feedback';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { EmptyState } from '@/components/ui';
import type { GrowthSummary } from '@/features/college/hooks';

export function GrowthTab({ growth }: { growth?: GrowthSummary }) {
  if (!growth || growth.levels.length === 0) {
    return (
      <EmptyState
        title="Growth levels unavailable"
        description="Growth milestones will appear here once the AARVETHU Score engine is active."
        icon={<I.Award size={28} />}
      />
    );
  }

  const current = [...growth.levels].reverse().find((lv) => lv.unlocked) || growth.levels[0];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-lumina-muted-foreground">Visibility milestones</p>
        <h2 className="type-h2 mt-1 text-lumina-foreground">Growth Levels</h2>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <PrimaryStatTile icon={<I.Award size={20} />} value={current.name} label="Current level" hint={`Level ${current.level}`} />
        <PrimaryStatTile icon={<I.Users size={20} />} value={growth.leads_total} label="Total leads" hint="Views + applications + questions" />
        <PrimaryStatTile
          icon={<I.TrendingUp size={20} />}
          value={current.leads_to_next > 0 ? current.leads_to_next : 'Max'}
          label={current.leads_to_next > 0 ? `Leads to next level` : 'Top level reached'}
          hint={current.leads_to_next > 0 ? `at ${current.next_threshold} leads` : undefined}
        />
      </div>

      <div className="space-y-4">
        {growth.levels.map((lv) => (
          <div
            key={lv.level}
            className="student-card-hover rounded-2xl border border-lumina-border bg-lumina-card p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lumina-primary/10 text-lumina-primary font-bold">
                  {lv.level}
                </span>
                <div>
                  <p className="text-sm font-semibold text-lumina-foreground">{lv.name}</p>
                  <p className="text-xs text-lumina-muted-foreground">{lv.unlock}</p>
                </div>
              </div>
              {lv.unlocked ? (
                <StudentBadge variant="success">Unlocked</StudentBadge>
              ) : (
                <StudentBadge variant="info">Needs {lv.leads_to_next} more leads</StudentBadge>
              )}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <StudentProgress
                value={lv.unlocked ? 100 : lv.progress_pct}
                tone={lv.unlocked ? 'positive' : 'active'}
                className="h-2.5 flex-1"
              />
              <span className="text-xs font-medium text-lumina-muted-foreground tabular-nums">
                {lv.unlocked ? '100%' : `${lv.progress_pct}%`}
              </span>
            </div>
            <p className="mt-1.5 text-[10px] text-lumina-muted-foreground">Unlocks at {lv.min} leads</p>
          </div>
        ))}
      </div>
    </div>
  );
}

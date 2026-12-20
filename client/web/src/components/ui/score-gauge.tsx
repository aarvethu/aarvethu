// score-gauge.tsx — the AARVETHU Score shield / battery indicator (WS8).
//
// Zone semantics use fixed status colors (the documented status-color
// exception, like SUBJECT_VISUALS) so a college reads its standing at a glance:
//   protected ≥90 · stable 70–89 · needs attention 50–69 · at risk <50.
// Everywhere else the gauge inherits the Lumina canvas (navy in the college
// portal), so it never injects new content colors.
'use client';
import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { potentialPenalties } from '@/components/ui/score-factors';
import type { ScoringRules } from '@/features/college/hooks';

export type ScoreZone = 'protected' | 'stable' | 'needs_attention' | 'at_risk';

// User-directed deviation 2026-09-25: protected + stable are BOTH green
// (positive), so the score battery never renders a dark navy/blue fill. Amber
// and red remain for genuine attention/at-risk states. No dark #047857 fill —
// the green-led Progress Color Guide uses #10B981 for both healthy zones.
const ZONE_COLOR: Record<ScoreZone, string> = {
  protected: '#10B981',
  stable: '#10B981',
  needs_attention: '#D97706',
  at_risk: '#DC2626',
};

const ZONE_LABEL: Record<ScoreZone, string> = {
  protected: 'Protected',
  stable: 'Stable',
  needs_attention: 'Needs Attention',
  at_risk: 'At Risk',
};

const ZONE_VARIANT: Record<ScoreZone, 'success' | 'info' | 'warning' | 'danger'> = {
  protected: 'success',
  stable: 'info',
  needs_attention: 'warning',
  at_risk: 'danger',
};

// scoreZoneFromScore maps a bare score (public profile / summary contexts that
// carry no server health payload) onto the same four-zone scale.
export function scoreZoneFromScore(score: number): ScoreZone {
  if (score >= 90) return 'protected';
  if (score >= 70) return 'stable';
  if (score >= 50) return 'needs_attention';
  return 'at_risk';
}

export function scoreZoneColor(zone: string): string {
  return ZONE_COLOR[(zone as ScoreZone)] ?? ZONE_COLOR.stable;
}

export function scoreZoneLabel(zone: string): string {
  return ZONE_LABEL[(zone as ScoreZone)] ?? 'Stable';
}

export function scoreZoneVariant(zone: string): 'success' | 'info' | 'warning' | 'danger' {
  return ZONE_VARIANT[(zone as ScoreZone)] ?? 'info';
}

// ScoreBattery — a horizontal 0–100 fill with a terminal nub.
export function ScoreBattery({ score, zone, className = '' }: { score: number; zone: string; className?: string }) {
  const color = scoreZoneColor(zone);
  const pct = Math.max(0, Math.min(100, score));
  return (
    <div className={`flex items-center gap-1 ${className}`} role="img" aria-label={`AARVETHU Score ${pct} of 100`}>
      <div className="relative h-5 flex-1 overflow-hidden rounded-full bg-lumina-muted">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="h-2.5 w-1 rounded-full bg-lumina-muted-foreground/60" />
    </div>
  );
}

// ScoreShield — compact icon + score for stat tiles / headers.
export function ScoreShield({ score, zone, size = 18, className = '' }: { score: number; zone: string; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <I.Shield size={size} color={scoreZoneColor(zone)} />
      <span className="font-bold tabular-nums" style={{ color: scoreZoneColor(zone) }}>{score}</span>
    </span>
  );
}

export interface ScoreGaugeProps {
  health: { score: number; base: number; zone: string; penalties?: { weight: number; description: string }[] };
  children?: ReactNode;
  compact?: boolean;
}

// ScorePill — compact top-bar chip: shield + score + battery with a hover/click
// tooltip carrying the zone and the single biggest active deduction. When no
// deduction is active, the top POTENTIAL factor is shown instead so the pill is
// never an empty state (user-directed deviation 2026-09-25).
export function ScorePill({ health, rules, className = '' }: { health: ScoreGaugeProps['health']; rules?: ScoringRules; className?: string }) {
  const [open, setOpen] = useState(false);
  const deduction = health.base - health.score;
  const topPenalty = (health.penalties || []).find((p) => p.weight < 0) || health.penalties?.[0];
  const topRisk = potentialPenalties(rules)[0];
  return (
    <div
      className={`relative ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full border border-lumina-border bg-white px-3 py-2 shadow-md"
        aria-label={`AARVETHU Score ${health.score} of 100`}
      >
        <I.Shield size={16} color={scoreZoneColor(health.zone)} />
        <span className="text-sm font-bold tabular-nums" style={{ color: scoreZoneColor(health.zone) }}>
          {health.score}
        </span>
        <span className="hidden w-16 sm:block">
          <ScoreBattery score={health.score} zone={health.zone} />
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            style={{ transformOrigin: 'top right' }}
            className="absolute right-0 top-full z-30 mt-2 w-60 rounded-2xl border border-lumina-border bg-lumina-card p-3 text-left shadow-[var(--aur-elev-2)]"
          >
            <p className="text-xs font-semibold text-lumina-foreground">
              AARVETHU Score · {scoreZoneLabel(health.zone)}
            </p>
            <p className="mt-1 text-[11px] text-lumina-muted-foreground">Reward base {health.base} · of 100</p>
            {deduction > 0 ? (
              <p className="mt-1 text-[11px] font-medium" style={{ color: ZONE_COLOR.at_risk }}>
                −{deduction} pt{deduction === 1 ? '' : 's'}
                {topPenalty ? `: ${topPenalty.description}` : ''}
              </p>
            ) : (
              <p className="mt-1 text-[11px] font-medium" style={{ color: ZONE_COLOR.protected }}>
                No active deductions
              </p>
            )}
            {deduction <= 0 && topRisk && (
              <p className="mt-1 text-[11px]" style={{ color: ZONE_COLOR.needs_attention }}>
                Avoid: {topRisk.label} −{Math.abs(topRisk.points)} pt{Math.abs(topRisk.points) === 1 ? '' : 's'}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ScoreGauge — full breakdown card body: number, base, zone badge, battery and
// the single biggest active deduction (loss-aversion framing). compact=true
// renders the analytics-tab variant (user-directed 2026-09-25): a 2xl number
// with the base inline, a thin battery and one clamped summary line; all detail
// stays one click away in the ScoreFactors "Read more" dialog.
export function ScoreGauge({ health, rules, children, compact = false }: ScoreGaugeProps & { rules?: ScoringRules }) {
  const deduction = health.base - health.score;
  const topPenalty = (health.penalties || []).find((p) => p.weight < 0) || health.penalties?.[0];
  const topRisk = potentialPenalties(rules)[0];
  if (compact) {
    return (
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold leading-none tabular-nums" style={{ color: scoreZoneColor(health.zone) }}>
              {health.score}
            </span>
            <span className="text-[11px] font-medium text-lumina-muted-foreground">/100 · base {health.base}</span>
          </p>
          <StudentBadge variant={scoreZoneVariant(health.zone)}>{scoreZoneLabel(health.zone)}</StudentBadge>
        </div>
        <ScoreBattery score={health.score} zone={health.zone} className="[&>div:first-child]:h-2" />
        {deduction > 0 ? (
          <p className="line-clamp-2 text-xs font-medium" style={{ color: ZONE_COLOR.at_risk }}>
            Score reduced by {deduction} point{deduction === 1 ? '' : 's'}
            {topPenalty ? ` — ${topPenalty.description}` : ''}.
          </p>
        ) : (
          <p className="line-clamp-2 text-xs font-medium" style={{ color: ZONE_COLOR.protected }}>
            No active deductions
            {topRisk ? ` · avoid ${topRisk.label} (−${Math.abs(topRisk.points)} pt${Math.abs(topRisk.points) === 1 ? '' : 's'})` : ''}
          </p>
        )}
        {children}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-4xl font-bold leading-none tabular-nums" style={{ color: scoreZoneColor(health.zone) }}>
            {health.score}
          </p>
          <p className="mt-1 text-[11px] font-medium text-lumina-muted-foreground">of 100 · reward base {health.base}</p>
        </div>
        <StudentBadge variant={scoreZoneVariant(health.zone)}>{scoreZoneLabel(health.zone)}</StudentBadge>
      </div>
      <ScoreBattery score={health.score} zone={health.zone} />
      {deduction > 0 ? (
        <p className="text-xs font-medium" style={{ color: ZONE_COLOR.at_risk }}>
          Score reduced by {deduction} point{deduction === 1 ? '' : 's'}
          {topPenalty ? ` — ${topPenalty.description}` : ''}.
        </p>
      ) : (
        <p className="text-xs font-medium" style={{ color: ZONE_COLOR.protected }}>
          No active deductions
          {topRisk ? ` · avoid ${topRisk.label} (−${Math.abs(topRisk.points)} pt${Math.abs(topRisk.points) === 1 ? '' : 's'})` : ''}
        </p>
      )}
      {children}
    </div>
  );
}

// score-factors.tsx — the always-visible AARVETHU Score factors panel
// (user-directed deviation 2026-09-25). Rendered on the college Analytics tab
// (and reusable by the admin trust panel) so colleges can always see:
//
//   1. Active deductions now   — real, currently-applied penalties
//   2. Potential factors       — what WILL cost points if it happens
//   3. Earn-back opportunities — how to recover points
//
// The panel is intentionally a red-tinted card (loss-aversion framing) at ALL
// score levels — healthy or at-risk — because it is a permanent reference, not
// an error state. The red recipe reuses the established StudentInlineError
// treatment so no new color is invented. Every row carries a number and a text
// label, never color alone.
'use client';
import { I } from '@/components/ui/icons';
import { Btn } from '@/components/ui';
import type { ScoreEvent, ScoringFlagRule, ScoringRules } from '@/features/college/hooks';

// Human labels for the append-only event catalog (trustscore/model.go).
const EVENT_LABEL: Record<string, string> = {
  seat_update_stale: 'Late seat update',
  sla_breach: 'Application SLA breach',
  paid_application_rejected: 'Paid application rejected',
  admission_cancelled: 'Admission cancelled',
  seat_update_streak: 'Seat-update streak',
  sla_fast_response: 'Fast SLA response',
  admission_secured: 'Admission secured',
};

const BONUS_KEYS = ['seat_update_streak', 'sla_fast_response', 'admission_secured'] as const;

function eventLabel(type: string): string {
  return EVENT_LABEL[type] || type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

interface Factor {
  label: string;
  points: number;
  hint?: string;
}

// potentialPenalties lists the configurable deduction factors a college can
// avoid. Points come straight from the server rules — never invented.
export function potentialPenalties(rules?: ScoringRules): Factor[] {
  const penalties: Record<string, ScoringFlagRule> | undefined = rules?.penalties;
  if (!penalties) return [];
  return Object.entries(penalties).map(([type, rule]) => ({
    label: eventLabel(type),
    points: rule?.points ?? 0,
    hint: type === 'admission_cancelled' ? 'suspension risk' : undefined,
  }));
}

// earnBackBonuses lists the passive earn-back events, parsed from the bonus
// config's nested earn rules.
export function earnBackBonuses(rules?: ScoringRules): Factor[] {
  const bonuses = rules?.bonuses as Record<string, unknown> | undefined;
  if (!bonuses) return [];
  const out: Factor[] = [];
  for (const key of BONUS_KEYS) {
    const raw = bonuses[key];
    if (raw && typeof raw === 'object' && 'points' in raw) {
      const rule = raw as { points?: number; cap?: number };
      out.push({
        label: eventLabel(key),
        points: rule.points ?? 0,
        hint: rule.cap ? `cap +${rule.cap}` : undefined,
      });
    }
  }
  return out;
}

// activeDeductions returns only the currently-applied negative events.
export function activeDeductions(events?: ScoreEvent[]): ScoreEvent[] {
  return (events || []).filter((e) => e.weight < 0);
}

function FactorRow({ factor, tone }: { factor: Factor; tone: 'loss' | 'gain' }) {
  const loss = tone === 'loss';
  return (
    <li className="flex items-start justify-between gap-3 py-1.5">
      <span className={`flex items-center gap-2 text-xs ${loss ? 'text-red-700' : 'text-green-700'}`}>
        {loss ? <I.Alert size={12} /> : <I.TrendingUp size={12} />}
        <span>
          {factor.label}
          {factor.hint && <span className="ml-1 text-[10px] opacity-80">({factor.hint})</span>}
        </span>
      </span>
      <span className={`shrink-0 text-xs font-bold tabular-nums ${loss ? 'text-red-700' : 'text-green-700'}`}>
        {loss ? '−' : '+'}
        {Math.abs(factor.points)}
      </span>
    </li>
  );
}

export function ScoreFactors({
  events,
  rules,
  preview = false,
  onReadMore,
  className = '',
}: {
  events?: ScoreEvent[];
  rules?: ScoringRules;
  preview?: boolean;
  onReadMore?: () => void;
  className?: string;
}) {
  const active = activeDeductions(events);
  const potential = potentialPenalties(rules);
  const earnBack = earnBackBonuses(rules);
  const shown = potential.slice(0, 4);
  const hidden = potential.length - shown.length;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="flex items-center gap-2 text-sm font-bold">
        <I.Alert size={16} /> Factors that can reduce your AARVETHU Score
      </p>
      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700 dark:bg-red-900/60 dark:text-red-200">
        {potential.length} risk factor{potential.length === 1 ? '' : 's'}
      </span>
    </div>
  );

  // Preview mode (user-directed 2026-09-25): the panel renders HORIZONTALLY on
  // the Analytics tab — a wrapping row of the first few factor chips plus the
  // active-deduction count — so it uses the wide left column instead of a tall
  // vertical list. "Read more" opens the full panel (all deductions + every
  // potential factor + earn-back) in the dialog. Kept always visible at every
  // score level as a permanent loss-aversion reference.
  if (preview) {
    return (
      <div
        className={`flex h-full flex-col rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 ${className}`}
      >
        {header}
        <p className={`mt-2 text-xs font-medium ${active.length > 0 ? '' : 'text-green-700'}`}>
          {active.length > 0
            ? `${active.length} active deduction${active.length === 1 ? '' : 's'} now`
            : 'No active deductions — you are clear right now.'}
        </p>
        {shown.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {shown.map((f) => (
              <span
                key={f.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white/70 px-2.5 py-1 text-[11px] font-semibold dark:border-red-900 dark:bg-red-950/40"
              >
                <I.Alert size={11} />
                {f.label}
                <span className="tabular-nums">−{Math.abs(f.points)}</span>
              </span>
            ))}
            {hidden > 0 && (
              <span className="inline-flex items-center rounded-full border border-red-200 bg-white/70 px-2.5 py-1 text-[11px] font-semibold dark:border-red-900 dark:bg-red-950/40">
                +{hidden} more
              </span>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs opacity-80">Scoring factors unavailable right now.</p>
        )}
        <div className="mt-auto flex justify-end pt-3">
          <Btn size="sm" variant="outline" tone="danger" aria-haspopup="dialog" onClick={onReadMore}>
            Read more
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 ${className}`}
    >
      {header}

      {/* 1. Active deductions — always rendered, even when zero */}
      <div className="mt-3">
        <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">Active deductions now</p>
        {active.length > 0 ? (
          <ul className="mt-1 divide-y divide-red-200/70 dark:divide-red-900/60">
            {active.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 py-1.5 text-xs">
                <span className="flex items-center gap-2">
                  <I.Alert size={12} />
                  {e.description || eventLabel(e.event_type)}
                </span>
                <span className="shrink-0 font-bold tabular-nums">
                  {e.weight} pt{Math.abs(e.weight) === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs font-medium text-green-700">
            No active deductions — you are clear right now.
          </p>
        )}
      </div>

      {/* 2. Potential factors to avoid — always rendered, with numbers */}
      <div className="mt-3">
        <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">Potential factors to avoid</p>
        {potential.length > 0 ? (
          <ul className="mt-1 divide-y divide-red-200/70 dark:divide-red-900/60">
            {potential.map((f) => (
              <FactorRow key={f.label} factor={f} tone="loss" />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs opacity-80">Scoring factors unavailable right now.</p>
        )}
      </div>

      {/* 3. Earn-back opportunities — green rows for contrast inside the card */}
      {earnBack.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">Earn-back opportunities</p>
          <ul className="mt-1 divide-y divide-green-200/70 dark:divide-green-900/50">
            {earnBack.map((f) => (
              <FactorRow key={f.label} factor={f} tone="gain" />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

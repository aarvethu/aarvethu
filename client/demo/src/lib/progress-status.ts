// progress-status.ts — ONE source of truth for progress/health semantics
// (user-directed deviation 2026-09-25). The Progress Color Guide maps:
//
//   positive (green)  — achieved / on track / unlocked / completed
//   active   (green)  — in progress / pending / running (green-led guide: an
//                       ordinary in-flight bar is green, never blue)
//   warning  (amber)  — approaching a deadline / needs correction
//   stalled  (red)    — failed / overdue / suspended / rejected
//
// Every progress bar, gauge and status row resolves its color through this
// palette, so pages never invent per-page status colors (AGENTS.md §3.8).
// Color is never the only signal: each tone also carries a label and an arrow
// direction for an icon/accessible cue. The hex values are the documented
// status-color exception (like SUBJECT_VISUALS / score zones) built on the
// established T/C tokens — not new brand colors. No dark/black fills.
import { T, C } from '@/lib/tokens';

export type ProgressTone = 'positive' | 'active' | 'warning' | 'stalled';

export interface ProgressStatusDef {
  tone: ProgressTone;
  /** Solid fill / accent color. */
  color: string;
  /** Human-readable semantic label (non-color signal). */
  label: string;
  /** Direction cue for an icon: improving / neutral / degrading. */
  arrow: 'up' | 'right' | 'down';
}

export const PROGRESS_STATUS: Record<ProgressTone, ProgressStatusDef> = {
  positive: { tone: 'positive', color: T.growth, label: 'On track', arrow: 'up' },
  active: { tone: 'active', color: T.growth, label: 'In progress', arrow: 'right' },
  warning: { tone: 'warning', color: '#D97706', label: 'Needs attention', arrow: 'down' },
  stalled: { tone: 'stalled', color: C.danger, label: 'Stalled', arrow: 'down' },
};

export interface ProgressToneOptions {
  /** Deadline state, when the bar is time-bound. */
  deadline?: 'none' | 'approaching' | 'passed';
  /** Force the stalled tone (failed / suspended / overdue). */
  stalled?: boolean;
  /** Value at which the bar is considered positively achieved (default 100). */
  positiveAt?: number;
}

// progressTone picks the semantic tone for a 0–100 progress value. Color must
// NEVER be the only signal, so callers render `label` alongside it.
export function progressTone(value: number, opts: ProgressToneOptions = {}): ProgressStatusDef {
  if (opts.stalled) return PROGRESS_STATUS.stalled;
  if (opts.deadline === 'passed') return PROGRESS_STATUS.stalled;
  if (opts.deadline === 'approaching') return PROGRESS_STATUS.warning;
  const positiveAt = opts.positiveAt ?? 100;
  if (value >= positiveAt) return PROGRESS_STATUS.positive;
  return PROGRESS_STATUS.active;
}

// progressToneColor is the small convenience accessor for inline fills.
export function progressToneColor(tone: ProgressTone): string {
  return PROGRESS_STATUS[tone].color;
}

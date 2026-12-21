'use client';
// student-stats.tsx — the shared stat-tile recipes (Lumina, green-led).
// Unslop pass 2026-12-16: flat neutral cards with hairline borders; the
// gradient fills, decorative circles, pointer-tracking spotlight glow and
// hover-lift/shadow motion are removed. Stat values use medium weight so
// hierarchy comes from size and color.
import type { ReactNode } from 'react';
import { StudentProgress } from '@/components/ui/student-feedback';
import { PROGRESS_STATUS, type ProgressTone } from '@/lib/progress-status';

const ICON_TONES = {
  success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  danger: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300',
  info: 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
} as const;

// Green-led Progress Color Guide (user-directed 2026-09-25): stat tiles are
// green-primary with one neutral, one info-blue, and amber used only for
// status. No dark/black fills. Keys are kept for compile compatibility; the
// meaning is "dominant accent", not the literal hue.
const PASTELS = {
  indigo: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  teal: 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300',
  sky: 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
  violet: 'bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300',
  orange: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
} as const;

export type PastelStatTone = keyof typeof PASTELS;

// Green-led subject accents (no loud multicolor). The palette opens on the
// growth green and steps through teal/green tints, with a single info-blue.
export const SUBJECT_VISUALS = [
  { accent: '#10B981', background: '#d1fae5', tone: 'indigo' },
  { accent: '#14B8A6', background: '#ccfbf1', tone: 'teal' },
  { accent: '#0EA5E9', background: '#e0f2fe', tone: 'sky' },
  { accent: '#059669', background: '#d1fae5', tone: 'indigo' },
  { accent: '#D97706', background: '#fef3c7', tone: 'orange' },
] as const;

export function GradientStatCard({
  tone = 'success',
  icon,
  value,
  label,
}: {
  tone?: keyof typeof ICON_TONES;
  icon: ReactNode;
  value: ReactNode;
  label: string;
}) {
  return (
    <div className="rounded-2xl border border-lumina-border bg-lumina-card p-5">
      <div className="flex items-center gap-4">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${ICON_TONES[tone]}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xl font-medium text-lumina-foreground sm:text-2xl">{value}</p>
          <p className="mt-0.5 text-xs text-lumina-muted-foreground">{label}</p>
        </div>
      </div>
    </div>
  );
}

export function PastelStatTile({
  tone,
  icon,
  value,
  label,
  hint,
  action,
  info,
  onClick,
}: {
  tone?: PastelStatTone;
  icon: ReactNode;
  value: ReactNode;
  label: string;
  hint?: string;
  action?: string;
  info?: ReactNode;
  onClick?: () => void;
}) {
  const resolvedTone: PastelStatTone = tone ?? 'indigo';
  const content = (
    <>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/60 dark:bg-white/10">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-2xl font-medium leading-none text-lumina-foreground">{value}</span>
          <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-lumina-muted-foreground sm:text-xs">
            <span className="min-w-0 leading-tight tracking-tight">{label}</span>
            {info}
          </span>
          {hint && <span className="mt-1 block text-[10px] text-lumina-muted-foreground">{hint}</span>}
        </span>
      </div>
      {action && <span className="mt-3 block text-[11px] font-medium">{action}</span>}
    </>
  );

  const className = `student-card-hover aur-elev-1 w-full rounded-2xl p-4 text-left outline-none hover:-translate-y-1 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2 ${PASTELS[resolvedTone]}`;
  return onClick ? <button type="button" onClick={onClick} className={className}>{content}</button> : <div className={className}>{content}</div>;
}

// PrimaryStatTile — the platform stat recipe (user-directed 2026-09-25). Same
// geometry as PastelStatTile but a NEUTRAL white card with a green icon box, so
// every portal (college analytics/overview/growth/applications/admissions,
// admin, student) reads on the green-led Progress Color Guide. It no longer
// resolves to the (former) dark canvas primary, so no navy/dark fills leak in.
export function PrimaryStatTile({
  icon,
  value,
  label,
  hint,
  action,
  info,
  onClick,
}: {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  hint?: string;
  action?: string;
  info?: ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-2xl font-medium leading-none text-lumina-foreground">{value}</span>
          <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-lumina-muted-foreground sm:text-xs">
            <span className="min-w-0 leading-tight tracking-tight">{label}</span>
            {info}
          </span>
          {hint && <span className="mt-1 block text-[10px] text-lumina-muted-foreground">{hint}</span>}
        </span>
      </div>
      {action && <span className="mt-3 block text-[11px] font-medium text-emerald-700">{action}</span>}
    </>
  );
  const className =
    'student-card-hover aur-elev-1 w-full rounded-2xl border border-lumina-border bg-lumina-card p-4 text-left outline-none hover:-translate-y-1 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2';
  return onClick ? (
    <button type="button" onClick={onClick} className={className}>{content}</button>
  ) : (
    <div className={className}>{content}</div>
  );
}

export function ProgressStatRow({
  label,
  value,
  remaining,
  tone = 'positive',
  statusLabel,
}: {
  label: string;
  value: number;
  remaining?: string;
  tone?: ProgressTone;
  statusLabel?: string;
}) {
  const status = PROGRESS_STATUS[tone];
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-lumina-foreground">{label}</p>
        <p className="text-xs font-medium tabular-nums" style={{ color: status.color }}>{value}%</p>
      </div>
      <StudentProgress value={value} tone={tone} label={statusLabel ?? status.label} className="h-2.5" />
      <div className="mt-1.5 flex items-center justify-between gap-3 text-lumina-muted-foreground">
        <span className="text-xs font-medium" style={{ color: status.color }}>
          {statusLabel ?? status.label}
        </span>
        <span className="flex items-center gap-2">
          <span className="text-xs">{value}% complete</span>
          {remaining && <span className="text-[10px]">{remaining}</span>}
        </span>
      </div>
    </div>
  );
}

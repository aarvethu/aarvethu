'use client';
// student-stats.tsx — the shared stat-tile recipes (Lumina, green-led). Tiles
// carry the shared pointer-tracking `aur-spotlight` glow (user-directed
// 2026-12-14); it is decorative only and disappears under reduced motion.
import { useRef, type ReactNode } from 'react';
import { useSpotlight } from '@/lib/use-spotlight';
import { StudentProgress } from '@/components/ui/student-feedback';
import { PROGRESS_STATUS, type ProgressTone } from '@/lib/progress-status';

const GRADIENTS = {
  success: 'from-green-500 to-emerald-600',
  danger: 'from-red-500 to-rose-600',
  info: 'from-emerald-500 via-teal-500 to-green-600',
} as const;

// Green-led Progress Color Guide (user-directed 2026-09-25): stat tiles are
// green-primary with one neutral, one info-blue, and amber used only for
// status. No dark/black fills. Keys are kept for compile compatibility; the
// meaning is "dominant accent", not the literal hue.
const PASTELS = {
  indigo: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  teal: 'bg-teal-100 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
  violet: 'bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300',
  orange: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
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
  tone?: keyof typeof GRADIENTS;
  icon: ReactNode;
  value: ReactNode;
  label: string;
}) {
  return (
    <div className={`relative overflow-hidden rounded-[32px] border-0 bg-gradient-to-br ${GRADIENTS[tone]} p-5 shadow-[var(--lumina-card-shadow)]`}>
      <span className="absolute right-0 top-0 h-24 w-24 -translate-y-12 translate-x-12 rounded-full bg-white/10" />
      <span className="absolute bottom-0 left-0 h-16 w-16 translate-y-8 -translate-x-8 rounded-full bg-white/10" />
      <div className="relative flex items-center gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white sm:h-16 sm:w-16 sm:rounded-2xl dark:bg-white/10">
          {icon}
        </div>
        <div>
          <p className="text-lg font-bold text-white sm:text-xl md:text-3xl">{value}</p>
          <p className="text-[11px] text-white/85 sm:text-sm">{label}</p>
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
  tone: PastelStatTone;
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
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/50 dark:bg-white/10">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-2xl font-bold leading-none text-lumina-foreground">{value}</span>
          <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-lumina-muted-foreground sm:text-xs">
            <span className="truncate">{label}</span>
            {info}
          </span>
          {hint && <span className="mt-1 block text-[10px] text-lumina-muted-foreground">{hint}</span>}
        </span>
      </div>
      {action && <span className="mt-3 block text-[11px] font-semibold">{action} →</span>}
    </>
  );

  const className = `student-card-hover aur-spotlight w-full rounded-2xl p-4 text-left shadow-sm outline-none hover:-translate-y-1 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2 ${PASTELS[tone]}`;
  const ref = useSpotlight<HTMLDivElement | HTMLButtonElement>();
  return onClick ? (
    <button ref={ref as React.Ref<HTMLButtonElement>} type="button" onClick={onClick} className={className}>{content}</button>
  ) : (
    <div ref={ref as React.Ref<HTMLDivElement>} className={className}>{content}</div>
  );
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
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-2xl font-bold leading-none text-lumina-foreground">{value}</span>
          <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-lumina-muted-foreground sm:text-xs">
            <span className="truncate">{label}</span>
            {info}
          </span>
          {hint && <span className="mt-1 block text-[10px] text-lumina-muted-foreground">{hint}</span>}
        </span>
      </div>
      {action && <span className="mt-3 block text-[11px] font-semibold text-emerald-700">{action} →</span>}
    </>
  );
  const className =
    'student-card-hover aur-spotlight w-full rounded-2xl border border-lumina-border bg-lumina-card p-4 text-left shadow-sm outline-none hover:-translate-y-1 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2';
  const ref = useSpotlight<HTMLDivElement | HTMLButtonElement>();
  return onClick ? (
    <button ref={ref as React.Ref<HTMLButtonElement>} type="button" onClick={onClick} className={className}>{content}</button>
  ) : (
    <div ref={ref as React.Ref<HTMLDivElement>} className={className}>{content}</div>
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
        <p className="text-sm font-semibold text-lumina-foreground">{label}</p>
        <p className="text-xs font-bold tabular-nums" style={{ color: status.color }}>{value}%</p>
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

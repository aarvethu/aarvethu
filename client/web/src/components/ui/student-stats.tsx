import type { ReactNode } from 'react';
import { StudentProgress } from '@/components/ui/student-feedback';
import { PROGRESS_STATUS, type ProgressTone } from '@/lib/progress-status';

const GRADIENTS = {
  success: 'from-green-500 to-emerald-600',
  danger: 'from-red-500 to-rose-600',
  info: 'from-blue-500 via-blue-600 to-indigo-600',
} as const;

const PASTELS = {
  indigo: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300',
  teal: 'bg-teal-100 text-teal-600 dark:bg-teal-950/40 dark:text-teal-300',
  sky: 'bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300',
  orange: 'bg-orange-100 text-orange-600 dark:bg-orange-950/40 dark:text-orange-300',
} as const;

export type PastelStatTone = keyof typeof PASTELS;

export const SUBJECT_VISUALS = [
  { accent: '#0d9488', background: '#ccfbf1', tone: 'teal' },
  { accent: '#4f46e5', background: '#e0e7ff', tone: 'indigo' },
  { accent: '#0284c7', background: '#e0f2fe', tone: 'sky' },
  { accent: '#7c3aed', background: '#f3e8ff', tone: 'violet' },
  { accent: '#ea580c', background: '#ffedd5', tone: 'orange' },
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
  onClick,
}: {
  tone: PastelStatTone;
  icon: ReactNode;
  value: ReactNode;
  label: string;
  hint?: string;
  action?: string;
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
          <span className="mt-1 block truncate text-[11px] font-medium text-lumina-muted-foreground sm:text-xs">{label}</span>
          {hint && <span className="mt-1 block text-[10px] text-lumina-muted-foreground">{hint}</span>}
        </span>
      </div>
      {action && <span className="mt-3 block text-[11px] font-semibold">{action} →</span>}
    </>
  );

  const className = `student-card-hover w-full rounded-2xl p-4 text-left shadow-sm outline-none hover:-translate-y-1 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2 ${PASTELS[tone]}`;
  return onClick ? <button type="button" onClick={onClick} className={className}>{content}</button> : <div className={className}>{content}</div>;
}

// PrimaryStatTile — the college enterprise monochrome stat recipe (rebrand
// 2026-09-24). Same geometry as PastelStatTile but resolves to the canvas
// primary (navy inside `.college-canvas`), so enterprise pages show one
// primary scale instead of candy pastels.
export function PrimaryStatTile({
  icon,
  value,
  label,
  hint,
  action,
  onClick,
}: {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  hint?: string;
  action?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lumina-primary/10 text-lumina-primary">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-2xl font-bold leading-none text-lumina-foreground">{value}</span>
          <span className="mt-1 block truncate text-[11px] font-medium text-lumina-muted-foreground sm:text-xs">{label}</span>
          {hint && <span className="mt-1 block text-[10px] text-lumina-muted-foreground">{hint}</span>}
        </span>
      </div>
      {action && <span className="mt-3 block text-[11px] font-semibold text-lumina-primary">{action} →</span>}
    </>
  );
  const className =
    'student-card-hover w-full rounded-2xl border border-lumina-primary/15 bg-lumina-primary/[0.06] p-4 text-left shadow-sm outline-none hover:-translate-y-1 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2';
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

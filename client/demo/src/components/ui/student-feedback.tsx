import type { ReactNode } from 'react';
import { PROGRESS_STATUS, progressToneColor, type ProgressTone } from '@/lib/progress-status';

const TINTED_BADGES = {
  success: 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300 dark:border dark:border-emerald-800',
  danger: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  info: 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300',
} as const;

// Unslop pass 2026-12-16: the gold badge is a flat amber fill (no gradient).
const SOLID_BADGES = {
  success: 'bg-green-500 text-white',
  danger: 'bg-red-500 text-white',
  warning: 'bg-yellow-500 text-white',
  info: 'bg-blue-500 text-white',
  gold: 'bg-amber-500 text-white',
  purple: 'bg-purple-600 text-white',
} as const;

export type StudentBadgeVariant = keyof typeof SOLID_BADGES;

export function studentStatusVariant(status: string): StudentBadgeVariant {
  const normalized = status.toLowerCase();
  if (/rejected|failed|withdrawn|cancelled|canceled|suspended|reported|overdue|unavailable/.test(normalized)) return 'danger';
  if (/confirmed|verified|approved|paid|resolved|closed|active|offer|shortlisted/.test(normalized)) return 'success';
  if (/pending|submitted|draft|review|correction|processing|requested/.test(normalized)) return 'warning';
  return 'info';
}

export function StudentBadge({
  variant = 'info',
  appearance = 'tinted',
  className = '',
  children,
}: {
  variant?: StudentBadgeVariant;
  appearance?: 'tinted' | 'solid';
  className?: string;
  children: ReactNode;
}) {
  const badgeClass = appearance === 'tinted' && variant in TINTED_BADGES
    ? TINTED_BADGES[variant as keyof typeof TINTED_BADGES]
    : SOLID_BADGES[variant];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${badgeClass} ${className}`}>
      {children}
    </span>
  );
}

export function StudentProgress({
  value,
  tone = 'positive',
  label,
  className = '',
}: {
  value: number;
  tone?: ProgressTone;
  label?: string;
  className?: string;
}) {
  const safeValue = Math.min(100, Math.max(0, value));
  const semanticLabel = label ?? PROGRESS_STATUS[tone].label;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safeValue}
      aria-label={semanticLabel}
      className={`h-4 overflow-hidden rounded-full bg-lumina-muted ${className}`}
    >
      <div
        className="h-full rounded-full transition-[width]"
        style={{ width: `${safeValue}%`, background: progressToneColor(tone) }}
      />
    </div>
  );
}

export function StudentSkeleton({ className = '' }: { className?: string }) {
  return <div className={`rounded-md bg-lumina-muted/70 ${className}`} aria-hidden="true" />;
}

export function StudentInlineError({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="alert"
      className={`rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300 ${className}`}
    >
      {children}
    </div>
  );
}

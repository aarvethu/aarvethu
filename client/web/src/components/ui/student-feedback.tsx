import type { ReactNode } from 'react';

const TINTED_BADGES = {
  success: 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300 dark:border dark:border-emerald-800',
  danger: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  info: 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300',
} as const;

const SOLID_BADGES = {
  success: 'bg-green-500 text-white',
  danger: 'bg-red-500 text-white',
  warning: 'bg-yellow-500 text-white',
  info: 'bg-blue-500 text-white',
  gold: 'bg-gradient-to-r from-amber-400 to-yellow-500 text-white',
  purple: 'bg-purple-600 text-white',
} as const;

export function StudentBadge({
  variant = 'info',
  appearance = 'tinted',
  className = '',
  children,
}: {
  variant?: keyof typeof SOLID_BADGES;
  appearance?: 'tinted' | 'solid';
  className?: string;
  children: ReactNode;
}) {
  const badgeClass = appearance === 'tinted' && variant in TINTED_BADGES
    ? TINTED_BADGES[variant as keyof typeof TINTED_BADGES]
    : SOLID_BADGES[variant];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${badgeClass} ${className}`}>
      {children}
    </span>
  );
}

export function StudentProgress({
  value,
  className = '',
}: {
  value: number;
  className?: string;
}) {
  const safeValue = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safeValue}
      className={`h-4 overflow-hidden rounded-full bg-lumina-secondary ${className}`}
    >
      <div className="h-full rounded-full bg-lumina-primary transition-[width]" style={{ width: `${safeValue}%` }} />
    </div>
  );
}

export function StudentSkeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-lumina-muted ${className}`} aria-hidden="true" />;
}

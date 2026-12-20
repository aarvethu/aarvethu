// sliding-tabs.tsx — the shared sliding tab highlight (user-directed 2026-12-14).
// One `layoutId` per strip: the active pill glides between tabs on a spring and
// every consumer shares the same physics. Reduced motion snaps the pill.
import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

export function SlidingTabStrip({
  tabs,
  active,
  onChange,
  ariaLabel,
  className = '',
}: {
  tabs: ReadonlyArray<{ id: string; label: ReactNode }>;
  active: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 460, damping: 38 };

  return (
    <div className={`aur-tab-strip gap-1 pb-1 ${className}`.trim()} role="tablist" aria-label={ariaLabel}>
      {tabs.map((t) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(t.id)}
            className="aur-interactive relative whitespace-nowrap px-3.5 py-2 text-sm font-semibold rounded-xl"
            style={{ color: isActive ? 'hsl(var(--lumina-primary))' : 'hsl(var(--lumina-muted-foreground))' }}
          >
            {isActive && (
              <motion.span
                layoutId={`sliding-tab-${ariaLabel}`}
                className="pointer-events-none absolute inset-0 rounded-xl bg-lumina-primary/12 ring-1 ring-lumina-primary/25"
                transition={transition}
              />
            )}
            <span className="relative z-[1]">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

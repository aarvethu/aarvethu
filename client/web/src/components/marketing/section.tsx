// section.tsx — the ONE public content-section rhythm + container (user-directed
// decision, 2026-10-10; §6.1ar). Wraps content in the shared PAGE_CONTAINER and a
// single vertical rhythm so public pages stop hand-typing `max-w-[1536px] mx-auto
// px-4 sm:px-5 lg:px-6` and stop drifting between space-y-12 / mb-10 / mb-5.
//
// Pages render inside <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
// so this block owns horizontal padding (same convention as the landing page).
import type { ReactNode } from 'react';
import { PAGE_CONTAINER } from '@/lib/tokens';

export function MarketingSection({
  eyebrow,
  title,
  lead,
  children,
  size = 'md',
  className = '',
}: {
  eyebrow?: string;
  title?: string;
  lead?: ReactNode;
  children: ReactNode;
  /** Vertical rhythm: `sm` for tight follow-on blocks, `md` is the default. */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const rhythm = size === 'sm' ? 'py-6 md:py-8' : size === 'lg' ? 'py-10 md:py-16' : 'py-8 md:py-10';
  const hasHeader = Boolean(eyebrow || title || lead);
  return (
    <section className={`${rhythm} ${className}`}>
      <div className={PAGE_CONTAINER}>
        {hasHeader && (
          <header className="mb-6 max-w-3xl">
            {eyebrow && (
              <p className="text-xs font-bold uppercase tracking-widest text-lumina-primary">
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-lumina-foreground md:text-3xl">
                {title}
              </h2>
            )}
            {lead && (
              <p className="mt-2 text-sm leading-relaxed text-lumina-muted-foreground md:text-base">
                {lead}
              </p>
            )}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}

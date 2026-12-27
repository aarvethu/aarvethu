// page-hero.tsx — the ONE public page header (user-directed decision, 2026-10-10;
// docs/client-web-architecture.md §6.1ar). Flat canvas variant: no gradient band,
// no hero image — a white-surfaced header whose text sits directly on the page
// canvas inside the shared PAGE_CONTAINER.
//
// This replaces the same hand-copied markup that used to live in five places
// (about, partner, partner/founding100, legal-doc-page, landing-view). One spec,
// one component: eyebrow (trust blue, uppercase) → H1 → muted lead → optional
// meta / actions / slot.
//
// Color: the eyebrow stays trust blue as an explicit design decision (a
// role-brand moment, AGENTS.md §3.8). The title and lead use the Lumina content
// tokens so public headers match every other content surface. Radii per §3.8b.
import type { ReactNode } from 'react';
import { T, PAGE_CONTAINER } from '@/lib/tokens';

export function PageHero({
  eyebrow,
  title,
  lead,
  meta,
  actions,
  children,
  className = '',
}: {
  eyebrow: string;
  title?: string;
  lead?: ReactNode;
  /** Small badge/meta row rendered under the lead (legal version/effective). */
  meta?: ReactNode;
  /** Primary action row rendered under the lead. */
  actions?: ReactNode;
  /** Free slot for page-specific content (e.g. the Founding 100+ notice). */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`pt-8 pb-4 md:pt-12 md:pb-6 ${className}`}>
      <div className={PAGE_CONTAINER}>
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.trust }}>
            {eyebrow}
          </p>
          {title && (
            <h1 className="mt-2 text-3xl font-black tracking-tight text-lumina-foreground md:text-4xl">
              {title}
            </h1>
          )}
          {lead && (
            <p className="mt-3 text-sm leading-relaxed text-lumina-muted-foreground md:text-base">
              {lead}
            </p>
          )}
          {meta && <div className="mt-5 flex flex-wrap items-center gap-2">{meta}</div>}
          {actions && <div className="mt-5 flex flex-wrap items-center gap-3">{actions}</div>}
          {children}
        </div>
      </div>
    </header>
  );
}

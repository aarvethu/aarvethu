// mobile-nav.tsx — slide-in drawer for all navigation on <md (Phase D).
// Provides the mobile navigation that was previously missing (hamburger + drawer).
'use client';
import { useEffect, useRef } from 'react';
import { T, C } from '@/lib/tokens';
import { I } from '@/components/ui/icons';

export type MobileNavLink = {
  label: string;
  path: string;
  icon?: React.ReactNode;
  onClick?: () => void;
};

export const MobileNav: React.FC<{
  open: boolean;
  onClose: () => void;
  brand: string;
  links: MobileNavLink[];
  footer?: React.ReactNode;
}> = ({ open, onClose, brand, links, footer }) => {
  const drawerRef = useRef<HTMLDivElement>(null);

  // Close on Escape, trap Tab inside the drawer, restore focus on close and lock
  // body scroll while open.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const drawer = drawerRef.current;
    const focusables = () =>
      Array.from(
        drawer?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => !el.hasAttribute('disabled'));

    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 md:hidden" style={{ background: '#00000066' }} onClick={onClose}>
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        className="absolute inset-y-0 left-0 w-[min(288px,80vw)] flex flex-col"
        style={{ background: T.surface }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: T.border }}>
          <span className="font-bold tracking-tight text-lg" style={{ color: T.trust }}>
            {brand}
          </span>
          <button onClick={onClose} aria-label="Close menu" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl">
            <I.X size={20} color={T.muted} />
          </button>
        </div>
        <nav className="flex flex-col p-3 overflow-y-auto">
          {links.map((l, i) => (
            <button
              key={i}
              className="flex items-center gap-3 px-3 py-3.5 text-sm font-medium rounded-xl hover:opacity-80"
              style={{ color: T.ink }}
              onClick={() => {
                onClose();
                l.onClick?.();
              }}
            >
              {l.icon}
              {l.label}
            </button>
          ))}
        </nav>
        {footer && <div className="mt-auto p-5 border-t" style={{ borderColor: T.border }}>{footer}</div>}
      </div>
    </div>
  );
};

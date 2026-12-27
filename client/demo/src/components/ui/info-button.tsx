// info-button.tsx — the platform's inline "i" explainer (user-directed
// 2026-09-30). One shared primitive explains a control and, crucially, names the
// other portal + page it changes. Two variants:
//   popover (default) — tiny anchored card for card headers and form fields
//   modal             — wide dialog for page/tab-level walkthroughs
// No new dependency: same hand-rolled positioning as ScorePill (score-gauge.tsx).
// Lumina-only styling; single-open-at-a-time via pointerdown-outside + Escape.
'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { I } from './icons';
import { Modal } from './index';

const KEPT_POPOVER_TITLES = new Set(['Live preview', 'Application funnel', 'Profile Form Builder']);

export type HelpImpact = { portal: string; page: string; effect: string };
export type HelpEntry = { title: string; what: string; impacts: HelpImpact[]; note?: string };

function HelpBody({ entry }: { entry: HelpEntry }) {
  return (
    <div className="space-y-2.5 text-left">
      <div>
        <p className="text-xs font-bold text-lumina-foreground">What this does</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-lumina-muted-foreground">{entry.what}</p>
      </div>
      {entry.impacts.length > 0 && (
        <div>
          <p className="text-xs font-bold text-lumina-foreground">Where it changes things</p>
          <ul className="mt-1 space-y-1.5">
            {entry.impacts.map((im, i) => (
              <li key={`${im.portal}-${im.page}-${i}`} className="text-[11px] leading-relaxed text-lumina-muted-foreground">
                <span className="font-semibold text-lumina-foreground">
                  {im.portal} · {im.page}
                </span>{' '}
                — {im.effect}
              </li>
            ))}
          </ul>
        </div>
      )}
      {entry.note && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-relaxed text-amber-800">
          {entry.note}
        </p>
      )}
    </div>
  );
}

export function InfoButton({
  entry,
  variant = 'popover',
  align = 'left',
  label,
}: {
  entry: HelpEntry;
  variant?: 'popover' | 'modal';
  align?: 'left' | 'right';
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!entry) return null;
  // InfoButton clutter reduction (Wave 1): page-level modal explainers stay;
  // inline popovers render only for genuinely non-obvious policy/formula help.
  if (variant !== 'modal' && !KEPT_POPOVER_TITLES.has(entry.title)) return null;

  const ariaLabel = label ?? `About ${entry.title}`;
  const triggerClass =
    'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-lumina-muted-foreground transition-colors hover:bg-lumina-muted hover:text-lumina-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary';

  if (variant === 'modal') {
    return (
      <>
        <button type="button" onClick={() => setModalOpen(true)} aria-label={ariaLabel} aria-haspopup="dialog" className={triggerClass}>
          <I.Info size={14} />
        </button>
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={entry.title} wide>
          <HelpBody entry={entry} />
        </Modal>
      </>
    );
  }

  return (
    <div ref={ref} className="relative inline-block align-middle">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={ariaLabel} aria-expanded={open} className={triggerClass}>
        <I.Info size={14} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label={entry.title}
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            style={{ transformOrigin: align === 'right' ? 'top right' : 'top left' }}
            className={`absolute top-full z-30 mt-2 w-72 max-w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-lumina-border bg-lumina-card p-3 shadow-[var(--aur-elev-2)] ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            <p className="mb-2 text-xs font-bold text-lumina-foreground">{entry.title}</p>
            <HelpBody entry={entry} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

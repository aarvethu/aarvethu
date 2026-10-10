// LandingCollegeTabs — the segmented tab strip that sits on top of the
// Popular Colleges card (user-directed deviation 2026-10-10, §6.1c / §6.1as).
//
// Presentational only: the parent owns the active value and the filter. Tabs are
// the leading "All" plus one per verified category from GET /api/colleges/categories
// (labels via categoryDisplayName()). The active tab is a solid action-orange
// segment with a small tail that curls onto the card below; inactive tabs are
// light-grey pills. See docs/client-web-architecture.md §6.1c / §6.1as.
'use client';
import { useEffect, useRef } from 'react';
import { T, C } from '@/lib/tokens';

export interface LandingCollegeTab {
  value: string; // '' = All
  label: string;
}

export function LandingCollegeTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: LandingCollegeTab[];
  active: string; // '' = All
  onChange: (value: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the active tab in view when it changes (e.g. a deep-linked category far
  // down the strip). block:'nearest' stops the page from jumping vertically.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [active]);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Filter colleges by category"
      className="aur-hide-scrollbar relative z-10 flex items-end gap-2 overflow-x-auto px-5 pb-3 scroll-px-5"
    >
      {tabs.map((t) => {
        const on = t.value === active;
        return (
          <button
            key={t.value || 'all'}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.value)}
            className="relative h-10 shrink-0 rounded-t-xl px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aarvethu-trust"
            style={on ? { background: T.action, color: '#fff' } : { background: C.bubble, color: T.ink }}
          >
            {t.label}
            {on && (
              <span
                aria-hidden
                className="absolute left-0 top-full h-3 w-3"
                style={{ background: T.action, borderTopRightRadius: 6, borderBottomLeftRadius: 2 }}
              />
            )}
          </button>
        );
      })}
      {/* Trailing gutter: guarantees the last tab stops px-5 from the edge even
          where a flex scroller does not honour scroll-container end padding. */}
      <span aria-hidden className="w-5 shrink-0" />
    </div>
  );
}

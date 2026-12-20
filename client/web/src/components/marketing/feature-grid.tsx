// feature-grid.tsx — the icon-chip feature grid (user-directed decision,
// 2026-10-10; §6.1ar). Replaces the generated-looking "text-xs inside a p-3
// bordered list" that About used. Each tile is a Lumina content tile: 16px radius
// (inner-tile scale, §3.8b), icon chip 12px radius on a green primary tint, a
// `text-base font-semibold` title and a `text-sm` body. Tiles carry the shared
// pointer-tracking spotlight glow (2026-12-14; decorative, reduced-motion off).
import type { ReactNode } from 'react';
import { useSpotlight } from '@/lib/use-spotlight';

export interface FeatureItem {
  icon: ReactNode;
  title: string;
  description?: string;
}

function FeatureTile({ item }: { item: FeatureItem }) {
  const ref = useSpotlight<HTMLDivElement>();
  return (
    <div ref={ref} className="aur-spotlight h-full rounded-2xl border border-lumina-border bg-lumina-card p-5">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-lumina-primary/10 text-lumina-primary">
        {item.icon}
      </span>
      <p className="mt-4 text-base font-semibold text-lumina-foreground">{item.title}</p>
      {item.description && (
        <p className="mt-1.5 text-sm leading-relaxed text-lumina-muted-foreground">
          {item.description}
        </p>
      )}
    </div>
  );
}

export function FeatureGrid({
  items,
  columns = 3,
}: {
  items: FeatureItem[];
  columns?: 2 | 3 | 4;
}) {
  const gridCols =
    columns === 2
      ? 'sm:grid-cols-2'
      : columns === 4
        ? 'sm:grid-cols-2 lg:grid-cols-4'
        : 'sm:grid-cols-2 lg:grid-cols-3';
  return (
    <div className={`grid grid-cols-1 gap-4 ${gridCols}`}>
      {items.map((item) => (
        <FeatureTile key={item.title} item={item} />
      ))}
    </div>
  );
}

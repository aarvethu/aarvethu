// data-viz.tsx — zero-dependency chart helpers (HorizontalProgressBar, MiniBarChart).
'use client';
import React from 'react';

export function HorizontalProgressBar({
  value,
  max = 100,
  label,
  showPercent = true,
  tone = '#0A5C3D',
}: {
  value: number;
  max?: number;
  label?: string;
  showPercent?: boolean;
  tone?: string;
}) {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, Math.round((Number(value) || 0) / safeMax * 100)));
  return (
    <div className="w-full">
      {(label || showPercent) && (
        <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
          {label && <span className="font-medium text-lumina-foreground">{label}</span>}
          {showPercent && <span className="tabular-nums text-[#5C6579]">{pct}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
        className="h-2 w-full overflow-hidden rounded-full bg-lumina-muted"
      >
        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: tone }} />
      </div>
    </div>
  );
}

export type BarDatum = { label: string; value: number; hint?: string };

export function MiniBarChart({
  data,
  height = 96,
  ariaLabel = 'Monthly trend',
  tone = '#0A5C3D',
}: {
  data: BarDatum[];
  height?: number;
  ariaLabel?: string;
  tone?: string;
}) {
  if (!data || data.length === 0) {
    return <p className="text-xs text-[#5C6579]">No data for this period yet.</p>;
  }
  const max = Math.max(1, ...data.map((d) => Number(d.value) || 0));
  return (
    <div role="img" aria-label={ariaLabel} className="flex w-full items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => {
        const v = Number(d.value) || 0;
        const h = Math.max(2, Math.round((v / max) * 100));
        return (
          <div key={`${d.label}-${i}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={d.hint ?? `${d.label}: ${v}`}>
            <div
              className="w-full rounded-t-md transition-[height] duration-300"
              style={{ height: `${h}%`, background: tone, opacity: v > 0 ? 1 : 0.25 }}
            />
          </div>
        );
      })}
    </div>
  );
}

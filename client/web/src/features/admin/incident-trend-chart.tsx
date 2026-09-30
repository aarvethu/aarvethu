// incident-trend-chart.tsx — inline SVG trend for the incident console
// (client-web-architecture §6.1ag). Deliberately dependency-free: there is no
// chart library in package.json and adding one would violate the Lumina UI law
// (AGENTS §3.8). Colours come from the single progress-status palette.
'use client';
import { PROGRESS_STATUS } from '@/lib/progress-status';
import type { IncidentBucket } from './hooks';

const W = 600;
const H = 120;
const PAD = 8;

export function IncidentTrendChart({ buckets }: { buckets: IncidentBucket[] }) {
  if (!buckets.length) {
    return <p className="text-xs text-lumina-muted-foreground">No trend data yet.</p>;
  }
  const max = Math.max(1, ...buckets.map((b) => b.total));
  const stepX = buckets.length > 1 ? (W - PAD * 2) / (buckets.length - 1) : 0;
  const x = (i: number) => PAD + i * stepX;
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);

  const line = buckets.map((b, i) => `${x(i).toFixed(1)},${y(b.total).toFixed(1)}`).join(' ');
  const area = `${PAD},${H - PAD} ${line} ${(W - PAD).toFixed(1)},${H - PAD}`;
  const totalColor = PROGRESS_STATUS.active.color;
  const criticalColor = PROGRESS_STATUS.stalled.color;

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-24 w-full"
        role="img"
        aria-label={`Incident trend, last ${buckets.length} hours, peak ${max}`}
      >
        <polygon points={area} fill={totalColor} opacity={0.12} />
        <polyline points={line} fill="none" stroke={totalColor} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        {buckets.map((b, i) =>
          b.critical > 0 ? (
            <circle key={b.hour} cx={x(i)} cy={y(b.critical)} r={3} fill={criticalColor} />
          ) : null,
        )}
      </svg>
      <div className="mt-1 flex items-center justify-between text-[10px] text-lumina-muted-foreground">
        <span>{new Date(buckets[0].hour).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric' })}</span>
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: totalColor }} /> total
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: criticalColor }} /> critical
          </span>
        </span>
        <span>{new Date(buckets[buckets.length - 1].hour).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric' })}</span>
      </div>
    </div>
  );
}

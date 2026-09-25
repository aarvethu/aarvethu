// features/college/tabs/admissions-trends.tsx — admission counts over time
// (WS5). Year-on-year summary + a monthly bar chart per selected year, and a
// custom date range. Rendered with inline SVG in the Lumina stat idiom — no
// chart library, no new palette (bars resolve to the canvas primary).
'use client';
import { useMemo, useState } from 'react';
import { Card, TSelect, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import type { CollegeApplication } from '@/features/admissions/hooks';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function admittedDate(a: CollegeApplication): string {
  return a.offer_accepted_at || a.updated_at || a.created_at;
}

interface Bar {
  label: string;
  value: number;
}

function Bars({ data }: { data: Bar[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 640;
  const h = 150;
  const pad = 28;
  const slot = (w - pad * 2) / Math.max(1, data.length);
  const barW = Math.max(4, slot * 0.7);
  const step = data.length > 16 ? Math.ceil(data.length / 12) : 1;
  return (
    <svg viewBox={`0 0 ${w} ${h + 26}`} className="w-full" role="img" aria-label="Admissions over time">
      {data.map((d, i) => {
        const bh = (d.value / max) * (h - pad);
        const x = pad + i * slot + (slot - barW) / 2;
        const cx = x + barW / 2;
        return (
          <g key={`${d.label}-${i}`}>
            <rect x={x} y={h - bh} width={barW} height={bh} rx={4} className="fill-lumina-primary" />
            {d.value > 0 && (
              <text x={cx} y={h - bh - 5} textAnchor="middle" className="fill-lumina-muted-foreground text-[10px]">
                {d.value}
              </text>
            )}
            {(i % step === 0 || i === data.length - 1) && (
              <text x={cx} y={h + 16} textAnchor="middle" className="fill-lumina-muted-foreground text-[10px]">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
      <line x1={pad} y1={h} x2={w - pad} y2={h} className="stroke-lumina-border" />
    </svg>
  );
}

export function AdmissionsTrends({ applications }: { applications: CollegeApplication[] }) {
  const admitted = useMemo(
    () => applications.filter((a) => a.status === 'offer' || a.status === 'confirmed'),
    [applications],
  );

  const years = useMemo(() => {
    const set = new Set<number>();
    admitted.forEach((a) => {
      const y = new Date(admittedDate(a)).getFullYear();
      if (!Number.isNaN(y)) set.add(y);
    });
    if (set.size === 0) set.add(new Date().getFullYear());
    return [...set].sort((a, b) => b - a);
  }, [admitted]);

  const [year, setYear] = useState(years[0]);
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const countFor = useMemo(
    () => (y: number) => admitted.filter((a) => new Date(admittedDate(a)).getFullYear() === y).length,
    [admitted],
  );

  const monthly = useMemo(() => {
    const buckets = Array<number>(12).fill(0);
    admitted.forEach((a) => {
      const d = new Date(admittedDate(a));
      if (d.getFullYear() === year) buckets[d.getMonth()]++;
    });
    return buckets.map((value, i) => ({ label: MONTHS[i], value }));
  }, [admitted, year]);

  const daily = useMemo<Bar[]>(() => {
    if (!from || !to) return [];
    const start = new Date(from);
    const end = new Date(to);
    if (Number.isNaN(+start) || Number.isNaN(+end) || end < start) return [];
    const out: Bar[] = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      const key = cursor.toISOString().slice(0, 10);
      out.push({ label: key.slice(5), value: admitted.filter((a) => admittedDate(a).slice(0, 10) === key).length });
      cursor.setDate(cursor.getDate() + 1);
      if (out.length > 120) break;
    }
    return out;
  }, [admitted, from, to]);

  const thisYear = countFor(year);
  const lastYear = countFor(year - 1);
  const delta = lastYear > 0 ? Math.round(((thisYear - lastYear) / lastYear) * 100) : null;
  const customTotal = daily.reduce((s, d) => s + d.value, 0);

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-lumina-foreground">
          <I.BarChart size={16} /> Admission trends
        </p>
        <div className="flex items-center gap-2">
          <TSelect
            value={custom ? 'custom' : 'monthly'}
            onChange={(e) => setCustom(e.target.value === 'custom')}
            className="!text-xs"
            aria-label="Trend range"
          >
            <option value="monthly">Monthly</option>
            <option value="custom">Custom range</option>
          </TSelect>
          {!custom && (
            <TSelect value={year} onChange={(e) => setYear(Number(e.target.value))} className="!text-xs" aria-label="Year">
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </TSelect>
          )}
        </div>
      </div>

      {custom ? (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium text-lumina-muted-foreground">
              From
              <TInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-medium text-lumina-muted-foreground">
              To
              <TInput type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1" />
            </label>
          </div>
          {daily.length > 0 ? (
            <>
              <PrimaryStatTile icon={<I.Users size={18} />} value={customTotal} label="Admissions in range" />
              <Bars data={daily} />
            </>
          ) : (
            <p className="text-xs text-lumina-muted-foreground">Pick a start and end date to chart admissions in that window.</p>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <PrimaryStatTile icon={<I.Users size={18} />} value={thisYear} label={`Admissions in ${year}`} />
            <PrimaryStatTile icon={<I.Calendar size={18} />} value={lastYear} label={`Admissions in ${year - 1}`} />
            <PrimaryStatTile
              icon={<I.TrendingUp size={18} />}
              value={delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta}%`}
              label="Year on year"
              hint={delta === null ? 'No prior-year data' : `${thisYear} vs ${lastYear}`}
            />
          </div>
          <Bars data={monthly} />
        </>
      )}
    </Card>
  );
}

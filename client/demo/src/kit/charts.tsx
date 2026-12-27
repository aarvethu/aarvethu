"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Download, Minus } from "lucide-react";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { csvDownload, Section } from "./ui";

export interface Series { key: string; name: string; color?: string }
export interface ChartView { label: string; keys: string[] }
interface Range { label: string; points: number }

const FALLBACK = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

const countFmt = (v: number) => (Math.abs(v) >= 100000 ? `${(v / 100000).toFixed(1)}L` : Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(0)}k` : Math.round(v).toLocaleString("en-IN"));
const moneyFmt = (v: number) => (Math.abs(v) >= 10000000 ? `₹${(v / 10000000).toFixed(1)}Cr` : Math.abs(v) >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : Math.abs(v) >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${Math.round(v).toLocaleString("en-IN")}`);

/** Real, interactive chart: card with title, subtitle, range + series controls, headline total vs prior period, and a breakdown table with CSV export. */
export function ChartBlock({ title, sub, data, xKey, series, type = "bar", stacked, yLabel, name, tag, fmt, money, ranges, views, hint }:
{ title: string; sub?: string; data: Record<string, string | number>[]; xKey: string; series: Series[]; type?: "bar" | "line" | "area"; stacked?: boolean; yLabel?: string; name: string; tag?: ReactNode; fmt?: (n: number) => string; money?: boolean; ranges?: Range[]; views?: ChartView[]; hint?: string }) {
  const valueFmt = fmt ?? (money ? (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}` : (n: number) => Math.round(n).toLocaleString("en-IN"));
  const axisFmt = money ? moneyFmt : countFmt;
  const colorOf = (s: Series, i: number) => s.color ?? FALLBACK[i % 5];

  const [off, setOff] = useState<Set<string>>(new Set());
  const [view, setView] = useState<string>("all");
  const [range, setRange] = useState<string>(ranges ? ranges[ranges.length - 1].label : "");
  const shown = series.filter((s) => !off.has(s.key) && (view === "all" || views?.find((v) => v.label === view)?.keys.includes(s.key)));
  const visible = shown.length ? shown : [series[0]];

  const pts = ranges?.find((r) => r.label === range)?.points ?? data.length;
  const slice = useMemo(() => (pts >= data.length ? data : data.slice(-pts)), [data, pts]);
  const prev = useMemo(() => (pts >= data.length ? [] : data.slice(Math.max(0, data.length - pts * 2), data.length - pts)), [data, pts]);
  const sum = (rows: Record<string, string | number>[], keys: string[]) => rows.reduce((a, r) => a + keys.reduce((b, k) => b + Number(r[k] ?? 0), 0), 0);
  const total = sum(slice, visible.map((s) => s.key));
  const prior = sum(prev, visible.map((s) => s.key));
  const delta = prior > 0 ? Math.round(((total - prior) / prior) * 100) : null;
  const periodWord = ranges && pts < data.length ? `the last ${pts} weeks` : "the whole period";

  const config = useMemo(() => Object.fromEntries(series.map((s, i) => [s.key, { label: s.name, color: colorOf(s, i) }])) as ChartConfig, [series]);

  const tooltipFormatter = (value: unknown, _n: unknown, item: { dataKey?: string | number; payload?: Record<string, string | number> }) => {
    const rowTotal = item.payload ? series.reduce((a, s) => a + Number(item.payload?.[s.key] ?? 0), 0) : 0;
    const share = rowTotal > 0 ? ` · ${Math.round((Number(value) / rowTotal) * 100)}% of this ${money ? "week" : "row"}` : "";
    return <><span className="font-mono font-medium tabular-nums">{valueFmt(Number(value))}</span><span className="text-muted-foreground">{share}</span></>;
  };

  const grid = <CartesianGrid strokeDasharray="3 4" stroke="var(--border)" strokeOpacity={0.6} vertical={false} />;
  const xAxis = <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} minTickGap={16} />;
  const yAxis = <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => axisFmt(v)} {...(yLabel ? { label: { value: yLabel, angle: -90, position: "insideLeft", style: { fontSize: 11, fill: "var(--muted-foreground)" } } } : {})} />;

  const chart = type === "bar" ? (
    <BarChart data={slice} margin={{ top: 8, right: 12, bottom: 4, left: 4 }} barCategoryGap="24%">
      {grid}{xAxis}{yAxis}
      <ChartTooltip cursor={{ fill: "var(--accent)", opacity: 0.45 }} content={<ChartTooltipContent formatter={tooltipFormatter} />} />
      {visible.map((s) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={`var(--color-${s.key})`} radius={[6, 6, 0, 0]} maxBarSize={42} {...(stacked ? { stackId: "a" } : {})} />)}
    </BarChart>
  ) : type === "line" ? (
    <LineChart data={slice} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
      {grid}{xAxis}{yAxis}
      <ChartTooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltipContent formatter={tooltipFormatter} />} />
      {visible.map((s) => <Line key={s.key} dataKey={s.key} name={s.name} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }} />)}
    </LineChart>
  ) : (
    <AreaChart data={slice} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
      <defs>{series.map((s) => (
        <linearGradient key={s.key} id={`grad-${name}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={`var(--color-${s.key})`} stopOpacity={0.22} />
          <stop offset="100%" stopColor={`var(--color-${s.key})`} stopOpacity={0.02} />
        </linearGradient>))}</defs>
      {grid}{xAxis}{yAxis}
      <ChartTooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltipContent formatter={tooltipFormatter} />} />
      {visible.map((s) => <Area key={s.key} dataKey={s.key} name={s.name} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} fill={`url(#grad-${name}-${s.key})`} fillOpacity={1} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }} {...(stacked ? { stackId: "a" } : {})} />)}
    </AreaChart>
  );

  return <Section title={title} sub={sub} tag={tag} actions={
    <div className="flex flex-wrap items-center justify-end gap-2">
      {ranges && ranges.length > 1 ? <div role="group" aria-label="Date range" className="flex overflow-hidden rounded-md border text-xs">
        {ranges.map((r) => <button key={r.label} aria-pressed={range === r.label} onClick={() => setRange(r.label)} className={cn("px-2.5 py-1 font-medium transition-colors", range === r.label ? "bg-primary text-primary-foreground" : "bg-background hover:bg-accent")}>{r.label}</button>)}
      </div> : null}
      <Button size="sm" variant="outline" onClick={() => csvDownload(name, [xKey, ...visible.map((s) => s.name)], slice.map((d) => [d[xKey] ?? "", ...visible.map((s) => d[s.key] ?? 0)]))}><Download />Export CSV</Button>
    </div>}>
    <div className="aur-data-card p-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-display text-2xl font-semibold num" aria-label={`Total for ${periodWord}`}>{valueFmt(total)}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {delta !== null ? <span className={cn("inline-flex items-center gap-0.5 font-medium num", delta > 0 ? "text-ok" : delta < 0 ? "text-bad" : "")}>
              {delta > 0 ? <ArrowUpRight className="size-3.5" /> : delta < 0 ? <ArrowDownRight className="size-3.5" /> : <Minus className="size-3.5" />}
              {Math.abs(delta)}% vs previous period</span> : <span>No earlier period to compare</span>}
            <span className="opacity-70">· {periodWord}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5 text-xs" role="group" aria-label="Series">
          {views && views.length ? <div className="mr-2 flex flex-wrap items-center gap-1.5">
            <Chip on={view === "all"} onClick={() => setView("all")}>All</Chip>
            {views.map((v) => <Chip key={v.label} on={view === v.label} onClick={() => setView(view === v.label ? "all" : v.label)}>{v.label}</Chip>)}
            <span className="mx-1 h-4 w-px bg-border" /></div> : null}
          {series.map((s, i) => <Chip key={s.key} on={!off.has(s.key)} swatch={colorOf(s, i)} onClick={() => setOff((p) => {
            const n = new Set(p); if (n.has(s.key)) n.delete(s.key); else { n.add(s.key); if (series.length - n.size === 0) return p; } return n; })}>{s.name}</Chip>)}
        </div>
      </div>
      <div className="h-64 min-w-0" role="img" aria-label={`${title}. Use the controls above to switch the date range and choose which lines to show.`}>
        <ChartContainer config={config} className="aspect-auto h-full w-full">{chart}</ChartContainer>
      </div>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      <details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">Show the numbers behind this chart</summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-md border"><table className="w-full text-xs"><thead className="sticky top-0 bg-muted"><tr><th className="px-2 py-1.5 text-left font-medium">{xKey}</th>{visible.map((s) => <th key={s.key} className="px-2 py-1.5 text-right font-medium">{s.name}</th>)}</tr></thead>
          <tbody>{slice.map((d, i) => <tr key={i} className="border-t"><td className="px-2 py-1.5">{d[xKey]}</td>{visible.map((s) => <td key={s.key} className="px-2 py-1.5 text-right num">{valueFmt(Number(d[s.key] ?? 0))}</td>)}</tr>)}</tbody></table></div></details>
    </div></Section>;
}

function Chip({ on, onClick, children, swatch }: { on: boolean; onClick: () => void; children: ReactNode; swatch?: string }) {
  return <button aria-pressed={on} onClick={onClick} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground")}>
    {swatch ? <span aria-hidden className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: swatch }} /> : null}{children}</button>;
}

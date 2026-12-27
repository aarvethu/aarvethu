"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNav as useRouter } from "@/lib/nav";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, csvDownload, Empty } from "./ui";
import { label as lbl } from "@/domain/labels";

export interface Col<T> { key: string; label: string; cell: (r: T) => ReactNode; sort?: (r: T) => string | number; csv?: (r: T) => string | number; className?: string; hide?: "sm" | "md" | "lg" }
export interface Filter<T> { key: string; label: string; get: (r: T) => string; options?: string[]; fmt?: (v: string) => string }
export interface Bulk<T> { label: string; run: (rows: T[]) => void; destructive?: boolean }
interface Props<T> {
  rows: T[]; cols: Col<T>[]; rowKey: (r: T) => string; filters?: Filter<T>[]; search?: (r: T) => string; onOpen?: (r: T) => void; bulk?: Bulk<T>[];
  exportName?: string; empty: { title: string; hint?: string; action?: ReactNode }; pageSize?: number; url?: boolean; sort?: { key: string; dir: "asc" | "desc" }; keyboard?: boolean; toolbar?: ReactNode; searchPlaceholder?: string; activeKey?: string | null;
}
const HIDE = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell" };

/** Flat, full-width table: search, filter pills with counts, sorting, pagination, bulk bar, CSV export, URL-backed filters. */
export function DataTable<T>({ rows, cols, rowKey, filters = [], search, onOpen, bulk, exportName, empty, pageSize = 25, url = true, sort: sort0, keyboard, toolbar, searchPlaceholder, activeKey }: Props<T>) {
  const loc = useLocation(); const router = useRouter();
  const params = useMemo(() => new URLSearchParams(url ? loc.searchStr : ""), [loc.searchStr, url]);
  const [local, setLocal] = useState<Record<string, string>>({});
  const get = (k: string) => (url ? params.get(k) ?? "" : local[k] ?? "");
  const set = (patch: Record<string, string>) => {
    if (!url) { setLocal((p) => ({ ...p, ...patch })); return; }
    const p = new URLSearchParams(loc.searchStr); for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString(); router.history.replace(loc.pathname + (s ? `?${s}` : ""));
  };
  const q = get("q"); const fRaw = get("f"); const page = Math.max(1, Number(get("p")) || 1);
  const sizeRaw = Number(get("n")) || pageSize;
  const size = [10, 25, 50].includes(sizeRaw) ? sizeRaw : 25;
  // Debounced search: the box updates as you type, the URL (and the list) follows 250 ms later.
  const [qInput, setQInput] = useState(q);
  const deb = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setQInput(q); }, [q]);
  const searchNow = (v: string) => { setQInput(v); if (deb.current) clearTimeout(deb.current); deb.current = setTimeout(() => set({ q: v, p: "" }), 250); };
  const active = useMemo(() => Object.fromEntries(fRaw.split(",").filter(Boolean).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; })) as Record<string, string>, [fRaw]);
  const setFilter = (k: string, v: string) => { const n = { ...active }; if (v) n[k] = v; else delete n[k]; set({ f: Object.entries(n).map(([a, b]) => `${a}:${b}`).join(","), p: "" }); };
  const [sort, setSort] = useState(sort0 ?? null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState(0);

  const searched = useMemo(() => { const n = q.trim().toLowerCase(); return n && search ? rows.filter((r) => search(r).toLowerCase().includes(n)) : rows; }, [rows, q, search]);
  const filtered = useMemo(() => searched.filter((r) => filters.every((f) => !active[f.key] || f.get(r) === active[f.key])), [searched, filters, active]);
  const sorted = useMemo(() => { if (!sort) return filtered; const c = cols.find((x) => x.key === sort.key); if (!c?.sort) return filtered; const s = c.sort; return [...filtered].sort((a, b) => { const x = s(a), y = s(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.dir === "asc" ? 1 : -1); }); }, [filtered, sort, cols]);
  const pages = Math.max(1, Math.ceil(sorted.length / size)); const pg = Math.min(page, pages);
  const view = sorted.slice((pg - 1) * size, pg * size);
  const picked = sorted.filter((r) => sel.has(rowKey(r)));

  useEffect(() => {
    if (!keyboard) return;
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable || document.querySelector("[role=dialog]")) { return; }
      if (e.key === "j") setCursor((c) => Math.min(view.length - 1, c + 1)); else if (e.key === "k") setCursor((c) => Math.max(0, c - 1));
      else if (e.key === "Enter" || e.key === "o") { const r = view[cursor]; if (r && onOpen) { e.preventDefault(); onOpen(r); } }
      else if (e.key === "x") { const r = view[cursor]; if (r && bulk) toggle(rowKey(r)); }
      else if (e.key === "/") { e.preventDefault(); document.getElementById("dt-search")?.focus(); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  });
  const toggle = (k: string) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const exportCsv = () => csvDownload(exportName ?? "export", cols.map((c) => c.label), (picked.length ? picked : sorted).map((r) => cols.map((c) => { if (c.csv) return c.csv(r); if (c.sort) return c.sort(r); const v = c.cell(r); return typeof v === "string" || typeof v === "number" ? v : ""; })));

  if (rows.length === 0) return <Empty {...empty} />;
  return <div>
    <div className="mb-2 flex flex-wrap items-center gap-2">
      {search ? <div className="relative w-full sm:w-72"><Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="dt-search" value={qInput} onChange={(e) => searchNow(e.target.value)} placeholder={searchPlaceholder ?? "Search"} aria-label="Search" className="h-8 pl-8 pr-8" />
        {qInput ? <button aria-label="Clear search" onClick={() => searchNow("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-3.5" /></button> : keyboard ? <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-sm border px-1 text-[10px] text-muted-foreground sm:block">/</kbd> : null}</div> : null}
      {filters.filter((f) => (f.options ?? uniq(searched, f)).length > 6).map((f) => <Select key={f.key} value={active[f.key] ?? "__all"} onValueChange={(v) => setFilter(f.key, v === "__all" ? "" : v)}><SelectTrigger className="h-8 w-auto min-w-36 gap-2" aria-label={f.label}><span className="text-muted-foreground">{f.label}:</span><SelectValue /></SelectTrigger><SelectContent><SelectItem value="__all">All</SelectItem>{(f.options ?? uniq(searched, f)).map((o) => <SelectItem key={o} value={o}>{(f.fmt ?? lbl)(o)}</SelectItem>)}</SelectContent></Select>)}
      {(qInput || Object.keys(active).length > 0) ? <Pill on={false} onClick={() => { searchNow(""); set({ q: "", f: "", p: "" }); }}>Reset filters <span className="num opacity-70">{(qInput ? 1 : 0) + Object.keys(active).length}</span></Pill> : null}
      <div className="ml-auto flex items-center gap-2">{toolbar}{exportName ? <Button variant="outline" size="sm" onClick={exportCsv}><Download />Export CSV</Button> : null}</div>
    </div>
    {filters.filter((f) => (f.options ?? uniq(searched, f)).length <= 6).map((f) => { const opts = f.options ?? uniq(searched, f); return <div key={f.key} className="mb-2 flex flex-wrap items-center gap-1.5 text-xs"><span className="mr-1 w-16 shrink-0 text-muted-foreground">{f.label}</span>
      <Pill on={!active[f.key]} onClick={() => setFilter(f.key, "")}>All <span className="opacity-70 num">{searched.length}</span></Pill>
      {opts.map((o) => <Pill key={o} on={active[f.key] === o} onClick={() => setFilter(f.key, active[f.key] === o ? "" : o)}>{(f.fmt ?? lbl)(o)} <span className="opacity-70 num">{searched.filter((r) => f.get(r) === o).length}</span></Pill>)}</div>; })}
    {bulk && picked.length > 0 ? <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center gap-2 bg-primary px-3 py-1.5 text-sm text-primary-foreground"><span className="font-medium num">{picked.length} selected</span><span className="flex-1" />{bulk.map((b) => <Button key={b.label} size="sm" variant={b.destructive ? "destructive" : "secondary"} onClick={() => { b.run(picked); setSel(new Set()); }}>{b.label}</Button>)}<Button size="icon-sm" variant="ghost" aria-label="Clear selection" onClick={() => setSel(new Set())}><X /></Button></div> : null}
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead><tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
          {bulk ? <th className="w-8 px-2 py-2"><Checkbox aria-label="Select page" checked={view.length > 0 && view.every((r) => sel.has(rowKey(r)))} onCheckedChange={(c) => setSel((s) => { const n = new Set(s); for (const r of view) { if (c) n.add(rowKey(r)); else n.delete(rowKey(r)); } return n; })} /></th> : null}
          {cols.map((c) => <th key={c.key} className={cn("px-2 py-2 font-medium whitespace-nowrap", c.hide && HIDE[c.hide], c.className)}>{c.sort ? <button className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => setSort((s) => (s?.key === c.key ? (s.dir === "asc" ? { key: c.key, dir: "desc" } : null) : { key: c.key, dir: "asc" }))}>{c.label}{sort?.key === c.key ? sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}</button> : c.label}</th>)}
        </tr></thead>
        <tbody>{view.map((r, i) => { const k = rowKey(r); return <tr key={k} data-active={activeKey === k || undefined} className={cn("border-b last:border-b-0 align-top data-[active]:bg-accent", onOpen && "cursor-pointer hover:bg-accent/60", keyboard && i === cursor && "shadow-[inset_2px_0_0_var(--primary)] bg-accent/40", sel.has(k) && "bg-accent")} onClick={() => { setCursor(i); onOpen?.(r); }}>
          {bulk ? <td className="px-2 py-[calc(0.55rem*var(--density))]" onClick={(e) => e.stopPropagation()}><Checkbox aria-label="Select row" checked={sel.has(k)} onCheckedChange={() => toggle(k)} /></td> : null}
          {cols.map((c) => <td key={c.key} className={cn("px-2 py-[calc(0.55rem*var(--density))]", c.hide && HIDE[c.hide], c.className)}>{c.cell(r)}</td>)}</tr>; })}
          {view.length === 0 ? <tr><td colSpan={cols.length + (bulk ? 1 : 0)} className="px-3 py-8 text-center text-muted-foreground">{q ? <>No matches for “{q}”. </> : <>No matches for these filters. </>}<button className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => set({ q: "", f: "", p: "" })}>Clear filters</button></td></tr> : null}
        </tbody></table></Card>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span className="num">{sorted.length === 0 ? "0 results" : `${(pg - 1) * size + 1}–${Math.min(pg * size, sorted.length)} of ${sorted.length}`}{sorted.length !== rows.length ? ` (filtered from ${rows.length})` : ""}{keyboard ? <span className="ml-3 hidden lg:inline">J / K move · Enter open{bulk ? " · X select" : ""}</span> : null}</span>
      <span className="flex items-center gap-3">
        <span className="flex items-center gap-1.5">Rows per page
          <Select value={String(size)} onValueChange={(v) => set({ n: v, p: "1" })}><SelectTrigger className="h-7 w-[4.5rem]" aria-label="Rows per page"><SelectValue /></SelectTrigger><SelectContent>{[10, 25, 50].map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent></Select></span>
        {pages > 1 ? <span className="flex items-center gap-1"><Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={pg <= 1} onClick={() => set({ p: String(pg - 1) })}><ChevronLeft /></Button><span className="px-2 num">Page {pg} of {pages}</span><Button variant="outline" size="icon-sm" aria-label="Next page" disabled={pg >= pages} onClick={() => set({ p: String(pg + 1) })}><ChevronRight /></Button></span> : null}
      </span>
    </div></div>;
}
function uniq<T>(rows: T[], f: Filter<T>) { return [...new Set(rows.map(f.get))].filter(Boolean).sort(); }
function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button aria-pressed={on} onClick={onClick} className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent")}>{children}</button>;
}

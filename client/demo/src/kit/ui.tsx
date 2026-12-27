"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNav as useRouter } from "@/lib/nav";
import { ArrowDownRight, ArrowUpRight, ChevronRight, FileText, Minus, RotateCw, Upload, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { label, tone, ERR } from "@/domain/labels";
import { useNotes } from "@/services";
import { can, isAdminOnly, type Perm } from "@/domain/rules";
import type { Ev, Role, Tone } from "@/domain/types";

/* ---------- time ---------- */
export function useNow(ms = 30_000) { const [n, set] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n; }
export const fmtDate = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const fmtDT = (t: number) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export function dur(ms: number) { const m = Math.abs(ms) / 60000; if (m < 60) return `${Math.max(1, Math.round(m))}m`; const h = m / 60; if (h < 48) return `${Math.floor(h)}h ${Math.round(m % 60)}m`; return `${Math.floor(h / 24)}d ${Math.floor(h % 24)}h`; }
export const ago = (t: number, now = Date.now()) => `${dur(now - t)} ago`;

/* ---------- navigation ---------- */
export function Go({ href, className, children, title }: { href: string; className?: string; children: ReactNode; title?: string }) {
  const router = useRouter();
  return <a href={href} title={title} className={className} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); router.history.push(href); }}>{children}</a>;
}
export const useGo = () => { const router = useRouter(); return (href: string) => router.history.push(href); };

/* ---------- status + SLA ---------- */
const TONE: Record<Tone, string> = { ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", info: "bg-info-soft text-info", mute: "bg-muted text-muted-foreground" };
export function Status({ v, text, t }: { v: string; text?: string | undefined; t?: Tone | undefined }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", TONE[t ?? tone(v)])}><span className="size-1.5 rounded-full bg-current" aria-hidden />{text ?? label(v)}</span>;
}
export function slaState(due: number, now: number, warnMs = 6 * 3_600_000): { t: Tone; text: string; breached: boolean } {
  const left = due - now; if (left < 0) return { t: "bad", text: `Breached ${dur(left)} ago`, breached: true };
  return { t: left < warnMs ? "warn" : "ok", text: `${dur(left)} left`, breached: false };
}
export function Sla({ due, done, doneText = "Met" }: { due: number; done?: boolean; doneText?: string }) {
  const now = useNow(); if (done) return <span className="text-xs text-muted-foreground">{doneText}</span>;
  const s = slaState(due, now);
  return <span className={cn("inline-flex items-center gap-1 text-xs font-medium num whitespace-nowrap", s.t === "bad" ? "text-bad" : s.t === "warn" ? "text-warn" : "text-ok")} title={`Due ${fmtDT(due)}`}><span className={cn("size-1.5 rounded-full bg-current", s.t !== "ok" && "animate-pulse")} aria-hidden />{s.text}</span>;
}

/* ---------- prototype tag (EXISTING PARITY / PROPOSED NEW) ---------- */
export function Tag({ kind = "new", children }: { kind?: "new" | "parity" | "built"; children?: ReactNode }) {
  const on = useNotes(); if (!on) return null;
  const t = kind === "new" ? "PROPOSED NEW" : kind === "built" ? "MISSING-UI · BUILT" : "EXISTING PARITY";
  return <span className={cn("ml-2 inline-flex items-center gap-1 rounded-sm border border-dashed px-1.5 py-px align-middle font-mono text-[10px] font-medium normal-case tracking-normal", kind === "parity" ? "border-info text-info" : "border-warn bg-warn-soft text-warn")}>{t}{children ? <span className="font-sans">· {children}</span> : null}</span>;
}

/* ---------- layout primitives (flat, rule-separated, no nested cards) ---------- */
export function Page({ title, sub, actions, children, tag }: { title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode; tag?: ReactNode }) {
  return <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 lg:px-8">
    <div className="mb-5 grid grid-cols-[minmax(0,1fr)] items-end gap-3 sm:flex sm:justify-between">
      <div className="min-w-0"><h1 className="text-2xl font-semibold leading-tight">{title}{tag}</h1>{sub ? <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{sub}</p> : null}</div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>{children}</div>;
}
/** Shared white card surface for portal data blocks. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-lg border bg-card shadow-sm", className)}>{children}</div>;
}
export function Section({ title, sub, actions, children, className, tag }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; tag?: ReactNode }) {
  return <section className={cn("mb-8", className)}>
    {title ? <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b pb-2"><div className="min-w-0"><h2 className="text-base font-semibold">{title}{tag}</h2>{sub ? <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p> : null}</div>{actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}</div> : null}
    {children}</section>;
}
export interface KpiItem { label: string; value: ReactNode; delta?: number; period?: string; href?: string; t?: Tone; hint?: string }
export function Kpis({ items }: { items: KpiItem[] }) {
  return <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
    {items.map((k) => {
      const inner = <>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="truncate">{k.label}</span>{k.href ? <ChevronRight className="size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" /> : null}</div>
        <div className={cn("mt-1 font-display text-2xl font-semibold num", k.t === "bad" && "text-bad", k.t === "warn" && "text-warn", k.t === "ok" && "text-ok")}>{k.value}</div>
        <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
          {k.delta !== undefined ? <span className={cn("inline-flex items-center font-medium num", k.delta > 0 ? "text-ok" : k.delta < 0 ? "text-bad" : "")}>{k.delta > 0 ? <ArrowUpRight className="size-3" /> : k.delta < 0 ? <ArrowDownRight className="size-3" /> : <Minus className="size-3" />}{Math.abs(k.delta)}%</span> : null}
          <span className="truncate">{k.hint ?? k.period ?? ""}</span></div></>;
      const cls = cn("group block min-w-0 rounded-lg border bg-card px-3 py-3 shadow-sm transition-colors", k.href && "hover:bg-accent/50");
      return k.href ? <Go key={k.label} href={k.href} className={cls}>{inner}</Go> : <div key={k.label} className={cls}>{inner}</div>;
    })}</div>;
}
export interface QueueItem { name: string; count: number; oldest?: number; breached?: number; href: string; action: string; hint?: string }
export function Queues({ items }: { items: QueueItem[] }) {
  const now = useNow();
  return <Card className="divide-y">
    {items.map((q) => <Go key={q.name} href={q.href} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-3 py-2.5 hover:bg-accent/50 sm:grid-cols-[minmax(0,1.6fr)_4rem_minmax(0,1fr)_minmax(0,0.8fr)_8rem]">
      <div className="min-w-0"><div className="truncate font-medium">{q.name}</div>{q.hint ? <div className="truncate text-xs text-muted-foreground">{q.hint}</div> : null}</div>
      <div className="text-right font-display text-xl font-semibold num sm:text-left">{q.count}</div>
      <div className="text-xs text-muted-foreground">{q.count === 0 ? "Queue is clear" : q.oldest ? <>Oldest waiting <span className="font-medium text-foreground num">{dur(now - q.oldest)}</span></> : "—"}</div>
      <div className="text-xs">{q.breached ? <span className="font-medium text-bad">{q.breached} past SLA</span> : q.count ? <span className="text-ok">Within SLA</span> : null}</div>
      <span className="col-span-2 inline-flex items-center gap-1 text-sm font-medium text-primary sm:col-span-1 sm:justify-end">{q.action}<ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
    </Go>)}</Card>;
}
export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return <Card className="border-dashed px-4 py-10 text-center"><p className="font-medium">{title}</p>{hint ? <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{hint}</p> : null}{action ? <div className="mt-4 flex justify-center gap-2">{action}</div> : null}</Card>;
}
export function DL({ rows, cols = 2 }: { rows: [string, ReactNode][]; cols?: 1 | 2 | 3 }) {
  return <Card className="p-4"><dl className={cn("grid gap-x-6 gap-y-3 text-sm", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-3")}>{rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5 break-words font-medium">{v}</dd></div>)}</dl></Card>;
}
export function Timeline({ items }: { items: Ev[] }) {
  return <ol className="relative ml-1.5 border-l pl-4 text-sm">{items.map((e, i) => <li key={i} className="relative pb-3 last:pb-0"><span className={cn("absolute -left-[21px] top-1.5 size-2 rounded-full ring-2 ring-background", i === items.length - 1 ? "bg-primary" : "bg-border")} /><div className="font-medium">{e.label}</div><div className="text-xs text-muted-foreground">{e.by} · {fmtDT(e.at)}</div>{e.note ? <div className="mt-0.5 text-xs">{e.note}</div> : null}</li>)}</ol>;
}
export function Callout({ t = "info", title, children, action }: { t?: Tone; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className={cn("mb-4 flex flex-wrap items-start justify-between gap-3 border-l-2 px-3 py-2.5 text-sm", t === "bad" ? "border-bad bg-bad-soft" : t === "warn" ? "border-warn bg-warn-soft" : t === "ok" ? "border-ok bg-ok-soft" : t === "mute" ? "border-border bg-muted" : "border-info bg-info-soft")}><div className="min-w-0 flex-1"><div className="font-medium">{title}</div>{children ? <div className="mt-0.5 text-foreground/80">{children}</div> : null}</div>{action}</div>;
}
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return <ol className="mb-5 flex gap-1.5">{steps.map((s, i) => <li key={s} className="min-w-0 flex-1"><div className={cn("h-1 rounded-full", i < current ? "bg-ok" : i === current ? "bg-primary" : "bg-border")} /><div className={cn("mt-1.5 truncate text-xs", i === current ? "font-semibold" : "text-muted-foreground")}><span className="num">{i + 1}.</span> {s}</div></li>)}</ol>;
}

/* ---------- drawers and dialogs ---------- */
export function Drawer({ open, onClose, title, sub, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
    <SheetContent className={cn("flex w-full flex-col gap-0 p-0 sm:max-w-xl", wide && "sm:max-w-4xl")}>
      <SheetHeader className="border-b px-5 py-4 text-left"><SheetTitle className="pr-6 text-lg">{title}</SheetTitle><SheetDescription asChild><div className="text-sm text-muted-foreground">{sub}</div></SheetDescription></SheetHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/40 px-5 py-3">{footer}</div> : null}
    </SheetContent></Sheet>;
}
export function ReasonButton({ label: l, title, body, reasons, onConfirm, variant = "outline", size = "sm", confirmLabel, noteRequired, impact, disabled }: { label: ReactNode; title: string; body?: ReactNode; reasons?: string[]; onConfirm: (code: string, note: string) => void; variant?: ButtonProps["variant"]; size?: ButtonProps["size"]; confirmLabel?: string; noteRequired?: boolean; impact?: [string, ReactNode][]; disabled?: boolean }) {
  const [open, setOpen] = useState(false); const [code, setCode] = useState(reasons?.[0] ?? ""); const [note, setNote] = useState("");
  return <><Button variant={variant} size={size} disabled={disabled} onClick={() => setOpen(true)}>{l}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription asChild><div>{body}</div></DialogDescription></DialogHeader>
      {impact ? <div className="border-y bg-muted/50 px-3 py-2"><div className="mb-1 text-xs font-medium text-muted-foreground">What this changes</div><dl className="space-y-1 text-sm">{impact.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl></div> : null}
      {reasons ? <div className="grid gap-1.5"><Label>Reason</Label><Select value={code} onValueChange={setCode}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{reasons.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></div> : null}
      <div className="grid gap-1.5"><Label htmlFor="rb-note">{noteRequired ? "Note" : "Note (optional)"}</Label><Textarea id="rb-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Visible in the audit log and to the next reviewer" /></div>
      <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant={variant === "destructive" ? "destructive" : "default"} disabled={!!noteRequired && note.trim().length < 3} onClick={() => { onConfirm(code, note.trim()); setOpen(false); setNote(""); }}>{confirmLabel ?? "Confirm"}</Button></DialogFooter>
    </DialogContent></Dialog></>;
}
/** A button that respects intended RBAC: disabled with the reason when the role lacks the permission. */
export function Guard({ role, perm, children }: { role: Role; perm: Perm; children: ReactNode }) {
  if (can(role, perm)) return <>{children}</>;
  return <span className="inline-flex items-center gap-1.5 rounded-sm border border-dashed px-2 py-1 text-xs text-muted-foreground">{isAdminOnly(perm) ? "Super Admin only" : "Not available for your role"}</span>;
}

/* ---------- files ---------- */
export const blobUrls: Record<string, string> = {};
export interface Picked { name: string; sizeKb: number; type: string }
export function FileField({ label: l, accept = "application/pdf,image/jpeg,image/png", maxKb = 5120, value, onPick, hint }: { label: string; accept?: string; maxKb?: number; value?: Picked | null; onPick: (f: Picked) => void; hint?: string }) {
  const ref = useRef<HTMLInputElement>(null); const [err, setErr] = useState<string | null>(null);
  return <div className="grid gap-1.5"><Label>{l}</Label>
    <button type="button" onClick={() => ref.current?.click()} className="flex items-center gap-3 rounded-md border border-dashed border-input px-3 py-2.5 text-left text-sm hover:bg-accent">
      {value ? <FileText className="size-4 shrink-0 text-primary" /> : <Upload className="size-4 shrink-0 text-muted-foreground" />}
      <span className="min-w-0 flex-1 truncate">{value ? `${value.name} · ${value.sizeKb >= 1024 ? (value.sizeKb / 1024).toFixed(1) + " MB" : value.sizeKb + " KB"}` : "Choose a file"}</span><span className="shrink-0 text-xs text-primary">{value ? "Replace" : "Browse"}</span></button>
    <input ref={ref} type="file" accept={accept} className="sr-only" aria-label={l} onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; if (!accept.split(",").includes(f.type)) { setErr("PROOF_BAD_TYPE"); return; } if (f.size > maxKb * 1024) { setErr("PROOF_TOO_LARGE"); return; } setErr(null); blobUrls[f.name] = URL.createObjectURL(f); onPick({ name: f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)), type: f.type }); e.target.value = ""; }} />
    {err ? <p className="text-xs font-medium text-bad" role="alert">{ERR[err]} <span className="idcode">({err})</span></p> : <p className="text-xs text-muted-foreground">{hint ?? `PDF, JPG or PNG up to ${Math.round(maxKb / 1024)} MB.`}</p>}</div>;
}
/** Document viewer pane for split-pane review: page render, zoom and rotate. */
export function DocPreview({ name, type, sizeKb, meta }: { name: string; type: string; sizeKb: number; meta?: [string, ReactNode][] }) {
  const [zoom, setZoom] = useState(1); const [rot, setRot] = useState(0);
  return <div className="flex h-full min-h-[340px] flex-col border bg-muted/60">
    <div className="flex items-center justify-between gap-2 border-b bg-background px-2 py-1.5 text-xs"><span className="min-w-0 truncate font-medium">{name}</span>
      <span className="flex shrink-0 items-center gap-1"><Button size="icon-xs" variant="ghost" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}><ZoomOut /></Button><span className="w-9 text-center num">{Math.round(zoom * 100)}%</span><Button size="icon-xs" variant="ghost" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2, z + 0.2))}><ZoomIn /></Button><Button size="icon-xs" variant="ghost" aria-label="Rotate" onClick={() => setRot((r) => r + 90)}><RotateCw /></Button></span></div>
    <div className="flex flex-1 items-center justify-center overflow-auto p-4">
      <div className="w-56 origin-center border bg-card p-4 shadow-sm transition-transform" style={{ transform: `scale(${zoom}) rotate(${rot}deg)` }}>
        <div className="mb-3 border-b pb-2 text-center text-[10px] font-semibold uppercase tracking-wide">{type}</div>
        <dl className="space-y-1.5 text-[10px]">{(meta ?? []).map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
        <div className="mt-3 space-y-1.5">{[90, 100, 75, 100, 60].map((w, i) => <div key={i} className="h-1 rounded-full bg-border" style={{ width: `${w}%` }} />)}</div>
        <div className="mt-4 flex items-end justify-between"><div className="size-9 rounded-full border-2 border-dashed border-info/50" /><div className="h-px w-16 bg-foreground/40" /></div>
      </div></div>
    <div className="border-t bg-background px-2 py-1 text-[11px] text-muted-foreground">{sizeKb >= 1024 ? (sizeKb / 1024).toFixed(1) + " MB" : sizeKb + " KB"} · page 1 of 1</div></div>;
}
export function csvDownload(name: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob(["\ufeff" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const mask = (mobile: string) => `${mobile.slice(0, 2)}•• ••• •${mobile.slice(-2)}`;
export const maskEmail = (e: string) => { const [u, d] = e.split("@"); return `${(u ?? "").slice(0, 2)}•••@${d ?? ""}`; };

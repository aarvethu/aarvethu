"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Send } from "lucide-react";
import { useDb, tx, notify } from "@/services";
import { ReasonButton, Tag, fmtDT } from "@/kit/ui";
import type { Audit, DB, Role } from "@/domain/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function useL() {
  const db = useDb();
  return useMemo(() => {
    const col = new Map(db.colleges.map((c) => [c.id, c])); const stu = new Map(db.students.map((s) => [s.id, s])); const gd = new Map(db.guides.map((g) => [g.id, g]));
    return { col, stu, gd, colName: (id?: string) => col.get(id ?? "")?.name ?? "—", stuCode: (id?: string | null) => stu.get(id ?? "")?.code ?? "—", stuName: (id?: string | null) => stu.get(id ?? "")?.name ?? "—", gdName: (id?: string) => gd.get(id ?? "")?.name ?? "—", course: (cid: string, courseId: string) => col.get(cid)?.courses.find((c) => c.id === courseId)?.name ?? "—" };
  }, [db]);
}
export const Mono = ({ children }: { children: ReactNode }) => <span className="idcode">{children}</span>;
export const Two = ({ a, b }: { a: ReactNode; b: ReactNode }) => <div className="min-w-0"><div className="truncate font-medium">{a}</div><div className="truncate text-xs text-muted-foreground">{b}</div></div>;

/** PROPOSED NEW — structured Support ↔ Super Admin handoff with an ask, a note and a due time. */
export function HandoffButton({ entity, entityId, section, asks, to = "admin", label = "Hand off to Super Admin" }: { entity: string; entityId: string; section: string; asks: string[]; to?: "admin" | "support"; label?: string }) {
  return <ReasonButton label={<><Send />{label}</>} title={label} body={<>Creates a tracked request with a 24-hour response target. The receiver sees it in Handoffs with a link back to this record.<Tag /></>} reasons={asks} noteRequired confirmLabel="Send handoff"
    onConfirm={(ask, note) => tx({ action: "handoff.create", entity: "handoff", id: entityId, perm: "handoff.use", ok: "Handoff sent" }, (d, me) => { const id = `ARV-HO-${++d.seq}`; d.handoffs.unshift({ id, fromRole: me.role, fromName: me.name, toRole: to, entity, entityId, ask, note, status: "open", createdAt: Date.now(), dueAt: Date.now() + 86_400_000, replies: [], section }); notify(d, to, "", `Handoff: ${ask}`, `${entity} ${entityId} — ${note}`, "handoffs"); })} />;
}
/** Before/after audit trail for one record. */
export function History({ entityId, db, extra }: { entityId: string; db: DB; extra?: (a: Audit) => boolean }) {
  const rows = db.audit.filter((a) => a.entityId === entityId || extra?.(a)).slice(0, 30);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No recorded changes yet. Every write to this record will appear here with who did it.</p>;
  return <ul className="divide-y aur-data-card text-sm">{rows.map((a) => <li key={a.id} className="py-2"><div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-medium">{a.action}</span><span className="text-xs text-muted-foreground">{a.actor} · {fmtDT(a.at)}</span></div><Diff before={a.before} after={a.after} /></li>)}</ul>;
}
export function Diff({ before, after }: { before?: string | undefined; after?: string | undefined }) {
  if (!before && !after) return null;
  return <div className="mt-1 grid gap-1 text-xs sm:grid-cols-2">{before ? <div className="border-l-2 border-bad bg-bad-soft px-2 py-1"><span className="text-muted-foreground">Before </span>{before}</div> : <div />}{after ? <div className="border-l-2 border-ok bg-ok-soft px-2 py-1"><span className="text-muted-foreground">After </span>{after}</div> : null}</div>;
}
export function F({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string | undefined; error?: string | null | undefined }) {
  return <div className="grid gap-1.5"><Label>{label}</Label>{children}{error ? <p className="text-xs font-medium text-bad" role="alert">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}</div>;
}
export const TI = ({ label, value, onChange, hint, error, type, placeholder }: { label: string; value: string | number; onChange: (v: string) => void; hint?: string | undefined; error?: string | null | undefined; type?: string | undefined; placeholder?: string | undefined }) => <F label={label} {...(hint ? { hint } : {})} error={error}><Input aria-label={label} value={value} type={type ?? "text"} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></F>;
export const TA = ({ label, value, onChange, rows = 3, hint }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string }) => <F label={label} {...(hint ? { hint } : {})}><Textarea aria-label={label} value={value} rows={rows} onChange={(e) => onChange(e.target.value)} /></F>;
export function TabBar<K extends string>({ tabs, value, onChange }: { tabs: [K, string, number?][]; value: K; onChange: (k: K) => void }) {
  return <Tabs value={value} onValueChange={(v) => onChange(v as K)} className="mb-4"><TabsList className="h-auto flex-wrap justify-start">{tabs.map(([k, l, n]) => <TabsTrigger key={k} value={k}>{l}{n !== undefined ? <span className="ml-1.5 text-xs opacity-70 num">{n}</span> : null}</TabsTrigger>)}</TabsList></Tabs>;
}
export const useTab = <K extends string>(first: K) => useState<K>(first);
export const staffRole = (r: Role) => (r === "admin" ? "admin" : "support");
/** Active course definitions from the Super Admin catalogue — the single source for every course picker. */
export const activeCourseDefs = (db: DB) => db.courseDefs.filter((d) => d.active);
export function CourseSelect({ label, value, onChange, placeholder = "Course", error, disabled, hint }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; error?: string | null | undefined; disabled?: boolean; hint?: string }) {
  const db = useDb();
  return <F label={label} {...(hint ? { hint } : {})} error={error}><Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger aria-label={label}><SelectValue placeholder={placeholder} /></SelectTrigger><SelectContent>{activeCourseDefs(db).map((d) => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}</SelectContent></Select></F>;
}
export function CourseMulti({ label, value, onChange, hint }: { label: string; value: string[]; onChange: (v: string[]) => void; hint?: string }) {
  const db = useDb();
  return <F label={label} {...(hint ? { hint } : {})}><div className="max-h-40 overflow-y-auto aur-data-card p-2"><div className="grid gap-1.5 sm:grid-cols-2">{activeCourseDefs(db).map((d) => <label key={d.id} className="flex items-center gap-2 text-sm"><Checkbox checked={value.includes(d.name)} onCheckedChange={(c) => onChange(c === true ? [...value, d.name] : value.filter((x) => x !== d.name))} />{d.name}</label>)}</div></div></F>;
}

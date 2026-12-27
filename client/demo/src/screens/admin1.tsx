"use client";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, type Col } from "@/kit/table";
import { ChartBlock } from "@/kit/charts";
import { Callout, DL, Drawer, Go, Guard, Kpis, Page, Queues, ReasonButton, Section, Sla, Status, Tag, Timeline, ago, fmtDT, fmtDate, useNow, type QueueItem } from "@/kit/ui";
import { tx, no, setFlag, useDb, useSession } from "@/services";
import { DAY, inr, isEmail, isFreeMail } from "@/domain/rules";
import { label } from "@/domain/labels";
import type { Application, DB, LoginAttempt, Staff } from "@/domain/types";
import { F, Mono, TI, Two, useL } from "./common";

const oldest = (ts: number[]) => (ts.length ? Math.min(...ts) : undefined);
function q(name: string, items: { at: number; due?: number }[], href: string, action: string, now: number, hint?: string): QueueItem {
  const o = oldest(items.map((i) => i.at)); return { name, count: items.length, href, action, ...(o ? { oldest: o } : {}), breached: items.filter((i) => (i.due ?? i.at + 3 * DAY) < now).length, ...(hint ? { hint } : {}) };
}
export function adminQueues(db: DB, now: number): QueueItem[] {
  return [
    q("Partner requests — final decision", db.partners.filter((p) => p.status === "under_review").map((p) => ({ at: p.createdAt })), "/admin/partner-requests?f=status:under_review", "Decide", now, "Support has already reviewed these"),
    q("Partner evidence — final decision", db.partners.filter((p) => p.kyc.status === "support_reviewed").map((p) => ({ at: p.kyc.docs[0]?.at ?? p.createdAt })), "/admin/partner-kyc?f=status:support_reviewed", "Decide", now),
    q("Listings waiting to publish", db.partners.filter((p) => p.publication.status === "pending").map((p) => ({ at: p.createdAt })), "/admin/publication?f=st:pending", "Moderate", now),
    q("Colleges to verify", db.colleges.filter((c) => !c.deleted && ["submitted", "under_verification"].includes(c.status)).map((c) => ({ at: c.createdAt, due: Date.now() + DAY })), "/admin/colleges?f=status:under_verification", "Verify", now),
    q("Guide verification", db.guides.filter((g) => g.status === "under_review" || g.status === "submitted").map((g) => ({ at: g.submittedAt ?? g.joinedAt })), "/admin/guide-verification?f=status:under_review", "Decide", now),
    q("Refund decisions", db.refunds.filter((r) => r.decision !== "approved" && r.decision !== "rejected").map((r) => ({ at: r.createdAt })), "/admin/payments?tab=refunds", "Decide", now, "Flat 60% of the application fee"),
    q("External admission claims", db.claims.filter((c) => c.status === "support_reviewed" || c.status === "submitted").map((c) => ({ at: c.submittedAt, due: c.submittedAt + 6 * DAY })), "/admin/external-admissions?f=st:support_reviewed", "Decide", now, "Auto-reject on Day 7"),
    q("Payouts to approve", db.payouts.filter((p) => p.status === "pending").map((p) => ({ at: p.createdAt, due: p.createdAt + 7 * DAY })), "/admin/payouts?f=st:pending", "Approve", now),
    q("Escalated grievances", db.grievances.filter((g) => g.status === "escalated").map((g) => ({ at: g.createdAt, due: g.slaDueAt })), "/admin/grievances?f=st:escalated", "Close out", now),
    q("Handoffs from Support", db.handoffs.filter((h) => h.status === "open" && h.toRole === "admin").map((h) => ({ at: h.createdAt, due: h.dueAt })), "/admin/handoffs?f=st:open", "Answer", now),
  ];
}
const WEEK_RANGES = [{ label: "4 weeks", points: 4 }, { label: "8 weeks", points: 8 }, { label: "All time", points: Infinity }];
function weekly(db: DB) {
  const now = Date.now(); const out: Record<string, string | number>[] = [];
  for (let w = 9; w >= 0; w--) { const a = now - (w + 1) * 7 * DAY, b = now - w * 7 * DAY; const apps = db.applications.filter((x) => x.createdAt >= a && x.createdAt < b); const ord = db.orders.filter((o) => o.createdAt >= a && o.createdAt < b && o.status === "captured");
    out.push({ Week: new Date(b).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), paid: apps.filter((x) => !["draft", "submitted", "expired"].includes(x.status)).length, unpaid: apps.filter((x) => ["draft", "submitted", "expired"].includes(x.status)).length, offers: apps.filter((x) => ["offered", "accepted"].includes(x.status)).length, fees: ord.filter((o) => o.purpose === "application_fee").reduce((s, o) => s + o.amount, 0) / 100, topups: ord.filter((o) => o.purpose !== "application_fee" && o.purpose !== "admission_fee").reduce((s, o) => s + o.amount, 0) / 100, refunds: db.refunds.filter((r) => r.createdAt >= a && r.createdAt < b && r.gateway === "processed").reduce((s, r) => s + r.amount, 0) / 100 }); }
  return out;
}
export function AdminOverview() {
  const db = useDb(); const now = useNow(); const L = useL(); const queues = adminQueues(db, now); const wk = useMemo(() => weekly(db), [db]);
  const cap = db.orders.filter((o) => o.status === "captured" && o.createdAt > now - 7 * DAY); const prev = db.orders.filter((o) => o.status === "captured" && o.createdAt > now - 14 * DAY && o.createdAt <= now - 7 * DAY);
  const d = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : 0); const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
  const apps7 = db.applications.filter((a) => a.createdAt > now - 7 * DAY).length, appsP = db.applications.filter((a) => a.createdAt > now - 14 * DAY && a.createdAt <= now - 7 * DAY).length;
  const breaches = queues.reduce((s, x) => s + (x.breached ?? 0), 0);
  if (db.dataset === "day1") return <Page title="Home" sub="Nothing needs a decision yet. Start by getting the first listings and partners in."><Callout t="info" title="Day 1 checklist">Three things turn the platform on.</Callout>
    <Queues items={[{ name: "Add your first colleges", count: db.colleges.length, href: "/admin/colleges", action: "Add college", hint: "Information listings can go live without a partner" }, { name: "Confirm fees and refund rules", count: db.fees.length, href: "/admin/pricing", action: "Review fee schedule", hint: "Live: ₹15 platform fee, 60% refund, 30-day window" }, { name: "Invite your team", count: db.staff.length, href: "/admin/users", action: "Create staff account", hint: "Email code sign-in only" }]} /></Page>;
  return <Page title="Home" sub={`${queues.reduce((s, x) => s + x.count, 0)} items are waiting on a Super Admin decision${breaches ? `, ${breaches} past their target` : ""}.`}>
    <Kpis items={[
      { label: "Collected", value: inr(sum(cap)), delta: d(sum(cap), sum(prev)), period: "last 7 days vs previous", href: "/admin/payments?f=status:captured" },
      { label: "Applications", value: apps7, delta: d(apps7, appsP), period: "last 7 days vs previous", href: "/admin/applications" },
      { label: "Past SLA", value: breaches, period: "across decision queues", href: "/admin/handoffs", t: breaches ? "bad" : "ok" },
      { label: "Unresolved incidents", value: db.incidents.filter((i) => i.status === "unresolved").length, period: `${db.incidents.filter((i) => i.status === "unresolved" && i.severity === "critical").length} critical`, href: "/admin/incidents?f=st:unresolved", t: "warn" },
      { label: "Webhook failures", value: db.webhooks.filter((w) => w.status === "failed").length, period: "retryable", href: "/admin/payments?tab=webhooks", t: db.webhooks.some((w) => w.status === "failed") ? "bad" : "ok" },
      { label: "Live listings", value: db.colleges.filter((c) => c.published && !c.deleted).length, period: `${db.colleges.filter((c) => c.published && c.listingType === "verified_partner").length} verified partners`, href: "/admin/colleges?f=public:live" },
    ]} />
    <Section title="Decision queues" sub="Count, age of the oldest item and items past target. Each row opens the filtered queue."><Queues items={queues} /></Section>
    <ChartBlock title="Applications per week" sub="Fee-paid and unpaid applications started each week, with offers made." name="applications-weekly" data={wk} xKey="Week" stacked yLabel="Applications" ranges={WEEK_RANGES} series={[{ key: "paid", name: "Fee paid" }, { key: "unpaid", name: "Not paid" }, { key: "offers", name: "Offers (of paid)", color: "var(--chart-3)" }]} />
    <Section title="Latest applications" actions={<Button size="sm" variant="outline" asChild><Go href="/admin/applications">All applications</Go></Button>}>
      <ul className="divide-y aur-data-card text-sm">{[...db.applications].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6).map((a) => <li key={a.id}><Go href={`/admin/applications?q=${a.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 py-2 hover:bg-accent sm:grid-cols-[11rem_minmax(0,1fr)_auto_6rem]"><Mono>{a.id}</Mono><span className="hidden truncate sm:block">{L.colName(a.collegeId)} · {L.course(a.collegeId, a.courseId)}</span><Status v={a.status} /><span className="hidden text-right text-xs text-muted-foreground sm:block">{ago(a.updatedAt)}</span></Go></li>)}</ul></Section>
  </Page>;
}
export function AdminAnalytics() {
  const db = useDb(); const wk = useMemo(() => weekly(db), [db]);
  const funnel = [{ Stage: "Registered", n: db.students.length }, { Stage: "Started an application", n: new Set(db.applications.map((a) => a.studentId)).size }, { Stage: "Paid the fee", n: new Set(db.applications.filter((a) => a.orderId && !["submitted", "draft"].includes(a.status)).map((a) => a.studentId)).size }, { Stage: "Got an offer", n: new Set(db.applications.filter((a) => ["offered", "accepted"].includes(a.status)).map((a) => a.studentId)).size }, { Stage: "Accepted", n: new Set(db.applications.filter((a) => a.status === "accepted").map((a) => a.studentId)).size }];
  const byCity = [...new Set(db.colleges.map((c) => c.city))].map((city) => ({ City: city, partner: db.colleges.filter((c) => c.city === city && c.listingType === "verified_partner").length, info: db.colleges.filter((c) => c.city === city && c.listingType === "information_listing").length }));
  const wkNet = useMemo(() => wk.map((d) => ({ ...d, net: Number(d.fees) + Number(d.topups) - Number(d.refunds) })), [wk]);
  return <Page title="Analytics" sub="How the platform is doing week by week. Every chart has its numbers beside it and exports to CSV.">
    <ChartBlock title="Student funnel" sub="How many unique students reach each step, from sign-up to an accepted offer." name="funnel" data={funnel} xKey="Stage" series={[{ key: "n", name: "Students" }]} yLabel="Students" />
    <ChartBlock title="Money in and out" sub="Application fees and credit top-ups coming in, refunds going out, per week." name="money-weekly" type="area" data={wkNet} xKey="Week" money ranges={WEEK_RANGES}
      views={[{ label: "Money in", keys: ["fees", "topups"] }, { label: "Refunds only", keys: ["refunds"] }, { label: "Net per week", keys: ["net"] }]}
      series={[{ key: "fees", name: "Application fees (₹)" }, { key: "topups", name: "Credit top-ups (₹)" }, { key: "refunds", name: "Refunds paid (₹)", color: "var(--chart-4)" }, { key: "net", name: "Net (₹)", color: "var(--chart-2)" }]} yLabel="₹" hint="Pick Refunds only or Net per week when the incoming money dwarfs refunds on one axis." />
    <ChartBlock title="Applications per week" sub="Fee-paid and unpaid applications, and offers made, per week." name="applications-weekly-line" type="line" data={wk} xKey="Week" ranges={WEEK_RANGES} series={[{ key: "paid", name: "Fee paid" }, { key: "unpaid", name: "Not paid" }, { key: "offers", name: "Offers" }]} yLabel="Applications" />
    <ChartBlock title="Listings by city" sub="Verified partners against unclaimed colleges, per city." name="listings-by-city" stacked data={byCity} xKey="City" series={[{ key: "partner", name: "Verified partners" }, { key: "info", name: "Unclaimed colleges", color: "var(--chart-5)" }]} yLabel="Colleges" />
  </Page>;
}
export function ApplicationsOps() {
  const db = useDb(); const { role } = useSession(); const L = useL(); const [id, setId] = useState<string | null>(null); const a = db.applications.find((x) => x.id === id); const o = db.orders.find((x) => x.id === a?.orderId);
  const cols: Col<Application>[] = [
    { key: "id", label: "Application", cell: (x) => <Two a={<Mono>{x.id}</Mono>} b={`${L.stuName(x.studentId)} · ${L.stuCode(x.studentId)}`} />, sort: (x) => x.id, csv: (x) => x.id },
    { key: "col", label: "College and course", cell: (x) => <Two a={L.colName(x.collegeId)} b={L.course(x.collegeId, x.courseId)} />, sort: (x) => L.colName(x.collegeId), hide: "sm", csv: (x) => L.colName(x.collegeId) },
    { key: "fee", label: "Fee", cell: (x) => <span className="num">{inr(x.fee + x.platformFee)}</span>, sort: (x) => x.fee, hide: "md", csv: (x) => (x.fee + x.platformFee) / 100 },
    { key: "sla", label: "College review", cell: (x) => (["paid", "under_review", "resubmitted"].includes(x.status) ? <Sla due={x.slaDueAt} /> : <span className="text-xs text-muted-foreground">—</span>), sort: (x) => x.slaDueAt, hide: "md" },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status }, { key: "up", label: "Updated", cell: (x) => ago(x.updatedAt), sort: (x) => x.updatedAt, hide: "lg" },
  ];
  return <Page title="Applications" sub="Every application across colleges. Open a row for its timeline, payment and next step.">
    <DataTable rows={db.applications} cols={cols} rowKey={(x) => x.id} onOpen={(x) => setId(x.id)} search={(x) => `${x.id} ${L.stuCode(x.studentId)} ${L.stuName(x.studentId)} ${L.colName(x.collegeId)}`} searchPlaceholder="Application, student code or college" exportName="applications" keyboard sort={{ key: "up", dir: "desc" }}
      filters={[{ key: "st", label: "Status", get: (x) => x.status }, { key: "col", label: "College", get: (x) => L.colName(x.collegeId), fmt: (v) => v }]}
      bulk={role === "admin" ? [{ label: "Expire unpaid older than 30 days", run: (rs) => tx({ action: "application.expire.bulk", entity: "application", id: `${rs.length} selected`, perm: "refund.decide", ok: "Stale unpaid applications expired" }, (d) => { for (const r of rs) { const x = d.applications.find((y) => y.id === r.id); if (x && x.status === "submitted" && x.createdAt < Date.now() - 30 * DAY) { x.status = "expired"; x.timeline.push({ at: Date.now(), label: "Expired — fee not paid within 30 days", by: "Super Admin" }); } } }) }] : []}
      empty={{ title: "No applications yet", hint: "Applications appear when students apply to a verified partner college." }} />
    {a ? <Drawer open onClose={() => setId(null)} title={<Mono>{a.id}</Mono>} sub={<span className="flex gap-2"><Status v={a.status} />{L.colName(a.collegeId)}</span>} footer={<>{o ? <Button variant="outline" asChild><Go href={`/admin/payments?q=${o.id}`}>Open payment</Go></Button> : null}<Button variant="outline" asChild><Go href={`/${role}/students?q=${L.stuCode(a.studentId)}`}>Open student</Go></Button></>}>
      <DL rows={[["Student", `${L.stuName(a.studentId)} · ${L.stuCode(a.studentId)}`], ["Course", L.course(a.collegeId, a.courseId)], ["Application fee", inr(a.fee)], ["Platform fee", inr(a.platformFee)], ["Payment", o ? <Status key="o" v={o.status} /> : "Not started"], ["Contact revealed to college", a.revealed ? "Yes" : "No — masked"]]} />
      <Section className="mt-5" title="Timeline"><Timeline items={a.timeline} /></Section></Drawer> : null}
  </Page>;
}
const FLAGS: [keyof DB["flags"], string, string, string[]][] = [["career_hub", "Career Hub", "Internships, jobs and competitions from career partners.", ["Student nav gains Career", "Career partners can submit opportunities", "Offer moderation queue opens"]], ["learning_hub", "Learning Hub", "Short programmes with verifiable certificates.", ["Student nav gains Learning", "Learning partners can submit courses", "Certificates can be issued"]], ["student_benefits", "Student Benefits", "Partner discounts for members, under My Campus.", ["My Campus shows Benefits", "Benefit claims are recorded once per student"]]];
export function ReleasesOps() {
  const db = useDb(); const { role } = useSession();
  return <Page title="Features on/off" sub="Three modules ship switched off. Turning one on changes the menu every student sees, so each switch shows what it touches first.">
    <div className="divide-y aur-data-card">{FLAGS.map(([k, name, desc, touches]) => <div key={k} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><div className="flex items-center gap-2 font-medium">{name}<Status v={db.flags[k] ? "live" : "hidden"} text={db.flags[k] ? "On" : "Off"} /></div><p className="text-sm text-muted-foreground">{desc}</p><ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">{touches.map((t) => <li key={t}>{t}</li>)}</ul></div>
      <Guard role={role} perm="flags.toggle"><ReasonButton variant={db.flags[k] ? "outline" : "default"} size="default" label={db.flags[k] ? "Switch off" : "Switch on"} title={`${db.flags[k] ? "Switch off" : "Switch on"} ${name}`} noteRequired impact={[["Students affected", db.students.filter((s) => s.status === "active").length], ["Partners affected", db.partners.filter((p) => p.kind === (k === "career_hub" ? "career" : "learning") && p.status === "approved").length], ["When off", "Routes show a clear 'not available yet' page"], ["Certificate check at /verify", "Always stays public"]]} onConfirm={(_c, n) => { tx({ action: "module.toggle", entity: "module_release", id: k, perm: "flags.toggle", ok: `${name} is now ${db.flags[k] ? "off" : "on"}`, before: db.flags[k] ? "On" : "Off", after: `${db.flags[k] ? "Off" : "On"} — ${n}` }, () => {}); setFlag(k, !db.flags[k]); }} /></Guard></div>)}</div>
    <Callout t="mute" title="Certificate verification is not gated">The public check at /verify works whichever way these switches are set.</Callout></Page>;
}
export function UsersOps() {
  const db = useDb(); const { role } = useSession(); const [edit, setEdit] = useState<Staff | "new" | null>(null); const [f, setF] = useState({ name: "", email: "", role: "support" });
  const open = (s: Staff | "new") => { setEdit(s); setF(s === "new" ? { name: "", email: "", role: "support" } : { name: s.name, email: s.email, role: s.role }); };
  const err = f.email && (!isEmail(f.email) ? "Enter a valid email." : isFreeMail(f.email) ? "Staff accounts need a company address." : null);
  const cols: Col<Staff>[] = [{ key: "n", label: "Staff member", cell: (x) => <Two a={x.name} b={x.email} />, sort: (x) => x.name, csv: (x) => x.email }, { key: "r", label: "Role", cell: (x) => label(x.role), sort: (x) => x.role }, { key: "l", label: "Last sign-in", cell: (x) => (x.lastLogin ? ago(x.lastLogin) : "Never"), sort: (x) => x.lastLogin ?? 0, hide: "sm" }, { key: "s", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status }];
  return <Page title="Staff accounts" sub="Staff sign in with a one-time email code. There are no passwords to set, copy or share." actions={<Guard role={role} perm="staff.manage"><Button onClick={() => open("new")}><Plus />Create account</Button></Guard>}>
    <DataTable rows={db.staff} cols={cols} rowKey={(x) => x.id} onOpen={open} search={(x) => `${x.name} ${x.email}`} exportName="staff" filters={[{ key: "r", label: "Role", get: (x) => x.role }, { key: "s", label: "Status", get: (x) => x.status }]} empty={{ title: "No staff yet", hint: "Create the first Support Admin account.", action: <Button onClick={() => open("new")}>Create account</Button> }} />
    <Dialog open={!!edit} onOpenChange={(o) => { if (!o) setEdit(null); }}><DialogContent><DialogHeader><DialogTitle>{edit === "new" ? "Create staff account" : "Edit staff account"}</DialogTitle><DialogDescription>The person signs in with a code sent to this email.</DialogDescription></DialogHeader>
      <div className="grid gap-3"><TI label="Full name" value={f.name} onChange={(v) => setF({ ...f, name: v })} /><TI label="Work email" value={f.email} onChange={(v) => setF({ ...f, email: v })} error={err || null} /><F label="Role"><Select value={f.role} onValueChange={(v) => setF({ ...f, role: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="support">Support Admin — queues, first-step reviews, college edits</SelectItem><SelectItem value="admin">Super Admin — final decisions and configuration</SelectItem></SelectContent></Select></F></div>
      <DialogFooter className="gap-2">{edit && edit !== "new" ? <><Button variant="outline" onClick={() => { tx({ action: "staff.status", entity: "staff", id: edit.email, cls: "auth", perm: "staff.manage", ok: edit.status === "active" ? "Account suspended" : "Account reactivated" }, (d) => { const x = d.staff.find((y) => y.id === edit.id); if (x) x.status = x.status === "active" ? "suspended" : "active"; }); setEdit(null); }}>{edit.status === "active" ? "Suspend" : "Reactivate"}</Button>
        <ReasonButton variant="destructive" size="default" label="Delete" title={`Delete ${edit.name}'s account?`} noteRequired impact={[["Sign-in", "Removed immediately"], ["Their audit history", "Kept permanently"]]} onConfirm={() => { tx({ action: "staff.delete", entity: "staff", id: edit.email, cls: "auth", perm: "staff.manage", ok: "Account deleted" }, (d) => { if (d.staff.filter((x) => x.role === "admin" && x.id !== edit.id).length === 0) no("INVALID_TRANSITION"); d.staff = d.staff.filter((x) => x.id !== edit.id); }); setEdit(null); }} /></> : null}
        <Button disabled={f.name.trim().length < 3 || !isEmail(f.email) || !!err} onClick={() => { if (tx({ action: edit === "new" ? "staff.create" : "staff.edit", entity: "staff", id: f.email, cls: "auth", perm: "staff.manage", ok: edit === "new" ? `Account created — sign-in code goes to ${f.email}` : "Account saved", ...(edit && edit !== "new" ? { before: `${edit.name} · ${label(edit.role)}`, after: `${f.name} · ${label(f.role)}` } : {}) }, (d) => { if (edit === "new") { if (d.staff.some((x) => x.email === f.email)) no("ALREADY_DONE"); d.staff.push({ id: `st-${++d.seq}`, name: f.name.trim(), email: f.email, role: f.role as "support", status: "active", createdAt: Date.now() }); } else { const x = d.staff.find((y) => y.id === (edit as Staff).id); if (x) Object.assign(x, { name: f.name.trim(), email: f.email, role: f.role }); } })) setEdit(null); }}>{edit === "new" ? "Create account" : "Save"}</Button></DialogFooter></DialogContent></Dialog></Page>;
}
export function LoginsOps() {
  const db = useDb();
  const cols: Col<LoginAttempt>[] = [{ key: "at", label: "When", cell: (x) => <span className="num whitespace-nowrap">{fmtDT(x.at)}</span>, sort: (x) => x.at, csv: (x) => new Date(x.at).toISOString() }, { key: "e", label: "Email", cell: (x) => x.email, sort: (x) => x.email }, { key: "r", label: "Portal", cell: (x) => label(x.role), sort: (x) => x.role, hide: "sm" }, { key: "res", label: "Result", cell: (x) => <Status v={x.result} />, sort: (x) => x.result }, { key: "ip", label: "IP", cell: (x) => <Mono>{x.ip}</Mono>, hide: "md" }];
  const bad = db.logins.filter((x) => x.result !== "success");
  return <Page title="Sign-in attempts" sub="Every sign-in try across the five portals, with the outcome code.">
    <Kpis items={[{ label: "Attempts", value: db.logins.length, period: "last 14 days" }, { label: "Wrong portal", value: bad.filter((x) => x.result === "role_mismatch").length, period: "redirected to the right one", href: "/admin/login-attempts?f=res:role_mismatch" }, { label: "Suspended accounts blocked", value: bad.filter((x) => x.result === "suspended").length, period: "last 14 days", href: "/admin/login-attempts?f=res:suspended", t: "warn" }, { label: "Rate limited", value: bad.filter((x) => x.result === "rate_limited").length, period: "possible abuse", href: "/admin/login-attempts?f=res:rate_limited", t: "bad" }]} />
    <DataTable rows={db.logins} cols={cols} rowKey={(x) => x.id} search={(x) => `${x.email} ${x.ip}`} exportName="sign-in-attempts" pageSize={50} filters={[{ key: "res", label: "Result", get: (x) => x.result }, { key: "role", label: "Portal", get: (x) => x.role }]} empty={{ title: "No sign-in attempts yet", hint: "Attempts are recorded as people sign in." }} /></Page>;
}
export function CompanyOps() {
  const db = useDb(); const { role } = useSession(); const [c, setC] = useState(db.company);
  return <Page title="Company profile" sub="Shown on invoices, the contact page and legal footers."><div className="grid max-w-2xl gap-3 sm:grid-cols-2">{(Object.keys(c) as (keyof typeof c)[]).map((k) => <TI key={k} label={{ name: "Legal name", cin: "CIN", address: "Registered address", email: "Support email", phone: "Support phone", grievanceOfficer: "Grievance officer" }[k]} value={c[k]} onChange={(v) => setC({ ...c, [k]: v })} />)}
    <div className="sm:col-span-2"><Guard role={role} perm="config.company"><Button onClick={() => tx({ action: "company.save", entity: "company_profile", id: "company", perm: "config.company", ok: "Company profile saved", before: db.company.name, after: c.name }, (d) => { d.company = c; })}>Save</Button></Guard></div></div></Page>;
}
export { Tag, fmtDate, Switch };

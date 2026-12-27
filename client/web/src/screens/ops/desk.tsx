"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { DataTable, type Col } from "@/kit/table";
import { Callout, DL, Drawer, Guard, Kpis, Page, ReasonButton, Section, Sla, Status, Tag, Timeline, ago, fmtDT, useNow } from "@/kit/ui";
import { tx, no, notify, useDb, useSession } from "@/services";
import { label } from "@/domain/labels";
import type { Grievance, Handoff, Review, Ticket } from "@/domain/types";
import { F, HandoffButton, Mono, TA, TabBar, Two, useL } from "../common";

const MACROS: [string, string][] = [["Payment reconciled", "We checked with the payment gateway and your payment is now reflected on the application. No further action is needed."], ["Ask for a clearer document", "The uploaded document is not readable. Please upload a fresh scan (PDF, JPG or PNG up to 5 MB) from the application page."], ["Escalated to college", "We have raised this with the college's admission office and asked for a reply within 48 hours. We will update you here."], ["Refund timeline", "Your refund has been approved. Banks usually credit it within 5–7 working days; you can follow each step under Refunds."]];
const resolve = (id: string, note: string) => tx({ action: "ticket.resolve", entity: "ticket", id, perm: "ticket.resolve", ok: "Ticket resolved — requester notified", before: "Open", after: "Resolved" }, (d, me) => { const t = d.tickets.find((x) => x.id === id); if (!t) no("NOT_FOUND"); if (t.status === "resolved") no("ALREADY_DONE"); t.status = "resolved"; t.resolvedAt = Date.now(); t.replies.push({ at: Date.now(), label: note, by: me.name }); notify(d, t.byKind, t.byId, "Your ticket was resolved", t.subject, "support"); });

export function TicketsOps() {
  const db = useDb(); const { role, staffName } = useSession(); const now = useNow(); const [tab, setTab] = useState<"all" | "sent">("all"); const [id, setId] = useState<string | null>(null); const [reply, setReply] = useState(""); const t = db.tickets.find((x) => x.id === id);
  const rows = tab === "all" ? db.tickets.filter((x) => x.source !== "staff_question") : db.tickets.filter((x) => x.source === "staff_question");
  const open = db.tickets.filter((x) => x.status === "open");
  const cols: Col<Ticket>[] = [
    { key: "sub", label: "Ticket", cell: (x) => <Two a={x.subject} b={<><Mono>{x.id}</Mono> · {x.byName} ({label(x.byKind)})</>} />, sort: (x) => x.subject, csv: (x) => x.subject },
    { key: "cat", label: "Category", cell: (x) => x.category, sort: (x) => x.category, hide: "md" },
    { key: "pri", label: "Priority", cell: (x) => <Status v={x.priority} />, sort: (x) => ({ high: 0, normal: 1, low: 2 })[x.priority], hide: "sm" },
    { key: "sla", label: "First response", cell: (x) => <Sla due={x.slaDueAt} done={x.status === "resolved"} doneText={x.resolvedAt && x.resolvedAt > x.slaDueAt ? "Resolved late" : "Resolved in time"} />, sort: (x) => (x.status === "resolved" ? Infinity : x.slaDueAt) },
    { key: "who", label: "Owner", cell: (x) => x.assignee ?? <span className="text-muted-foreground">Unassigned</span>, sort: (x) => x.assignee ?? "", hide: "lg", csv: (x) => x.assignee ?? "" },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
  ];
  return <Page title={role === "admin" ? "Tickets and questions" : "Tickets"} sub="Help requests from students, guides and colleges. The clock shows time left on the 24-hour first-response promise.">
    <Kpis items={[{ label: "Open", value: open.length, period: "all requesters", href: `/${role}/tickets?f=st:open` }, { label: "Past SLA", value: open.filter((x) => x.slaDueAt < now).length, period: "needs breach review", href: `/${role}/sla`, t: "bad" }, { label: "Due in 6 hours", value: open.filter((x) => x.slaDueAt > now && x.slaDueAt - now < 6 * 3_600_000).length, period: "at risk", t: "warn" }, { label: "Unassigned", value: open.filter((x) => !x.assignee).length, period: "pick these up first", href: `/${role}/tickets?f=st:open` }, { label: "From NILA handoff", value: open.filter((x) => x.source === "nila").length, period: "assistant couldn't answer", href: `/${role}/tickets?f=src:nila` }]} />
    <TabBar value={tab} onChange={setTab} tabs={[["all", "Incoming", db.tickets.filter((x) => x.source !== "staff_question").length], ["sent", "Questions we sent", db.tickets.filter((x) => x.source === "staff_question").length]]} />
    <DataTable rows={rows} cols={cols} rowKey={(x) => x.id} onOpen={(x) => { setId(x.id); setReply(""); }} search={(x) => `${x.id} ${x.subject} ${x.byName}`} searchPlaceholder="Search subject, requester or reference" exportName="tickets" keyboard sort={{ key: "sla", dir: "asc" }}
      filters={[{ key: "st", label: "Status", get: (x) => x.status }, { key: "pri", label: "Priority", get: (x) => x.priority }, { key: "src", label: "Source", get: (x) => x.source, fmt: (v) => (v === "nila" ? "NILA handoff" : v === "form" ? "Help form" : "Staff question") }, { key: "cat", label: "Category", get: (x) => x.category, fmt: (v) => v }, { key: "who", label: "Owner", get: (x) => x.assignee ?? "Unassigned", fmt: (v) => v, options: ["Unassigned", "Revathi S.", "Imran R."] }]}
      bulk={[{ label: "Assign to me", run: (rs) => tx({ action: "ticket.assign.bulk", entity: "ticket", id: `${rs.length} tickets`, perm: "ticket.resolve", ok: `${rs.length} tickets assigned to you` }, (d, me) => { for (const r of rs) { const x = d.tickets.find((y) => y.id === r.id); if (x) x.assignee = me.name.replace(/(\w+) (\w).*/, "$1 $2."); } }) }, ...MACROS.slice(0, 2).map(([n, body]) => ({ label: `Resolve: ${n}`, run: (rs: Ticket[]) => { for (const r of rs) if (r.status === "open") resolve(r.id, body); } }))]}
      empty={{ title: "No tickets yet", hint: "When someone asks for help from their dashboard — or NILA can't answer a question — it lands here with a 24-hour response clock." }} />
    {t ? <Drawer open onClose={() => setId(null)} title={t.subject} sub={<span className="flex flex-wrap items-center gap-2"><Mono>{t.id}</Mono><Status v={t.status} /><Sla due={t.slaDueAt} done={t.status === "resolved"} doneText="" /></span>} footer={<HandoffButton entity="Ticket" entityId={t.id} section="tickets" asks={["Needs a refund decision", "Needs account suspension", "Policy question"]} />}>
      <DL rows={[["From", `${t.byName} · ${label(t.byKind)}`], ["Category", t.category], ["Opened", fmtDT(t.createdAt)], ["Owner", t.assignee ?? "Unassigned"]]} />
      <p className="my-4 border-l-2 pl-3 text-sm">{t.body}</p>
      {t.replies.length ? <Timeline items={t.replies} /> : null}
      {t.status === "open" ? <div className="mt-4 grid gap-2 border-t pt-3"><div className="flex flex-wrap gap-1.5"><span className="text-xs text-muted-foreground">Macros<Tag /></span>{MACROS.map(([n, b]) => <Button key={n} size="xs" variant="outline" onClick={() => setReply(b)}>{n}</Button>)}</div>
        <Textarea aria-label="Reply" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write the resolution the requester will read" />
        <div className="flex flex-wrap gap-2"><Guard role={role} perm="ticket.resolve"><Button disabled={reply.trim().length < 5} onClick={() => { if (resolve(t.id, reply.trim())) setId(null); }}>Resolve and notify</Button>{t.assignee ? null : <Button variant="outline" onClick={() => tx({ action: "ticket.assign", entity: "ticket", id: t.id, perm: "ticket.resolve", ok: "Assigned to you" }, (d) => { const x = d.tickets.find((y) => y.id === t.id); if (x) x.assignee = staffName.replace(/(\w+) (\w).*/, "$1 $2."); })}>Assign to me</Button>}</Guard></div></div> : null}
    </Drawer> : null}
  </Page>;
}
/* SLA breaches, claims and policy. MISSING-UI built: support/sla/review-breach. */
export function SlaOps() {
  const db = useDb(); const { role } = useSession(); const now = useNow(); const [tab, setTab] = useState<"breach" | "claims" | "policy">("breach"); const [p, setP] = useState(db.slaPolicy);
  const breached = db.tickets.filter((t) => (t.status === "open" && t.slaDueAt < now) || (t.resolvedAt && t.resolvedAt > t.slaDueAt));
  const claims = db.tickets.filter((t) => t.slaClaim);
  const bc: Col<Ticket>[] = [
    { key: "sub", label: "Ticket", cell: (x) => <Two a={x.subject} b={<><Mono>{x.id}</Mono> · {x.byName}</>} />, csv: (x) => x.id },
    { key: "late", label: "Late by", cell: (x) => <Sla due={x.slaDueAt} done={x.status === "resolved"} doneText={`Resolved late`} />, sort: (x) => x.slaDueAt },
    { key: "who", label: "Owner", cell: (x) => x.assignee ?? "Unassigned", hide: "sm" },
    { key: "rev", label: "Breach review", cell: (x) => (x.breach ? <div><Status v={x.breach.outcome} /><div className="mt-0.5 text-xs text-muted-foreground">{x.breach.note} — {x.breach.reviewedBy}</div></div> : <Guard role={role} perm="sla.review"><ReasonButton size="xs" variant="default" label="Review breach" title={`Review breach on ${x.id}`} body="Record why the promise was missed. 'Remedy due' sends it to a Super Admin to decide the remedy." reasons={["remedy_due", "justified", "false_alarm"]} noteRequired onConfirm={(code, n) => tx({ action: "sla.breach.review", entity: "ticket", id: x.id, perm: "sla.review", ok: "Breach review recorded", after: label(code) }, (d, me) => { const t = d.tickets.find((y) => y.id === x.id); if (!t) no("NOT_FOUND"); t.breach = { reviewedBy: me.name, outcome: code as "justified", note: n, at: Date.now() }; if (code === "remedy_due") t.slaClaim = { status: "verified" }; })} /></Guard>), csv: (x) => x.breach?.outcome ?? "Not reviewed" },
  ];
  const cc: Col<Ticket>[] = [
    { key: "sub", label: "Claim on", cell: (x) => <Two a={x.subject} b={<><Mono>{x.id}</Mono> · {x.byName}</>} />, csv: (x) => x.id },
    { key: "st", label: "Claim", cell: (x) => <div><Status v={x.slaClaim?.status ?? "claimed"} />{x.slaClaim?.remedy ? <div className="mt-0.5 text-xs text-muted-foreground">Remedy: {x.slaClaim.remedy}</div> : null}</div> },
    { key: "a", label: "", className: "text-right", cell: (x) => <span className="flex justify-end gap-1.5">{x.slaClaim?.status === "claimed" ? <Guard role={role} perm="sla.review"><Button size="xs" onClick={() => tx({ action: "sla.claim.verify", entity: "ticket", id: x.id, perm: "sla.review", ok: "Claim verified — sent for a remedy decision" }, (d) => { const t = d.tickets.find((y) => y.id === x.id); if (t?.slaClaim) t.slaClaim.status = "verified"; })}>Verify</Button><ReasonButton size="xs" label="Reject" title="Reject SLA claim" reasons={["Responded within 24 hours", "Waiting on requester", "Duplicate claim"]} onConfirm={(c) => tx({ action: "sla.claim.reject", entity: "ticket", id: x.id, perm: "sla.review", ok: "Claim rejected" }, (d) => { const t = d.tickets.find((y) => y.id === x.id); if (t?.slaClaim) { t.slaClaim.status = "rejected"; t.slaClaim.note = c; } })} /></Guard> : null}
      {x.slaClaim?.status === "verified" && !x.slaClaim.remedy ? <Guard role={role} perm="sla.policy"><ReasonButton size="xs" variant="default" label="Decide remedy" title="Decide remedy" reasons={[db.slaPolicy.remedy, "Priority callback only", "No remedy — goodwill apology"]} onConfirm={(c) => tx({ action: "sla.remedy", entity: "ticket", id: x.id, perm: "sla.policy", ok: "Remedy recorded and requester notified" }, (d) => { const t = d.tickets.find((y) => y.id === x.id); if (!t?.slaClaim) no("NOT_FOUND"); t.slaClaim.remedy = c; notify(d, t.byKind, t.byId, "We missed our response promise", `Remedy: ${c}`, "support"); })} /></Guard> : null}</span> },
  ];
  return <Page title="Late tasks" tag={<Tag kind="built">Running late</Tag>} sub="Missed response promises, the claims raised against them and the policy that sets the clocks.">
    <TabBar value={tab} onChange={setTab} tabs={[["breach", "Breaches", breached.length], ["claims", "Claims and remedies", claims.length], ["policy", "Policy"]]} />
    {tab === "breach" ? <DataTable url={false} rows={breached} cols={bc} rowKey={(x) => x.id} search={(x) => `${x.id} ${x.subject}`} exportName="sla-breaches" filters={[{ key: "rev", label: "Review", get: (x) => (x.breach ? "reviewed" : "pending"), fmt: (v) => (v === "reviewed" ? "Reviewed" : "Needs review") }, { key: "st", label: "Ticket", get: (x) => x.status }]} empty={{ title: "No breaches", hint: "Every ticket was answered inside the 24-hour promise. Breaches will list here with a review action." }} /> : null}
    {tab === "claims" ? <DataTable url={false} rows={claims} cols={cc} rowKey={(x) => x.id} exportName="sla-claims" filters={[{ key: "st", label: "Claim", get: (x) => x.slaClaim?.status ?? "" }]} empty={{ title: "No SLA claims", hint: "When a requester claims a missed promise, Support verifies it and a Super Admin decides the remedy." }} /> : null}
    {tab === "policy" ? <div className="max-w-xl"><div className="grid gap-3 sm:grid-cols-2">{([["ticketHours", "Ticket first response (hours)"], ["grievanceHours", "College reply to grievance (hours)"], ["applicationHours", "College review of application (hours)"], ["leadReplyHours", "Guide reply to lead (hours)"]] as const).map(([k, l]) => <F key={k} label={l}><Input type="number" disabled={role !== "admin"} value={p[k]} onChange={(e) => setP({ ...p, [k]: Number(e.target.value) })} /></F>)}</div>
      <div className="mt-3"><TA label="Standard remedy" value={p.remedy} onChange={(v) => setP({ ...p, remedy: v })} /></div>
      <div className="mt-3"><Guard role={role} perm="sla.policy"><ReasonButton size="default" variant="default" label="Save policy" title="Change SLA policy" impact={[["Open tickets re-timed", db.tickets.filter((t) => t.status === "open").length], ["Applies to", "New items immediately; open items keep their original due time"]]} onConfirm={() => tx({ action: "sla.policy.save", entity: "sla_policy", id: "policy", perm: "sla.policy", ok: "SLA policy saved", before: `${db.slaPolicy.ticketHours}h / ${db.slaPolicy.grievanceHours}h / ${db.slaPolicy.applicationHours}h`, after: `${p.ticketHours}h / ${p.grievanceHours}h / ${p.applicationHours}h` }, (d) => { d.slaPolicy = p; })} /></Guard></div></div> : null}
  </Page>;
}
export function GrievancesOps() {
  const db = useDb(); const { role } = useSession(); const L = useL(); const [id, setId] = useState<string | null>(null); const g = db.grievances.find((x) => x.id === id); const [note, setNote] = useState("");
  const upd = (action: string, perm: "grievance.triage" | "grievance.final", ok: string, to: Grievance["status"] | null, fn?: (x: Grievance) => void) => g && tx({ action, entity: "grievance", id: g.id, cls: "moderation", perm, ok, before: label(g.status), ...(to ? { after: label(to) } : {}) }, (d, me) => { const x = d.grievances.find((y) => y.id === g.id); if (!x) no("NOT_FOUND"); if (to) x.status = to; fn?.(x); if (note.trim()) x.replies.push({ at: Date.now(), label: note.trim(), by: `${label(me.role)} · ${me.name}` }); notify(d, "student", x.studentId, "Grievance update", ok, "grievances"); });
  const cols: Col<Grievance>[] = [
    { key: "id", label: "Grievance", cell: (x) => <Two a={<>{x.category}{x.sensitive ? <span className="ml-1.5 rounded-sm bg-bad px-1 text-[10px] font-semibold text-background">Sensitive</span> : null}</>} b={<><Mono>{x.id}</Mono> · {L.stuCode(x.studentId)}</>} />, sort: (x) => x.category, csv: (x) => x.id },
    { key: "col", label: "Against", cell: (x) => L.colName(x.collegeId), sort: (x) => L.colName(x.collegeId), hide: "sm" },
    { key: "sla", label: "College reply due", cell: (x) => <Sla due={x.slaDueAt} done={x.status !== "open"} doneText="Replied" />, sort: (x) => x.slaDueAt },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
  ];
  return <Page title="Complaints" sub="Complaints against a college, tied to an application. The college answers first; Support sorts them; a Super Admin closes the serious ones.">
    <DataTable rows={db.grievances} cols={cols} rowKey={(x) => x.id} onOpen={(x) => { setId(x.id); setNote(""); }} search={(x) => `${x.id} ${x.category} ${L.colName(x.collegeId)}`} exportName="grievances" keyboard filters={[{ key: "st", label: "Status", get: (x) => x.status }, { key: "sens", label: "Handling", get: (x) => (x.sensitive ? "sensitive" : "standard"), fmt: (v) => (v === "sensitive" ? "Sensitive" : "Standard") }]}
      empty={{ title: "No grievances", hint: "Students can file a grievance from any paid application. It goes to the college and to this queue at the same time." }} />
    {g ? <Drawer open onClose={() => setId(null)} title={g.category} sub={<span className="flex flex-wrap gap-2"><Mono>{g.id}</Mono><Status v={g.status} />{g.sensitive ? <Status v="high" text="Sensitive — restricted" t="bad" /> : null}</span>}>
      <DL rows={[["Student", `${L.stuName(g.studentId)} · ${L.stuCode(g.studentId)}`], ["College", L.colName(g.collegeId)], ["Application", <Mono key="a">{g.appId}</Mono>], ["Filed", fmtDT(g.createdAt)]]} />
      <p className="my-4 border-l-2 pl-3 text-sm">{g.description}</p>
      {g.replies.length ? <Timeline items={g.replies} /> : <Callout t="warn" title="The college hasn't replied yet" />}
      {g.status !== "resolved" && g.status !== "ignored" ? <div className="mt-4 grid gap-3 border-t pt-3"><TA label="Note to the student" value={note} onChange={setNote} />
        <div className="flex flex-wrap gap-2">
          <Guard role={role} perm="grievance.triage">{!g.sensitive ? <Button variant="outline" size="sm" onClick={() => upd("grievance.sensitive", "grievance.triage", "Marked sensitive — college replies are now reviewed before the student sees them", null, (x) => { x.sensitive = true; })}>Triage as sensitive</Button> : null}
            <Button size="sm" disabled={note.trim().length < 5} onClick={() => upd("grievance.resolve", "grievance.triage", "Grievance resolved", "resolved")}>Resolve</Button>
            {g.status !== "escalated" ? <Button size="sm" variant="outline" onClick={() => upd("grievance.escalate", "grievance.triage", "Escalated to Super Admin", "escalated")}>Escalate</Button> : null}</Guard>
          {g.status === "escalated" ? <Guard role={role} perm="grievance.final"><ReasonButton label="Close without action" title="Close as not actionable" reasons={["Outside Aarvethu's scope", "Withdrawn by student", "Duplicate"]} noteRequired onConfirm={() => upd("grievance.ignore", "grievance.final", "Closed without action", "ignored")} /></Guard> : null}
        </div></div> : null}</Drawer> : null}
  </Page>;
}
export function ReviewsOps() {
  const db = useDb(); const { role } = useSession(); const L = useL();
  const mod = (r: Review, to: Review["status"], reason?: string) => tx({ action: `review.${to}`, entity: "review", id: r.id, cls: "moderation", perm: "review.moderate", ok: to === "hidden" ? "Review hidden" : "Review is visible", before: label(r.status), after: label(to) }, (d) => { const x = d.reviews.find((y) => y.id === r.id); if (!x) no("NOT_FOUND"); x.status = to; if (reason) x.modReason = reason; else delete x.modReason; });
  const cols: Col<Review>[] = [
    { key: "text", label: "Review", cell: (x) => <div className="max-w-lg"><div>{x.text}</div><div className="text-xs text-muted-foreground">{x.author} · {L.colName(x.collegeId)} · {ago(x.at)}{x.modReason ? ` · hidden: ${x.modReason}` : ""}</div></div>, csv: (x) => x.text },
    { key: "rating", label: "Rating", cell: (x) => <span className="num">{x.rating} / 5</span>, sort: (x) => x.rating },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
    { key: "a", label: "", className: "text-right", cell: (x) => <Guard role={role} perm="review.moderate"><span className="flex justify-end gap-1.5">{x.status !== "hidden" ? <ReasonButton size="xs" label="Hide" title="Hide review" reasons={["Abusive language", "Personal information", "Not about this college", "Spam"]} onConfirm={(c) => mod(x, "hidden", c)} /> : null}{x.status !== "visible" ? <Button size="xs" variant="outline" onClick={() => mod(x, "visible")}>{x.status === "flagged" ? "Keep visible" : "Restore"}</Button> : null}</span></Guard> },
  ];
  return <Page title="Reviews" sub="Moderate student reviews. Hidden reviews stay on record with the reason.">
    <DataTable rows={db.reviews} cols={cols} rowKey={(x) => x.id} search={(x) => `${x.text} ${x.author} ${L.colName(x.collegeId)}`} exportName="reviews" filters={[{ key: "st", label: "Status", get: (x) => x.status }, { key: "rating", label: "Rating", get: (x) => String(x.rating), fmt: (v) => `${v} star` }]}
      bulk={[{ label: "Hide selected", destructive: true, run: (rs) => { for (const x of rs) if (x.status !== "hidden") mod(x, "hidden", "Bulk moderation"); } }, { label: "Keep visible", run: (rs) => { for (const x of rs) if (x.status !== "visible") mod(x, "visible"); } }]}
      empty={{ title: "No reviews yet", hint: "Reviews students leave on college profiles appear here; flagged ones rise to the top." }} /></Page>;
}
export function HandoffsOps() {
  const db = useDb(); const { role } = useSession(); const [id, setId] = useState<string | null>(null); const h = db.handoffs.find((x) => x.id === id); const [msg, setMsg] = useState("");
  const cols: Col<Handoff>[] = [
    { key: "ask", label: "Ask", cell: (x) => <Two a={x.ask} b={`${x.entity} · ${x.entityId}`} />, sort: (x) => x.ask, csv: (x) => x.ask },
    { key: "from", label: "From → to", cell: (x) => `${x.fromName} → ${label(x.toRole)}`, hide: "sm" },
    { key: "due", label: "Answer due", cell: (x) => <Sla due={x.dueAt} done={x.status !== "open"} doneText="Answered" />, sort: (x) => x.dueAt },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
  ];
  return <Page title="Handoffs" tag={<Tag />} sub="Structured requests between Support and Super Admin: what's being asked, the context, and when an answer is due.">
    <DataTable rows={db.handoffs} cols={cols} rowKey={(x) => x.id} onOpen={(x) => { setId(x.id); setMsg(""); }} search={(x) => `${x.ask} ${x.entityId} ${x.note}`} exportName="handoffs" keyboard filters={[{ key: "st", label: "Status", get: (x) => x.status }, { key: "to", label: "Waiting on", get: (x) => x.toRole }]}
      empty={{ title: "No handoffs yet", hint: "Use 'Hand off to Super Admin' on any college, refund or ticket when a decision is outside your role. It will be tracked here with a due time." }} />
    {h ? <Drawer open onClose={() => setId(null)} title={h.ask} sub={<span className="flex gap-2"><Mono>{h.id}</Mono><Status v={h.status} /></span>}>
      <DL rows={[["Record", `${h.entity} · ${h.entityId}`], ["From", `${h.fromName} (${label(h.fromRole)})`], ["Waiting on", label(h.toRole)], ["Raised", fmtDT(h.createdAt)]]} /><p className="my-4 border-l-2 pl-3 text-sm">{h.note}</p>
      {h.replies.length ? <Timeline items={h.replies} /> : null}
      {h.status !== "closed" ? <div className="mt-4 grid gap-2 border-t pt-3"><TA label="Reply" value={msg} onChange={setMsg} /><div className="flex gap-2"><Button disabled={msg.trim().length < 2} onClick={() => { tx({ action: "handoff.reply", entity: "handoff", id: h.id, perm: "handoff.use", ok: "Reply sent" }, (d, me) => { const x = d.handoffs.find((y) => y.id === h.id); if (!x) no("NOT_FOUND"); x.replies.push({ at: Date.now(), label: msg.trim(), by: me.name }); if (me.role === x.toRole) x.status = "answered"; notify(d, me.role === "admin" ? "support" : "admin", "", "Handoff reply", `${x.ask}: ${msg.trim()}`, "handoffs"); }); setMsg(""); }}>Send reply</Button>
        <Button variant="outline" onClick={() => tx({ action: "handoff.close", entity: "handoff", id: h.id, perm: "handoff.use", ok: "Handoff closed" }, (d) => { const x = d.handoffs.find((y) => y.id === h.id); if (x) x.status = "closed"; })}>Close</Button>
        <Button variant="ghost" asChild><a href={`/${role}/${h.section}`}>Open the record's section</a></Button></div></div> : null}</Drawer> : null}
  </Page>;
}
export { Section };

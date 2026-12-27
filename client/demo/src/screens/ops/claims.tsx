"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DataTable, type Col } from "@/kit/table";
import { Callout, DL, DocPreview, Drawer, Guard, Page, ReasonButton, Status, Tag, Timeline, fmtDate, useNow } from "@/kit/ui";
import { tx, no, notify, useDb, useSession, runClaimSweep } from "@/services";
import { claimClock } from "@/domain/rules";
import { label } from "@/domain/labels";
import type { ExtClaim } from "@/domain/types";
import { Mono, TabBar, Two, useL } from "../common";

export function DayClock({ c }: { c: ExtClaim }) {
  const now = useNow(); const k = claimClock(c.submittedAt, now); const open = c.status === "submitted" || c.status === "support_reviewed";
  if (!open) return <span className="text-xs text-muted-foreground">Closed</span>;
  return <span className="inline-flex items-center gap-1.5" title="Reminders on Day 3 and Day 6. Auto-reject on Day 7.">
    <span className="flex gap-px">{[1, 2, 3, 4, 5, 6, 7].map((d) => <span key={d} className={`h-3 w-1.5 ${d <= k.day ? (k.day >= 6 ? "bg-bad" : k.day >= 3 ? "bg-warn" : "bg-ok") : "bg-border"} ${d === 3 || d === 6 ? "h-4" : ""}`} />)}</span>
    <span className={`text-xs font-medium num ${k.day >= 6 ? "text-bad" : k.day >= 3 ? "text-warn" : ""}`}>Day {Math.min(k.day, 7)} of 7</span></span>;
}
export function ClaimsOps() {
  const db = useDb(); const { role } = useSession(); const L = useL(); const [tab, setTab] = useState<"claims" | "disputes">("claims"); const [id, setId] = useState<string | null>(null); const c = db.claims.find((x) => x.id === id);
  const upd = (action: string, perm: "claim.review" | "claim.decide", ok: string, after: string, fn: (x: ExtClaim, by: string) => void) => c && tx({ action, entity: "external_admission", id: c.id, cls: "credit", perm, ok, before: label(c.status), after }, (d, me) => { const x = d.claims.find((y) => y.id === c.id); if (!x) no("NOT_FOUND"); fn(x, me.name); notify(d, "student", x.studentId, "External admission claim update", ok, "my-campus"); });
  const cols: Col<ExtClaim>[] = [
    { key: "id", label: "Claim", cell: (x) => <Two a={<Mono>{x.id}</Mono>} b={`${L.stuCode(x.studentId)} · paid by ${x.payer}`} />, sort: (x) => x.id, csv: (x) => x.id },
    { key: "col", label: "Admission", cell: (x) => <Two a={x.collegeName} b={x.course} />, sort: (x) => x.collegeName, hide: "sm", csv: (x) => x.collegeName },
    { key: "clock", label: "Clock", cell: (x) => <DayClock c={x} />, sort: (x) => -x.submittedAt },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
    { key: "rec", label: "Support says", cell: (x) => (x.supportRec ? <span className="capitalize">{x.supportRec.rec}</span> : "—"), hide: "md", csv: (x) => x.supportRec?.rec ?? "" },
    { key: "dis", label: "Dispute", cell: (x) => (x.dispute ? <Status v={x.dispute.status} /> : "—"), hide: "lg", csv: (x) => x.dispute?.status ?? "" },
  ];
  const rows = tab === "claims" ? db.claims : db.claims.filter((x) => x.dispute);
  return <Page title="Direct admissions" sub="Claims for seats won outside Aarvethu. 500 credits stay on hold until the two-step review ends; unreviewed claims are refused on Day 7." actions={<Guard role={role} perm="claim.decide"><Button variant="outline" onClick={() => { if (!runClaimSweep()) tx({ action: "claim.sweep", entity: "external_admission", id: "0 claims", ok: "Sweep finished — nothing was due" }, () => {}); }}>Run Day 3 / 6 / 7 sweep</Button></Guard>}>
    <TabBar value={tab} onChange={setTab} tabs={[["claims", "Claims", db.claims.length], ["disputes", "Disputes", db.claims.filter((x) => x.dispute).length]]} />
    <DataTable rows={rows} cols={cols} rowKey={(x) => x.id} onOpen={(x) => setId(x.id)} search={(x) => `${x.id} ${x.collegeName} ${L.stuCode(x.studentId)}`} exportName="external-admissions" keyboard filters={[{ key: "st", label: "Status", get: (x) => x.status }, { key: "payer", label: "Paid by", get: (x) => x.payer }]}
      empty={{ title: tab === "claims" ? "No claims yet" : "No disputes", hint: tab === "claims" ? "Students and guides submit proof of an outside admission from My Campus or the guide workspace." : "A student can dispute a rejected or auto-rejected claim; it will appear here." }} />
    {c ? <Drawer open wide onClose={() => setId(null)} title={<>Claim <Mono>{c.id}</Mono></>} sub={<span className="flex flex-wrap items-center gap-3"><Status v={c.status} /><DayClock c={c} /></span>}>
      {c.reason ? <Callout t="bad" title="Not approved">{c.reason}</Callout> : null}{c.supportRec ? <Callout t="info" title={`Step 1 — Support recommends: ${c.supportRec.rec}`}>{c.supportRec.note} — {c.supportRec.by}</Callout> : null}
      {c.dispute ? <Callout t={c.dispute.status === "open" ? "warn" : "mute"} title={`Dispute ${label(c.dispute.status).toLowerCase()}`} action={c.dispute.status === "open" ? <Guard role={role} perm="dispute.resolve"><span className="flex gap-1.5"><ReasonButton variant="default" label="Uphold" title="Uphold dispute — approve the claim" noteRequired onConfirm={(_x, n) => upd("claim.dispute.uphold", "claim.decide", "Dispute upheld — claim approved", "Approved", (x, by) => { x.status = "approved"; delete x.reason; if (x.dispute) { x.dispute.status = "upheld"; x.dispute.note = n; } x.timeline.push({ at: Date.now(), label: "Dispute upheld", by, note: n }); })} /><ReasonButton label="Dismiss" title="Dismiss dispute" noteRequired onConfirm={(_x, n) => upd("claim.dispute.dismiss", "claim.decide", "Dispute dismissed", "Dismissed", (x, by) => { if (x.dispute) { x.dispute.status = "dismissed"; x.dispute.note = n; } x.timeline.push({ at: Date.now(), label: "Dispute dismissed", by, note: n }); })} /></span></Guard> : undefined}>{c.dispute.reason}{c.dispute.note ? ` — Decision note: ${c.dispute.note}` : ""}</Callout> : null}
      <div className="grid gap-4 md:grid-cols-2"><DocPreview name={c.proof.name} type="Proof of admission" sizeKb={c.proof.sizeKb} meta={[["Student", L.stuCode(c.studentId)], ["College", c.collegeName], ["Course", c.course]]} />
        <div className="space-y-4"><DL cols={1} rows={[["Student", `${L.stuName(c.studentId)} · ${L.stuCode(c.studentId)}`], ["Guide", c.guideId ? L.gdName(c.guideId) : "None"], ["Declaration", `Version ${c.declarationV} — ticked by the submitter`], ["Credits reserved", c.reserved], ["Proof kept until", fmtDate(c.retainUntil)], ["Reminders sent", c.reminders.length ? c.reminders.map((d) => `Day ${d}`).join(", ") : "None yet"]]} />
          <Timeline items={c.timeline} />
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {c.status === "submitted" ? <Guard role={role} perm="claim.review"><ReasonButton variant={role === "support" ? "default" : "outline"} label="Step 1: recommend…" title="Support review" reasons={["approve", "reject"]} noteRequired confirmLabel="Send to Super Admin" onConfirm={(rec, n) => upd("claim.review", "claim.review", "Sent to Super Admin", "Awaiting Super Admin", (x, by) => { x.status = "support_reviewed"; x.supportRec = { rec: rec as "approve", note: n, by }; x.timeline.push({ at: Date.now(), label: `Support recommended: ${rec}`, by, note: n }); })} /></Guard> : null}
            {c.status === "submitted" || c.status === "support_reviewed" ? <Guard role={role} perm="claim.decide"><ReasonButton variant="default" label="Approve claim" title="Approve external admission" impact={[["Admission recorded for", L.stuCode(c.studentId)], ["Reserved credits", "Released to the payer's settlement"], ["Student membership", "Free membership granted"]]} onConfirm={(_x, n) => upd("claim.approve", "claim.decide", "Claim approved", "Approved", (x, by) => { x.status = "approved"; x.timeline.push({ at: Date.now(), label: "Approved by Super Admin", by, ...(n ? { note: n } : {}) }); })} />
              <ReasonButton variant="destructive" label="Reject" title="Reject claim" reasons={["Receipt doesn't show the student's name", "Receipt amount unreadable", "College could not confirm", "Duplicate claim"]} noteRequired onConfirm={(code, n) => upd("claim.reject", "claim.decide", "Claim rejected — student can dispute", `Rejected: ${code}`, (x, by) => { x.status = "rejected"; x.reason = `${code} — ${n}`; x.timeline.push({ at: Date.now(), label: "Rejected", by, note: code }); })} /></Guard> : null}
          </div></div></div><Tag>visible Day 1–7 clock</Tag></Drawer> : null}
  </Page>;
}

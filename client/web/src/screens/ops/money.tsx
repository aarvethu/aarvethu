"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type Col } from "@/kit/table";
import { Callout, DL, Drawer, Guard, Kpis, Page, ReasonButton, Section, Sla, Status, Tag, Timeline, ago, fmtDT, fmtDate } from "@/kit/ui";
import { tx, no, useDb, useSession, decideRefund, gatewayRefund, manualRefund, recommendRefund, replayWebhook } from "@/services";
import { APP_REFUND_PCT, DAY, inr } from "@/domain/rules";
import { label } from "@/domain/labels";
import type { Dispute, Order, Payout, Refund, Webhook } from "@/domain/types";
import { F, HandoffButton, Mono, TabBar, Two, useL } from "../common";

export function RefundsTable({ onlyQueue }: { onlyQueue?: boolean }) {
  const db = useDb(); const { role } = useSession(); const L = useL(); const [id, setId] = useState<string | null>(null); const r = db.refunds.find((x) => x.id === id); const [amt, setAmt] = useState("");
  const rows = onlyQueue ? db.refunds.filter((x) => x.kind !== "auto") : db.refunds; const o = db.orders.find((x) => x.id === r?.orderId);
  const cols: Col<Refund>[] = [
    { key: "id", label: "Refund", cell: (x) => <Two a={<Mono>{x.id}</Mono>} b={`${label(x.kind)} · ${L.stuCode(x.studentId)}`} />, sort: (x) => x.id, csv: (x) => x.id },
    { key: "amt", label: "Amount", cell: (x) => <span className="num font-medium">{inr(x.amount)}<span className="ml-1 text-xs font-normal text-muted-foreground">{x.pct === null ? "decided" : `${x.pct}%`}</span></span>, sort: (x) => x.amount, csv: (x) => x.amount / 100 },
    { key: "dec", label: "Decision", cell: (x) => <Status v={x.decision} />, sort: (x) => x.decision },
    { key: "gw", label: "Bank transfer", cell: (x) => <Status v={x.gateway} />, sort: (x) => x.gateway, hide: "sm" },
    { key: "sla", label: "Decide by", cell: (x) => <Sla due={x.createdAt + 3 * DAY} done={x.decision === "approved" || x.decision === "rejected"} doneText="Decided" />, sort: (x) => x.createdAt },
    { key: "why", label: "Reason", cell: (x) => <span className="text-muted-foreground">{x.reason}</span>, hide: "lg", csv: (x) => x.reason },
  ];
  const pending = (x: Refund) => x.decision !== "approved" && x.decision !== "rejected";
  return <>
    <DataTable rows={rows} cols={cols} rowKey={(x) => x.id} onOpen={(x) => { setId(x.id); setAmt(String(x.amount / 100)); }} search={(x) => `${x.id} ${x.orderId} ${L.stuCode(x.studentId)} ${x.reason}`} exportName="refunds" keyboard
      filters={[{ key: "decision", label: "Decision", get: (x) => x.decision }, { key: "gateway", label: "Transfer", get: (x) => x.gateway }, { key: "kind", label: "Type", get: (x) => x.kind }]}
      bulk={role === "admin" ? [{ label: "Approve where Support recommends approval", run: (rs) => { for (const x of rs) if (x.decision === "recommended_approve") decideRefund(x.id, true, ""); } }] : [{ label: "Recommend approval", run: (rs) => { for (const x of rs) if (x.decision === "requested") recommendRefund(x.id, true, "Within the 30-day window; bulk review."); } }]}
      empty={{ title: "No refund requests", hint: "When a student withdraws a paid application or cancels an admission, the request arrives here for Support's recommendation and a Super Admin's decision." }} />
    {r ? <Drawer open onClose={() => setId(null)} title={<>Refund <Mono>{r.id}</Mono></>} sub={<span className="flex flex-wrap gap-2"><Status v={r.decision} /><Status v={r.gateway} /></span>}
      footer={role === "support" && pending(r) ? <HandoffButton entity="Refund" entityId={r.id} section="payments" asks={["Decide refund", "Check with college first"]} /> : undefined}>
      <DL rows={[["Student", L.stuCode(r.studentId)], ["Type", label(r.kind)], ["Order", <Mono key="o">{r.orderId}</Mono>], ["Amount paid", o ? inr(o.amount) : "—"], ["Refund amount", inr(r.amount)], ["Rule applied", r.kind === "application" ? `Flat ${APP_REFUND_PCT}% of the application fee` : r.kind === "admission" ? "Admission fee — amount decided case by case" : r.kind === "auto" ? "Full amount — payment was not captured" : "Goodwill refund"], ["Requested", fmtDT(r.createdAt)], ["Window closes", fmtDate(r.expiresAt)], ["Reason given", r.reason]]} />
      {r.supportNote ? <Callout t="info" title="Support note">{r.supportNote}</Callout> : null}{r.rejectCode ? <Callout t="bad" title="Rejected">{r.rejectCode}</Callout> : null}
      {r.gateway === "failed" ? <Callout t="bad" title="The bank rejected this transfer" action={<Guard role={role} perm="refund.decide"><Button size="sm" onClick={() => tx({ action: "refund.retry", entity: "refund", id: r.id, cls: "financial", perm: "refund.decide", ok: "Refund retried" }, (d) => { const x = d.refunds.find((y) => y.id === r.id); if (!x) no("NOT_FOUND"); x.gateway = "pending"; x.timeline.push({ at: Date.now(), label: "Refund retried", by: "Super Admin" }); })}>Retry transfer</Button></Guard>}>Retrying is safe — the gateway refuses duplicates.</Callout> : null}
      <div className="my-4 border-t pt-3"><div className="mb-2 text-sm font-medium">Refund tracker<Tag>student sees the same timeline</Tag></div><Timeline items={r.timeline} /></div>
      {pending(r) ? <div className="grid gap-3 border-t pt-3">
        {r.kind === "admission" && role === "admin" ? <F label="Refund amount (₹)" hint={`Up to ${o ? inr(o.amount) : "the amount paid"}. Admission-fee refunds have no fixed percentage.`}><Input type="number" value={amt} onChange={(e) => setAmt(e.target.value)} /></F> : null}
        <div className="flex flex-wrap gap-2">
          <Guard role={role} perm="refund.recommend">{role === "support" ? <><ReasonButton variant="default" label="Recommend approval" title="Recommend approval" noteRequired onConfirm={(_c, n) => recommendRefund(r.id, true, n)} /><ReasonButton label="Recommend rejection" title="Recommend rejection" reasons={["Outside 30-day window", "Seat already confirmed", "Duplicate request"]} noteRequired onConfirm={(c, n) => recommendRefund(r.id, false, `${c} — ${n}`)} /></> : null}</Guard>
          <Guard role={role} perm="refund.decide"><ReasonButton variant="default" label="Approve refund" title="Approve refund" impact={[["Sent to the student's bank", inr(r.kind === "admission" ? Math.round(Number(amt) * 100) : r.amount)], ["Application status", "Refund in progress → Refunded on bank confirmation"], ["Reversible", "No"]]} onConfirm={() => decideRefund(r.id, true, "", r.kind === "admission" ? Math.round(Number(amt) * 100) : undefined)} />
            <ReasonButton variant="destructive" label="Reject" title="Reject refund" reasons={["REFUND_WINDOW_CLOSED", "SEAT_CONFIRMED", "DUPLICATE_REQUEST", "NOT_ELIGIBLE"]} noteRequired onConfirm={(c) => decideRefund(r.id, false, c)} /></Guard>
        </div></div> : null}
      {r.gateway === "pending" ? <details className="mt-4 border-t pt-3 text-xs text-muted-foreground"><summary className="cursor-pointer">Reviewer: deliver the bank's webhook</summary><div className="mt-2 flex gap-2"><Button size="sm" variant="outline" onClick={() => gatewayRefund(r.id, "processed")}>refund.processed</Button><Button size="sm" variant="outline" onClick={() => gatewayRefund(r.id, "failed")}>refund.failed</Button></div></details> : null}
    </Drawer> : null}</>;
}
export function RefundsOps() { return <Page title="Refund queue" sub="Step 1 of 2. Record a recommendation with a note; the final decision is made by a Super Admin."><RefundsTable onlyQueue /></Page>; }

export function PaymentsOps() {
  const db = useDb(); const { role } = useSession(); const [tab, setTab] = useState<"orders" | "refunds" | "webhooks" | "disputes">(() => { const t = new URLSearchParams(window.location.search).get("tab"); return t === "refunds" || t === "webhooks" || t === "disputes" ? t : window.location.pathname.includes("disputes") ? "disputes" : "orders"; }); const [id, setId] = useState<string | null>(null); const [amt, setAmt] = useState("");
  const o = db.orders.find((x) => x.id === id); const cap = db.orders.filter((x) => x.status === "captured");
  const oc: Col<Order>[] = [
    { key: "id", label: "Order", cell: (x) => <Two a={<Mono>{x.id}</Mono>} b={label(x.purpose)} />, sort: (x) => x.id, csv: (x) => x.id },
    { key: "ref", label: "For", cell: (x) => <Mono>{x.refId}</Mono>, hide: "md", csv: (x) => x.refId },
    { key: "amt", label: "Amount", cell: (x) => <span className="num font-medium">{inr(x.amount)}{x.refunded ? <span className="block text-xs font-normal text-muted-foreground">−{inr(x.refunded)} refunded</span> : null}</span>, sort: (x) => x.amount, csv: (x) => x.amount / 100 },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
    { key: "att", label: "Attempts", cell: (x) => <span className="num">{x.attempts.length}{x.attempts.some((a) => a.result === "failed") && x.status === "captured" ? <span className="ml-1 text-xs text-muted-foreground">retried</span> : null}</span>, sort: (x) => x.attempts.length, hide: "sm" },
    { key: "m", label: "Method", cell: (x) => x.method ?? "—", hide: "lg" }, { key: "at", label: "Created", cell: (x) => fmtDT(x.createdAt), sort: (x) => x.createdAt, hide: "md" },
  ];
  const wc: Col<Webhook>[] = [
    { key: "id", label: "Event ID", cell: (x) => <Mono>{x.id}</Mono>, csv: (x) => x.id }, { key: "ev", label: "Event", cell: (x) => <Mono>{x.event}</Mono>, sort: (x) => x.event },
    { key: "o", label: "Order", cell: (x) => <Mono>{x.orderId}</Mono>, hide: "md", csv: (x) => x.orderId }, { key: "st", label: "Handling", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
    { key: "n", label: "Outcome", cell: (x) => <span className="text-muted-foreground">{x.note}</span>, hide: "sm", csv: (x) => x.note }, { key: "at", label: "Received", cell: (x) => fmtDT(x.at), sort: (x) => x.at, hide: "lg" },
    { key: "a", label: "", cell: (x) => <Button size="xs" variant="outline" onClick={(e) => { e.stopPropagation(); replayWebhook(x.id); }}>{x.status === "failed" ? "Retry" : "Replay"}</Button> },
  ];
  const dc: Col<Dispute>[] = [
    { key: "id", label: "Dispute", cell: (x) => <Two a={<Mono>{x.id}</Mono>} b={x.reason} />, csv: (x) => x.id }, { key: "amt", label: "Amount", cell: (x) => <span className="num">{inr(x.amount)}</span>, sort: (x) => x.amount, csv: (x) => x.amount / 100 },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status }, { key: "due", label: "Respond by", cell: (x) => <Sla due={x.respondBy} done={x.status === "won" || x.status === "lost"} doneText="Closed" />, sort: (x) => x.respondBy },
    { key: "rec", label: "Support recommendation", cell: (x) => x.recommendation ?? <Guard role={role} perm="dispute.recommend"><ReasonButton size="xs" label="Recommend" title="Recommend a resolution" reasons={["Contest — service was delivered", "Accept — refund the student", "Need more evidence"]} noteRequired onConfirm={(c, n) => tx({ action: "dispute.recommend", entity: "dispute", id: x.id, cls: "financial", perm: "dispute.recommend", ok: "Recommendation recorded" }, (d) => { const y = d.disputes.find((z) => z.id === x.id); if (y) y.recommendation = `${c} — ${n}`; })} /></Guard>, hide: "sm", csv: (x) => x.recommendation ?? "" },
  ];
  return <Page title="Payments" sub="Orders, refunds, gateway webhooks and disputes in one workspace." tag={<Tag>unified workspace</Tag>}>
    <Kpis items={[
      { label: "Captured", value: inr(cap.reduce((a, b) => a + b.amount, 0)), period: `${cap.length} orders · last 70 days`, href: "/admin/payments?f=status:captured", delta: 12 },
      { label: "Retry needed", value: db.orders.filter((x) => x.status === "attempted").length, period: "failed attempt, order open", href: "/admin/payments?f=status:attempted", t: "warn" },
      { label: "Refunds awaiting decision", value: db.refunds.filter((x) => x.decision !== "approved" && x.decision !== "rejected").length, period: "oldest first", t: "warn" },
      { label: "Webhook failures", value: db.webhooks.filter((x) => x.status === "failed").length, period: "retryable", t: db.webhooks.some((x) => x.status === "failed") ? "bad" : "ok" },
      { label: "Open disputes", value: db.disputes.filter((x) => x.status === "open" || x.status === "under_review").length, period: "read-only at the gateway" },
    ]} />
    <TabBar value={tab} onChange={(t) => { setTab(t); }} tabs={[["orders", "Orders", db.orders.length], ["refunds", "Refunds", db.refunds.length], ["webhooks", "Webhooks", db.webhooks.length], ["disputes", "Disputes", db.disputes.length]]} />
    {tab === "orders" ? <DataTable rows={db.orders} cols={oc} rowKey={(x) => x.id} onOpen={(x) => { setId(x.id); setAmt(String((x.amount - x.refunded) / 100)); }} search={(x) => `${x.id} ${x.refId} ${x.paymentId ?? ""} ${x.invoiceNo ?? ""}`} searchPlaceholder="Order, payment, invoice or application" exportName="payments" keyboard sort={{ key: "at", dir: "desc" }}
      filters={[{ key: "status", label: "Status", get: (x) => x.status }, { key: "purpose", label: "Purpose", get: (x) => x.purpose }]} empty={{ title: "No payments yet", hint: "Orders appear the moment a student starts paying an application fee or a partner buys credits." }} /> : null}
    {tab === "refunds" ? <RefundsTable /> : null}
    {tab === "webhooks" ? <><Callout t="mute" title="Each event ID is handled once">A repeated event is stored as Ignored and never credits twice. Failed handling can be retried.</Callout><DataTable url={false} rows={db.webhooks} cols={wc} rowKey={(x) => x.id + x.at} search={(x) => `${x.id} ${x.orderId} ${x.event}`} exportName="webhooks" filters={[{ key: "st", label: "Handling", get: (x) => x.status }, { key: "ev", label: "Event", get: (x) => x.event, fmt: (v) => v }]} sort={{ key: "at", dir: "desc" }} empty={{ title: "No webhooks received", hint: "Gateway events are listed here as they arrive." }} /></> : null}
    {tab === "disputes" ? <><Callout t="mute" title="Disputes are read-only">They are resolved at the gateway. Support can record a recommendation; nothing here changes the outcome automatically.</Callout><DataTable url={false} rows={db.disputes} cols={dc} rowKey={(x) => x.id} exportName="disputes" filters={[{ key: "st", label: "Status", get: (x) => x.status }]} empty={{ title: "No disputes", hint: "Chargebacks raised with the bank will be listed here." }} /></> : null}
    {o ? <Drawer open onClose={() => setId(null)} title={<>Order <Mono>{o.id}</Mono></>} sub={<span className="flex gap-2"><Status v={o.status} />{label(o.purpose)}</span>}>
      <DL rows={[["Amount", inr(o.amount)], ["Refunded", inr(o.refunded)], ["Payment", o.paymentId ? <Mono key="p">{o.paymentId}</Mono> : "—"], ["Reference", <Mono key="r">{o.refId}</Mono>], ["Payer", label(o.payerKind)], ["Invoice", o.invoiceNo ? <Mono key="i">{o.invoiceNo}</Mono> : "—"]]} />
      <Section className="mt-5" title="Attempts"><Timeline items={[{ at: o.createdAt, label: "Order created", by: "Aarvethu" }, ...o.attempts.map((a) => ({ at: a.at, label: a.result === "captured" ? "Captured" : `Attempt failed (${a.code})`, by: a.method }))]} /></Section>
      <Section title="Webhooks for this order"><ul className="divide-y aur-data-card text-sm">{db.webhooks.filter((w) => w.orderId === o.id).map((w) => <li key={w.id + w.at} className="flex items-center justify-between gap-2 py-1.5"><span><Mono>{w.event}</Mono><span className="block text-xs text-muted-foreground">{w.note}</span></span><Status v={w.status} /></li>)}</ul></Section>
      {o.status === "captured" && o.refunded < o.amount ? <Section title="Refund from the gateway"><Guard role={role} perm="payment.refund"><div className="flex flex-wrap items-end gap-2"><F label="Amount (₹)"><Input className="w-32" type="number" value={amt} onChange={(e) => setAmt(e.target.value)} /></F><ReasonButton size="default" variant="default" label={Number(amt) * 100 >= o.amount - o.refunded ? "Refund in full" : "Partial refund"} title="Create refund" reasons={["Goodwill", "Duplicate payment", "Service not delivered"]} noteRequired impact={[["Refund", inr(Math.round(Number(amt) * 100))], ["Remaining on order", inr(o.amount - o.refunded - Math.round(Number(amt) * 100))]]} onConfirm={(c, n) => manualRefund(o.id, Math.round(Number(amt) * 100), `${c} — ${n}`)} /></div></Guard></Section> : null}
    </Drawer> : null}
  </Page>;
}
export function PayoutsOps() {
  const db = useDb(); const { role } = useSession();
  const act = (p: Payout, to: Payout["status"], ok: string) => tx({ action: `payout.${to}`, entity: "payout", id: p.id, cls: "financial", perm: to === "approved" ? "payout.approve" : "payout.settle", ok, before: label(p.status), after: label(to) }, (d) => { const x = d.payouts.find((y) => y.id === p.id); if (!x) no("NOT_FOUND"); if (to === "approved" && x.status !== "pending" && x.status !== "failed") no("INVALID_TRANSITION"); if (to === "settled" && x.status !== "approved") no("INVALID_TRANSITION"); x.status = to; if (to === "settled") x.utr = `UTR${Date.now()}`; });
  const cols: Col<Payout>[] = [
    { key: "id", label: "Payout", cell: (x) => <Two a={x.payeeName} b={<><Mono>{x.id}</Mono> · {label(x.payeeKind)}</>} />, sort: (x) => x.payeeName, csv: (x) => x.id },
    { key: "per", label: "Period", cell: (x) => x.period, hide: "md" }, { key: "items", label: "Items", cell: (x) => <span className="num">{x.items}</span>, sort: (x) => x.items, hide: "lg" },
    { key: "amt", label: "Amount", cell: (x) => <span className="num font-medium">{inr(x.amount)}</span>, sort: (x) => x.amount, csv: (x) => x.amount / 100 },
    { key: "st", label: "Status", cell: (x) => <div><Status v={x.status} />{x.utr ? <div className="mt-0.5 idcode text-xs text-muted-foreground">{x.utr}</div> : null}</div>, sort: (x) => x.status },
    { key: "a", label: "", className: "text-right", cell: (x) => <span className="flex justify-end gap-1.5"><Guard role={role} perm="payout.approve">{x.status === "pending" || x.status === "failed" ? <Button size="xs" onClick={() => act(x, "approved", "Payout approved")}>{x.status === "failed" ? "Re-approve" : "Approve"}</Button> : x.status === "approved" ? <><Button size="xs" onClick={() => act(x, "settled", "Payout settled")}>Mark settled</Button><Button size="xs" variant="outline" onClick={() => act(x, "failed", "Marked as failed — can be re-approved")}>Failed</Button></> : null}</Guard></span> },
  ];
  const sum = (s: Payout["status"]) => db.payouts.filter((p) => p.status === s).reduce((a, b) => a + b.amount, 0);
  return <Page title="Payouts" sub="Weekly settlements to guides and colleges. Approve first, then record the bank settlement.">
    <Kpis items={[{ label: "Awaiting approval", value: inr(sum("pending")), period: `${db.payouts.filter((p) => p.status === "pending").length} payouts`, href: `/${role}/payouts?f=st:pending`, t: "warn" }, { label: "Approved, not settled", value: inr(sum("approved")), period: "send to bank", href: `/${role}/payouts?f=st:approved` }, { label: "Settled", value: inr(sum("settled")), period: "last 60 days", href: `/${role}/payouts?f=st:settled`, delta: 8 }, { label: "Failed at bank", value: db.payouts.filter((p) => p.status === "failed").length, period: "needs re-approval", href: `/${role}/payouts?f=st:failed`, t: "bad" }]} />
    <DataTable rows={db.payouts} cols={cols} rowKey={(x) => x.id} search={(x) => `${x.id} ${x.payeeName}`} exportName="payouts" filters={[{ key: "st", label: "Status", get: (x) => x.status }, { key: "kind", label: "Payee", get: (x) => x.payeeKind }]}
      bulk={role === "admin" ? [{ label: "Approve selected", run: (rs) => { for (const x of rs) if (x.status === "pending") act(x, "approved", ""); } }] : []}
      empty={{ title: "No payouts yet", hint: "Payouts are generated weekly once guides and colleges have earnings to settle." }} /></Page>;
}
export { ago };

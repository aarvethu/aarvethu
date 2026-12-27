// Cross-role actions with money or automation attached. Simple one-screen writes use tx() inline.
import type { DB, Lead, Order } from "@/domain/types";
import { tx, no, notify, useStore, actor } from "./store";
import { DAY, GRANT_CREDITS, PLATFORM_FEE, claimClock, invoiceNo, refundAmount, refundExpiry, sponsorCharge, EXT_RESERVATION } from "@/domain/rules";

const evt = (d: DB) => `evt_${(Date.now() % 1e8).toString().padStart(8, "0")}${++d.seq}`;

/** Order create is idempotent per purpose+reference: an unpaid order is reused, never duplicated. */
export function createOrder(spec: { purpose: Order["purpose"]; refId: string; amount: number; credits?: number }): string {
  let id = "";
  tx({ action: "order.create", entity: "order", id: spec.refId, cls: "financial", silent: true }, (d, me) => {
    const open = d.orders.find((o) => o.purpose === spec.purpose && o.refId === spec.refId && o.status !== "captured" && o.payerId === me.id);
    if (open) { id = open.id; if (open.status === "failed") open.status = "created"; return; }
    id = `order_${Date.now().toString(36).toUpperCase()}${++d.seq}`;
    d.orders.unshift({ id, purpose: spec.purpose, refId: spec.refId, payerKind: me.role, payerId: me.id, amount: spec.amount, status: "created", createdAt: Date.now(), updatedAt: Date.now(), attempts: [], refunded: 0, ...(spec.credits ? { credits: spec.credits } : {}) });
  });
  return id;
}
/** Settles exactly once whether verify or the webhook arrives first. */
function settle(d: DB, o: Order, method: string) {
  if (o.status === "captured") return false;
  o.status = "captured"; o.method = method; o.updatedAt = Date.now(); o.paymentId = `pay_${Date.now().toString(36).toUpperCase()}${d.seq}`;
  o.attempts.push({ at: Date.now(), result: "captured", method });
  if (o.purpose === "application_fee") {
    const a = d.applications.find((x) => x.id === o.refId);
    if (a) { a.status = "paid"; a.orderId = o.id; a.updatedAt = Date.now(); a.slaDueAt = Date.now() + d.slaPolicy.applicationHours * 3_600_000; a.timeline.push({ at: Date.now(), label: "Application fee paid", by: "You", note: `${method} · ${o.id}` }); notify(d, "college", a.collegeId, "New fee-paid application", `${a.id} is ready for review.`, "applications"); }
  } else if (o.purpose === "admission_fee") {
    const a = d.applications.find((x) => x.id === o.refId);
    if (a) { a.admissionOrderId = o.id; a.timeline.push({ at: Date.now(), label: "Admission fee paid", by: "You", note: o.id }); const s = d.students.find((x) => x.id === a.studentId); if (s) s.membership = "Free membership — direct admission"; notify(d, "college", a.collegeId, "Admission fee received", `${a.id} has paid the admission fee.`, "admissions"); }
  } else {
    // Top-up: invoice + credit + ledger row in the same transaction.
    const credits = o.credits ?? 0; d.invoiceSeq++; o.invoiceNo = invoiceNo(new Date().getFullYear(), d.invoiceSeq);
    const kind = o.purpose === "guide_topup" ? "guide" : "college";
    const owner = kind === "guide" ? d.guides.find((g) => g.id === o.payerId) : d.colleges.find((c) => c.id === o.payerId);
    if (owner) { owner.credits += credits; d.txns.unshift({ id: `txn-${++d.seq}`, ownerKind: kind, ownerId: owner.id, kind: "Top-up", amount: credits, balanceAfter: owner.credits, note: `Invoice ${o.invoiceNo}`, at: Date.now() });
      if (kind === "college") for (const c of d.campaigns) if (c.collegeId === owner.id && c.status === "auto_paused") c.status = "active"; }
  }
  return true;
}
export function payAttempt(orderId: string, outcome: "captured" | "failed" | "uncaptured", method: string): boolean {
  return tx({ action: outcome === "captured" ? "payment.capture" : "payment.fail", entity: "order", id: orderId, cls: "financial", silent: true }, (d) => {
    const o = d.orders.find((x) => x.id === orderId); if (!o) no("NOT_FOUND");
    const now = Date.now();
    if (outcome === "failed") {
      o.status = "attempted"; o.updatedAt = now; o.attempts.push({ at: now, result: "failed", code: "BANK_DECLINED", method });
      d.webhooks.unshift({ id: evt(d), event: "payment.failed", orderId, at: now, status: "processed", note: "Attempt recorded; order kept open for retry." }); return;
    }
    if (outcome === "uncaptured") {
      o.status = "failed"; o.updatedAt = now; o.paymentId = `pay_${now.toString(36).toUpperCase()}U`; o.attempts.push({ at: now, result: "failed", code: "DEBITED_NOT_CAPTURED", method });
      d.webhooks.unshift({ id: evt(d), event: "payment.authorized", orderId, at: now, status: "processed", note: "Authorised but capture failed — automatic refund started." });
      d.refunds.unshift({ id: `ARV-RFD-${String(d.refunds.length + 301).padStart(5, "0")}`, orderId, ...(o.purpose === "application_fee" ? { appId: o.refId, studentId: o.payerId } : {}), kind: "auto", pct: 100, amount: o.amount, reason: "Debited but not captured", decision: "approved", gateway: "pending", createdAt: now, expiresAt: refundExpiry(now), timeline: [{ at: now, label: "Money debited but payment not captured", by: "Razorpay" }, { at: now, label: "Automatic refund started", by: "System" }] });
      return;
    }
    const e = evt(d);
    const first = settle(d, o, method); // verify
    d.webhooks.unshift({ id: e, event: "payment.captured", orderId, at: now + 400, status: first ? "processed" : "ignored", note: first ? "Verified and settled once." : "Already settled." });
    d.webhooks.unshift({ id: evt(d), event: "order.paid", orderId, at: now + 900, status: "ignored", note: "Already settled by payment.captured." });
  });
}
export const replayWebhook = (id: string) => tx({ action: "webhook.replay", entity: "webhook", id, cls: "financial", ok: "Replayed — recognised as a duplicate and ignored" }, (d) => {
  const w = d.webhooks.find((x) => x.id === id); if (!w) no("NOT_FOUND");
  if (w.status === "failed") { w.status = "processed"; w.note = "Retried successfully."; return; }
  d.webhooks.unshift({ ...w, at: Date.now(), status: "ignored", note: "Duplicate event ID — skipped." });
});

export function requestRefund(appId: string, kind: "application" | "admission", reason: string) {
  return tx({ action: "refund.request", entity: "application", id: appId, cls: "financial", ok: "Refund requested — track it under Refunds" }, (d, me) => {
    const a = d.applications.find((x) => x.id === appId); if (!a) no("NOT_FOUND");
    const oid = kind === "admission" ? a.admissionOrderId : a.orderId; const o = d.orders.find((x) => x.id === oid); if (!o) no("NOT_FOUND");
    if (Date.now() > refundExpiry(o.createdAt)) no("REFUND_EXPIRED");
    if (d.refunds.some((r) => r.orderId === o.id && r.decision !== "rejected")) no("ALREADY_DONE");
    const base = kind === "application" ? a.fee : o.amount; const ra = refundAmount(kind, base);
    a.status = "refund_pending"; a.updatedAt = Date.now(); a.timeline.push({ at: Date.now(), label: kind === "application" ? "Withdrawn — refund requested" : "Admission cancelled — refund requested", by: me.name, note: reason });
    d.refunds.unshift({ id: `ARV-RFD-${String(d.refunds.length + 301).padStart(5, "0")}`, orderId: o.id, appId, studentId: a.studentId, kind, pct: ra.pct, amount: ra.amount, reason, decision: "requested", gateway: "none", createdAt: Date.now(), expiresAt: refundExpiry(Date.now()), timeline: [{ at: Date.now(), label: "Refund requested", by: me.name }] });
  });
}
export const recommendRefund = (id: string, approve: boolean, note: string) => tx({ action: "refund.recommend", entity: "refund", id, cls: "financial", perm: "refund.recommend", ok: "Recommendation sent to Super Admin" }, (d, me) => {
  const r = d.refunds.find((x) => x.id === id); if (!r) no("NOT_FOUND"); if (r.decision === "approved" || r.decision === "rejected") no("ALREADY_DONE");
  r.decision = approve ? "recommended_approve" : "recommended_reject"; r.supportNote = note; r.timeline.push({ at: Date.now(), label: `Support recommended ${approve ? "approval" : "rejection"}`, by: me.name, note });
});
export const decideRefund = (id: string, approve: boolean, code: string, amount?: number) => tx({ action: approve ? "refund.approve" : "refund.reject", entity: "refund", id, cls: "financial", perm: "refund.decide", ok: approve ? "Refund approved and sent to the gateway" : "Refund rejected" }, (d, me) => {
  const r = d.refunds.find((x) => x.id === id); if (!r) no("NOT_FOUND"); if (r.decision === "approved" || r.decision === "rejected") no("ALREADY_DONE");
  const a = d.applications.find((x) => x.id === r.appId);
  if (approve) { if (r.kind === "admission" && amount !== undefined) r.amount = amount; r.decision = "approved"; r.gateway = "pending"; r.timeline.push({ at: Date.now(), label: "Approved by Super Admin", by: me.name }, { at: Date.now(), label: "Refund sent to bank", by: "Razorpay" }); d.webhooks.unshift({ id: evt(d), event: "refund.created", orderId: r.orderId, at: Date.now(), status: "processed", note: "Refund created at gateway." }); }
  else { r.decision = "rejected"; r.rejectCode = code; r.timeline.push({ at: Date.now(), label: "Rejected by Super Admin", by: me.name, note: code }); if (a) { a.status = "withdrawn"; a.timeline.push({ at: Date.now(), label: "Refund request rejected", by: "Aarvethu", note: code }); } }
  if (r.studentId) notify(d, "student", r.studentId, approve ? "Refund approved" : "Refund not approved", approve ? "Your bank will credit it in 5–7 working days." : `Reason: ${code}`, "refunds");
});
export const gatewayRefund = (id: string, result: "processed" | "failed") => tx({ action: `refund.gateway.${result}`, entity: "refund", id, cls: "financial", ok: result === "processed" ? "Gateway confirmed the refund" : "Gateway reported a failure — retry available" }, (d) => {
  const r = d.refunds.find((x) => x.id === id); if (!r) no("NOT_FOUND"); r.gateway = result; const o = d.orders.find((x) => x.id === r.orderId);
  r.timeline.push({ at: Date.now(), label: result === "processed" ? "Refund credited" : "Bank rejected the refund — retrying", by: "Razorpay" });
  d.webhooks.unshift({ id: evt(d), event: `refund.${result}`, orderId: r.orderId, at: Date.now(), status: "processed", note: `Refund ${result}.` });
  if (result === "processed") { if (o) o.refunded += r.amount; const a = d.applications.find((x) => x.id === r.appId); if (a && r.kind !== "auto") { a.status = "refunded"; a.timeline.push({ at: Date.now(), label: "Refund credited", by: "Razorpay" }); } }
});
export const manualRefund = (orderId: string, amount: number, reason: string) => tx({ action: "payment.refund", entity: "order", id: orderId, cls: "financial", perm: "payment.refund", ok: "Refund created at the gateway" }, (d, me) => {
  const o = d.orders.find((x) => x.id === orderId); if (!o || o.status !== "captured") no("NOT_FOUND"); if (amount <= 0 || amount > o.amount - o.refunded) no("INVALID_TRANSITION");
  d.refunds.unshift({ id: `ARV-RFD-${String(d.refunds.length + 301).padStart(5, "0")}`, orderId, ...(o.purpose === "application_fee" ? { appId: o.refId, studentId: o.payerId } : {}), kind: "goodwill", pct: Math.round((amount / o.amount) * 100), amount, reason, decision: "approved", gateway: "pending", createdAt: Date.now(), expiresAt: refundExpiry(Date.now()), timeline: [{ at: Date.now(), label: amount === o.amount ? "Full refund created" : "Partial refund created", by: me.name, note: reason }] });
});

const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
/** Sponsored click. The ledger row carries no student identity; dedup uses a one-way daily key. */
export function sponsorClick(collegeId: string) {
  const s = useStore.getState(); const me = actor(s); const day = new Date().toISOString().slice(0, 10);
  const camp = s.db.campaigns.find((c) => c.collegeId === collegeId && c.status === "active"); if (!camp) return;
  tx({ action: "sponsor.click", entity: "campaign", id: camp.id, cls: "credit", silent: true }, (d) => {
    const c = d.colleges.find((x) => x.id === collegeId); const cp = d.campaigns.find((x) => x.id === camp.id); if (!c || !cp) return;
    const key = hash(`${day}:${collegeId}:${me.id}`); const res = sponsorCharge(d.sponsorDedup, key, c.credits);
    cp.clicks++;
    if (res.charge) { d.sponsorDedup.push(key); c.credits -= 1; cp.spent += 1; d.sponsorLedger.unshift({ id: `sl-${++d.seq}`, at: Date.now(), day, collegeId, campaignId: cp.id, credits: 1 }); d.txns.unshift({ id: `txn-${++d.seq}`, ownerKind: "college", ownerId: c.id, kind: "Sponsor", amount: -1, balanceAfter: c.credits, note: "Sponsored click", at: Date.now() }); }
    if (res.pause) { for (const x of d.campaigns) if (x.collegeId === collegeId && x.status === "active") x.status = "auto_paused"; notify(d, "college", collegeId, "Campaigns paused", "Your credit balance reached zero. Top up to resume.", "sponsor"); }
  });
}
export function acquireLead(leadId: string) {
  return tx({ action: "lead.acquire", entity: "lead", id: leadId, cls: "credit", ok: "Lead acquired — contact details unlocked" }, (d, me) => {
    const l = d.leads.find((x) => x.id === leadId) as Lead | undefined; if (!l) no("NOT_FOUND"); if (l.status !== "open") no("ALREADY_DONE"); if (!l.consent) no("CONSENT_REQUIRED");
    const owner = me.role === "guide" ? d.guides.find((g) => g.id === me.id) : d.colleges.find((c) => c.id === me.id); if (!owner) no("FORBIDDEN");
    if (owner.credits < l.cost) no("INSUFFICIENT_CREDITS");
    owner.credits -= l.cost; l.status = "acquired"; l.ownerKind = me.role === "guide" ? "guide" : "college"; l.ownerId = owner.id; l.replyDueAt = Date.now() + d.slaPolicy.leadReplyHours * 3_600_000; l.events.push({ at: Date.now(), label: "Lead acquired", by: me.name, note: `${l.cost} credits` });
    d.txns.unshift({ id: `txn-${++d.seq}`, ownerKind: l.ownerKind, ownerId: owner.id, kind: "Lead", amount: -l.cost, balanceAfter: owner.credits, note: `${l.id} · ${l.tier}`, at: Date.now() });
  });
}
/** Day 3 / Day 6 reminders and Day 7 auto-reject for external admission claims. */
export function runClaimSweep(silent = false) {
  const now = Date.now(); const pending = useStore.getState().db.claims.filter((c) => (c.status === "submitted" || c.status === "support_reviewed") && (claimClock(c.submittedAt, now).autoReject || claimClock(c.submittedAt, now).remindersDue.some((x) => !c.reminders.includes(x))));
  if (!pending.length) return 0;
  tx({ action: "claim.sweep", entity: "external_admission", id: `${pending.length} claims`, cls: "operational", silent, ok: `Sweep finished — ${pending.length} claim${pending.length > 1 ? "s" : ""} updated` }, (d) => {
    for (const c of d.claims) { if (c.status !== "submitted" && c.status !== "support_reviewed") continue; const k = claimClock(c.submittedAt, now);
      for (const day of k.remindersDue) if (!c.reminders.includes(day)) { c.reminders.push(day); c.timeline.push({ at: now, label: `Day ${day} reminder sent to reviewers`, by: "System" }); }
      if (k.autoReject) { c.status = "auto_rejected"; c.reason = "No decision within 7 days."; c.timeline.push({ at: now, label: "Auto-rejected on Day 7", by: "System" }); notify(d, "student", c.studentId, "External admission claim closed", "No decision was reached in 7 days. You can dispute this.", "my-campus"); } }
  });
  return pending.length;
}
export const grantOnce = (d: DB, kind: "guide" | "college", id: string, note: string) => {
  const o = kind === "guide" ? d.guides.find((g) => g.id === id) : d.colleges.find((c) => c.id === id); if (!o) return;
  o.credits += GRANT_CREDITS; d.txns.unshift({ id: `txn-${++d.seq}`, ownerKind: kind, ownerId: id, kind: "Grant", amount: GRANT_CREDITS, balanceAfter: o.credits, note, at: Date.now() });
};
export { PLATFORM_FEE, EXT_RESERVATION, DAY };

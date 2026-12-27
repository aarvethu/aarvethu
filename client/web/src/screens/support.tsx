"use client";
import { Callout, Kpis, Page, Queues, Section, useNow, type QueueItem } from "@/kit/ui";
import { useDb } from "@/services";
import { DAY } from "@/domain/rules";
import type { DB } from "@/domain/types";

const mk = (name: string, items: { at: number; due?: number }[], href: string, action: string, now: number, hint?: string): QueueItem => ({ name, count: items.length, href, action, ...(items.length ? { oldest: Math.min(...items.map((i) => i.at)) } : {}), breached: items.filter((i) => (i.due ?? i.at + 2 * DAY) < now).length, ...(hint ? { hint } : {}) });
export function supportQueues(db: DB, now: number): QueueItem[] {
  return [
    mk("Tickets", db.tickets.filter((t) => t.status === "open").map((t) => ({ at: t.createdAt, due: t.slaDueAt })), "/support/tickets?f=st:open", "Triage", now, "24-hour first response"),
    mk("Late tasks to review", db.tickets.filter((t) => !t.breach && ((t.status === "open" && t.slaDueAt < now) || (t.resolvedAt && t.resolvedAt > t.slaDueAt))).map((t) => ({ at: t.slaDueAt, due: t.slaDueAt })), "/support/sla", "Review", now),
    mk("Partner requests — step 1", db.partners.filter((p) => p.status === "submitted" || p.status === "resubmitted").map((p) => ({ at: p.createdAt })), "/support/partner-requests?f=status:submitted", "Review", now, "Recommend, then forward to Super Admin"),
    mk("Partner proofs — step 1", [...db.partners.filter((p) => p.kyc.status === "submitted").map((p) => ({ at: p.kyc.docs[0]?.at ?? p.createdAt })), ...db.colleges.filter((c) => c.kyc.status === "submitted" && !c.deleted).map((c) => ({ at: c.kyc.docs[0]?.at ?? c.createdAt }))], "/support/partner-kyc?f=status:submitted", "Check documents", now),
    mk("Guide checks — step 1", db.guides.filter((g) => g.status === "submitted").map((g) => ({ at: g.submittedAt ?? g.joinedAt })), "/support/guide-verification?f=status:submitted", "Check documents", now),
    mk("Refund requests", db.refunds.filter((r) => r.decision === "requested").map((r) => ({ at: r.createdAt })), "/support/refunds?f=decision:requested", "Recommend", now, "Flat 60% of the application fee"),
    mk("Direct admission claims — step 1", db.claims.filter((c) => c.status === "submitted").map((c) => ({ at: c.submittedAt, due: c.submittedAt + 3 * DAY })), "/support/external-admissions?f=st:submitted", "Review proof", now, "Auto-reject on Day 7"),
    mk("Complaints", db.grievances.filter((g) => g.status === "open" || g.status === "college_responded").map((g) => ({ at: g.createdAt, due: g.slaDueAt })), "/support/grievances?f=st:open", "Triage", now, "College reply due in 72 hours"),
    mk("Bot couldn't answer", db.unanswered.filter((u) => u.status === "queued").map((u) => ({ at: u.at, due: u.at + DAY })), "/support/nila", "Write answer", now),
    mk("Sponsored ads", db.campaigns.filter((c) => c.status === "pending").map((c) => ({ at: c.createdAt })), "/support/sponsor?f=st:pending", "Approve", now),
    mk("Flagged reviews", db.reviews.filter((r) => r.status === "flagged").map((r) => ({ at: r.at, due: r.at + 400 * DAY })), "/support/reviews?f=st:flagged", "Moderate", now),
    mk("Handoff replies", db.handoffs.filter((h) => h.status === "answered").map((h) => ({ at: h.createdAt, due: h.dueAt + 400 * DAY })), "/support/handoffs?f=st:answered", "Read and close", now),
  ];
}
export function SupportInbox() {
  const db = useDb(); const now = useNow(); const qs = supportQueues(db, now); const open = db.tickets.filter((t) => t.status === "open");
  const today = db.tickets.filter((t) => t.resolvedAt && t.resolvedAt > now - DAY).length; const yest = db.tickets.filter((t) => t.resolvedAt && t.resolvedAt > now - 2 * DAY && t.resolvedAt <= now - DAY).length;
  if (qs.every((q) => q.count === 0)) return <Page title="Inbox" sub="Every queue is clear."><Callout t="ok" title="Nothing is waiting">New tickets, partner requests, documents and refund requests will appear here with their response clock. Meanwhile you can add colleges to the catalogue.</Callout><Queues items={qs.slice(0, 4)} /></Page>;
  return <Page title="Inbox" sub={`${qs.reduce((s, q) => s + q.count, 0)} items across ${qs.filter((q) => q.count).length} queues. Overdue work is listed first inside each queue.`}>
    <Kpis items={[
      { label: "Open tickets", value: open.length, period: "all requesters", href: "/support/tickets?f=st:open" },
      { label: "Overdue now", value: open.filter((t) => t.slaDueAt < now).length, period: "first response overdue", href: "/support/sla", t: "bad" },
      { label: "Due within 6 hours", value: open.filter((t) => t.slaDueAt > now && t.slaDueAt - now < 6 * 3_600_000).length, period: "at risk", href: "/support/tickets?f=st:open", t: "warn" },
      { label: "Resolved", value: today, delta: yest ? Math.round(((today - yest) / yest) * 100) : 0, period: "last 24 hours vs previous", href: "/support/tickets?f=st:resolved" },
      { label: "Waiting on Super Admin", value: db.handoffs.filter((h) => h.status === "open").length, period: "open handoffs", href: "/support/handoffs?f=st:open" },
    ]} />
    <Section title="Queues" sub="Count, oldest waiting item and SLA state. Each row opens that queue ready to triage."><Queues items={qs} /></Section></Page>;
}

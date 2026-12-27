"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DataTable, type Col } from "@/kit/table";
import { Callout, DL, DocPreview, Drawer, Guard, Page, ReasonButton, Sla, Status, Tag, Timeline, ago, fmtDate, Go } from "@/kit/ui";
import { tx, no, notify, useDb, useSession } from "@/services";
import { DAY } from "@/domain/rules";
import { label } from "@/domain/labels";
import type { DB, Doc, PartnerRequest } from "@/domain/types";
import { Mono, TA, TabBar, Two } from "../common";

const TwoStep = ({ step }: { step: 1 | 2 | 3 }) => <ol className="mb-4 grid grid-cols-2 gap-1.5 text-xs">{["1 · Support review", "2 · Super Admin decision"].map((s, i) => <li key={s} className={`border-t-2 pt-1 ${i + 1 < step ? "border-ok text-ok" : i + 1 === step ? "border-primary font-semibold" : "border-border text-muted-foreground"}`}>{s}</li>)}</ol>;

export function PartnerRequestsOps() {
  const db = useDb(); const { role } = useSession(); const [id, setId] = useState<string | null>(null); const p = db.partners.find((x) => x.id === id);
  const cols: Col<PartnerRequest>[] = [
    { key: "org", label: "Applicant", cell: (r) => <Two a={r.org} b={<><Mono>{r.id}</Mono> · {r.city}</>} />, sort: (r) => r.org, csv: (r) => r.org },
    { key: "kind", label: "Track", cell: (r) => <>{label(r.kind)}{r.founding ? <span className="ml-1.5 rounded-sm bg-signal px-1 text-[10px] font-semibold text-signal-foreground">Founding 100</span> : null}</>, sort: (r) => r.kind },
    { key: "status", label: "Status", cell: (r) => <Status v={r.status} />, sort: (r) => r.status },
    { key: "rec", label: "Support says", cell: (r) => (r.supportRec ? <Status v={r.supportRec.rec === "approve" ? "approved" : r.supportRec.rec === "reject" ? "rejected" : "correction_required"} text={r.supportRec.rec === "approve" ? "Approve" : r.supportRec.rec === "reject" ? "Reject" : "Correction"} /> : <span className="text-muted-foreground">Not reviewed</span>), hide: "md", csv: (r) => r.supportRec?.rec ?? "" },
    { key: "sla", label: "Review due", cell: (r) => <Sla due={r.createdAt + 3 * DAY} done={["approved", "rejected", "correction_required"].includes(r.status)} doneText="—" />, sort: (r) => r.createdAt, hide: "sm" },
    { key: "inv", label: "Invitation", cell: (r) => (r.invite ? (r.invite.redeemedAt ? <Status v="active" text="Activated" /> : r.invite.expiresAt < Date.now() ? <Status v="expired" /> : <Status v="pending" text="Sent" />) : "—"), hide: "lg" },
  ];
  const upd = (action: string, perm: "partner.review" | "partner.decide", ok: string, fn: (x: PartnerRequest, d: DB, by: string) => void, after?: string) => p && tx({ action, entity: "partner_request", id: p.id, cls: "moderation", perm, ok, before: label(p.status), ...(after ? { after } : {}) }, (d, me) => { const x = d.partners.find((y) => y.id === p.id); if (!x) no("NOT_FOUND"); fn(x, d, me.name); });
  const step = p ? (p.status === "submitted" || p.status === "resubmitted" ? 1 : p.status === "under_review" ? 2 : 3) : 1;
  return <Page title="Partner requests" sub="Colleges, guides, learning partners and career partners apply here. Support reviews first; a Super Admin makes the final decision.">
    <DataTable rows={db.partners} cols={cols} rowKey={(r) => r.id} onOpen={(r) => setId(r.id)} search={(r) => `${r.org} ${r.id} ${r.email} ${r.contact}`} exportName="partner-requests" keyboard
      filters={[{ key: "kind", label: "Track", get: (r) => r.kind }, { key: "status", label: "Status", get: (r) => r.status }]}
      empty={{ title: "No partner requests yet", hint: "Applications from the public Partner page land here. Share the page with colleges and guides to get started.", action: <Button asChild variant="outline"><Go href="/partner">Open the Partner page</Go></Button> }} />
    {p ? <Drawer open onClose={() => setId(null)} title={p.org} sub={<span className="flex flex-wrap items-center gap-2"><Mono>{p.id}</Mono>{label(p.kind)} <Status v={p.status} /></span>}>
      <TwoStep step={step as 1 | 2 | 3} />
      {p.correction ? <Callout t="warn" title="Waiting on the applicant">{p.correction.note} Fields: {p.correction.fields.join(", ")}.</Callout> : null}
      {p.rejectReason ? <Callout t="bad" title="Rejected">{p.rejectReason}</Callout> : null}
      {p.supportRec ? <Callout t="info" title={`Support recommends: ${p.supportRec.rec}`}>{p.supportRec.note} — {p.supportRec.by}, {ago(p.supportRec.at)}</Callout> : null}
      <DL rows={[["Contact", p.contact], ["Email", p.email], ["Mobile", p.phone], ["City", p.city], ["Applied", fmtDate(p.createdAt)], ["Contacted", p.contacted ? "Yes" : "Not yet"], ...Object.entries(p.fields).map(([k, v]) => [k, v] as [string, string])]} />
      {p.invite ? <div className="mt-4 border-t pt-3 text-sm"><div className="font-medium">Invitation</div><p className="text-muted-foreground">Sent {ago(p.invite.sentAt)} · {p.invite.redeemedAt ? `activated ${ago(p.invite.redeemedAt)}` : p.invite.expiresAt < Date.now() ? "expired" : `expires ${fmtDate(p.invite.expiresAt)}`} · resent {p.invite.resent}×</p>
        <div className="mt-2 flex flex-wrap gap-2">{!p.invite.redeemedAt ? <Guard role={role} perm="partner.decide"><Button size="sm" variant="outline" onClick={() => upd("partner.invite.resend", "partner.decide", "Invitation resent with a fresh 14-day link", (x) => { if (x.invite) { x.invite.sentAt = Date.now(); x.invite.expiresAt = Date.now() + 14 * DAY; x.invite.resent++; } })}>Resend invitation</Button></Guard> : null}<Button size="sm" variant="ghost" asChild><Go href={`/partner/activate?token=${p.invite.token}`}>Open applicant's activation page</Go></Button></div></div> : null}
      <div className="mt-4 border-t pt-3"><div className="mb-2 text-sm font-medium">Timeline</div><Timeline items={p.timeline} /></div>
      <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
        {!p.contacted ? <Button size="sm" variant="outline" onClick={() => upd("partner.contacted", "partner.review", "Marked as contacted", (x, _d, by) => { x.contacted = true; x.timeline.push({ at: Date.now(), label: "Applicant contacted by phone", by }); })}>Mark contacted</Button> : null}
        {step === 1 ? <Guard role={role} perm="partner.review"><ReasonButton variant="default" label="Forward with recommendation" title="Step 1 — Support recommendation" reasons={["approve", "correction", "reject"]} noteRequired confirmLabel="Forward to Super Admin" onConfirm={(rec, note) => upd("partner.forward", "partner.review", "Forwarded to Super Admin", (x, d, by) => { x.status = "under_review"; x.supportRec = { rec: rec as "approve", note, by, at: Date.now() }; x.timeline.push({ at: Date.now(), label: `Support recommended: ${rec}`, by, note }); notify(d, "admin", "", "Partner request ready", `${x.org} — Support recommends ${rec}.`, "partner-requests"); }, "Awaiting Super Admin")} /></Guard> : null}
        {step <= 2 ? <><Guard role={role} perm="partner.decide"><ReasonButton variant="default" label="Approve and invite" title={`Approve ${p.org}`} impact={[["Invitation email", p.email], ["Link valid for", "14 days, single use"], ["Next for the applicant", "Activate account → submit evidence"]]} onConfirm={(_c, note) => upd("partner.approve", "partner.decide", "Approved — invitation sent", (x, _d, by) => { x.status = "approved"; x.invite = { token: `inv-${Date.now().toString(36)}`, sentAt: Date.now(), expiresAt: Date.now() + 14 * DAY, resent: 0 }; x.timeline.push({ at: Date.now(), label: "Approved — invitation sent", by, ...(note ? { note } : {}) }); delete x.correction; }, "Approved")} /></Guard>
          {role === "admin" ? <><CorrectionButton onConfirm={(fields, note) => upd("partner.correction", "partner.decide", "Correction requested", (x, _d, by) => { x.status = "correction_required"; x.correction = { fields, note }; x.timeline.push({ at: Date.now(), label: "Correction requested", by, note }); }, "Correction needed")} fields={Object.keys(p.fields)} />
            <ReasonButton variant="destructive" label="Reject" title={`Reject ${p.org}`} reasons={["Institution not recognised", "Duplicate application", "Could not verify identity", "Outside service area"]} noteRequired onConfirm={(code, note) => upd("partner.reject", "partner.decide", "Request rejected", (x, _d, by) => { x.status = "rejected"; x.rejectReason = `${code} — ${note}`; x.timeline.push({ at: Date.now(), label: "Rejected", by, note: code }); }, "Rejected")} /></> : null}</> : null}
      </div></Drawer> : null}
  </Page>;
}
function CorrectionButton({ fields, onConfirm }: { fields: string[]; onConfirm: (fields: string[], note: string) => void }) {
  const [open, setOpen] = useState(false); const [sel, setSel] = useState<string[]>([]); const [note, setNote] = useState("");
  return <><Button size="sm" variant="outline" onClick={() => setOpen(true)}>Request correction</Button>
    <Drawer open={open} onClose={() => setOpen(false)} title="Request correction" sub="Pick the fields the applicant must fix. They'll correct them from their status page." footer={<Button disabled={!sel.length || note.trim().length < 3} onClick={() => { onConfirm(sel, note); setOpen(false); }}>Send to applicant</Button>}>
      <div className="mb-3 grid gap-2">{fields.map((f) => <Label key={f} className="flex items-center gap-2 font-normal"><Checkbox checked={sel.includes(f)} onCheckedChange={(c) => setSel((s) => (c ? [...s, f] : s.filter((x) => x !== f)))} />{f}</Label>)}</div><TA label="What needs fixing" value={note} onChange={setNote} /></Drawer></>;
}

/* Partner + college evidence (KYC). MISSING-UI built: support/partners/review-kyc, admin/partners/decide-kyc. */
interface KycRow { key: string; kind: "partner" | "college"; id: string; name: string; track: string; status: PartnerRequest["kyc"]["status"]; docs: Doc[]; reason?: string | undefined; supportNote?: string | undefined; at: number }
export function PartnerKycOps() {
  const db = useDb(); const { role } = useSession(); const [key, setKey] = useState<string | null>(null); const [doc, setDoc] = useState(0); const [note, setNote] = useState("");
  const rows: KycRow[] = [...db.partners.filter((p) => p.kyc.status !== "not_started").map((p) => ({ key: p.id, kind: "partner" as const, id: p.id, name: p.org, track: label(p.kind), status: p.kyc.status, docs: p.kyc.docs, reason: p.kyc.reason, supportNote: p.kyc.supportNote, at: p.kyc.docs[0]?.at ?? p.createdAt })),
    ...db.colleges.filter((c) => c.listingType === "verified_partner" && c.kyc.status !== "not_started" && c.kyc.status !== "verified" && !c.deleted).map((c) => ({ key: c.id, kind: "college" as const, id: c.id, name: c.name, track: "College Partner", status: c.kyc.status, docs: c.kyc.docs, reason: c.kyc.reason, supportNote: c.kyc.supportNote, at: c.kyc.docs[0]?.at ?? c.createdAt }))];
  const r = rows.find((x) => x.key === key); const d0 = r?.docs[doc] ?? r?.docs[0];
  const kyc = (d: DB) => (r?.kind === "partner" ? d.partners.find((x) => x.id === r.id)?.kyc : d.colleges.find((x) => x.id === r?.id)?.kyc);
  const cols: Col<KycRow>[] = [
    { key: "name", label: "Partner", cell: (x) => <Two a={x.name} b={x.track} />, sort: (x) => x.name, csv: (x) => x.name },
    { key: "status", label: "Evidence", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
    { key: "docs", label: "Documents", cell: (x) => <span className="num">{x.docs.filter((d) => d.status === "verified").length}/{x.docs.length} checked</span>, hide: "sm" },
    { key: "sla", label: "Decision due", cell: (x) => <Sla due={x.at + 4 * DAY} done={x.status === "verified" || x.status === "rejected"} doneText="—" />, sort: (x) => x.at },
  ];
  return <Page title="Partner evidence" tag={<Tag kind="built">review-kyc · decide-kyc</Tag>} sub="Split-pane review of registration and identity documents. Support checks each document; a Super Admin gives the final decision.">
    <DataTable rows={rows} cols={cols} rowKey={(x) => x.key} onOpen={(x) => { setKey(x.key); setDoc(0); setNote(""); }} search={(x) => x.name} exportName="partner-evidence" keyboard filters={[{ key: "status", label: "Evidence", get: (x) => x.status }, { key: "track", label: "Track", get: (x) => x.track, fmt: (v) => v }]}
      empty={{ title: "No evidence to review", hint: "Approved partners submit registration documents after activating their invitation. They'll queue here." }} />
    {r ? <Drawer open wide onClose={() => setKey(null)} title={r.name} sub={<span className="flex items-center gap-2">{r.track} <Status v={r.status} /></span>}>
      <TwoStep step={r.status === "submitted" ? 1 : r.status === "support_reviewed" ? 2 : 3} />
      {r.reason ? <Callout t="bad" title="Rejected — partner must replace evidence">{r.reason}</Callout> : null}{r.supportNote ? <Callout t="info" title="Support note">{r.supportNote}</Callout> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <div>{d0 ? <DocPreview name={d0.name} type={d0.type} sizeKb={d0.sizeKb} meta={[["Entity", r.name], ["Uploaded", fmtDate(d0.at)]]} /> : <p className="text-sm text-muted-foreground">No documents uploaded.</p>}</div>
        <div><div className="mb-2 text-sm font-medium">Documents</div>
          <ul className="divide-y aur-data-card text-sm">{r.docs.map((d, i) => <li key={d.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${i === doc ? "bg-accent/50" : ""}`}><button className="min-w-0 text-left" onClick={() => setDoc(i)}><div className="font-medium">{d.type}</div><div className="text-xs text-muted-foreground">{d.name}{d.reason ? ` · ${d.reason}` : ""}</div></button>
            <span className="flex items-center gap-1.5"><Status v={d.status} />{(r.status === "submitted" || r.status === "support_reviewed") ? <Guard role={role} perm="kyc.review"><Button size="xs" variant="outline" onClick={() => tx({ action: "kyc.doc.verify", entity: "kyc", id: r.id, cls: "moderation", perm: "kyc.review", ok: "Document checked" }, (db2) => { const x = kyc(db2)?.docs.find((y) => y.id === d.id); if (x) { x.status = "verified"; delete x.reason; } })}>Looks right</Button><ReasonButton size="xs" label="Flag" title={`Flag ${d.type}`} reasons={["Blurred or cut off", "Name mismatch", "Expired", "Wrong document"]} onConfirm={(code) => tx({ action: "kyc.doc.reject", entity: "kyc", id: r.id, cls: "moderation", perm: "kyc.review", ok: "Document flagged" }, (db2) => { const x = kyc(db2)?.docs.find((y) => y.id === d.id); if (x) { x.status = "rejected"; x.reason = code; } })} /></Guard> : null}</span></li>)}</ul>
          <div className="mt-4 grid gap-3"><TA label="Review note" value={note} onChange={setNote} hint="Saved with the decision and shown to the next reviewer." />
            <div className="flex flex-wrap gap-2">
              {r.status === "submitted" ? <Guard role={role} perm="kyc.review"><Button disabled={note.trim().length < 3} onClick={() => tx({ action: "kyc.review", entity: "kyc", id: r.id, cls: "moderation", perm: "kyc.review", ok: "Sent to Super Admin for the final decision", before: "Submitted", after: "Awaiting Super Admin" }, (db2, me) => { const k = kyc(db2); if (!k) no("NOT_FOUND"); k.status = "support_reviewed"; k.supportNote = `${note} — ${me.name}`; notify(db2, "admin", "", "Evidence ready for decision", r.name, "partner-kyc"); })}>Send to Super Admin</Button></Guard> : null}
              {r.status === "submitted" || r.status === "support_reviewed" ? <Guard role={role} perm="kyc.decide"><Button onClick={() => tx({ action: "kyc.decide.verify", entity: "kyc", id: r.id, cls: "moderation", perm: "kyc.decide", ok: "Evidence verified", before: label(r.status), after: "Verified" }, (db2) => { const k = kyc(db2); if (!k) no("NOT_FOUND"); k.status = "verified"; delete k.reason; for (const x of k.docs) x.status = "verified"; if (r.kind === "partner") { const p = db2.partners.find((x) => x.id === r.id); if (p && p.publication.status === "not_ready") p.publication.status = "pending"; } })}>Verify evidence</Button>
                <ReasonButton variant="destructive" size="default" label="Reject" title="Reject evidence" reasons={["Document unreadable", "Name mismatch", "Registration not found", "Expired document"]} noteRequired onConfirm={(code, n) => tx({ action: "kyc.decide.reject", entity: "kyc", id: r.id, cls: "moderation", perm: "kyc.decide", ok: "Evidence rejected — partner asked to replace it", before: label(r.status), after: `Rejected: ${code}` }, (db2) => { const k = kyc(db2); if (!k) no("NOT_FOUND"); k.status = "rejected"; k.reason = `${code} — ${n}`; if (r.kind === "college") notify(db2, "college", r.id, "Evidence rejected", `${code}. Replace it from Compliance.`, "compliance"); })} /></Guard> : null}
            </div></div></div></div></Drawer> : null}
  </Page>;
}
/* MISSING-UI built: admin/partners/moderate-publication */
export function PublicationOps() {
  const db = useDb(); const { role } = useSession(); const rows = db.partners.filter((p) => p.publication.status !== "not_ready");
  const act = (p: PartnerRequest, live: boolean, reason?: string) => tx({ action: live ? "publication.approve" : "publication.hold", entity: "partner_publication", id: p.id, cls: "moderation", perm: "partner.decide", ok: live ? "Published — the listing is live" : "Held back with a reason", before: label(p.publication.status), after: live ? "Live" : `Held: ${reason}` }, (d) => {
    const x = d.partners.find((y) => y.id === p.id); if (!x) no("NOT_FOUND"); if (live && x.kyc.status !== "verified") no("INVALID_TRANSITION"); x.publication.status = live ? "live" : "held"; if (reason) x.publication.reason = reason; else delete x.publication.reason;
    if (live && x.kind === "college" && !d.colleges.some((c) => c.name === x.org)) { const n = ++d.seq; d.colleges.unshift({ ...(d.colleges[0]!), id: `col-${n}`, slug: x.org.toLowerCase().replace(/[^a-z]+/g, "-") + "-" + n, name: x.org, city: x.city, email: x.email, repName: x.contact, repPhone: x.phone, listingType: "verified_partner", status: "verified", published: true, credits: 0, completion: 35, courses: [], sponsored: false, createdAt: Date.now(), createdBy: "Partner onboarding", unlocked: [], kyc: { status: "verified", docs: x.kyc.docs } }); delete d.colleges[0]!.brochure; delete d.colleges[0]!.contract; }
  });
  const cols: Col<PartnerRequest>[] = [
    { key: "org", label: "Listing", cell: (r) => <Two a={r.org} b={r.publication.summary} />, sort: (r) => r.org, csv: (r) => r.org },
    { key: "kind", label: "Track", cell: (r) => label(r.kind), sort: (r) => r.kind, hide: "sm" },
    { key: "kyc", label: "Evidence", cell: (r) => <Status v={r.kyc.status} /> },
    { key: "st", label: "Publication", cell: (r) => <div><Status v={r.publication.status} />{r.publication.reason ? <div className="mt-0.5 text-xs text-muted-foreground">{r.publication.reason}</div> : null}</div>, sort: (r) => r.publication.status },
    { key: "act", label: "", className: "text-right", cell: (r) => <span className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}><Guard role={role} perm="partner.decide">{r.publication.status !== "live" ? <ReasonButton variant="default" label="Publish" title={`Publish ${r.org}`} disabled={r.kyc.status !== "verified"} impact={[["Becomes visible to", "All students and guests"], ["Listing type", r.kind === "college" ? "Verified partner — Apply Now enabled" : label(r.kind)], ["Evidence", label(r.kyc.status)]]} onConfirm={() => act(r, true)} /> : null}{r.publication.status !== "held" ? <ReasonButton label={r.publication.status === "live" ? "Take down" : "Hold"} title="Hold this listing" reasons={["Logo or photos not original", "Description makes unverifiable claims", "Contact details missing", "Evidence under query"]} onConfirm={(code) => act(r, false, code)} /> : null}</Guard></span> },
  ];
  return <Page title="Publication moderation" tag={<Tag kind="built">Check before publish</Tag>} sub="The last gate before a partner's listing goes public. Publishing needs verified evidence.">
    <DataTable rows={rows} cols={cols} rowKey={(r) => r.id} search={(r) => r.org} exportName="publication" filters={[{ key: "st", label: "Publication", get: (r) => r.publication.status }, { key: "kind", label: "Track", get: (r) => r.kind }]}
      empty={{ title: "Nothing waiting to publish", hint: "Listings appear here once a partner's evidence has been submitted." }} /></Page>;
}

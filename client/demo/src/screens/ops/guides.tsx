"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, type Col } from "@/kit/table";
import { Callout, DL, DocPreview, Drawer, Guard, Page, ReasonButton, Sla, Status, fmtDate } from "@/kit/ui";
import { tx, no, notify, useDb, useSession } from "@/services";
import { DAY, isEmail } from "@/domain/rules";
import { label } from "@/domain/labels";
import type { Guide } from "@/domain/types";
import { TI, TabBar, Two } from "../common";

export function GuideVerificationOps() {
  const db = useDb(); const { role } = useSession(); const [id, setId] = useState<string | null>(null); const [doc, setDoc] = useState(0);
  const rows = db.guides.filter((g) => g.status !== "onboarding"); const g = rows.find((x) => x.id === id); const d0 = g?.docs[doc] ?? g?.docs[0];
  const cols: Col<Guide>[] = [
    { key: "name", label: "Guide", cell: (r) => <Two a={r.name} b={`${r.city} · ${r.college}`} />, sort: (r) => r.name, csv: (r) => r.name },
    { key: "status", label: "Verification", cell: (r) => <Status v={r.status} />, sort: (r) => r.status },
    { key: "rec", label: "Support says", cell: (r) => (r.supportRec ? <span className="capitalize">{r.supportRec.rec}</span> : <span className="text-muted-foreground">—</span>), hide: "md", csv: (r) => r.supportRec?.rec ?? "" },
    { key: "sla", label: "Decision due", cell: (r) => <Sla due={(r.submittedAt ?? r.joinedAt) + 3 * DAY} done={!["submitted", "under_review"].includes(r.status)} doneText="—" />, sort: (r) => r.submittedAt ?? 0 },
    { key: "agr", label: "Agreement", cell: (r) => (r.agreementV ? `v${r.agreementV}` : "—"), hide: "lg" },
  ];
  const upd = (action: string, perm: "guide.recommend" | "guide.decide", ok: string, after: string, fn: (x: Guide, by: string) => void) => g && tx({ action, entity: "guide", id: g.id, cls: "moderation", perm, ok, before: label(g.status), after }, (d, me) => { const x = d.guides.find((y) => y.id === g.id); if (!x) no("NOT_FOUND"); fn(x, me.name); notify(d, "guide", x.id, "Verification update", ok, "verification"); });
  return <Page title="Guide verification" sub="Agreement, identity and college proof, checked side by side. Support recommends; a Super Admin decides.">
    <DataTable rows={rows} cols={cols} rowKey={(r) => r.id} onOpen={(r) => { setId(r.id); setDoc(0); }} search={(r) => `${r.name} ${r.email} ${r.city}`} exportName="guide-verification" keyboard filters={[{ key: "status", label: "Status", get: (r) => r.status }]}
      bulk={role === "admin" ? [{ label: "Approve where Support recommends approval", run: (rs) => tx({ action: "guide.approve.bulk", entity: "guide", id: `${rs.length} guides`, cls: "moderation", perm: "guide.decide", ok: "Approved recommended guides" }, (d) => { for (const r of rs) { const x = d.guides.find((y) => y.id === r.id); if (x && x.status === "under_review" && x.supportRec?.rec === "approve") { x.status = "verified"; for (const dc of x.docs) dc.status = "verified"; } } }) }] : []}
      empty={{ title: "No guides waiting", hint: "Guides appear here after they accept the agreement, upload identity proof and submit for review." }} />
    {g ? <Drawer open wide onClose={() => setId(null)} title={g.name} sub={<span className="flex items-center gap-2">{g.email} <Status v={g.status} /></span>}>
      {g.rejectReason ? <Callout t={g.status === "rejected" ? "bad" : "warn"} title={g.status === "rejected" ? "Rejected — guide can replace evidence" : "Correction requested"}>{g.rejectReason}</Callout> : null}
      {g.supportRec ? <Callout t="info" title={`Support recommends: ${g.supportRec.rec}`}>{g.supportRec.note} — {g.supportRec.by}</Callout> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <div>{d0 ? <DocPreview name={d0.name} type={d0.type} sizeKb={d0.sizeKb} meta={[["Name on profile", g.name], ["Uploaded", fmtDate(d0.at)]]} /> : <p className="text-sm text-muted-foreground">No documents.</p>}</div>
        <div className="space-y-4">
          <ul className="divide-y aur-data-card text-sm">{g.docs.map((d, i) => <li key={d.id}><button onClick={() => setDoc(i)} className={`flex w-full items-center justify-between gap-2 py-2 text-left ${i === doc ? "font-medium" : ""}`}><span>{d.type}<span className="block text-xs font-normal text-muted-foreground">{d.reason ?? d.name}</span></span><Status v={d.status} /></button></li>)}</ul>
          <DL rows={[["Agreement", g.agreementV ? `Version ${g.agreementV}, accepted ${fmtDate(g.agreementAt ?? 0)}` : "Not accepted"], ["Location check", g.location ? `${g.location.city}${g.location.photo ? " · photo on file" : ""}` : "Missing"], ["Mobile", g.mobile], ["College", g.college]]} />
          <div className="flex flex-wrap gap-2 border-t pt-3">
            {g.status === "submitted" ? <Guard role={role} perm="guide.recommend"><ReasonButton variant={role === "support" ? "default" : "outline"} label="Recommend…" title="Support recommendation" reasons={["approve", "correction", "reject"]} noteRequired confirmLabel="Send to Super Admin" onConfirm={(rec, note) => upd("guide.recommend", "guide.recommend", "Sent to Super Admin", "Under review", (x, by) => { x.status = "under_review"; x.supportRec = { rec: rec as "approve", note, by }; })} /></Guard> : null}
            {["submitted", "under_review"].includes(g.status) ? <Guard role={role} perm="guide.decide"><Button size="sm" onClick={() => upd("guide.approve", "guide.decide", "Guide verified", "Verified", (x) => { x.status = "verified"; delete x.rejectReason; for (const d of x.docs) d.status = "verified"; })}>Approve</Button>
              <ReasonButton label="Request correction" title="Request correction" reasons={["Bonafide older than 6 months", "Photo unclear", "Location photo missing"]} noteRequired onConfirm={(c, n) => upd("guide.correction", "guide.decide", "Correction requested", "Correction needed", (x) => { x.status = "correction_required"; x.rejectReason = `${c} — ${n}`; })} />
              <ReasonButton variant="destructive" label="Reject" title="Reject verification" reasons={["Name mismatch on ID", "Not a current student", "Forged document"]} noteRequired onConfirm={(c, n) => upd("guide.reject", "guide.decide", "Verification rejected", `Rejected: ${c}`, (x) => { x.status = "rejected"; x.rejectReason = `${c} — ${n}`; const first = x.docs[0]; if (first) { first.status = "rejected"; first.reason = c; } })} /></Guard> : null}
          </div></div></div></Drawer> : null}
  </Page>;
}
export function GuidesAdminOps() {
  const db = useDb(); const { role } = useSession(); const [edit, setEdit] = useState<Guide | "new" | null>(null); const [f, setF] = useState({ name: "", email: "", city: "", mobile: "" });
  const open = (g: Guide | "new") => { setEdit(g); setF(g === "new" ? { name: "", email: "", city: "Tiruchirappalli", mobile: "" } : { name: g.name, email: g.email, city: g.city, mobile: g.mobile }); };
  const cols: Col<Guide>[] = [
    { key: "name", label: "Guide", cell: (r) => <Two a={r.name} b={r.email} />, sort: (r) => r.name, csv: (r) => r.name },
    { key: "city", label: "City", cell: (r) => r.city, sort: (r) => r.city, hide: "sm" }, { key: "status", label: "Status", cell: (r) => <Status v={r.status} />, sort: (r) => r.status },
    { key: "stu", label: "Active students", cell: (r) => <span className="num">{db.guidance.filter((x) => x.guideId === r.id && x.status === "active").length}</span>, sort: (r) => db.guidance.filter((x) => x.guideId === r.id && x.status === "active").length, hide: "md" },
    { key: "cr", label: "Credits", cell: (r) => <span className="num">{r.credits}</span>, sort: (r) => r.credits, hide: "md" }, { key: "j", label: "Joined", cell: (r) => fmtDate(r.joinedAt), sort: (r) => r.joinedAt, hide: "lg" },
  ];
  const emailErr = f.email && !isEmail(f.email) ? "Enter a valid email." : null;
  return <Page title="Guides" sub="Create, edit and remove guide accounts. New guides sign in with a one-time email code — no password is ever created." actions={<Guard role={role} perm="guide.manage"><Button onClick={() => open("new")}><Plus />Create guide</Button></Guard>}>
    <DataTable rows={db.guides} cols={cols} rowKey={(r) => r.id} onOpen={open} search={(r) => `${r.name} ${r.email} ${r.city}`} exportName="guides" keyboard filters={[{ key: "status", label: "Status", get: (r) => r.status }]}
      empty={{ title: "No guides yet", hint: "Create a guide account or approve a guide's partner request.", action: <Button onClick={() => open("new")}><Plus />Create guide</Button> }} />
    <Dialog open={!!edit} onOpenChange={(o) => { if (!o) setEdit(null); }}><DialogContent><DialogHeader><DialogTitle>{edit === "new" ? "Create guide" : "Edit guide"}</DialogTitle><DialogDescription>{edit === "new" ? "We'll email a one-time sign-in code. The guide completes the agreement and identity check themselves." : "Changes are recorded in the audit log."}</DialogDescription></DialogHeader>
      <div className="grid gap-3"><TI label="Full name" value={f.name} onChange={(v) => setF({ ...f, name: v })} /><TI label="Email" value={f.email} onChange={(v) => setF({ ...f, email: v })} error={emailErr} /><div className="grid grid-cols-2 gap-3"><TI label="City" value={f.city} onChange={(v) => setF({ ...f, city: v })} /><TI label="Mobile" value={f.mobile} onChange={(v) => setF({ ...f, mobile: v })} /></div></div>
      <DialogFooter className="gap-2">{edit && edit !== "new" ? <ReasonButton variant="destructive" size="default" label="Delete" title={`Delete ${edit.name}?`} noteRequired impact={[["Active students", db.guidance.filter((x) => x.guideId === edit.id && x.status === "active").length || "None"], ["If students are active", "Deletion is refused — switch them first"]]} onConfirm={() => { if (tx({ action: "guide.delete", entity: "guide", id: edit.id, cls: "moderation", perm: "guide.manage", ok: "Guide deleted" }, (d) => { if (d.guidance.some((x) => x.guideId === edit.id && x.status === "active")) no("INVALID_TRANSITION"); d.guides = d.guides.filter((x) => x.id !== edit.id); })) setEdit(null); }} /> : null}
        <Button disabled={f.name.trim().length < 3 || !isEmail(f.email)} onClick={() => { if (tx({ action: edit === "new" ? "guide.create" : "guide.edit", entity: "guide", id: edit === "new" ? f.email : (edit as Guide).id, cls: "moderation", perm: "guide.manage", ok: edit === "new" ? `Guide created — sign-in code sent to ${f.email}` : "Guide saved", ...(edit !== "new" && edit ? { before: `${edit.name} · ${edit.city}`, after: `${f.name} · ${f.city}` } : {}) }, (d) => { if (edit === "new") { if (d.guides.some((x) => x.email === f.email)) no("ALREADY_DONE"); d.guides.unshift({ id: `g-${++d.seq}`, name: f.name.trim(), email: f.email, mobile: f.mobile, city: f.city, college: "", bio: "", languages: ["Tamil"], expertise: [], status: "onboarding", docs: [], credits: 0, rating: 0, joinedAt: Date.now(), grantGiven: false }); } else { const x = d.guides.find((y) => y.id === (edit as Guide).id); if (x) Object.assign(x, { name: f.name.trim(), email: f.email, city: f.city, mobile: f.mobile }); } })) setEdit(null); }}>{edit === "new" ? "Create and send code" : "Save"}</Button></DialogFooter>
    </DialogContent></Dialog></Page>;
}
export { TabBar };

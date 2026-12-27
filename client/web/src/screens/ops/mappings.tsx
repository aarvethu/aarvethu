"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, type Col } from "@/kit/table";
import { Callout, DL, DocPreview, Drawer, Guard, Page, ReasonButton, Status, Timeline, fmtDate } from "@/kit/ui";
import { tx, useDb, useSession } from "@/services";
import { label } from "@/domain/labels";
import type { Mapping } from "@/domain/types";
import { CONNECTION_CARDS } from "@/services/local/mapping-actions";
import { Mono, TA } from "../common";

function connLabel(t?: Mapping["connectionType"]) { return CONNECTION_CARDS.find((c) => c.id === t)?.label ?? "—"; }
function pendingish(m: Mapping) { return ["pending_support", "needs_info", "recommended_approve", "recommended_reject"].includes(m.status); }

function MappingDrawer({ m, onClose }: { m: Mapping; onClose: () => void }) {
  const db = useDb(); const { role } = useSession();
  const [reason, setReason] = useState(""); const [cool, setCool] = useState("0");
  const c = db.colleges.find((x) => x.id === m.collegeId); const g = db.guides.find((x) => x.id === m.guideId);
  const open = pendingish(m);
  const act = (action: string, perm: "mapping.recommend" | "mapping.decide", okMsg: string, after: string, fn: (x: Mapping) => void) =>
    tx({ action, entity: "mapping", id: m.id, cls: "moderation", perm, ok: okMsg, before: label(m.status), after }, (d) => { const x = d.mappings.find((y) => y.id === m.id); if (!x) no2("NOT_FOUND"); fn(x); });

  return <Drawer open wide onClose={onClose} title={<>Guide college request <Mono>{m.id}</Mono></>} sub={<span className="flex flex-wrap items-center gap-3"><Status v={m.status} /><span className="text-sm text-muted-foreground">{c?.name} · {g?.name}</span></span>}>
    {m.reason ? <Callout t="bad" title="Not approved">{m.reason}</Callout> : null}
    {m.supportRec ? <Callout t="info" title={`Support recommendation: ${label(m.supportRec).toLowerCase()}`}>{m.supportNote ?? ""}</Callout> : null}
    {m.adminReason ? <Callout t="bad" title="Admin decision note">{m.adminReason}</Callout> : null}
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-4">
        <DL cols={1} rows={([
          ["Guide", g?.name ?? m.guideId],
          ["College", c?.name ?? m.collegeId],
          ["How they know it", connLabel(m.connectionType)],
          ["Courses", (m.courseIds ?? []).map((id) => db.courseDefs.find((d) => d.id === id)?.name ?? id).join(", ") || "—"],
          ["Languages", (m.languages ?? []).join(", ") || "—"],
          ["Capacity", m.capacityBucket ?? "—"],
          ["Reply time", m.replyTimeBucket ?? "—"],
          ["Pledge", m.pledgeAt ? `Signed ${fmtDate(m.pledgeAt)}` : "Not signed"],
          ["Submitted", fmtDate(m.at)],
        ] as [string, React.ReactNode][]).filter(([, v]) => v !== "—")} />
        {m.contextNote ? <div className="aur-data-card p-3"><p className="text-xs text-muted-foreground">Guide's note</p><p className="mt-1 text-sm">{m.contextNote}</p></div> : null}
      </div>
      <div className="space-y-4">
        {m.proofRef ? <DocPreview name={m.proofRef.name} type="Quick proof" sizeKb={m.proofRef.sizeKb} /> : <Callout t="mute" title="No proof attached" >Optional proof was not provided.</Callout>}
        <Timeline items={[{ at: m.at, label: "Guide submitted", by: g?.name ?? "" }, ...(m.supportRec ? [{ at: m.at + 1, label: `Support: ${label(m.supportRec).toLowerCase()}`, by: "Support" }] : [])]} />
        {open ? <div className="flex flex-wrap gap-2 border-t pt-3">
          {role === "support" ? <>
            <Guard role={role} perm="mapping.recommend">
              <Button onClick={() => act("mapping.recommend", "mapping.recommend", "Sent to Super Admin with a yes", "With Admin", (x) => { x.supportRec = "recommend_approve"; x.status = "recommended_approve"; })}>Recommend approve</Button>
              <ReasonButton label="Ask for more info" title="Ask the guide for more info" noteRequired onConfirm={(_x, n) => act("mapping.needs_info", "mapping.recommend", "Guide asked for more info", "Needs info", (x) => { x.supportRec = "needs_info"; x.supportNote = n; x.status = "needs_info"; })} />
              <ReasonButton variant="destructive" label="Recommend reject" title="Recommend rejection" noteRequired onConfirm={(_x, n) => act("mapping.recommend_reject", "mapping.recommend", "Sent to Super Admin with a no", "With Admin", (x) => { x.supportRec = "recommend_reject"; x.supportNote = n; x.status = "recommended_reject"; })} />
            </Guard>
          </> : null}
          {role === "admin" ? <>
            <Guard role={role} perm="mapping.decide">
              <Button onClick={() => act("mapping.approve", "mapping.decide", "Approved — college assigned to guide", "Approved", (x) => { x.status = "approved"; })}>Approve</Button>
              <div className="grid gap-2">
                <TA label="Reason (shown to the guide)" rows={2} value={reason} onChange={setReason} />
                <Select value={cool} onValueChange={setCool}><SelectTrigger aria-label="Cooldown"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="0">No cooldown</SelectItem><SelectItem value="14">14 days</SelectItem><SelectItem value="30">30 days</SelectItem></SelectContent></Select>
                <ReasonButton variant="destructive" label="Reject" title="Reject with reason" noteRequired onConfirm={(_x, n) => act("mapping.reject", "mapping.decide", "Request rejected", `Rejected: ${n}`, (x) => { x.status = "rejected"; x.adminReason = n; x.cooldownUntil = cool === "0" ? undefined : Date.now() + Number(cool) * 86_400_000; })} />
              </div>
            </Guard>
          </> : null}
        </div> : null}
      </div>
    </div>
  </Drawer>;
}

export function MappingRequestsOps() {
  const db = useDb(); const [id, setId] = useState<string | null>(null);
  const m = db.mappings.find((x) => x.id === id);
  const unlisted = db.unlistedColleges ?? [];
  const cols: Col<Mapping>[] = [
    { key: "col", label: "College", cell: (x) => <Two2 a={db.colleges.find((c) => c.id === x.collegeId)?.name ?? x.collegeId} b={connLabel(x.connectionType)} />, sort: (x) => x.collegeId },
    { key: "g", label: "Guide", cell: (x) => db.guides.find((g) => g.id === x.guideId)?.name ?? x.guideId, sort: (x) => x.guideId, hide: "sm" },
    { key: "at", label: "Submitted", cell: (x) => fmtDate(x.at), sort: (x) => x.at, hide: "md" },
    { key: "st", label: "Status", cell: (x) => <Status v={x.status} />, sort: (x) => x.status },
    { key: "rec", label: "Support says", cell: (x) => (x.supportRec ? <span>{label(x.supportRec).toLowerCase()}</span> : "—"), hide: "lg" },
  ];
  return <Page title="Guide college requests" sub="Guides ask to represent colleges. Support reviews first and recommends; only Super Admin gives the final yes or no.">
    <DataTable rows={db.mappings} cols={cols} rowKey={(x) => x.id} onOpen={(x) => setId(x.id)} search={(x) => `${db.colleges.find((c) => c.id === x.collegeId)?.name ?? ""} ${db.guides.find((g) => g.id === x.guideId)?.name ?? ""}`} exportName="guide-college-requests" keyboard filters={[{ key: "st", label: "Status", get: (x) => x.status }]}
      empty={{ title: "No requests yet", hint: "Guide requests from My colleges appear here for review." }} />
    {unlisted.length ? <div className="mt-6"><h3 className="mb-2 font-medium">Unlisted college requests</h3><div className="grid gap-2">{unlisted.map((u) => <div key={u.id} className="aur-data-card flex flex-wrap items-center justify-between gap-2 p-3"><span><span className="font-medium">{u.collegeName}</span><span className="ml-2 text-sm text-muted-foreground">{u.cityDistrict} · {u.courseStream}{u.websiteUrl ? ` · ${u.websiteUrl}` : ""}</span></span><Status v={u.status} /></div>)}</div></div> : null}
    {m ? <MappingDrawer m={m} onClose={() => setId(null)} /> : null}
  </Page>;
}

function Two2({ a, b }: { a: React.ReactNode; b: React.ReactNode }) { return <span><span className="block font-medium">{a}</span><span className="block text-xs text-muted-foreground">{b}</span></span>; }
function no2(code: string): never { throw new Error(code); }

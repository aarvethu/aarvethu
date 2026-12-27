"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronLeft, Info, MapPin, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TA, TI } from "@/screens/common";
import { Card, Callout, Empty, FileField, Page, Section, Status, fmtDate, type Picked } from "@/kit/ui";
import { Badge } from "@/components/ui/badge";
import { useDb, useSession, tx, no, notify } from "@/services";
import { useGo } from "@/kit/ui";
import { label } from "@/domain/labels";
import type { College, ConnectionType, DB, Guide, Mapping } from "@/domain/types";
import { CAPACITY_BUCKETS, CONNECTION_CARDS, LANGUAGES, MAX_PENDING, REPLY_BUCKETS, collegeBlock, collegeDemand, createMappings, createUnlisted, guideReply, pendingCount } from "@/services/local/mapping-actions";

/* ── stream grouping (from the real courseDefs the platform seeds) ─────────── */
const STREAM_GROUP: Record<string, string> = {
  Engineering: "Engineering & Tech", "Arts & Science": "Arts & Science", Commerce: "Arts & Science",
  Medical: "Medical & Allied", Nursing: "Medical & Allied", Management: "Management / MBA", Law: "Law", Polytechnic: "Diploma",
};
const STREAMS = ["Engineering & Tech", "Medical & Allied", "Arts & Science", "Management / MBA", "Law", "Diploma"] as const;

function Pill({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "brand"; children: ReactNode }) {
  const cls = tone === "good" ? "border-ok/30 bg-ok/10 text-ok" : tone === "warn" ? "border-warn/30 bg-warn/10 text-warn" : tone === "brand" ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-white text-muted-foreground";
  return <Badge variant="outline" className={cls}>{children}</Badge>;
}

function chip(active: boolean, onClick: () => void, children: React.ReactNode, disabled = false, extra?: string) {
  return <button type="button" disabled={disabled} onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-white hover:border-[#BEB6A6]"} ${extra ?? ""}`}>{children}</button>;
}

/* ───────────────────────────── step 1: chooser ───────────────────────────── */
type SortKey = "demand" | "open" | "near" | "az";

function CollegePicker({ open, onOpenChange, db, guide, district, onNext, onUnlisted, sheet }: {
  open: boolean; onOpenChange: (v: boolean) => void; db: DB; guide: Guide; district?: string; sheet?: boolean;
  onNext: (ids: string[]) => void; onUnlisted: () => void;
}) {
  const [q, setQ] = useState(""); const [stream, setStream] = useState<string>("All"); const [sub, setSub] = useState<string[]>([]);
  const [city, setCity] = useState("all"); const [own, setOwn] = useState("all"); const [listing, setListing] = useState("all");
  const [avail, setAvail] = useState("all"); const [hideMine, setHideMine] = useState(false); const [sort, setSort] = useState<SortKey>("demand");
  const [picked, setPicked] = useState<string[]>([]);

  const remaining = MAX_PENDING - pendingCount(db, guide.id);
  const cities = useMemo(() => [...new Set(db.colleges.filter((c) => c.published && !c.deleted).map((c) => c.city))].sort(), [db.colleges]);
  const defs = db.courseDefs.filter((d) => d.active);
  const streamsLive = useMemo(() => [...new Set(defs.map((d) => STREAM_GROUP[d.stream] ?? d.stream))].filter((s) => STREAMS.includes(s as never)), [defs]);
  const subOptions = useMemo(() => stream === "All" ? [] : [...new Set(defs.filter((d) => (STREAM_GROUP[d.stream] ?? d.stream) === stream).map((d) => d.name))].slice(0, 8), [defs, stream]);

  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    let list = db.colleges.filter((c) => c.published && !c.deleted && c.status === "verified");
    if (ql) list = list.filter((c) => `${c.name} ${c.city} ${c.affiliation}`.toLowerCase().includes(ql));
    if (city !== "all") list = list.filter((c) => c.city === city);
    if (own !== "all") list = list.filter((c) => c.ownership === own);
    if (listing !== "all") list = list.filter((c) => c.listingType === listing);
    if (stream !== "All") list = list.filter((c) => c.courses.some((co) => { const g = STREAM_GROUP[defs.find((d) => d.id === co.defId)?.stream ?? ""] ?? ""; return g === stream && (sub.length === 0 || sub.some((s) => co.name === s)); }));
    if (hideMine) list = list.filter((c) => !collegeBlock(db, guide.id, c.id));
    if (avail === "open") list = list.filter((c) => (collegeDemand(db, c.id)?.openSpots ?? 0) > 0);
    if (avail === "high") list = list.filter((c) => { const d = collegeDemand(db, c.id); return d ? d.openSpots > 0 && d.openSpots <= 10 : false; });
    if (avail === "full") list = list.filter((c) => collegeDemand(db, c.id)?.full === true);
    const demand = (id: string) => db.colleges.find((c) => c.id === id)?.courses.reduce((s, x) => s + x.filled, 0) ?? 0;
    return [...list].sort((a, b) => {
      if (sort === "az") return a.name.localeCompare(b.name);
      if (sort === "open") return (collegeDemand(db, b.id)?.openSpots ?? -1) - (collegeDemand(db, a.id)?.openSpots ?? -1);
      if (sort === "near" && district) {
        const near = (c: College) => (c.city === district ? 0 : 1);
        return near(a) - near(b) || demand(b.id) - demand(a.id);
      }
      return demand(b.id) - demand(a.id);
    });
  }, [db, q, stream, sub, city, own, listing, avail, hideMine, sort, guide.id, defs, district]);

  const filtersActive = (q ? 1 : 0) + (stream !== "All" ? 1 : 0) + sub.length + (city !== "all" ? 1 : 0) + (own !== "all" ? 1 : 0) + (listing !== "all" ? 1 : 0) + (avail !== "all" ? 1 : 0) + (hideMine ? 1 : 0);

  const toggle = (id: string) => {
    const c = db.colleges.find((x) => x.id === id);
    if (!c || collegeBlock(db, guide.id, id)) return;
    const dem = collegeDemand(db, id);
    if (dem?.full) return;
    setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : p.length < remaining ? [...p, id] : p);
  };
  const reset = () => { setQ(""); setStream("All"); setSub([]); setCity("all"); setOwn("all"); setListing("all"); setAvail("all"); setHideMine(false); setSort("demand"); };

  const body = <div className="flex min-h-0 flex-1 flex-col">
    <div className="sticky top-0 z-10 grid gap-3 border-b bg-white p-4">
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9 pr-9" placeholder="Search college name, city or affiliation" value={q} onChange={(e) => setQ(e.target.value)} />{q ? <button type="button" aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 hover:bg-muted" onClick={() => setQ("")}><X className="size-4" /></button> : null}</div>
      <div className="flex flex-wrap items-center gap-2">
        {["All", ...streamsLive].map((s) => {
          const n = s === "All" ? defs.length : defs.filter((d) => (STREAM_GROUP[d.stream] ?? d.stream) === s).length;
          return <span key={s}>{chip(stream === s, () => { setStream(s); setSub([]); }, <>{s}{n === 0 ? <span className="opacity-60">0</span> : null}</>, n === 0 && s !== "All")}</span>;
        })}
      </div>
      {stream !== "All" && subOptions.length ? <div className="flex flex-wrap gap-1.5">{subOptions.map((s) => <span key={s}>{chip(sub.includes(s), () => setSub((p) => p.includes(s) ? p.filter((x) => x !== s) : [...p, s]), s)}</span>)}</div> : null}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Select value={city} onValueChange={setCity}><SelectTrigger aria-label="City"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All cities</SelectItem>{cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
        <Select value={own} onValueChange={setOwn}><SelectTrigger aria-label="Institution type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All institution types</SelectItem>{["Autonomous", "Deemed", "Government", "Government Aided", "Private"].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select>
        <Select value={listing} onValueChange={setListing}><SelectTrigger aria-label="Listing type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All listings</SelectItem><SelectItem value="verified_partner">Verified Partner</SelectItem><SelectItem value="information_listing">Info Listing</SelectItem></SelectContent></Select>
        <Select value={avail} onValueChange={setAvail}><SelectTrigger aria-label="Availability"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All availability</SelectItem><SelectItem value="open">Open spots</SelectItem><SelectItem value="high">High demand</SelectItem><SelectItem value="full">Full / Waitlist</SelectItem></SelectContent></Select>
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}><SelectTrigger aria-label="Sort"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="demand">Highest student demand</SelectItem><SelectItem value="open">Open spots first</SelectItem>{district ? <SelectItem value="near">Nearest district</SelectItem> : null}<SelectItem value="az">A–Z</SelectItem></SelectContent></Select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="picker-hide-mine" className="flex cursor-pointer items-center gap-2 text-sm"><Checkbox id="picker-hide-mine" checked={hideMine} onCheckedChange={(v) => setHideMine(v === true)} />Hide colleges I already asked about</label>
        {filtersActive ? <Button variant="outline" size="sm" onClick={reset}>Reset filters ({filtersActive})</Button> : null}
      </div>
    </div>
    <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-4 sm:grid-cols-2">
      {rows.length === 0 ? <div className="sm:col-span-2"><Empty title="No colleges match" hint="Try clearing a filter or searching a different city." /></div> :
        rows.map((c) => {
          const block = collegeBlock(db, guide.id, c.id); const dem = collegeDemand(db, c.id);
          const cc = c.courses.slice(0, 3); const sel = picked.includes(c.id);
          return <button type="button" key={c.id} onClick={() => toggle(c.id)} disabled={!!block || dem?.full} className={`rounded-lg border p-4 text-left transition-colors ${sel ? "border-primary ring-2 ring-primary/30" : "border-border bg-white hover:border-[#BEB6A6]"} disabled:opacity-60`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#F4F2ED] text-sm font-semibold">{c.name.split(" ").filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("")}</span>
                <span className="min-w-0"><span className="block truncate font-medium">{c.name}</span><span className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" />{c.city} · {c.ownership}</span></span>
              </div>
              {sel ? <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-3" /></span> : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">{cc.map((co) => <span key={co.id} className="rounded bg-[#F4F2ED] px-1.5 py-0.5 text-[11px]">{co.name}</span>)}{c.courses.length > 3 ? <span className="rounded bg-[#F4F2ED] px-1.5 py-0.5 text-[11px]">+{c.courses.length - 3} more</span> : null}</div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              {c.listingType === "verified_partner" ? <Pill tone="brand">Partner</Pill> : <Pill>Info listing</Pill>}
              {dem ? dem.full ? <Pill tone="warn">Full / Waitlist</Pill> : dem.openSpots > 0 && dem.openSpots <= 10 ? <Pill tone="warn">{dem.openSpots} spots left</Pill> : <Pill tone="good">Open</Pill> : null}
              {block ? <span className="rounded bg-[#F4F2ED] px-1.5 py-0.5">{block}</span> : null}
            </div>
          </button>;
        })}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-white p-3">
      <Button variant="link" size="sm" onClick={onUnlisted}>Can't find the college?</Button>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Selected {picked.length} of {Math.min(remaining, MAX_PENDING)}</span>
        <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button disabled={picked.length === 0} onClick={() => onNext(picked)}>Next: Fit &amp; readiness</Button>
      </div>
    </div>
  </div>;

  return sheet
    ? <Sheet open={open} onOpenChange={onOpenChange}><SheetContent side="bottom" className="flex h-[92vh] flex-col gap-0 p-0"><SheetHeader className="border-b px-4 py-3"><SheetTitle>Choose college</SheetTitle></SheetHeader>{body}</SheetContent></Sheet>
    : <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="flex h-[85vh] max-w-4xl flex-col gap-0 p-0 sm:max-w-4xl"><DialogHeader className="border-b px-4 py-3"><DialogTitle>Choose college</DialogTitle></DialogHeader>{body}</DialogContent></Dialog>;
}

/* ───────────────────────────── step 2: fit form ──────────────────────────── */
const LANG_OPTS = LANGUAGES;
const proofMime = (p: Picked) => p.type || (/\.pdf$/i.test(p.name) ? "application/pdf" : /\.png$/i.test(p.name) ? "image/png" : "image/jpeg");

function FitForm({ db, guide, collegeIds, onBack, onDone }: { db: DB; guide: Guide; collegeIds: string[]; onBack: () => void; onDone: () => void }) {
  const [conn, setConn] = useState<ConnectionType | "">(""); const [per, setPer] = useState<Record<string, string[]>>({});
  const [langs, setLangs] = useState<string[]>([]); const [proof, setProof] = useState<Picked | null>(null);
  const [cap, setCap] = useState(""); const [reply, setReply] = useState(""); const [note, setNote] = useState(""); const [pledge, setPledge] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const connCard = CONNECTION_CARDS.find((c) => c.id === conn);
  const colleges: College[] = collegeIds.map((id) => db.colleges.find((c) => c.id === id)).filter((c): c is College => !!c);
  const multi = colleges.length > 1;
  const proofFast = conn === "alumni_student" || conn === "guided_past_admits";

  const submit = () => {
    setErr(null);
    const build = (): Parameters<typeof createMappings>[2] => colleges.map((c) => {
      const ids = per[c.id] ?? [];
      return { collegeId: c.id, connectionType: conn || undefined, courseIds: ids, languages: langs, proofRef: proof ? { name: proof.name, mime: proofMime(proof), sizeKb: proof.sizeKb } : null, capacityBucket: cap || undefined, replyTimeBucket: reply || undefined, contextNote: note, pledge };
    });
    const ok = tx({ action: "mapping.request", entity: "mapping", id: collegeIds.join(","), ok: "Request sent for review" }, (d) => {
      try { createMappings(d, guide.id, build()); notify(d, "support", "", "New guide college requests", `${guide.name} asked for ${colleges.length} college${colleges.length > 1 ? "s" : ""}.`, "guide-requests"); }
      catch (e) { setErr(label((e as { code?: string })?.code ?? "ERROR")); no((e as { code?: string })?.code ?? "ERROR"); }
    });
    if (ok) onDone();
  };

  const courseChips = (cid: string) => {
    const c = colleges.find((x) => x?.id === cid); if (!c) return null;
    const sel = per[cid] ?? [];
    return <div className="flex flex-wrap gap-1.5">{c.courses.filter((co) => db.courseDefs.find((d) => d.id === co.defId)?.active !== false).map((co) => <span key={co.id}>{chip(sel.includes(co.defId), () => setPer((p) => ({ ...p, [cid]: sel.includes(co.defId) ? sel.filter((x) => x !== co.defId) : [...sel, co.defId] })), co.name)}</span>)}</div>;
  };
  const one = colleges[0];

  return <div className="grid gap-4">
    <Callout t="info" title="Support reviews first, then Admin gives final approval." />
    <Button variant="outline" size="sm" className="w-fit" onClick={onBack}><ChevronLeft className="size-4" />Change college</Button>
    {err ? <p className="text-sm text-bad">{err}</p> : null}
    <Section title="1. How do you know this college?" sub="Pick the one that fits best."><div className="grid gap-2 sm:grid-cols-2">{CONNECTION_CARDS.map((c) => <button type="button" key={c.id} onClick={() => setConn(c.id)} className={`rounded-lg border p-3 text-left ${conn === c.id ? "border-primary ring-2 ring-primary/30" : "border-border bg-white hover:border-[#BEB6A6]"}`}><span className="flex items-center gap-2 font-medium">{conn === c.id ? <Check className="size-4 text-primary" /> : null}{c.label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{c.blurb}</span></button>)}</div></Section>
    <Section title="2. Which courses can you guide?" sub="At least one course per college, from that college's list.">
      {multi ? colleges.map((c) => <div key={c.id} className="aur-data-card mb-3"><p className="mb-2 font-medium">{c.name}</p>{courseChips(c.id)}</div>) : courseChips(one.id)}
    </Section>
    <Section title="3. Languages you counsel in"><div className="flex flex-wrap gap-1.5">{LANG_OPTS.map((l) => <span key={l}>{chip(langs.includes(l), () => setLangs((p) => p.includes(l) ? p.filter((x) => x !== l) : [...p, l]), l)}</span>)}</div></Section>
    <Section title="4. Quick proof" sub={proofFast ? "Fast-tracks review — add an ID card, fee receipt or result sheet." : "Optional. PDF, JPG or PNG up to 5 MB."}><FileField label={proof ? proof.name : "Upload proof"} value={proof} onPick={setProof} hint="PDF, JPG or PNG up to 5 MB." /></Section>
    <Section title="5. Capacity & reply time" sub="Optional — helps support plan."><div className="grid gap-3 sm:grid-cols-2"><div><p className="mb-1.5 text-sm font-medium">Students per week</p><div className="flex flex-wrap gap-1.5">{CAPACITY_BUCKETS.map((b) => <span key={b}>{chip(cap === b, () => setCap(cap === b ? "" : b), b)}</span>)}</div></div><div><p className="mb-1.5 text-sm font-medium">How fast you reply</p><div className="flex flex-wrap gap-1.5">{REPLY_BUCKETS.map((b) => <span key={b}>{chip(reply === b, () => setReply(reply === b ? "" : b), b)}</span>)}</div></div></div></Section>
    <Section title={`6. ${connCard ? connCard.prompt : "Short context note"}`} sub="20–200 characters.">
      <TA label={connCard ? connCard.prompt : "Short context note"} rows={3} value={note} onChange={setNote} />
      <p className={`mt-1 text-xs ${note.trim().length >= 20 && note.length <= 200 ? "text-muted-foreground" : "text-bad"}`}>{note.length} / 200</p>
    </Section>
    <label className="flex items-start gap-2 text-sm"><Checkbox checked={pledge} onCheckedChange={(v) => setPledge(v === true)} /><span>I'll share accurate info and won't ask students for extra fees.</span></label>
    <div className="flex justify-end gap-2 border-t pt-3"><Button variant="outline" onClick={onDone}>Cancel</Button><Button disabled={!conn || !pledge || note.trim().length < 20} onClick={submit}>Submit request{multi ? `s (${colleges.length})` : ""}</Button></div>
  </div>;
}

/* ───────────────────────────── page ──────────────────────────────────────── */
const TABS = ["approved", "pending", "info", "rejected"] as const;
type Tab = typeof TABS[number];

export function GuideColleges() {
  const db = useDb(); const s = useSession(); const go = useGo(); const desktop = useIsDesktop(); const g = db.guides.find((x) => x.id === s.guideId);
  const [open, setOpen] = useState(false); const [step, setStep] = useState<null | string[]>(null); const [unlisted, setUnlisted] = useState(false);
  const [tab, setTab] = useState<Tab>("approved"); const [q, setQ] = useState("");
  const [uName, setUName] = useState(""); const [uCity, setUCity] = useState(""); const [uStream, setUStream] = useState(""); const [uSite, setUSite] = useState(""); const [uErr, setUErr] = useState<string | null>(null);
  const [replyFor, setReplyFor] = useState<Mapping | null>(null); const [replyNote, setReplyNote] = useState(""); const [replyProof, setReplyProof] = useState<Picked | null>(null); const [replyErr, setReplyErr] = useState<string | null>(null);
  if (!g) return null;
  if (g.status !== "verified") return <Page title="My colleges"><Callout t="warn" title="Finish verification to unlock this" action={<Button size="sm" onClick={() => go("/guide/verification")}>Go to verification</Button>}>Colleges open once your identity is verified.</Callout></Page>;

  const mine = db.mappings.filter((m) => m.guideId === g.id);
  const pending = mine.filter((m) => ["pending_support", "needs_info", "recommended_approve", "recommended_reject"].includes(m.status));
  const pend = pendingCount(db, g.id); const capReached = pend >= MAX_PENDING;
  const byTab: Record<Tab, Mapping[]> = {
    approved: mine.filter((m) => m.status === "approved"), pending,
    info: mine.filter((m) => m.status === "needs_info"), rejected: mine.filter((m) => m.status === "rejected"),
  };
  const match = (m: Mapping) => { const c = db.colleges.find((x) => x.id === m.collegeId); return !q.trim() || (c?.name ?? "").toLowerCase().includes(q.trim().toLowerCase()); };
  const unlistedMine = (db.unlistedColleges ?? []).filter((u) => u.guideId === g.id);

  const submitUnlisted = () => { setUErr(null); const ok = tx({ action: "unlisted.request", entity: "unlisted_college", id: uName, ok: "Request sent for review" }, (d) => { try { createUnlisted(d, g.id, uName, uCity, uStream, uSite); notify(d, "support", "", "Unlisted college request", `${g.name} asked about ${uName}.`, "guide-requests"); } catch (e) { setUErr(label((e as { code?: string })?.code ?? "ERROR")); no((e as { code?: string })?.code ?? "ERROR"); } }); if (ok) { setUnlisted(false); setUName(""); setUCity(""); setUStream(""); setUSite(""); } };
  const sendReply = () => { if (!replyFor) return; setReplyErr(null); const ok = tx({ action: "mapping.reply", entity: "mapping", id: replyFor.id, ok: "Reply sent — back with Support" }, (d) => { try { guideReply(d, replyFor.id, replyNote, replyProof ? { name: replyProof.name, mime: proofMime(replyProof), sizeKb: replyProof.sizeKb } : null); } catch (e) { setReplyErr(label((e as { code?: string })?.code ?? "ERROR")); no((e as { code?: string })?.code ?? "ERROR"); } }); if (ok) setReplyFor(null); };

  const row = (m: Mapping) => {
    const c = db.colleges.find((x) => x.id === m.collegeId); if (!c) return null;
    const stage = m.status === "pending_support" ? "Waiting for Support" : ["recommended_approve", "recommended_reject"].includes(m.status) ? "With Admin" : m.status === "needs_info" ? "Support asked a question" : null;
    return <div key={m.id} className="aur-data-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{c.name}</span><Status v={m.status} text={m.status === "pending_support" ? "Waiting for Support" : undefined} /></div>
      <p className="mt-1 text-xs text-muted-foreground">Submitted {fmtDate(m.at)} · {(m.courseIds ?? []).map((id) => db.courseDefs.find((d) => d.id === id)?.name ?? id).join(", ") || "No courses picked"}</p>
      {stage ? <p className="mt-1 text-xs"><Info className="mr-1 inline size-3.5" />{stage}</p> : null}
      {m.supportNote ? <p className="mt-2 rounded bg-[#F4F2ED] p-2 text-sm">Support: {m.supportNote}</p> : null}
      {m.status === "needs_info" ? <Button size="sm" className="mt-2" onClick={() => { setReplyFor(m); setReplyNote(""); setReplyProof(null); setReplyErr(null); }}>Reply &amp; add proof</Button> : null}
      {m.status === "rejected" ? <p className="mt-2 text-sm text-bad">Reason: {m.adminReason ?? m.reason ?? "Not approved this time."}{m.cooldownUntil ? ` You can ask again on ${fmtDate(m.cooldownUntil)}.` : ""}</p> : null}
      {m.status === "approved" ? <div className="mt-2 flex flex-wrap items-center gap-1.5">{c.listingType === "verified_partner" ? <Pill tone="brand">Partner</Pill> : <Pill>Info listing</Pill>}{(m.courseIds ?? []).map((id) => <Pill key={id}>{db.courseDefs.find((d) => d.id === id)?.name ?? id}</Pill>)}</div> : null}
    </div>;
  };
  const lists: Record<Tab, { title: string; hint: string }> = { approved: { title: "No approved colleges yet", hint: "Once Admin approves a request, the college shows up here." }, pending: { title: "No pending requests yet — pick a college to get started", hint: "" }, info: { title: "Nothing needs your reply", hint: "" }, rejected: { title: "No rejected requests", hint: "" } };

  return <Page title="My colleges" sub="Ask to guide at colleges you know well. Support reviews first, then Admin gives final approval."
    actions={<Button disabled={capReached} title={capReached ? "You already have 3 requests waiting. Wait for a decision first." : undefined} onClick={() => { setStep(null); setOpen(true); }}>Request college</Button>}>
    {capReached ? <Callout t="warn" title="You already have 3 requests waiting. Wait for a decision before asking for more colleges." /> : null}
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {TABS.map((t) => <button type="button" key={t} onClick={() => setTab(t)} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${tab === t ? "border-primary bg-primary text-primary-foreground" : "border-border bg-white hover:border-[#BEB6A6]"}`}>{t === "approved" ? "Approved" : t === "pending" ? "Pending review" : t === "info" ? "Needs info" : "Rejected"} {byTab[t].length}</button>)}
      <div className="relative ml-auto w-full sm:w-64"><Input placeholder="Search your colleges" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    </div>
    <Card className="p-4">
      <div className="grid gap-3">
        {byTab[tab].filter(match).length === 0 ? <Empty title={lists[tab].title} hint={lists[tab].hint} /> : byTab[tab].filter(match).map(row)}
      </div>
    </Card>
    {unlistedMine.length ? <Section title="Unlisted requests" sub="Colleges we don't list yet. Support and Admin review these." className="mt-6"><div className="grid gap-2">{unlistedMine.map((u) => <div key={u.id} className="aur-data-card flex flex-wrap items-center justify-between gap-2 p-3"><span className="font-medium">{u.collegeName}</span><span className="flex items-center gap-2 text-sm text-muted-foreground">{u.cityDistrict} · {u.courseStream}<Status v={u.status} text={u.status === "pending" ? "Waiting for Support" : undefined} /></span></div>)}</div></Section> : null}

    {step ? (desktop
      ? <Dialog open onOpenChange={(v) => !v && setStep(null)}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto p-4 sm:max-w-2xl"><DialogHeader><DialogTitle>Fit &amp; readiness</DialogTitle></DialogHeader><FitForm db={db} guide={g} collegeIds={step} onBack={() => { setStep(null); setOpen(true); }} onDone={() => { setStep(null); setTab("pending"); }} /></DialogContent></Dialog>
      : <Sheet open onOpenChange={() => setStep(null)}><SheetContent side="bottom" className="h-[92vh] overflow-y-auto p-4"><SheetHeader><SheetTitle>Fit &amp; readiness</SheetTitle></SheetHeader><FitForm db={db} guide={g} collegeIds={step} onBack={() => { setStep(null); setOpen(true); }} onDone={() => { setStep(null); setTab("pending"); }} /></SheetContent></Sheet>)
      : <ChooseModal open={open} onOpenChange={setOpen} db={db} guide={g} district={g.city} onNext={(ids) => { setOpen(false); setStep(ids); }} onUnlisted={() => { setOpen(false); setUnlisted(true); }} />}

    <Dialog open={unlisted} onOpenChange={setUnlisted}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Request an unlisted college</DialogTitle></DialogHeader>
      <div className="grid gap-3">
        <TI label="College name" value={uName} onChange={setUName} />
        <TI label="City / district" value={uCity} onChange={setUCity} />
        <TI label="Course stream" value={uStream} onChange={setUStream} hint="e.g. Engineering, Medical, Commerce" />
        <TI label="Website (optional)" value={uSite} onChange={setUSite} />
        {uErr ? <p className="text-sm text-bad">{uErr}</p> : null}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setUnlisted(false)}>Cancel</Button><Button disabled={!uName.trim() || !uCity.trim() || !uStream.trim()} onClick={submitUnlisted}>Send request</Button></div>
      </div></DialogContent></Dialog>

    <Sheet open={!!replyFor} onOpenChange={(v) => !v && setReplyFor(null)}><SheetContent side="bottom" className="overflow-y-auto p-4"><SheetHeader><SheetTitle>Reply to Support</SheetTitle></SheetHeader>
      <div className="mt-4 grid gap-3">
        {replyFor?.supportNote ? <Callout t="info" title={`Support asked: ${replyFor.supportNote}`} /> : null}
        <TA label={CONNECTION_CARDS.find((c) => c.id === replyFor?.connectionType)?.prompt ?? "What would you like Support to know?"} rows={3} value={replyNote} onChange={setReplyNote} />
        <p className="text-xs">{replyNote.length} / 200</p>
        <FileField label="Add proof (optional)" value={replyProof} onPick={setReplyProof} hint="PDF, JPG or PNG up to 5 MB." />
        {replyErr ? <p className="text-sm text-bad">{replyErr}</p> : null}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setReplyFor(null)}>Cancel</Button><Button disabled={replyNote.trim().length < 20} onClick={sendReply}>Send reply</Button></div>
      </div></SheetContent></Sheet>
  </Page>;
}

function useIsDesktop() { const [d, setD] = useState(() => typeof window === "undefined" ? true : window.matchMedia("(min-width: 768px)").matches); useEffect(() => { const mq = window.matchMedia("(min-width: 768px)"); const fn = () => setD(mq.matches); mq.addEventListener("change", fn); return () => mq.removeEventListener("change", fn); }, []); return d; }

function ChooseModal(p: { open: boolean; onOpenChange: (v: boolean) => void; db: DB; guide: Guide; district?: string; onNext: (ids: string[]) => void; onUnlisted: () => void }) {
  const desktop = useIsDesktop();
  return desktop ? <CollegePicker {...p} /> : <CollegePicker {...p} sheet />;
}

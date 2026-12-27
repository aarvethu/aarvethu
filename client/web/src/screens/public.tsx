"use client";
import { useState, type ReactNode } from "react";
import { BadgeCheck, GitCompareArrows, Heart, Info, MapPin, Menu, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Go, useGo } from "@/kit/ui";
import { HOME, Logo } from "@/kit/shell";
import { tx, no, notify, useDb, useSession, useStore, setRole, sponsorClick } from "@/services";
import { inr, isIndianMobile } from "@/domain/rules";
import { label } from "@/domain/labels";
import type { College, DB } from "@/domain/types";
import main from "@/assets/campus-main-block.jpg.asset.json";
import library from "@/assets/campus-library.jpg.asset.json";
import lab from "@/assets/campus-laboratory.jpg.asset.json";
import hostel from "@/assets/campus-hostel.jpg.asset.json";

export const PHOTO: Record<string, string> = { "Main block": main.url, Library: library.url, Laboratory: lab.url, Hostel: hostel.url, "Sports ground": hostel.url, Auditorium: main.url };
export const coverOf = (c: College) => [main.url, library.url, lab.url, hostel.url][c.name.length % 4] as string;
export const visible = (db: DB) => db.colleges.filter((c) => c.published && !c.deleted && c.status === "verified");
export const minFee = (c: College) => (c.courses.length ? Math.min(...c.courses.map((x) => x.feeYr)) : 0);

const NAV: [string, string][] = [["/colleges", "Colleges"], ["/compare", "Compare"], ["/cutoff", "Cutoff check"], ["/guides", "Guides"], ["/partner", "For partners"]];
const FOOT: [string, [string, string][]][] = [["Students", [["/colleges", "Find colleges"], ["/cutoff", "Cutoff check"], ["/guides", "Free guidance"], ["/saved", "Saved colleges"], ["/verify", "Verify a certificate"]]], ["Aarvethu", [["/pages/about", "About"], ["/pages/how-it-works", "How it works"], ["/pages/nila", "Meet NILA"], ["/pages/careers", "Career Hub"], ["/pages/learning", "Learning Hub"], ["/pages/contact", "Contact"]]], ["Fees and promises", [["/pages/fees", "Fees"], ["/pages/refund-policy", "Refund policy"], ["/pages/membership", "Membership"], ["/pages/support-sla", "Support promise"], ["/pages/faqs", "FAQs"], ["/pages/support", "Help centre"]]], ["Legal", [["/pages/privacy", "Privacy"], ["/pages/terms", "Terms"], ["/pages/guide-agreement", "Guide agreement"], ["/partner", "Become a partner"], ["/prototype-map", "Prototype map"]]]];
export function PublicShell({ children }: { children: ReactNode }) {
  const s = useSession(); const [open, setOpen] = useState(false); const db = useDb();
  const links = (cls: string) => NAV.map(([h, l]) => <Go key={h} href={h} className={cls}>{l}</Go>);
  return <div className="flex min-h-[calc(100vh-2.25rem)] flex-col bg-background">
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur"><div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
      <Go href="/"><Logo /></Go><nav className="ml-4 hidden items-center gap-5 text-sm md:flex" aria-label="Main">{links("text-foreground/80 hover:text-primary")}</nav><span className="flex-1" />
      {s.role === "guest" ? <><Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex"><Go href="/login">Sign in</Go></Button><Button size="sm" asChild><Go href="/register">Register free</Go></Button></> : <><Button size="sm" asChild><Go href={HOME[s.role]}>My {s.role === "student" ? "dashboard" : "workspace"}</Go></Button><Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => { tx({ action: "logout", entity: "session", id: s.role, cls: "auth", ok: "You're signed out" }, () => {}); setRole("guest"); }}>Log out</Button></>}
      <Sheet open={open} onOpenChange={setOpen}><SheetTrigger asChild><Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Open menu"><Menu /></Button></SheetTrigger><SheetContent side="right" className="w-64"><SheetTitle>Menu</SheetTitle><nav className="mt-4 flex flex-col gap-3 text-base" onClick={() => setOpen(false)}>{links("py-1")}<Go href="/saved" className="py-1">Saved colleges</Go><Go href="/login" className="py-1">Sign in</Go></nav></SheetContent></Sheet>
    </div></header>
    <main className="flex-1">{children}</main>
    <footer className="mt-16 border-t bg-muted/40"><div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-5">
      <div><Logo /><p className="mt-3 text-muted-foreground">{db.company.name}<br />{db.company.address}<br />{db.company.email} · {db.company.phone}</p></div>
      {FOOT.map(([h, ls]) => <div key={h}><div className="mb-2 font-semibold">{h}</div><ul className="space-y-1.5">{ls.map(([href, l]) => <li key={href}><Go href={href} className="text-muted-foreground hover:text-primary">{l}</Go></li>)}</ul></div>)}
    </div></footer></div>;
}
export const Wrap = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn("mx-auto w-full max-w-6xl px-4", className)}>{children}</div>;

/* save / compare / guidance — shared by search, profile, compare and saved */
export function useShortlist() {
  const s = useSession(); const db = useDb(); const guestCompare = useStore((x) => x.guestCompare); const go = useGo();
  const me = s.role === "student" ? db.students.find((x) => x.id === s.studentId) : undefined;
  const compare = me ? me.compare : guestCompare; const saved = me?.saved ?? [];
  return { saved, compare, me,
    toggleSave: (id: string) => { if (!me) { toast("Sign in to save colleges", { description: "Your shortlist follows you across devices.", action: { label: "Sign in", onClick: () => go("/login") } }); return; }
      tx({ action: saved.includes(id) ? "saved.remove" : "saved.add", entity: "college", id, ok: saved.includes(id) ? "Removed from saved" : "Saved to your shortlist" }, (d) => { const x = d.students.find((y) => y.id === me.id); if (!x) no("NOT_FOUND"); x.saved = x.saved.includes(id) ? x.saved.filter((y) => y !== id) : [...x.saved, id]; }); },
    toggleCompare: (id: string) => { const has = compare.includes(id); if (!has && compare.length >= 4) { toast.error("You can compare up to 4 colleges.", { description: "Code COMPARE_LIMIT" }); return; }
      if (me) tx({ action: has ? "compare.remove" : "compare.add", entity: "college", id, silent: true }, (d) => { const x = d.students.find((y) => y.id === me.id); if (x) x.compare = has ? x.compare.filter((y) => y !== id) : [...x.compare, id]; });
      else useStore.setState({ guestCompare: has ? guestCompare.filter((y) => y !== id) : [...guestCompare, id] });
      toast.success(has ? "Removed from compare" : "Added to compare", has ? {} : { action: { label: "Compare now", onClick: () => go("/compare") } }); } };
}
export function ListingBadge({ c }: { c: College }) {
  return c.listingType === "verified_partner" ? <span className="inline-flex items-center gap-1 text-xs font-medium text-ok"><BadgeCheck className="size-3.5" />Verified partner · apply here</span> : <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground"><Info className="size-3.5" />Information listing · free guidance</span>;
}
export function CollegeRow({ c, sponsored, list }: { c: College; sponsored?: boolean; list?: boolean }) {
  const { saved, compare, toggleSave, toggleCompare } = useShortlist();
  return <article className={cn("group relative grid gap-3 border-b py-4", list ? "sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center" : "")}>
    <Go href={`/colleges/${c.slug}`} className={cn("block overflow-hidden rounded-md bg-muted", list ? "hidden aspect-[4/3] sm:block" : "aspect-[16/9]")}><img src={coverOf(c)} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /></Go>
    <div className="min-w-0">
      {sponsored ? <span className="mb-1 inline-block rounded-sm bg-signal px-1.5 py-px text-[11px] font-semibold text-signal-foreground">Sponsored</span> : null}
      <h3 className="text-lg font-semibold leading-snug"><Go href={`/colleges/${c.slug}`} className="hover:text-primary"><span onClick={() => { if (sponsored) sponsorClick(c.id); }}>{c.name}</span></Go></h3>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{c.city}</span><span>{c.category}</span><span>{c.ownership}</span>{c.rating ? <span className="inline-flex items-center gap-1 text-foreground"><Star className="size-3.5 fill-signal text-signal" /><span className="num">{c.rating}</span></span> : null}</p>
      <p className="mt-1.5 text-sm">{minFee(c) ? <>From <span className="font-semibold num">{inr(minFee(c))}</span> a year · {c.courses.length} courses</> : "Fee details on request"}</p>
      <div className="mt-1.5"><ListingBadge c={c} /></div></div>
    <div className={cn("flex gap-2", list ? "sm:flex-col" : "")}><Button variant="outline" size="sm" aria-pressed={saved.includes(c.id)} onClick={() => toggleSave(c.id)}><Heart className={saved.includes(c.id) ? "fill-bad text-bad" : ""} />{saved.includes(c.id) ? "Saved" : "Save"}</Button><Button variant="outline" size="sm" aria-pressed={compare.includes(c.id)} onClick={() => toggleCompare(c.id)}><GitCompareArrows />{compare.includes(c.id) ? "In compare" : "Compare"}</Button></div>
  </article>;
}
/** Ask-a-Guide capture: name + mobile + honeypot. Creates an unbound guidance request that is claimed when the same mobile registers. */
export function AskGuide({ college, compact }: { college?: College; compact?: boolean }) {
  const s = useSession(); const db = useDb(); const [name, setName] = useState(""); const [mobile, setMobile] = useState(""); const [trap, setTrap] = useState(""); const [done, setDone] = useState(false); const go = useGo();
  if (s.role === "student") { const me = db.students.find((x) => x.id === s.studentId);
    return <Button size={compact ? "default" : "lg"} variant={college?.listingType === "verified_partner" ? "outline" : "default"} className="w-full" onClick={() => { if (!me) return; if (tx({ action: "guidance.request", entity: "guidance", id: college?.name ?? "general", cls: "consent", ok: "Request sent — a verified guide will contact you. It's free." }, (d) => { const guide = d.routing.find((r) => r.active && r.city === me.city)?.guideId ?? d.guides.find((g) => g.status === "verified")?.id; if (!guide) no("NOT_FOUND"); if (d.guidance.some((g) => g.studentId === me.id && g.guideId === guide && (g.status === "requested" || g.status === "active"))) no("ALREADY_DONE"); d.guidance.unshift({ id: `ARV-GDN-${++d.seq}`, studentId: me.id, guideId: guide, status: "requested", stage: "new", notes: [], timeline: [{ at: Date.now(), label: "Guidance requested", by: me.name }], access: me.consents.guideAccess, createdAt: Date.now(), message: college ? `I'd like help with admission to ${college.name}.` : "I'd like help choosing a college." }); notify(d, "guide", guide, "New guidance request", me.name, "leads"); })) go("/student/guidance"); }}>Get free guidance</Button>; }
  if (done) return <div className="border-l-2 border-ok bg-ok-soft px-3 py-3 text-sm"><div className="font-semibold">Request received</div>A verified guide will call {mobile.slice(0, 2)}•••••{mobile.slice(-3)} within a day. Register with the same mobile number and the conversation moves into your dashboard.<div className="mt-2"><Button size="sm" asChild><Go href="/register">Register free</Go></Button></div></div>;
  const ok = name.trim().length >= 2 && isIndianMobile(mobile);
  return <form className="grid gap-2.5" onSubmit={(e) => { e.preventDefault(); if (trap) { setDone(true); return; } if (tx({ action: "landing.guide_request", entity: "lead", id: mobile.slice(-4), cls: "consent", silent: true }, (d) => { d.leads.unshift({ id: `ARV-LEAD-${++d.seq}`, studentId: null, name: name.trim(), mobile, city: college?.city ?? "Not shared", interest: college?.name ?? "General guidance", pct: 0, source: "landing_request", tier: "standard", cost: d.pricing.find((p) => p.key === "lead_standard")?.value ?? 50, consent: true, status: "open", createdAt: Date.now(), replyDueAt: Date.now() + 86_400_000, events: [], message: college ? `Asked about ${college.name}` : "Asked for a guide from the home page" }); })) setDone(true); }}>
    <div className="grid gap-1"><Label htmlFor={`ag-n-${compact}`}>Your name</Label><Input id={`ag-n-${compact}`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
    <div className="grid gap-1"><Label htmlFor={`ag-m-${compact}`}>Mobile number</Label><Input id={`ag-m-${compact}`} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="10-digit mobile" />{mobile.length === 10 && !isIndianMobile(mobile) ? <p className="text-xs text-bad">Enter a valid Indian mobile number.</p> : null}</div>
    <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" name="company" value={trap} onChange={(e) => setTrap(e.target.value)} />
    <Button type="submit" size={compact ? "default" : "lg"} disabled={!ok}>Ask a guide — it's free</Button><p className="text-xs text-muted-foreground">By asking, you agree to be contacted by one verified guide. No payment, ever.</p></form>;
}
export { label };

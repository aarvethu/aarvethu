"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NilaPill } from "@/components/nila-chat";
import { Bell, FlaskConical, Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PortalSurfaceProvider } from "@/components/ui/portal-surface";
import { RoleShell } from "@/components/role-shell";
import type { ShellNavItem } from "@/components/nav-config";
import { T, C, BOTTOM_NAV } from "@/lib/tokens";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Go, useGo, ago } from "./ui";
import { actor, loadDataset, setFlag, setRole, toggleNotes, useDb, useNotes, useSession, useStore } from "@/services";
import { label } from "@/domain/labels";
import type { Role } from "@/domain/types";
import { produce } from "immer";

export const HOME: Record<Role, string> = { guest: "/", student: "/student/home", guide: "/guide/home", college: "/college/overview", support: "/support/inbox", admin: "/admin/overview", career: "/hub/overview", learning: "/hub/overview" };

export function Logo({ className, inverse }: { className?: string; inverse?: boolean }) {
  return <span className={cn("inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight", className)}>
    <svg viewBox="0 0 32 32" className="size-6 shrink-0" aria-hidden><rect width="32" height="32" rx="7" fill={inverse ? "var(--signal)" : "var(--primary)"} /><path d="M8 23 16 8l8 15h-4.2L16 15.6 12.2 23Z" fill={inverse ? "var(--signal-foreground)" : "var(--primary-foreground)"} /><circle cx="16" cy="22" r="2" fill={inverse ? "var(--signal-foreground)" : "var(--signal)"} /></svg>aarvethu</span>;
}

/* ---------- prototype bar ---------- */
const ROLES: Role[] = ["guest", "student", "guide", "support", "admin"];
const DEMO_ROLE_STORAGE_KEY = "aarvethu_demo_role";
export function ProtoBar() {
  const s = useSession(); const db = useDb(); const notes = useNotes(); const go = useGo();
  const activeRole: Role = ROLES.includes(s.role) ? s.role : "guest";
  return <div className="no-print flex h-9 items-center gap-2 px-3 text-xs" style={{ backgroundColor: "#1c1f2a", color: "#f7f7f5" }}>
    <FlaskConical className="size-3.5 shrink-0 text-signal" /><span className="hidden font-medium sm:inline">Prototype</span>
    <Select value={activeRole} onValueChange={(v) => {
      const role = v as Role;
      setRole(role);
      try {
        if (role === "guest") window.localStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
        else window.localStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
      } catch { /* storage unavailable */ }
      const target = HOME[role];
      if (target) go(target);
    }}>
      <SelectTrigger aria-label="View as role" className="h-6 w-auto gap-1 border-white/30 bg-transparent px-2 text-xs" style={{ color: "#f7f7f5" }}><span>Viewing as</span><SelectValue /></SelectTrigger>
      <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{label(r)}</SelectItem>)}</SelectContent></Select>
    <span className="flex-1" />
    <Popover><PopoverTrigger asChild><button className="rounded-sm border border-background/25 px-2 py-0.5 hover:bg-background/10">Reviewer controls</button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 text-sm">
        <div><div className="mb-1 text-xs font-medium text-muted-foreground">Dataset</div><div className="grid grid-cols-2 gap-2"><Button size="sm" variant={db.dataset === "busy" ? "default" : "outline"} onClick={() => loadDataset("busy")}>Busy (200+ rows)</Button><Button size="sm" variant={db.dataset === "day1" ? "default" : "outline"} onClick={() => loadDataset("day1")}>Day-1 empty</Button></div><p className="mt-1 text-xs text-muted-foreground">Switching reloads sample data and clears your changes.</p></div>
        <div className="space-y-2 border-t pt-3"><div className="text-xs font-medium text-muted-foreground">Module releases (all off by default)</div>
          {(["career_hub", "learning_hub", "student_benefits"] as const).map((k) => <label key={k} className="flex items-center justify-between gap-2"><span>{k === "career_hub" ? "Career Hub" : k === "learning_hub" ? "Learning Hub" : "Student Benefits"}</span><Switch checked={db.flags[k]} onCheckedChange={(v) => setFlag(k, v)} /></label>)}</div>
        <label className="flex items-center justify-between gap-2 border-t pt-3"><span>Show parity / proposed-new tags</span><Switch checked={notes} onCheckedChange={toggleNotes} /></label>
      </PopoverContent></Popover>
  </div>;
}

/* ---------- workspace shell ---------- */
export interface NavItem { id: string; label: string; icon: LucideIcon; count?: number; alert?: boolean }
export interface NavGroup { label?: string; items: NavItem[] }
interface ShellProps { surface: "student" | "guide" | "college" | "support" | "admin" | "hub"; base: string; section: string; groups: NavGroup[]; need: Role[]; roleLabel: string; children: ReactNode; bottom?: string[]; cmdk?: boolean }

function PortalTabs({ base, items, section }: { base: string; items: NavItem[]; section: string }) {
  const activeIndex = Math.max(0, items.findIndex((it) => it.id === section));
  return (
    <nav
      className="aur-bottom-nav md:hidden"
      aria-label="Primary"
      style={{ background: "rgba(255,255,255,0.96)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", borderTop: `1px solid ${C.border}` }}
    >
      <div className="aur-tabs-indicator flex items-stretch justify-around" style={{ height: BOTTOM_NAV }}>
        <div aria-hidden className="pointer-events-none absolute inset-x-1 inset-y-0">
          <span className="aur-tabs-highlight" style={{ width: `${100 / items.length}%`, transform: `translateX(${activeIndex * 100}%)`, top: 4, bottom: 4, borderRadius: 16 }} />
        </div>
        {items.map((it) => {
          const active = section === it.id;
          return (
            <Link key={it.id} href={`${base}/${it.id}`} aria-current={active ? "page" : undefined} className="aur-press relative flex flex-1 flex-col items-center justify-center gap-1 min-w-0" style={{ color: active ? T.trust : C.body }}>
              <span className="flex items-center justify-center rounded-full px-3 py-1"><it.icon size={20} color={active ? T.trust : C.body} /></span>
              <span className="text-[10px] font-semibold leading-none truncate max-w-full">{it.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Shell({ surface, base, section, groups, need, roleLabel, children, bottom, cmdk }: ShellProps) {
  const s = useSession(); const me = actor(useStore()); const router = useRouter(); const [cmd, setCmd] = useState(false);
  useEffect(() => { if (!cmdk) return; const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmd((o) => !o); } }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [cmdk]);
  const all = groups.flatMap((g) => g.items);
  if (!need.includes(s.role)) return <div data-surface={surface} className="min-h-[calc(100vh-2.25rem)] bg-background"><RoleGate need={need[0] as Role} roleLabel={roleLabel} /></div>;
  const nav: ShellNavItem[] = groups.flatMap((g) => g.items.map((it) => ({
    id: `${base}/${it.id}`,
    label: it.label,
    group: g.label,
    icon: (p: { size?: number; color?: string }) => <it.icon size={p.size} color={p.color} strokeWidth={2} />,
  })));
  const navBadges: Record<string, number> = {};
  for (const it of all) if (it.count) navBadges[`${base}/${it.id}`] = it.count;
  const tabItems = (bottom ?? []).map((id) => all.find((x) => x.id === id)).filter((x): x is NavItem => !!x);
  return (
    <PortalSurfaceProvider surface={surface}>
    <div data-surface={surface} className="portal-shell-frame">
      <RoleShell
        theme="navy"
        nav={nav}
        navMode="route"
        roleLabel={roleLabel}
        homePath={HOME[need[0] as Role] ?? `${base}/${all[0]?.id ?? ""}`}
        storageKey="aarvethu-sidebar-collapsed"
        user={{ name: me.name }}
        onLogout={() => { setRole("guest"); router.push("/"); }}
        navBadges={Object.keys(navBadges).length ? navBadges : undefined}
        headerSearch={cmdk ? (
          <button
            type="button"
            onClick={() => setCmd(true)}
            className="flex h-10 w-full items-center gap-2 rounded-xl border px-3 text-left text-sm"
            style={{ background: "hsl(var(--lumina-card))", color: T.muted, borderColor: "hsl(var(--lumina-border))" }}
            aria-label="Jump to a section"
          >
            <Search size={16} />
            <span className="min-w-0 flex-1 truncate">Jump to…</span>
            <kbd className="hidden rounded-sm border px-1 text-[10px] sm:inline">⌘K</kbd>
          </button>
        ) : undefined}
        headerExtra={<Bells base={base} />}
        showBell={false}
        bottomNav={tabItems.length ? <PortalTabs base={base} items={tabItems} section={section} /> : undefined}
      >
        {children}
      </RoleShell>
      {surface === "student" ? <NilaPill /> : null}
      {cmdk ? <CmdK open={cmd} setOpen={setCmd} base={base} items={all} /> : null}
    </div>
    </PortalSurfaceProvider>
  );
}
function Bells({ base }: { base: string }) {
  const db = useDb(); const me = actor(useStore());
  const list = db.notifications.filter((n) => n.toKind === me.role && (n.toId === me.id || me.role === "support" || me.role === "admin")).slice(0, 12); const unread = list.filter((n) => !n.read).length;
  return <Popover onOpenChange={(o) => { if (!o && unread) useStore.setState((st) => ({ db: produce(st.db, (d) => { for (const n of d.notifications) if (n.toKind === me.role) n.read = true; }) })); }}>
    <PopoverTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Notifications, ${unread} unread`} className="relative"><Bell />{unread ? <span className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-bad text-[10px] font-semibold text-background num">{unread}</span> : null}</Button></PopoverTrigger>
    <PopoverContent align="end" className="w-80 p-0"><div className="border-b px-3 py-2 text-sm font-medium">Notifications</div>
      {list.length === 0 ? <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing yet. Updates about your work will appear here.</p> : <ul className="max-h-80 divide-y overflow-y-auto">{list.map((n) => <li key={n.id}><Go href={n.section ? `${base}/${n.section}` : base} className="block px-3 py-2 text-sm hover:bg-accent"><div className="flex items-center gap-2 font-medium">{!n.read ? <span className="size-1.5 rounded-full bg-primary" /> : null}{n.title}</div><div className="text-xs text-muted-foreground">{n.body}</div><div className="mt-0.5 text-[11px] text-muted-foreground">{ago(n.at)}</div></Go></li>)}</ul>}</PopoverContent></Popover>;
}
function CmdK({ open, setOpen, base, items }: { open: boolean; setOpen: (o: boolean) => void; base: string; items: NavItem[] }) {
  const db = useDb(); const go = useGo(); const [q, setQ] = useState("");
  const run = (href: string) => { setOpen(false); setQ(""); go(href); };
  const n = q.trim().toLowerCase();
  const cols = n.length > 1 ? db.colleges.filter((c) => c.name.toLowerCase().includes(n)).slice(0, 5) : [];
  const stus = n.length > 1 ? db.students.filter((c) => c.code.toLowerCase().includes(n) || c.name.toLowerCase().includes(n)).slice(0, 5) : [];
  const apps = n.length > 3 ? db.applications.filter((c) => c.id.toLowerCase().includes(n)).slice(0, 5) : [];
  return <CommandDialog open={open} onOpenChange={setOpen}><CommandInput value={q} onValueChange={setQ} placeholder="Jump to a section, college, student code or application…" />
    <CommandList><CommandEmpty>No match. Try a college name, ARV-STU code or section.</CommandEmpty>
      <CommandGroup heading="Sections">{items.map((i) => <CommandItem key={i.id} value={`section ${i.label}`} onSelect={() => run(`${base}/${i.id}`)}><i.icon />{i.label}{i.count ? <span className="ml-auto text-xs text-muted-foreground num">{i.count}</span> : null}</CommandItem>)}</CommandGroup>
      {cols.length ? <CommandGroup heading="Colleges">{cols.map((c) => <CommandItem key={c.id} value={`college ${c.name}`} onSelect={() => run(`${base}/colleges?q=${encodeURIComponent(c.name)}`)}>{c.name}<span className="ml-auto text-xs text-muted-foreground">{c.city}</span></CommandItem>)}</CommandGroup> : null}
      {stus.length && base === "/admin" ? <CommandGroup heading="Students">{stus.map((c) => <CommandItem key={c.id} value={`student ${c.name} ${c.code}`} onSelect={() => run(`/admin/students?q=${c.code}`)}>{c.name}<span className="ml-auto idcode text-muted-foreground">{c.code}</span></CommandItem>)}</CommandGroup> : null}
      {apps.length && base === "/admin" ? <CommandGroup heading="Applications">{apps.map((c) => <CommandItem key={c.id} value={`application ${c.id}`} onSelect={() => run(`/admin/applications?q=${c.id}`)}><span className="idcode">{c.id}</span></CommandItem>)}</CommandGroup> : null}
    </CommandList></CommandDialog>;
}
function RoleGate({ need, roleLabel }: { need: Role; roleLabel: string }) {
  const s = useSession();
  return <div className="mx-auto max-w-md px-4 py-20"><Logo /><h1 className="mt-8 text-2xl font-semibold">Sign in to the {roleLabel} workspace</h1>
    <p className="mt-2 text-sm text-muted-foreground">{s.role === "guest" ? "You're not signed in." : `You're signed in as ${label(s.role)}. This workspace belongs to a different role.`}</p>
    <div className="mt-6 flex flex-wrap gap-2"><Button asChild><Go href={`/login?role=${need}`}>Go to sign-in</Go></Button><Button variant="outline" onClick={() => setRole(need)}>Continue as demo {roleLabel}</Button></div></div>;
}

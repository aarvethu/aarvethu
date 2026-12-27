"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { produce } from "immer";
import { toast } from "sonner";
import type { AuditClass, DB, Role, Session } from "@/domain/types";
import { seed, DEMO_SEED_NOW } from "@/data/seed";
import { buildNilaKb, NILA_KB_VERSION } from "@/data/nila-kb";
import { can, type Perm } from "@/domain/rules";
import { ERR } from "@/domain/labels";

interface State { db: DB; session: Session; notes: boolean; cid: string; guestCompare: string[] }
const baseSession: Session = { role: "guest", studentId: "stu1", guideId: "g1", collegeId: "col1", staffName: "Revathi Sundaram", hubPartner: "Kovai Softworks" };

export const useStore = create<State>()(
  persist((): State => ({ db: seed(DEMO_SEED_NOW, "busy"), session: baseSession, notes: false, guestCompare: [], cid: "cid-" + Date.now().toString(36) }), {
    name: "aarvethu-prototype-v4",
    version: 2,
    // Existing local stores seeded before the NILA_500.xlsx KB load get the
    // real 500-entry knowledge base without wiping any other demo state.
    migrate: (persisted: unknown) => {
      const p = persisted as State | undefined;
      if (p?.db && p.db.kbVersion < NILA_KB_VERSION) {
        return { ...p, db: { ...p.db, kb: buildNilaKb(Date.now()), kbVersion: NILA_KB_VERSION } };
      }
      return p as State;
    },
  }),
);
export const useDb = () => useStore((s) => s.db);
export const useSession = () => useStore((s) => s.session);
export const useNotes = () => useStore((s) => s.notes);

export interface Actor { role: Role; name: string; id: string }
export function actor(s: State = useStore.getState()): Actor {
  const { role } = s.session; const db = s.db;
  if (role === "student") { const u = db.students.find((x) => x.id === s.session.studentId); return { role, name: u?.name ?? "Student", id: s.session.studentId }; }
  if (role === "guide") { const u = db.guides.find((x) => x.id === s.session.guideId); return { role, name: u?.name ?? "Guide", id: s.session.guideId }; }
  if (role === "college") { const u = db.colleges.find((x) => x.id === s.session.collegeId); return { role, name: u?.name ?? "College", id: s.session.collegeId }; }
  if (role === "support" || role === "admin") return { role, name: s.session.staffName, id: s.session.staffName };
  if (role === "career" || role === "learning") return { role, name: s.session.hubPartner, id: s.session.hubPartner };
  return { role: "guest", name: "Guest", id: s.cid };
}
export const shortName = (n: string) => { const p = n.split(" "); return p.length > 1 ? `${p[0]} ${p[1]?.[0] ?? ""}.` : n; };

export interface TxMeta { action: string; entity: string; id: string; cls?: AuditClass; perm?: Perm; before?: string; after?: string; ok?: string; silent?: boolean }
class TxFail extends Error { constructor(public code: string) { super(code); } }
/** Refuse the write with an error code. Screens branch on the code, never on message text. */
export function no(code: string): never { throw new TxFail(code); }
/** One write = one audit row (append-only). Returns false with a coded error when refused. */
export function tx(meta: TxMeta, fn: (db: DB, me: Actor) => void): boolean {
  const state = useStore.getState(); const me = actor(state);
  let code: string | undefined; let next = state.db;
  if (meta.perm && !can(me.role, meta.perm)) code = "FORBIDDEN";
  else try { next = produce(state.db, (d) => { fn(d, me); }); } catch (e) { if (e instanceof TxFail) code = e.code; else throw e; }
  const failed = code;
  next = produce(next, (d) => { d.audit.unshift({ id: `aud-${++d.seq}`, at: Date.now(), actor: me.name, role: me.role, action: meta.action, entity: meta.entity, entityId: meta.id, cls: meta.cls ?? "operational", result: failed ? "failure" : "success", ...(meta.before ? { before: meta.before } : {}), ...(failed ? { after: `Refused: ${failed}` } : meta.after ? { after: meta.after } : {}) }); });
  useStore.setState({ db: next });
  if (failed) { toast.error(ERR[failed] ?? "That didn't work.", { description: `Code ${failed}` }); return false; }
  if (meta.ok && !meta.silent) toast.success(meta.ok);
  return true;
}
export function notify(d: DB, toKind: Role, toId: string, title: string, body: string, section?: string) {
  d.notifications.unshift({ id: `n-${++d.seq}`, toKind, toId, title, body, at: Date.now(), read: false, ...(section ? { section } : {}) });
}
export const setRole = (role: Role, patch: Partial<Session> = {}) => useStore.setState((s) => ({ session: { ...s.session, staffName: role === "admin" ? "Anand Krishnamurthy" : role === "support" ? "Revathi Sundaram" : s.session.staffName, hubPartner: role === "learning" ? "Thendral Learning" : role === "career" ? "Kovai Softworks" : s.session.hubPartner, ...patch, role } }));
export const loadDataset = (dataset: "busy" | "day1") => { useStore.setState((s) => ({ db: seed(Date.now(), dataset), session: { ...baseSession, role: s.session.role } })); toast.success(dataset === "busy" ? "Loaded the busy workspace" : "Loaded a Day-1 empty workspace"); };
export const toggleNotes = () => useStore.setState((s) => ({ notes: !s.notes }));
export const setFlag = (k: keyof DB["flags"], v: boolean) => useStore.setState((s) => ({ db: produce(s.db, (d) => { d.flags[k] = v; }) }));

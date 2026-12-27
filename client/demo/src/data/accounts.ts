import type { DB } from "@/domain/types";
export type Tab = "student" | "guide" | "college" | "support" | "admin";
export interface Acct { role: Tab; id: string; name: string; suspended: boolean }
export function findAccount(db: DB, email: string): Acct | null {
  const e = email.trim().toLowerCase();
  const s = db.students.find((x) => x.email.toLowerCase() === e); if (s) return { role: "student", id: s.id, name: s.name, suspended: s.status === "suspended" };
  const g = db.guides.find((x) => x.email.toLowerCase() === e); if (g) return { role: "guide", id: g.id, name: g.name, suspended: g.status === "suspended" };
  const c = db.colleges.find((x) => x.email.toLowerCase() === e && x.listingType === "verified_partner" && !x.deleted); if (c) return { role: "college", id: c.id, name: c.name, suspended: c.status === "suspended" };
  const st = db.staff.find((x) => x.email.toLowerCase() === e); if (st) return { role: st.role, id: st.id, name: st.name, suspended: st.status === "suspended" };
  return null;
}

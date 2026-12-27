"use client";
// HTTP-backed portal store. Same surface as services/local/store so the frozen
// screens can switch data sources with zero JSX changes: session comes from
// GET /api/auth/me, the DB view is assembled ONLY from role-scoped server
// slices, and every tx() action is translated to its real Go endpoint.
// Unsupported actions are refused with a coded error — nothing is faked.
import { create } from "zustand";
import { produce } from "immer";
import { toast } from "sonner";
import { useEffect } from "react";
import type { AuditClass, DB, Role, Session } from "@/domain/types";
import { seed } from "@/data/seed";
import { can, type Perm } from "@/domain/rules";
import { ERR } from "@/domain/labels";
import { blobUrls } from "@/kit/ui";
import { request } from "./client";
import { useSliceStore } from "./slice-store";
import {
  registerGuideSlices,
  toGuide,
  toGuidance,
  toGuideOffer,
  toLead,
  toMapping,
  toUnlisted,
  toWalletTxns,
  type GuideCRMStudentDTO,
  type GuideLeadsSlice,
  type GuideMappingDTO,
  type GuideOfferDTO,
  type GuideProfileSlice,
  type GuideWalletDTO,
  type UnlistedRequestDTO,
} from "./guide-slices";
import {
  registerStudentSlices,
  toStudent,
  type StudentProfileSlice,
  type StudentSlices,
} from "./student-slices";
import { registerRoleSlices } from "./role-slices";
import { codeOf, messageOf } from "./errors";

interface State { db: DB; session: Session; notes: boolean; cid: string; guestCompare: string[] }
const emptySession: Session = { role: "guest", studentId: "", guideId: "", collegeId: "", staffName: "", hubPartner: "" };

function emptyDb(): DB {
  const base = seed(0, "day1");
  const blank = {
    ...base,
    seededAt: 0,
    dataset: "day1" as const,
    colleges: [], students: [], applications: [], orders: [], webhooks: [], refunds: [], disputes: [],
    guides: [], leads: [], guidance: [], tickets: [], grievances: [], claims: [], partners: [],
    payouts: [], reviews: [], questions: [], staff: [], logins: [], audit: [], incidents: [],
    pages: [], fees: [], campaigns: [], sponsorLedger: [], sponsorDedup: [], notifications: [],
    handoffs: [], certificates: [], txns: [], guideOffers: [], mappings: [], unlistedColleges: [],
    kb: [], unanswered: [], hubItems: [], hubResponses: [], benefitClaims: [], routing: [],
    landingPartners: [], schema: [], courseDefs: [], categories: [],
    hero: null, invoiceSeq: 0, seq: 0,
  };
  return blank;
}

function sliceVal<T>(slices: Record<string, unknown>, key: string): T | undefined {
  return slices[key] as T | undefined;
}

/** Assemble the view-model DB from the role's loaded slices only. */
function assembleDb(role: Role, slices: Record<string, unknown>): DB {
  const db = emptyDb();
  if (role === "student") {
    const profile = sliceVal<StudentProfileSlice>(slices, "student:profile");
    if (!profile?.profile) return db;
    db.students = [toStudent(profile, null)];
    const guidance = sliceVal<{ guidance: DB["guidance"]; guide: never }>(slices, "student:guidance");
    if (guidance) db.guidance = guidance.guidance;
    const apps = sliceVal<StudentSlices["applications"]>(slices, "student:applications");
    if (apps) db.applications = apps;
    const griev = sliceVal<StudentSlices["grievances"]>(slices, "student:grievances");
    if (griev) db.grievances = griev;
    const claims = sliceVal<{ claims: DB["claims"] }>(slices, "student:claims");
    if (claims) db.claims = claims.claims;
    const tickets = sliceVal<DB["tickets"]>(slices, "student:tickets");
    if (tickets) db.tickets = tickets;
    return db;
  }
  if (role !== "guide") return db;
  const profile = sliceVal<GuideProfileSlice>(slices, "guide:profile");
  if (!profile?.profile) return db;
  const wallet = sliceVal<GuideWalletDTO>(slices, "guide:wallet") ?? null;
  const g = profile.profile;
  db.guides = [toGuide(g, profile.onboarding ?? null, wallet)];
  const leads = sliceVal<GuideLeadsSlice>(slices, "guide:leads");
  if (leads) db.leads = [...(leads.open ?? []), ...(leads.acquired ?? [])].map((l) => toLead(l, g.user_id));
  const crm = sliceVal<GuideCRMStudentDTO[]>(slices, "guide:crm");
  if (crm) db.guidance = crm.map((c) => toGuidance(c));
  const offers = sliceVal<GuideOfferDTO[]>(slices, "guide:offers");
  if (offers) db.guideOffers = offers.map((o) => toGuideOffer(o));
  const maps = sliceVal<GuideMappingDTO[]>(slices, "guide:mappings");
  if (maps) db.mappings = maps.map((m) => toMapping(m));
  const unlisted = sliceVal<UnlistedRequestDTO[]>(slices, "guide:unlisted");
  if (unlisted) db.unlistedColleges = unlisted.map((u) => toUnlisted(u, g.user_id));
  db.txns = toWalletTxns(g.user_id, wallet);
  return db;
}

export const useStore = create<State>((set) => ({
  db: emptyDb(),
  session: emptySession,
  notes: false,
  cid: "cid-" + Date.now().toString(36),
  guestCompare: [],
}));

let syncStarted = false;

/** Start (once) and keep the HTTP slices in step with the server session. */
export function ensureSynced(): void {
  if (syncStarted || typeof window === "undefined") return;
  syncStarted = true;
  registerGuideSlices();
  registerStudentSlices();
  registerRoleSlices();
  void useSliceStore.getState().sync();
  useSliceStore.subscribe((s) => {
    const nextDb = assembleDb(s.role, s.slices);
    const session: Session = { ...emptySession, role: s.role };
    const cur = useStore.getState();
    if (s.role === "guide" && nextDb.guides[0]) session.guideId = nextDb.guides[0].id;
    if (s.role === "student" && nextDb.students[0]) session.studentId = nextDb.students[0].id;
    // Preserve optimistic local edits only while a slice reload is in flight;
    // once the server data lands it is the truth.
    if (JSON.stringify(cur.db.guides[0]?.id ?? null) !== JSON.stringify(session.guideId) || s.role !== cur.session.role) {
      useStore.setState({ db: nextDb, session });
    } else {
      useStore.setState({ db: { ...cur.db, ...nextDb, guides: nextDb.guides.length ? nextDb.guides : cur.db.guides }, session });
    }
  });
}

function useSyncOnce(): void {
  useEffect(() => {
    ensureSynced();
  }, []);
}

export const useDb = (): DB => {
  useSyncOnce();
  return useStore((s) => s.db);
};
export const useSession = (): Session => {
  useSyncOnce();
  return useStore((s) => s.session);
};
export const useNotes = () => useStore((s) => s.notes);

export interface Actor { role: Role; name: string; id: string }
export function actor(s: State = useStore.getState()): Actor {
  const { role } = s.session;
  const db = s.db;
  if (role === "guide") {
    const u = db.guides.find((x) => x.id === s.session.guideId);
    return { role, name: u?.name ?? "Guide", id: s.session.guideId };
  }
  if (role === "student") return { role, name: "Student", id: s.session.studentId };
  if (role === "college") return { role, name: "College", id: s.session.collegeId };
  if (role === "support" || role === "admin") return { role, name: s.session.staffName || role, id: s.session.staffName || role };
  return { role: "guest", name: "Guest", id: s.cid };
}

export interface TxMeta { action: string; entity: string; id: string; cls?: AuditClass; perm?: Perm; before?: string; after?: string; ok?: string; silent?: boolean }
class TxFail extends Error { constructor(public code: string) { super(code); } }
export function no(code: string): never { throw new TxFail(code); }

async function fileFromBlobUrl(name: string): Promise<File | null> {
  const url = blobUrls[name];
  if (!url) return null;
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return new File([blob], name, { type: blob.type || "application/octet-stream" });
  } catch {
    return null;
  }
}

function fail(code: string, meta?: TxMeta): false {
  toast.error(ERR[code] ?? "That didn't work.", { description: `Code ${code}` });
  if (meta?.ok) void 0;
  return false;
}

/** Translate one screen tx() to its real endpoint. Returns false + coded toast on refusal. */
export async function tx(meta: TxMeta, fn: (db: DB, me: Actor) => void): Promise<boolean> {
  const state = useStore.getState();
  const me = actor(state);
  let code: string | undefined;
  if (meta.perm && !can(me.role, meta.perm)) code = "FORBIDDEN";
  let next = state.db;
  if (!code) {
    try {
      next = produce(state.db, (d) => { fn(d, me); });
    } catch (e) {
      if (e instanceof TxFail) code = e.code;
      else throw e;
    }
  }
  if (code) return fail(code, meta);

  const guideId = state.session.guideId;
  const findChanged = <T extends { id: string }>(a: T[] | undefined, b: T[] | undefined): { prev?: T; item: T } | undefined => {
    if (!a || !b) return undefined;
    const prevMap = new Map(a.map((x) => [x.id, x]));
    for (let i = b.length - 1; i >= 0; i--) {
      const item = b[i];
      const prev = prevMap.get(item.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(item)) return { prev, item };
    }
    return undefined;
  };

  try {
    const refresh = async (key?: string) => { await useSliceStore.getState().invalidate(key ?? "*"); };
    switch (meta.action) {
      case "guide.profile.save": {
        const changed = findChanged(state.db.guides, next.guides);
        const g = changed?.item ?? next.guides[0];
        if (!g) return fail("NOT_FOUND");
        await request("/guide/profile", { method: "PATCH", body: JSON.stringify({
          headline: g.bio || undefined,
          specialties: g.expertise?.length ? g.expertise : undefined,
          languages: g.languages?.length ? g.languages : undefined,
          regions: g.city ? [g.city] : undefined,
        }) });
        await refresh("profile");
        break;
      }
      case "guide.agreement.accept": {
        const g = next.guides[0];
        await request("/guide/agreement", { method: "POST", body: JSON.stringify({ version: String(g?.agreementV ?? "") }) });
        await refresh("profile");
        break;
      }
      case "guide.kyc.upload":
      case "guide.kyc.replace": {
        const changed = findChanged(state.db.guides, next.guides);
        const doc = changed?.item?.docs.find((d) => !changed.prev?.docs.some((p) => p.id === d.id)) ?? changed?.item?.docs.at(-1);
        if (!doc) return fail("PROOF_MISSING");
        const file = await fileFromBlobUrl(doc.name);
        if (!file) return fail("PROOF_MISSING");
        const fd = new FormData();
        fd.set("file", file);
        fd.set("doc_type", doc.type);
        await request("/guide/kyc", { method: "POST", body: fd });
        await refresh("profile");
        break;
      }
      case "guide.location.save": {
        const changed = findChanged(state.db.guides, next.guides);
        const city = changed?.item?.location?.city;
        if (!city) return fail("VALIDATION");
        await request("/guide/kyc/location", { method: "POST", body: JSON.stringify({ city }) });
        await refresh("profile");
        break;
      }
      case "guide.verification.submit":
      case "guide.verification.resubmit": {
        await request("/guide/verification/submit", { method: "POST", body: JSON.stringify({}) });
        await refresh("profile");
        break;
      }
      case "lead.share_contact": {
        await request(`/guide/leads/${encodeURIComponent(meta.id)}/contact`, { method: "POST", body: JSON.stringify({}) });
        await refresh("leads");
        break;
      }
      case "crm.stage": {
        const changed = findChanged(state.db.guidance, next.guidance);
        const g = changed?.item;
        if (!g) return fail("NOT_FOUND");
        await request(`/guide/crm/${encodeURIComponent(meta.id)}/stage`, { method: "POST", body: JSON.stringify({
          stage: g.stage,
          next_follow_up_at: g.followUpAt ? new Date(g.followUpAt).toISOString() : undefined,
          reason: g.message || undefined,
        }) });
        await refresh("crm");
        break;
      }
      case "crm.followup":
      case "crm.followup.done": {
        const changed = findChanged(state.db.guidance, next.guidance);
        if (!changed?.item) return fail("NOT_FOUND");
        await request(`/guide/crm/${encodeURIComponent(meta.id)}/follow-up`, { method: "PATCH", body: JSON.stringify({
          next_follow_up_at: changed.item.followUpAt ? new Date(changed.item.followUpAt).toISOString() : "",
          reason: changed.item.message || "",
        }) });
        await refresh("crm");
        break;
      }
      case "crm.followup.bulk": {
        const prevMap = new Map(state.db.guidance.map((x) => [x.id, x]));
        for (const g of next.guidance) {
          const prev = prevMap.get(g.id);
          if (prev && JSON.stringify(prev.followUpAt) !== JSON.stringify(g.followUpAt)) {
            await request(`/guide/crm/${encodeURIComponent(g.id)}/follow-up`, { method: "PATCH", body: JSON.stringify({
              next_follow_up_at: g.followUpAt ? new Date(g.followUpAt).toISOString() : "",
              reason: g.message || "",
            }) });
          }
        }
        await refresh("crm");
        break;
      }
      case "crm.note": {
        const changed = findChanged(state.db.guidance, next.guidance);
        const note = changed?.item?.notes.at(-1);
        const text = note?.note ?? note?.label;
        if (!text) return fail("NOTE_REQUIRED");
        await request(`/guide/crm/${encodeURIComponent(meta.id)}/notes`, { method: "POST", body: JSON.stringify({ text }) });
        await refresh("crm");
        break;
      }
      case "crm.complete": {
        await request(`/guide/crm/${encodeURIComponent(meta.id)}/complete`, { method: "POST", body: JSON.stringify({}) });
        await refresh("crm");
        break;
      }
      case "actas.profile.save": {
        const changed = findChanged(state.db.students, next.students);
        const st = changed?.item;
        if (!st) return fail("NOT_FOUND");
        await request(`/guide/act-as/${encodeURIComponent(meta.id)}/profile`, { method: "PATCH", body: JSON.stringify({ section: "personal", data: st }) });
        await refresh("*");
        break;
      }
      case "actas.application.draft": {
        await request(`/guide/act-as/${encodeURIComponent(meta.id)}/applications`, { method: "POST", body: JSON.stringify({
          college_id: (next.applications.find((a) => a.id === meta.id)?.collegeId ?? ""),
          course_id: (next.applications.find((a) => a.id === meta.id)?.courseId ?? ""),
        }) });
        await refresh("*");
        break;
      }
      case "mapping.request": {
        const prevIds = new Set(state.db.mappings.map((m) => m.id));
        const fresh = next.mappings.filter((m) => !prevIds.has(m.id));
        if (!fresh.length) return fail("NOT_FOUND");
        for (const m of fresh) {
          await request("/guide/college-mappings/requests", { method: "POST", body: JSON.stringify({
            college_id: m.collegeId,
            connection_type: m.connectionType,
            languages: m.languages ?? [],
            capacity_bucket: m.capacityBucket ?? "",
            reply_time_bucket: m.replyTimeBucket ?? "",
            context_note: m.contextNote ?? "",
            course_ids: m.courseIds ?? [],
            pledge_accepted: true,
          }) });
        }
        await refresh("mappings");
        break;
      }
      case "mapping.reply": {
        const changed = findChanged(state.db.mappings, next.mappings);
        const note = changed?.item?.contextNote ?? "";
        await request(`/guide/college-mappings/${encodeURIComponent(meta.id)}/reply`, { method: "POST", body: JSON.stringify({ note }) });
        await refresh("mappings");
        break;
      }
      case "unlisted.request": {
        const prevIds = new Set(state.db.unlistedColleges.map((u) => u.id));
        const fresh = next.unlistedColleges.find((u) => !prevIds.has(u.id));
        if (!fresh) return fail("NOT_FOUND");
        await request("/guide/unlisted-college-requests", { method: "POST", body: JSON.stringify({
          college_name: fresh.collegeName,
          city_district: fresh.cityDistrict,
          course_stream: fresh.courseStream,
          website_url: fresh.websiteUrl ?? "",
        }) });
        await refresh("unlisted");
        break;
      }
      case "offer.withdraw": {
        await request(`/guide/offers/${encodeURIComponent(meta.id)}/withdraw`, { method: "POST", body: JSON.stringify({}) });
        await refresh("offers");
        break;
      }
      case "student.profile.save":
      case "student.language": {
        const prev = state.db.students[0];
        const st = next.students[0];
        if (!prev || !st) return fail("NOT_FOUND");
        if (meta.action === "student.language" || prev.language !== st.language) {
          await request("/student/profile/preferences", { method: "PATCH", body: JSON.stringify({ language: st.language }) });
        }
        if (prev.name !== st.name || prev.city !== st.city || prev.dob !== st.dob || prev.gender !== st.gender || prev.mobile !== st.mobile) {
          await request("/student/profile/personal", { method: "PATCH", body: JSON.stringify({
            full_name: st.name || undefined, city: st.city || undefined, dob: st.dob || undefined, gender: st.gender || undefined, mobile: st.mobile || undefined,
          }) });
        }
        if (prev.pct !== st.pct || prev.stream !== st.stream || prev.school !== st.school) {
          await request("/student/profile/academic", { method: "PATCH", body: JSON.stringify({
            percentage: st.pct, stream: st.stream || undefined, school: st.school || undefined,
          }) });
        }
        if (prev.budget !== st.budget || JSON.stringify(prev.prefCities) !== JSON.stringify(st.prefCities) || JSON.stringify(prev.prefCourses) !== JSON.stringify(st.prefCourses)) {
          await request("/student/profile/preferences", { method: "PATCH", body: JSON.stringify({
            budget: st.budget, cities: st.prefCities, courses: st.prefCourses,
          }) });
        }
        await refresh("profile");
        break;
      }
      case "consent.grant":
      case "consent.revoke": {
        const to = meta.action === "consent.grant" ? "grant" : "revoke";
        const activeGuide = state.db.guidance.find((g) => g.guideId && g.status === "active")?.guideId || undefined;
        await request(`/student/consents/${to}`, { method: "POST", body: JSON.stringify({ guide_id: activeGuide }) });
        await refresh("profile");
        break;
      }
      case "student.kyc.upload": {
        const prev = state.db.students[0];
        const st = next.students[0];
        const doc = st?.docs.find((d) => !prev?.docs.some((p) => p.id === d.id)) ?? st?.docs.at(-1);
        if (!doc) return fail("PROOF_MISSING");
        const file = await fileFromBlobUrl(doc.name);
        if (!file) return fail("PROOF_MISSING");
        const fd = new FormData();
        fd.set("file", file);
        fd.set("doc_type", doc.type);
        await request("/student/kyc", { method: "POST", body: fd });
        await refresh("profile");
        break;
      }
      case "guidance.request": {
        const prevIds = new Set(state.db.guidance.map((g) => g.id));
        const fresh = next.guidance.find((g) => !prevIds.has(g.id));
        if (!fresh) return fail("NOT_FOUND");
        await request("/student/guide-requests", { method: "POST", body: JSON.stringify({
          guide_id: fresh.guideId || undefined,
          message: fresh.message || undefined,
        }) });
        await refresh("guidance");
        break;
      }
      case "guidance.cancel": {
        await request(`/student/guide/requests/${encodeURIComponent(meta.id)}/cancel`, { method: "POST", body: JSON.stringify({}) });
        await refresh("guidance");
        break;
      }
      case "guidance.switch": {
        const changed = findChanged(state.db.guidance, next.guidance);
        await request(`/student/guide/requests/${encodeURIComponent(meta.id)}/switch`, { method: "POST", body: JSON.stringify({
          guide_id: changed?.item?.guideId || undefined,
        }) });
        await refresh("guidance");
        break;
      }
      case "guide.access.grant":
      case "guide.access.revoke": {
        await request(`/student/guides/${encodeURIComponent(meta.id)}/access`, { method: "POST", body: JSON.stringify({
          grant: meta.action === "guide.access.grant",
        }) });
        await refresh("guidance");
        break;
      }
      case "guide.review": {
        const changed = findChanged(state.db.guidance, next.guidance);
        await request(`/student/guides/${encodeURIComponent(meta.id)}/review`, { method: "POST", body: JSON.stringify({
          rating: changed?.item?.review?.rating ?? 0,
          text: changed?.item?.review?.text ?? "",
        }) });
        await refresh("guidance");
        break;
      }
      case "guide.verdict": {
        const changed = findChanged(state.db.guidance, next.guidance);
        await request(`/student/guides/${encodeURIComponent(meta.id)}/verdict`, { method: "POST", body: JSON.stringify({
          verdict: changed?.item?.verdict ?? "helpful",
        }) });
        await refresh("guidance");
        break;
      }
      case "grievance.submit": {
        const prevIds = new Set(state.db.grievances.map((g) => g.id));
        const fresh = next.grievances.find((g) => !prevIds.has(g.id));
        if (!fresh) return fail("NOT_FOUND");
        await request("/student/academic-grievances", { method: "POST", body: JSON.stringify({
          application_id: fresh.appId || undefined,
          college_id: fresh.collegeId || undefined,
          category: fresh.category,
          description: fresh.description,
          sensitive: fresh.sensitive,
        }) });
        await refresh("grievances");
        break;
      }
      case "grievance.escalate":
      case "grievance.reopen": {
        const changed = findChanged(state.db.grievances, next.grievances);
        const note = changed?.item?.replies.at(-1)?.note ?? "";
        await request(`/student/academic-grievances/${encodeURIComponent(meta.id)}/${meta.action === "grievance.escalate" ? "escalate" : "reopen"}`, {
          method: "POST", body: JSON.stringify({ note }),
        });
        await refresh("grievances");
        break;
      }
      default:
        // No live endpoint for this action yet: refuse, never fake success.
        return fail("NOT_SUPPORTED", meta);
    }
  } catch (e) {
    toast.error(messageOf(e), { description: `Code ${codeOf(e)}` });
    return false;
  }
  if (meta.ok && !meta.silent) toast.success(meta.ok);
  return true;
}

export function notify(d: DB, toKind: Role, toId: string, title: string, body: string, section?: string) {
  d.notifications.unshift({ id: `n-${++d.seq}`, toKind, toId, title, body, at: Date.now(), read: false, ...(section ? { section } : {}) });
}

// Role switching is server-owned in HTTP mode: the demo role picker cannot
// mint sessions. Signing in through the real auth flow re-syncs the role.
export const setRole = (role: Role) => {
  const cur = useStore.getState().session.role;
  if (role !== cur) toast.error("Role switching is disabled on live data.", { description: "Sign in with that role instead." });
};
export const loadDataset = () => {
  toast.error("Demo datasets are disabled on live data.");
};
export const toggleNotes = () => useStore.setState((s) => ({ notes: !s.notes }));
export const setFlag = (k: keyof DB["flags"], v: boolean) => useStore.setState((s) => ({ db: { ...s.db, flags: { ...s.db.flags, [k]: v } } }));


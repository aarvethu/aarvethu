"use client";
// Slice 2: role-scoped student slices. Loaders fetch only the student's own
// endpoints and map server DTOs into the prototype view model. Missing server
// data stays empty; nothing is seeded locally.
import type {
  Application,
  DB,
  Doc,
  ExtClaim,
  Grievance,
  Guidance,
  Student,
  Ticket,
} from "@/domain/types";
import { request } from "./client";
import { registerSlice } from "./slice-store";

type Raw = Record<string, unknown>;
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const ms = (v: unknown): number => {
  if (typeof v !== "string" || !v) return 0;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : 0;
};
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});

export interface StudentProfileSlice {
  profile: Raw;
  saved_colleges: string[];
  compare_list: string[];
  kyc: Raw;
  consents: Raw[];
}

export class HttpNotBoundError extends Error {
  code = "NOT_BOUND";
}

function toStudent(p: StudentProfileSlice, wallet: Raw | null): Student {
  const prof = obj(p.profile);
  const personal = obj(prof.personal ?? prof);
  const academic = obj(prof.academic ?? prof);
  const prefs = obj(prof.preferences ?? prof);
  const docs = arr(obj(p.kyc).documents).map((d) => ({
    id: str(d.id),
    type: str(d.doc_type ?? d.type),
    name: str(d.file_name ?? d.name),
    sizeKb: num(d.size_kb ?? d.sizeKb),
    status: (str(d.status) === "verified" || str(d.status) === "rejected" ? str(d.status) : "uploaded") as Doc["status"],
    at: ms(d.created_at),
  }));
  const consentMap = { lead: false, guideAccess: false, updates: false };
  for (const c of p.consents) {
    const kind = str(c.consent_type ?? c.kind ?? c.type);
    const granted = Boolean(c.granted ?? c.active ?? c.status === "granted");
    if (kind === "lead") consentMap.lead = granted;
    if (kind === "guide_access" || kind === "guideAccess") consentMap.guideAccess = granted;
    if (kind === "updates") consentMap.updates = granted;
  }
  return {
    id: str(prof.user_id ?? prof.id ?? prof.student_id),
    code: str(prof.student_code ?? prof.code),
    name: str(personal.full_name ?? prof.full_name ?? prof.name ?? prof.display_name),
    email: str(personal.email ?? prof.email),
    mobile: str(personal.mobile ?? prof.mobile),
    city: str(personal.city ?? prof.city),
    dob: str(personal.dob ?? prof.dob),
    gender: str(personal.gender ?? prof.gender),
    category: str(personal.category ?? academic.category ?? prof.category),
    pct: num(academic.percentage ?? academic.pct ?? prof.pct),
    stream: str(academic.stream ?? prof.stream),
    school: str(academic.school ?? prof.school),
    status: str(prof.status) === "suspended" ? "suspended" : "active",
    suspendReason: str(prof.suspend_reason) || undefined,
    joinedAt: ms(prof.created_at),
    consents: consentMap,
    docs,
    saved: p.saved_colleges ?? [],
    compare: p.compare_list ?? [],
    prefCities: Array.isArray(prefs.cities) ? (prefs.cities as string[]) : [],
    prefCourses: Array.isArray(prefs.courses) ? (prefs.courses as string[]) : [],
    budget: num(prefs.budget ?? prof.budget),
    mobileVerified: Boolean(prof.mobile_verified),
    language: str(prof.language ?? prefs.language, "en"),
    membership: str(prof.membership) || undefined,
  };
}

function toGuidance(r: Raw): Guidance {
  const st = str(r.status).toLowerCase();
  const status: Guidance["status"] =
    st === "requested" || st === "active" || st === "completed" || st === "cancelled" || st === "switched" ? (st as Guidance["status"]) : "requested";
  return {
    id: str(r.id),
    studentId: str(r.student_id),
    guideId: str(r.guide_id ?? r.selected_guide_id),
    status,
    stage: "new",
    notes: [],
    timeline: [],
    access: Boolean(r.access_granted ?? r.access),
    createdAt: ms(r.created_at),
    message: str(r.student_note),
  };
}

function toApplication(r: Raw): Application {
  const st = str(r.status) as Application["status"];
  return {
    id: str(r.id),
    studentId: str(r.student_id),
    collegeId: str(r.college_id),
    courseId: str(r.course_id),
    status: st || "submitted",
    createdAt: ms(r.created_at),
    updatedAt: ms(r.updated_at ?? r.created_at),
    fee: num(r.application_fee ?? r.fee),
    platformFee: num(r.platform_fee),
    orderId: str(r.order_id) || undefined,
    revealed: Boolean(r.revealed),
    timeline: [],
    slaDueAt: ms(r.sla_due_at),
    note: str(r.note) || undefined,
  };
}

function toGrievance(r: Raw): Grievance {
  const st = str(r.status).toLowerCase();
  return {
    id: str(r.id),
    studentId: str(r.student_id),
    appId: str(r.application_id ?? r.app_id),
    collegeId: str(r.college_id),
    category: str(r.category),
    description: str(r.description ?? r.body),
    sensitive: Boolean(r.sensitive),
    status: (["open", "college_responded", "escalated", "resolved", "ignored"].includes(st) ? st : "open") as Grievance["status"],
    replies: [],
    createdAt: ms(r.created_at),
    slaDueAt: ms(r.sla_due_at),
  };
}

function toClaim(r: Raw): ExtClaim {
  const st = str(r.status).toLowerCase();
  return {
    id: str(r.id),
    studentId: str(r.student_id),
    guideId: str(r.guide_id) || undefined,
    collegeId: str(r.college_id) || undefined,
    collegeName: str(r.college_name),
    course: str(r.course),
    payer: (["student", "guide", "college"].includes(str(r.payer)) ? str(r.payer) : "student") as ExtClaim["payer"],
    proof: { name: str(obj(r.proof).name ?? r.proof_file_name), sizeKb: num(obj(r.proof).size_kb), type: str(obj(r.proof).mime) },
    declarationV: num(r.declaration_version, 1),
    status: (["submitted", "support_reviewed", "approved", "rejected", "auto_rejected"].includes(st) ? st : "submitted") as ExtClaim["status"],
    submittedAt: ms(r.created_at ?? r.submitted_at),
    reason: str(r.reason) || undefined,
    reserved: num(r.reserved),
    reminders: [],
    timeline: [],
    retainUntil: ms(r.retain_until),
  };
}

function toTicket(r: Raw): Ticket {
  const st = str(r.status).toLowerCase();
  return {
    id: str(r.id),
    byKind: "student",
    byId: str(r.user_id ?? r.created_by),
    byName: str(r.student_name ?? r.by_name),
    subject: str(r.subject),
    body: str(r.body ?? r.message),
    category: str(r.category),
    status: st === "resolved" ? "resolved" : "open",
    priority: (["low", "normal", "high"].includes(str(r.priority)) ? str(r.priority) : "normal") as Ticket["priority"],
    createdAt: ms(r.created_at),
    slaDueAt: ms(r.sla_due_at),
    replies: [],
    source: "form",
  };
}

export interface StudentSlices {
  profile?: StudentProfileSlice;
  guidance?: Guidance[];
  guide?: Raw | null;
  applications?: Application[];
  grievances?: Grievance[];
  claims?: ExtClaim[];
  tickets?: Ticket[];
}

let registered = false;

export function registerStudentSlices(): void {
  if (registered) return;
  registered = true;
  registerSlice("student:profile", async (): Promise<StudentProfileSlice> => {
    const [p, kyc, consents] = await Promise.all([
      request<{ profile: Raw; saved_colleges?: unknown[]; compare_list?: unknown[] }>("/student/profile"),
      request<Raw>("/student/kyc").catch(() => ({})),
      request<{ consents?: Raw[] }>("/student/consents").catch(() => ({ consents: [] })),
    ]);
    return {
      profile: p.profile ?? {},
      saved_colleges: (p.saved_colleges ?? []).map((x) => (typeof x === "string" ? x : str((x as Raw).college_id))),
      compare_list: (p.compare_list ?? []).map((x) => (typeof x === "string" ? x : str((x as Raw).college_id))),
      kyc: kyc ?? {},
      consents: consents.consents ?? [],
    };
  });
  registerSlice("student:guidance", async (): Promise<{ guidance: Guidance[]; guide: Raw | null }> => {
    const [reqs, guide] = await Promise.all([
      request<{ requests?: Raw[] }>("/student/guide-requests"),
      request<Raw>("/student/guide").catch(() => null),
    ]);
    return { guidance: (reqs.requests ?? []).map(toGuidance), guide: guide ?? null };
  });
  registerSlice("student:applications", async (): Promise<Application[]> => {
    const r = await request<{ applications?: Raw[] }>("/applications");
    return (r.applications ?? []).map(toApplication);
  });
  registerSlice("student:grievances", async (): Promise<Grievance[]> => {
    const r = await request<{ grievances?: Raw[]; items?: Raw[] }>("/student/academic-grievances");
    return [...(r.grievances ?? []), ...(r.items ?? [])].map(toGrievance);
  });
  registerSlice("student:claims", async (): Promise<{ claims: ExtClaim[] }> => {
    const r: { admissions?: Raw[]; claims?: Raw[] } = await request<{ admissions?: Raw[]; claims?: Raw[] }>("/student/external-admissions/claims").catch(
      () => ({ claims: [] }),
    );
    const list = r.claims ?? r.admissions ?? [];
    return { claims: list.map(toClaim) };
  });
  registerSlice("student:tickets", async (): Promise<Ticket[]> => {
    const r = await request<{ tickets?: Raw[] }>("/tickets").catch(() => ({ tickets: [] }));
    return (r.tickets ?? []).map(toTicket);
  });
}

export { toStudent };
export type { DB };

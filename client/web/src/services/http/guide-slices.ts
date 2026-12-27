"use client";
// Slice 1: role-scoped guide slices. Each loader fetches ONLY what the guide's
// own endpoints return and maps the server DTOs into the prototype view model
// the frozen portal screens read. Nothing is faked: missing server state stays
// empty rather than being seeded locally.
import type {
  Guide,
  GuideOffer,
  Guidance,
  Lead,
  Mapping,
  UnlistedCollegeRequest,
  WalletTxn,
} from "@/domain/types";
import { request } from "./client";
import { registerSlice } from "./slice-store";

export interface GuideProfileDTO {
  user_id: string;
  display_name: string;
  headline: string;
  specialties: string[] | null;
  regions: string[] | null;
  languages: string[] | null;
  experience_years: number;
  rating_avg: number;
  rating_count: number;
  verified: boolean;
  guidance_fee_default: number;
  lead_tier_pref: string;
}

export interface GuideOnboardingDTO {
  verification_status: string;
  verification_status_at?: string;
  verification_reason?: string;
  correction_note?: string;
  verified: boolean;
  agreement_version: string;
  agreement_required: string;
  agreement_accepted: boolean;
  agreement_current: boolean;
  required_documents: string[] | null;
  documents: Array<{ id: string; doc_type?: string; file_name?: string; status?: string; created_at?: string }> | null;
  can_submit_for_review: boolean;
}

export interface GuideLeadDTO {
  id: string;
  student_id?: string;
  student_name: string;
  masked_mobile: string;
  student_city: string;
  college_id: string;
  college_name: string;
  course_id?: string;
  course_name?: string;
  source: string;
  tier: string;
  status: string;
  price_credits: number;
  guidance_request_id?: string;
  contact_revealed?: boolean;
  announced_at: string;
  expires_at: string;
}

export interface GuideWalletDTO {
  balance: number;
  reserved: number;
  txns: Array<{
    id: string;
    kind: string;
    amount: number;
    balance_after: number;
    note: string;
    created_at: string;
  }>;
}

export interface GuideCRMStudentDTO {
  id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  request_id?: string;
  active_application_id?: string;
  stage: string;
  notes_count: number;
  access_granted: boolean;
  last_activity_at: string;
  next_follow_up_at?: string;
  next_follow_up_reason?: string;
  created_at: string;
}

export interface GuideOfferDTO {
  id: string;
  guide_id: string;
  college_id: string;
  course_label: string;
  department: string;
  terms: string;
  proof_file_name?: string;
  proof_url?: string;
  status: string;
  decision_reason?: string;
  created_at: string;
}

export interface GuideMappingDTO {
  id: string;
  guide_id: string;
  college_id: string;
  college_name?: string;
  department?: string;
  kind?: string;
  status: string;
  note?: string;
  decided_at?: string;
  created_at: string;
}

export interface UnlistedRequestDTO {
  id: string;
  college_name: string;
  city_district: string;
  course_stream: string;
  website_url?: string;
  status: string;
  support_note?: string;
  admin_reason?: string;
  created_at: string;
}

export interface GuideProfileSlice {
  profile: GuideProfileDTO;
  onboarding: GuideOnboardingDTO | null;
}

export interface GuideLeadsSlice {
  open: GuideLeadDTO[];
  acquired: GuideLeadDTO[];
}

function ms(v?: string): number {
  if (!v) return 0;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

function guideStatus(onboarding: GuideOnboardingDTO | null): Guide["status"] {
  const s = (onboarding?.verification_status ?? "").toLowerCase();
  const map: Record<string, Guide["status"]> = {
    onboarding: "onboarding",
    draft: "onboarding",
    submitted: "submitted",
    pending: "submitted",
    under_review: "under_review",
    verified: "verified",
    approved: "verified",
    rejected: "rejected",
    correction_required: "correction_required",
    suspended: "suspended",
  };
  return map[s] ?? (onboarding?.verified ? "verified" : "onboarding");
}

export function toGuide(
  profile: GuideProfileDTO,
  onboarding: GuideOnboardingDTO | null,
  wallet: GuideWalletDTO | null,
): Guide {
  return {
    id: profile.user_id,
    name: profile.display_name,
    email: "",
    mobile: "",
    city: (profile.regions ?? [])[0] ?? "",
    college: "",
    bio: profile.headline,
    languages: profile.languages ?? [],
    expertise: profile.specialties ?? [],
    status: guideStatus(onboarding),
    agreementV: onboarding?.agreement_version ? Number(onboarding.agreement_version) || undefined : undefined,
    docs: (onboarding?.documents ?? []).map((d) => ({
      id: d.id,
      type: d.doc_type ?? "",
      name: d.file_name ?? "",
      sizeKb: 0,
      status: d.status === "verified" || d.status === "rejected" ? d.status : "uploaded",
      at: ms(d.created_at),
    })),
    location: profile.regions?.[0] ? { city: profile.regions[0], photo: false } : undefined,
    credits: wallet?.balance ?? 0,
    rating: profile.rating_avg,
    rejectReason: onboarding?.verification_reason || undefined,
    joinedAt: ms(onboarding?.verification_status_at),
    grantGiven: false,
    submittedAt: onboarding?.verification_status_at ? ms(onboarding.verification_status_at) : undefined,
  };
}

export function toLead(d: GuideLeadDTO, guideId: string): Lead {
  const acquired = d.status !== "open" && d.status !== "announced" && d.status !== "available";
  return {
    id: d.id,
    studentId: d.student_id ?? null,
    name: d.student_name,
    mobile: d.masked_mobile,
    city: d.student_city,
    interest: d.course_name ?? d.college_name,
    pct: 0,
    source: (["landing_request", "profile_request", "broadcast", "sponsor_click"] as const).includes(
      d.source as Lead["source"],
    )
      ? (d.source as Lead["source"])
      : "profile_request",
    tier: d.tier === "priority" || d.tier === "exclusive" ? d.tier : "standard",
    cost: d.price_credits,
    consent: true,
    status: acquired ? ((d.status as Lead["status"]) ?? "acquired") : "open",
    ownerKind: acquired ? "guide" : undefined,
    ownerId: acquired ? guideId : undefined,
    createdAt: ms(d.announced_at),
    replyDueAt: ms(d.expires_at),
    events: [],
    message: "",
  };
}

export function toGuidance(d: GuideCRMStudentDTO): Guidance {
  const m: Record<string, Guidance["stage"]> = {
    new: "new",
    contacted: "contacted",
    shortlisting: "shortlisting",
    applying: "applying",
    applied: "applied",
    admitted: "admitted",
  };
  return {
    id: d.request_id || d.id,
    studentId: d.student_id,
    guideId: "",
    status: "active",
    stage: m[(d.stage ?? "").toLowerCase()] ?? "new",
    followUpAt: d.next_follow_up_at ? ms(d.next_follow_up_at) : undefined,
    notes: [],
    timeline: [],
    access: d.access_granted,
    createdAt: ms(d.created_at),
    message: "",
  };
}

export function toGuideOffer(d: GuideOfferDTO): GuideOffer {
  const st = (d.status ?? "").toLowerCase();
  return {
    id: d.id,
    guideId: d.guide_id,
    collegeId: d.college_id,
    courseName: d.course_label,
    kind: d.department || "concession",
    detail: d.terms,
    proof: d.proof_url || d.proof_file_name,
    status: st === "approved" || st === "rejected" || st === "withdrawn" ? st : "open",
    at: ms(d.created_at),
    reason: d.decision_reason || undefined,
  };
}

export function toMapping(d: GuideMappingDTO): Mapping {
  const st = (d.status ?? "").toLowerCase();
  const known: Mapping["status"][] = [
    "pending_support",
    "needs_info",
    "recommended_approve",
    "recommended_reject",
    "approved",
    "rejected",
  ];
  const status = known.includes(st as Mapping["status"]) ? (st as Mapping["status"]) : "pending_support";
  return {
    id: d.id,
    guideId: d.guide_id,
    collegeId: d.college_id,
    status,
    at: ms(d.created_at),
    note: d.note ?? "",
    reason: d.decided_at ? d.note : undefined,
    contextNote: d.note,
  };
}

export function toUnlisted(d: UnlistedRequestDTO, guideId: string): UnlistedCollegeRequest {
  const st = (d.status ?? "").toLowerCase();
  return {
    id: d.id,
    guideId,
    collegeName: d.college_name,
    cityDistrict: d.city_district,
    courseStream: d.course_stream,
    websiteUrl: d.website_url,
    status: st === "added" || st === "rejected" ? st : "pending",
    at: ms(d.created_at),
  };
}

export function toWalletTxns(guideId: string, w: GuideWalletDTO | null): WalletTxn[] {
  return (w?.txns ?? []).map((t) => ({
    id: t.id,
    ownerKind: "guide" as const,
    ownerId: guideId,
    kind: t.kind,
    amount: t.amount,
    balanceAfter: t.balance_after,
    note: t.note,
    at: ms(t.created_at),
  }));
}

let registered = false;

export function registerGuideSlices(): void {
  if (registered) return;
  registered = true;
  registerSlice("guide:profile", async (): Promise<GuideProfileSlice> => {
    const [p, o] = await Promise.all([
      request<{ profile: GuideProfileDTO }>("/guide/profile"),
      request<GuideOnboardingDTO>("/guide/onboarding").catch(() => null),
    ]);
    return { profile: p.profile, onboarding: o };
  });
  registerSlice("guide:wallet", (): Promise<GuideWalletDTO> => request<GuideWalletDTO>("/guide/wallet"));
  registerSlice("guide:leads", async (): Promise<GuideLeadsSlice> => {
    const [open, acquired] = await Promise.all([
      request<{ leads: GuideLeadDTO[] }>("/guide/leads"),
      request<{ leads: GuideLeadDTO[] }>("/guide/leads/acquired"),
    ]);
    return { open: open.leads ?? [], acquired: acquired.leads ?? [] };
  });
  registerSlice("guide:crm", async (): Promise<GuideCRMStudentDTO[]> => {
    const r = await request<{ students: GuideCRMStudentDTO[] }>("/guide/crm");
    return r.students ?? [];
  });
  registerSlice("guide:offers", async (): Promise<GuideOfferDTO[]> => {
    const r = await request<{ offers: GuideOfferDTO[] }>("/guide/offers");
    return r.offers ?? [];
  });
  registerSlice("guide:mappings", async (): Promise<GuideMappingDTO[]> => {
    const r = await request<{ mappings: GuideMappingDTO[] }>("/guide/college-mappings");
    return r.mappings ?? [];
  });
  registerSlice("guide:unlisted", async (): Promise<UnlistedRequestDTO[]> => {
    const r = await request<{ requests: UnlistedRequestDTO[] }>("/guide/unlisted-college-requests");
    return r.requests ?? [];
  });
}

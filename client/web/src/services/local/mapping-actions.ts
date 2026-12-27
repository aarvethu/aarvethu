"use client";
import type { DB, Mapping, ProofRef, SupportRec } from "@/domain/types";
import { no } from "./store";

export const MAX_PENDING = 3;
export const LANGUAGES = ["Tamil", "English", "Hindi", "Malayalam", "Telugu", "Kannada"];
export const CONNECTION_CARDS: { id: NonNullable<Mapping["connectionType"]>; label: string; blurb: string; prompt: string }[] = [
  { id: "alumni_student", label: "Alumni / Student", blurb: "You studied or study there", prompt: "What practical tip about fees, cutoffs, or hostel helps students most?" },
  { id: "local_counselor", label: "Local counselor (same city)", blurb: "You guide students in this city", prompt: "How do you stay updated on admissions and seat news here?" },
  { id: "guided_past_admits", label: "Guided past admits", blurb: "You helped students get in", prompt: "What common mistake should students avoid when applying here?" },
  { id: "stream_specialist", label: "Know this stream & cutoffs", blurb: "You track this field closely", prompt: "Which cutoffs or counseling trends do you track for these courses?" },
];
export const CAPACITY_BUCKETS = ["Up to 5/wk", "5–15/wk", "15+/wk"];
export const REPLY_BUCKETS = ["Under 2 hrs", "Same day", "Within 24 hrs"];

const PROOF_OK = ["application/pdf", "image/jpeg", "image/png"];

export function pendingCount(db: DB, guideId: string) {
  return db.mappings.filter((m) => m.guideId === guideId && ["pending_support", "needs_info", "recommended_approve", "recommended_reject"].includes(m.status)).length;
}

export function collegeBlock(db: DB, guideId: string, collegeId: string): string | null {
  const mine = db.mappings.filter((m) => m.guideId === guideId && m.collegeId === collegeId);
  if (mine.some((m) => m.status === "approved")) return "Already assigned";
  const pend = mine.find((m) => ["pending_support", "needs_info", "recommended_approve", "recommended_reject"].includes(m.status));
  if (pend) return "Pending review";
  const rej = mine.filter((m) => m.status === "rejected").sort((a, b) => (b.cooldownUntil ?? b.at) - (a.cooldownUntil ?? a.at))[0];
  if (rej?.cooldownUntil && rej.cooldownUntil > Date.now()) return `Rejected — retry on ${new Date(rej.cooldownUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
  return null;
}

/** Real demand signal only: seats filled vs offered from the college's own course rows. */
export function collegeDemand(db: DB, collegeId: string): { openSpots: number; full: boolean } | null {
  const c = db.colleges.find((x) => x.id === collegeId);
  if (!c || !c.courses.length) return null;
  const openSpots = c.courses.reduce((s, x) => s + Math.max(0, x.seats - x.filled), 0);
  return { openSpots, full: openSpots === 0 };
}

export interface MappingInput { collegeId: string; connectionType: Mapping["connectionType"]; courseIds: string[]; languages: string[]; proofRef?: ProofRef | null; capacityBucket?: string; replyTimeBucket?: string; contextNote: string; pledge: boolean }

/** All guardrails run inside the tx body so the UI cannot bypass them. */
export function createMappings(d: DB, guideId: string, inputs: MappingInput[]): void {
  if (inputs.length === 0) no("MAPPING_COURSES_REQUIRED");
  if (pendingCount(d, guideId) + inputs.length > MAX_PENDING) no("MAPPING_PENDING_CAP");
  for (const i of inputs) {
    if (collegeBlock(d, guideId, i.collegeId)) no("MAPPING_DUPLICATE");
    if (!i.connectionType) no("MAPPING_CONNECTION_REQUIRED");
    if (!i.languages?.length) no("MAPPING_LANGUAGES_REQUIRED");
    if (!i.pledge) no("DECLARATION_REQUIRED");
    if (!i.contextNote || i.contextNote.trim().length < 20 || i.contextNote.length > 200) no("MAPPING_NOTE_SHORT");
    const c = d.colleges.find((x) => x.id === i.collegeId);
    if (!c) no("NOT_FOUND");
    const offered = new Set(c.courses.map((x) => x.defId));
    if (!i.courseIds?.length || i.courseIds.some((id) => !offered.has(id))) no("MAPPING_COURSE_MISMATCH");
    if (i.proofRef) {
      if (!PROOF_OK.includes(i.proofRef.mime)) no("PROOF_BAD_TYPE");
      if (i.proofRef.sizeKb > 5120) no("PROOF_TOO_LARGE");
    }
    d.mappings.unshift({ id: `ARV-MAP-${++d.seq}`, guideId, collegeId: i.collegeId, status: "pending_support", at: Date.now(), note: "", connectionType: i.connectionType, courseIds: i.courseIds, languages: i.languages, ...(i.proofRef ? { proofRef: i.proofRef } : {}), ...(i.capacityBucket ? { capacityBucket: i.capacityBucket } : {}), ...(i.replyTimeBucket ? { replyTimeBucket: i.replyTimeBucket } : {}), contextNote: i.contextNote, pledgeAt: Date.now() });
  }
}

export function supportReview(d: DB, mappingId: string, rec: SupportRec, note: string): void {
  const m = d.mappings.find((x) => x.id === mappingId);
  if (!m) no("NOT_FOUND");
  if (!["pending_support", "needs_info", "recommended_approve", "recommended_reject"].includes(m.status)) no("INVALID_TRANSITION");
  if (rec !== "recommend_approve" && !note.trim()) no("NOTE_REQUIRED");
  m.supportRec = rec; m.supportNote = note.trim() || undefined;
  m.status = rec === "recommend_approve" ? "recommended_approve" : rec === "needs_info" ? "needs_info" : "recommended_reject";
}

export function guideReply(d: DB, mappingId: string, contextNote: string, proofRef?: ProofRef | null): void {
  const m = d.mappings.find((x) => x.id === mappingId);
  if (!m) no("NOT_FOUND");
  if (m.status !== "needs_info") no("INVALID_TRANSITION");
  if (!contextNote || contextNote.trim().length < 20) no("MAPPING_NOTE_SHORT");
  if (proofRef) {
    if (!PROOF_OK.includes(proofRef.mime)) no("PROOF_BAD_TYPE");
    if (proofRef.sizeKb > 5120) no("PROOF_TOO_LARGE");
    m.proofRef = proofRef;
  }
  m.contextNote = contextNote.trim(); m.status = "pending_support"; m.supportRec = undefined; m.supportNote = undefined;
}

export function adminDecide(d: DB, mappingId: string, approve: boolean, reason: string, cooldownDays: number): void {
  const m = d.mappings.find((x) => x.id === mappingId);
  if (!m) no("NOT_FOUND");
  if (!["recommended_approve", "recommended_reject", "pending_support"].includes(m.status)) no("INVALID_TRANSITION");
  if (approve) { m.status = "approved"; m.adminReason = undefined; m.cooldownUntil = undefined; }
  else {
    if (!reason.trim()) no("NOTE_REQUIRED");
    m.status = "rejected"; m.adminReason = reason.trim();
    m.cooldownUntil = cooldownDays > 0 ? Date.now() + cooldownDays * 86_400_000 : undefined;
  }
}

export function createUnlisted(d: DB, guideId: string, collegeName: string, cityDistrict: string, courseStream: string, websiteUrl?: string): void {
  if (!collegeName.trim() || !cityDistrict.trim() || !courseStream.trim()) no("UNLISTED_REQUIRED");
  d.unlistedColleges.unshift({ id: `ARV-UNL-${++d.seq}`, guideId, collegeName: collegeName.trim(), cityDistrict: cityDistrict.trim(), courseStream, ...(websiteUrl?.trim() ? { websiteUrl: websiteUrl.trim() } : {}), status: "pending", at: Date.now() });
}

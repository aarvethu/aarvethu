// Domain rules — EXISTING PARITY. Every money figure is a paise integer.
import type { AppStatus, FeeVersion, Role } from "./types";

export const PLATFORM_FEE = 1500; // ₹15 student platform fee
export const APP_REFUND_PCT = 60; // flat 60% application-fee refund
export const REFUND_EXPIRY_DAYS = 30; // 30-day expiry floor
export const GRANT_CREDITS = 500; // guide completion / college contact unlock
export const EXT_RESERVATION = 500; // external admission claim reservation
export const PROOF_MAX_KB = 5 * 1024;
export const PROOF_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const PROOF_RETENTION_YEARS = 3;
export const DAY = 86_400_000;
export const HOUR = 3_600_000;

export const inr = (paise: number) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });

/** Application-fee refund is a flat 60% of the application fee. Admission-fee refunds carry pct NULL and an amount decided by Super Admin. */
export function refundAmount(kind: "application" | "admission", basePaise: number, decidedPaise?: number): { pct: number | null; amount: number } {
  if (kind === "application") return { pct: APP_REFUND_PCT, amount: Math.round((basePaise * APP_REFUND_PCT) / 100) };
  return { pct: null, amount: Math.min(basePaise, Math.max(0, decidedPaise ?? basePaise)) };
}
export const refundExpiry = (createdAt: number, days = REFUND_EXPIRY_DAYS) => createdAt + Math.max(REFUND_EXPIRY_DAYS, days) * DAY;
export const weightsValid = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0) === 100 && Object.values(w).every((n) => Number.isInteger(n) && n >= 0);
export const invoiceNo = (year: number, seq: number) => `ARV-INV-${year}-${String(seq).padStart(6, "0")}`;
export const isIndianMobile = (m: string) => /^[6-9]\d{9}$/.test(m);
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const FREE_MAIL = ["gmail.com", "yahoo.com", "yahoo.in", "outlook.com", "hotmail.com", "rediffmail.com", "icloud.com", "proton.me", "protonmail.com", "live.com"];
export const isFreeMail = (e: string) => FREE_MAIL.includes((e.split("@")[1] ?? "").toLowerCase());
export const isCertRef = (r: string) => /^ARV-CERT-[A-Z0-9]{8}$/.test(r);
export function proofError(file: { size: number; type: string }): "PROOF_TOO_LARGE" | "PROOF_BAD_TYPE" | null {
  if (!PROOF_TYPES.includes(file.type)) return "PROOF_BAD_TYPE";
  if (file.size > PROOF_MAX_KB * 1024) return "PROOF_TOO_LARGE";
  return null;
}
/** External admission automation: reminders on Day 3 and Day 6, auto-reject on Day 7. */
export function claimClock(submittedAt: number, now: number) {
  const day = Math.floor((now - submittedAt) / DAY);
  return { day, remindersDue: [3, 6].filter((d) => day >= d), autoReject: day >= 7, deadline: submittedAt + 7 * DAY };
}
/** Sponsored placement: only the first click per student per college per day is charged, 1 credit; zero balance pauses. */
export function sponsorCharge(dedup: string[], key: string, balance: number): { charge: 0 | 1; pause: boolean } {
  if (dedup.includes(key)) return { charge: 0, pause: false };
  if (balance <= 0) return { charge: 0, pause: true };
  return { charge: 1, pause: balance - 1 <= 0 };
}
export const currentFees = (fees: FeeVersion[]): FeeVersion => fees.reduce((a, b) => (b.v > a.v ? b : a));

// Application state machine (M2). Who may move an application where.
const T: Record<AppStatus, Partial<Record<AppStatus, Role[]>>> = {
  draft: { submitted: ["student", "guide"] },
  submitted: { paid: ["student"], withdrawn: ["student"], expired: ["admin"] },
  paid: { under_review: ["college"], withdrawn: ["student"], rejected: ["college"] },
  under_review: { shortlisted: ["college"], waitlisted: ["college"], correction_required: ["college"], rejected: ["college"], offered: ["college"], withdrawn: ["student"] },
  correction_required: { resubmitted: ["student", "guide"], withdrawn: ["student"] },
  resubmitted: { under_review: ["college"], shortlisted: ["college"], rejected: ["college"], offered: ["college"], withdrawn: ["student"] },
  shortlisted: { offered: ["college"], waitlisted: ["college"], rejected: ["college"], withdrawn: ["student"] },
  waitlisted: { offered: ["college"], rejected: ["college"], withdrawn: ["student"] },
  offered: { accepted: ["student"], withdrawn: ["student"], expired: ["admin"] },
  accepted: { refund_pending: ["student"] },
  rejected: {}, withdrawn: { refund_pending: ["student"] }, refund_pending: { refunded: ["admin"], withdrawn: ["admin"], accepted: ["admin"] }, refunded: {}, expired: {},
};
export const canMove = (from: AppStatus, to: AppStatus, role: Role) => (T[from][to] ?? []).includes(role);
export const nextStates = (from: AppStatus, role: Role) => (Object.keys(T[from]) as AppStatus[]).filter((to) => canMove(from, to, role));

// Intended RBAC (the prototype does NOT replicate the server's requireAdmin leaks).
const SUPPORT = [
  "college.create", "college.edit", "college.resetAccess", "college.recommend", "review.moderate", "question.raise", "ticket.resolve", "guide.manage",
  "kyc.review", "sla.review", "refund.recommend", "grievance.triage", "partner.review", "claim.review", "nila.review", "creative.review", "campaign.review",
  "dispute.recommend", "incident.update", "handoff.use", "guide.recommend", "mapping.recommend",
] as const;
const ADMIN_ONLY = [
  "college.verify", "college.publish", "college.correct", "college.suspend", "college.delete", "college.classify", "college.bank", "student.suspend",
  "refund.decide", "payment.refund", "payout.approve", "payout.settle", "partner.decide", "kyc.decide", "claim.decide", "guide.decide",
  "config.trust", "config.pricing", "config.growth", "config.schema", "config.categories", "config.courses", "config.contracts", "config.fees",
  "sitepage.publish", "config.company", "staff.manage", "flags.toggle", "nila.publish", "sla.policy", "routing.manage", "landing.manage", "grievance.final", "dispute.resolve", "hub.moderate", "mapping.decide",
] as const;
export type Perm = (typeof SUPPORT)[number] | (typeof ADMIN_ONLY)[number];
export function can(role: Role, perm: Perm): boolean {
  if (role === "admin") return true;
  if (role === "support") return (SUPPORT as readonly string[]).includes(perm);
  return false;
}
export const isAdminOnly = (perm: Perm) => (ADMIN_ONLY as readonly string[]).includes(perm);

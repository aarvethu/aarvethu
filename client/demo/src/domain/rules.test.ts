import { describe, expect, it } from "vitest";
import { can, canMove, claimClock, DAY, inr, invoiceNo, isCertRef, isFreeMail, isIndianMobile, PLATFORM_FEE, proofError, refundAmount, refundExpiry, sponsorCharge, weightsValid } from "./rules";

describe("money rules", () => {
  it("charges a ₹15 platform fee, stored in paise", () => { expect(PLATFORM_FEE).toBe(1500); expect(inr(PLATFORM_FEE)).toBe("₹15"); });
  it("refunds a flat 60% of the application fee", () => expect(refundAmount("application", 50000)).toEqual({ pct: 60, amount: 30000 }));
  it("leaves pct NULL for admission-fee refunds", () => expect(refundAmount("admission", 500000, 200000)).toEqual({ pct: null, amount: 200000 }));
  it("never shortens the refund window below 30 days", () => expect(refundExpiry(0, 7)).toBe(30 * DAY));
  it("formats invoice numbers as ARV-INV-YYYY-NNNNNN", () => expect(invoiceNo(2026, 42)).toBe("ARV-INV-2026-000042"));
});
describe("trust rules", () => {
  it("accepts weights that sum to 100", () => expect(weightsValid({ a: 40, b: 25, c: 20, d: 15 })).toBe(true));
  it("rejects weights that do not sum to 100", () => expect(weightsValid({ a: 40, b: 25, c: 20, d: 10 })).toBe(false));
});
describe("sponsor billing", () => {
  it("charges 1 credit for the first click of the day", () => expect(sponsorCharge([], "k", 5)).toEqual({ charge: 1, pause: false }));
  it("does not charge a repeat click the same day", () => expect(sponsorCharge(["k"], "k", 5).charge).toBe(0));
  it("pauses when the balance reaches zero", () => { expect(sponsorCharge([], "k", 1)).toEqual({ charge: 1, pause: true }); expect(sponsorCharge([], "k", 0)).toEqual({ charge: 0, pause: true }); });
});
describe("external admission claim", () => {
  it("reminds on day 3 and 6 and auto-rejects on day 7", () => {
    expect(claimClock(0, 3 * DAY).remindersDue).toEqual([3]);
    expect(claimClock(0, 6 * DAY).remindersDue).toEqual([3, 6]);
    expect(claimClock(0, 6 * DAY).autoReject).toBe(false);
    expect(claimClock(0, 7 * DAY).autoReject).toBe(true);
  });
  it("accepts only PDF, JPG or PNG up to 5 MB", () => {
    expect(proofError({ size: 1000, type: "application/pdf" })).toBeNull();
    expect(proofError({ size: 6 * 1024 * 1024, type: "image/png" })).toBe("PROOF_TOO_LARGE");
    expect(proofError({ size: 10, type: "image/gif" })).toBe("PROOF_BAD_TYPE");
  });
});
describe("intended RBAC", () => {
  it("lets Support add and edit colleges, reset access and do first-step reviews", () => { for (const p of ["college.create", "college.edit", "college.resetAccess", "partner.review", "kyc.review", "claim.review", "refund.recommend"] as const) expect(can("support", p)).toBe(true); });
  it("keeps final decisions and configuration with Super Admin only", () => { for (const p of ["college.verify", "college.publish", "college.correct", "college.suspend", "college.delete", "student.suspend", "refund.decide", "payout.approve", "payout.settle", "partner.decide", "kyc.decide", "claim.decide", "config.trust", "config.pricing", "sitepage.publish", "college.bank"] as const) { expect(can("support", p)).toBe(false); expect(can("admin", p)).toBe(true); } });
});
describe("validation", () => {
  it("accepts 10-digit Indian mobiles only", () => { expect(isIndianMobile("9876543210")).toBe(true); expect(isIndianMobile("1234567890")).toBe(false); expect(isIndianMobile("98765")).toBe(false); });
  it("rejects free-mail domains for colleges", () => { expect(isFreeMail("office@gmail.com")).toBe(true); expect(isFreeMail("admissions@cauverytech.ac.in")).toBe(false); });
  it("checks the certificate reference shape", () => { expect(isCertRef("ARV-CERT-7KQ2M9XA")).toBe(true); expect(isCertRef("ARV-CERT-123")).toBe(false); });
  it("enforces the application state machine", () => { expect(canMove("offered", "accepted", "student")).toBe(true); expect(canMove("offered", "accepted", "college")).toBe(false); expect(canMove("rejected", "offered", "college")).toBe(false); });
});

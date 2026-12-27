import { describe, expect, it } from "vitest";
import { NILA_QA } from "@/data/nila-qa";
import {
  containsTamil,
  matchNilaQuestion,
  NILA_CONFIDENCE_THRESHOLD,
  nilaStarters,
  nilaTabHref,
  normalizeNilaText,
  tokenSimilarity,
} from "./nila-matcher";

describe("nila-matcher over the real NILA_500.xlsx dataset", () => {
  it("dataset converted with 500 unique NFC entries and answers", () => {
    expect(NILA_QA).toHaveLength(500);
    expect(new Set(NILA_QA.map((e) => e.id)).size).toBe(500);
    for (const e of NILA_QA.slice(0, 25)) {
      expect(e.id).toMatch(/^NILA-\d{3}$/);
      expect(e.question).toBe(e.question.normalize("NFC"));
      expect(e.answer.length).toBeGreaterThan(0);
      expect(e.questionTamil).toBe(e.questionTamil.normalize("NFC"));
      expect(e.answerTamil.length).toBeGreaterThan(0);
    }
  });

  it("detects Tamil script and normalizes punctuation", () => {
    expect(containsTamil("OTP வரவில்லை")).toBe(true);
    expect(containsTamil("OTP varala")).toBe(false);
    expect(normalizeNilaText("  My OTP, is NOT coming!! ")).toBe("my otp is not coming");
  });

  it("matches natural English with typo tolerance", () => {
    const a = matchNilaQuestion("My OTP is not coming");
    expect(a.matched).toBe(true);
    if (a.matched) {
      expect(a.entry.id).toBe("NILA-001");
      expect(a.entry.category).toBe("Account");
      expect(a.language).toBe("en");
      expect(a.answer).toBe(a.entry.answer);
      expect(a.confidence).toBeGreaterThanOrEqual(NILA_CONFIDENCE_THRESHOLD);
    }
    const b = matchNilaQuestion("otp not comeing");
    expect(b.matched && b.entry.id).toBe("NILA-001");
    expect(tokenSimilarity("comeing", "coming")).toBeGreaterThan(0.7);
  });

  it("matches Tanglish and respects intent variants", () => {
    const first = matchNilaQuestion("OTP varala enna panradhu?");
    expect(first.matched).toBe(true);
    if (first.matched) {
      expect(first.entry.id).toBe("NILA-001");
      expect(first.entry.intent).toBe("first");
    }
    const contact = matchNilaQuestion("OTP varala yaar kitta kekanum?");
    expect(contact.matched).toBe(true);
    if (contact.matched) {
      expect(contact.entry.id).toBe("NILA-003");
      expect(contact.entry.intent).toBe("contact");
    }
  });

  it("auto-detects Tamil and returns the Tamil answer", () => {
    const ta = matchNilaQuestion("OTP வரவில்லை");
    expect(ta.matched).toBe(true);
    if (ta.matched) {
      expect(ta.language).toBe("ta");
      expect(ta.entry.id).toBe("NILA-001");
      expect(ta.answer).toBe(ta.entry.answerTamil);
    }
    const refund = matchNilaQuestion("சேர்க்கை ரத்து பணத்திருப்பம்");
    expect(refund.matched).toBe(true);
    if (refund.matched) {
      expect(refund.language).toBe("ta");
      expect(refund.entry.id).toBe("NILA-191");
    }
  });

  it("uses the UI language preference when the query has no Tamil script", () => {
    const ta = matchNilaQuestion("OTP varala", { lang: "ta" });
    expect(ta.matched).toBe(true);
    if (ta.matched) {
      expect(ta.language).toBe("ta");
      expect(ta.answer).toBe(ta.entry.answerTamil);
    }
  });

  it("refuses to guess below the threshold and suggests real questions", () => {
    for (const q of ["asdfgh qwerty zxcv", "best biryani in trichy", "who won the cricket match", "how do I reset my password"]) {
      const r = matchNilaQuestion(q);
      expect(r.matched).toBe(false);
      if (!r.matched) {
        expect(r.confidence).toBeLessThan(NILA_CONFIDENCE_THRESHOLD + 0.05);
        expect(r.suggestions.length).toBeGreaterThanOrEqual(2);
        expect(r.suggestions.length).toBeLessThanOrEqual(3);
        for (const s of r.suggestions) {
          expect(NILA_QA.some((e) => e.id === s.id && e.question === s.question)).toBe(true);
        }
      }
    }
  });

  it("provides starters and tab routes from the dataset", () => {
    const starters = nilaStarters(4);
    expect(starters).toHaveLength(4);
    expect(new Set(starters.map((s) => s.category)).size).toBeGreaterThanOrEqual(3);
    expect(nilaTabHref("Fees and receipts")).toBe("/student/refunds");
    expect(nilaTabHref("NILA and support")).toBe("/student/support");
    expect(nilaTabHref("Unknown tab")).toBeNull();
  });
});

import type { KbEntry } from "@/domain/types";
import { NILA_QA } from "./nila-qa";

/** Version tag for the KB built from NILA_500.xlsx (see scripts/import-nila-xlsx.py). */
export const NILA_KB_VERSION = 5;

const DAY_MS = 86_400_000;

/** Local mock NILA knowledge base backed 1:1 by the real .xlsx dataset. */
export function buildNilaKb(now: number): KbEntry[] {
  return NILA_QA.map((e) => ({
    id: e.id,
    q: e.question || e.questionTamil,
    a: e.answer || e.answerTamil,
    lang: e.questionTamil && e.answerTamil ? "English + Tamil" : "English",
    status: "published" as const,
    v: NILA_KB_VERSION,
    at: now - 30 * DAY_MS,
    by: "NILA_500.xlsx",
  }));
}

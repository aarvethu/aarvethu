import { beforeEach, describe, expect, it } from "vitest";
import { mockFetch } from "./mock-api";
import { seed } from "@/data/seed";
import { buildNilaKb } from "@/data/nila-kb";
import { NILA_QA } from "@/data/nila-qa";
import { useStore } from "@/services/local/store";

async function ask(question: string) {
  const res = await mockFetch("/api/student/nila/ask", {
    method: "POST",
    body: JSON.stringify({ question }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

beforeEach(() => {
  useStore.setState({ db: seed(Date.now(), "busy") });
});

describe("NILA mock API service over the real dataset", () => {
  it("seeds the local knowledge base with all 500 xlsx rows", () => {
    const kb = buildNilaKb(Date.now());
    expect(kb).toHaveLength(500);
    expect(kb[0]).toMatchObject({ id: "NILA-001", status: "published", q: NILA_QA[0].question, a: NILA_QA[0].answer });
    expect(useStore.getState().db.kb).toHaveLength(500);
  });

  it("POST /student/nila/ask answers from the xlsx row", async () => {
    const { status, body } = await ask("My OTP is not coming");
    expect(status).toBe(200);
    expect(body.matched).toBe(true);
    expect(body.answer).toBe(NILA_QA[0].answer);
    expect(body.language).toBe("en");
    expect(body.source).toMatchObject({ id: "NILA-001", category: "Account" });
    expect(body.queued_for_review).toBe(false);
  });

  it("POST /student/nila/ask returns the Tamil answer for Tamil input", async () => {
    const { body } = await ask("OTP வரவில்லை");
    expect(body.matched).toBe(true);
    expect(body.language).toBe("ta");
    expect(body.answer).toBe(NILA_QA[0].answerTamil);
  });

  it("POST /student/nila/ask refuses to guess and returns real suggestions", async () => {
    const { body } = await ask("best biryani in trichy");
    expect(body.matched).toBe(false);
    expect(body.answer).toBeNull();
    const suggestions = body.suggestions as { id: string }[];
    expect(suggestions.length).toBeGreaterThanOrEqual(2);
    for (const s of suggestions) expect(NILA_QA.some((e) => e.id === s.id)).toBe(true);
  });

  it("POST /student/nila/unanswered/:id/request-human logs the query to the Support queue", async () => {
    const question = "Can I transfer my seat to another college after counselling?";
    const res = await mockFetch("/api/student/nila/unanswered/nq-1/request-human", {
      method: "POST",
      body: JSON.stringify({ question }),
    });
    expect(res.status).toBe(200);
    const { reference } = (await res.json()) as { reference: string };
    expect(reference).toMatch(/^ARV-TKT-\d+$/);
    const db = useStore.getState().db;
    expect(db.unanswered[0]).toMatchObject({ q: question, status: "queued", human: true });
    expect(db.tickets[0]).toMatchObject({ id: reference, subject: question.slice(0, 70), status: "open", source: "nila" });
    expect(db.audit[0]).toMatchObject({ action: "nila.handoff", result: "success" });
  });

  it("request-human rejects an empty question with a structured error", async () => {
    const res = await mockFetch("/api/student/nila/unanswered/nq-1/request-human", {
      method: "POST",
      body: JSON.stringify({ question: "   " }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe("QUESTION_REQUIRED");
  });
});

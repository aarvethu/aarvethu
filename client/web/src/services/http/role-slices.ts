"use client";
// Slices 3–4: role-scoped support and admin loaders. Support sees only its
// queues; admin sees the admin surfaces. Every loader reads a real endpoint;
// no server data is seeded or faked.
import type { DB, Grievance } from "@/domain/types";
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

export interface SupportSlices {
  grievances?: Grievance[];
  queues?: Raw;
}
export interface AdminSlices {
  refunds?: Raw[];
  webhooks?: Raw[];
  incidents?: Raw[];
  releases?: Raw[];
}

let registered = false;

export function registerRoleSlices(): void {
  if (registered) return;
  registered = true;
  registerSlice("support:grievances", async (): Promise<Grievance[]> => {
    const r = await request<{ grievances?: Raw[]; items?: Raw[] }>("/support/academic-grievances").catch(() => ({ grievances: [] }));
    return [...(r.grievances ?? []), ...(r.items ?? [])].map(toGrievance);
  });
  registerSlice("support:queues", async (): Promise<Raw> => {
    const [ext, disp, nila] = await Promise.all([
      request<Raw>("/support/queues/external-admissions").catch(() => ({})),
      request<Raw>("/support/queues/disputes").catch(() => ({})),
      request<Raw>("/support/nila/unanswered").catch(() => ({})),
    ]);
    return { externalAdmissions: ext, disputes: disp, nilaUnanswered: nila };
  });
  registerSlice("admin:refunds", async (): Promise<Raw[]> => {
    const r = await request<{ refunds?: Raw[]; items?: Raw[] }>("/admin/refunds").catch(() => ({ refunds: [] }));
    return r.refunds ?? r.items ?? [];
  });
  registerSlice("admin:webhooks", async (): Promise<Raw[]> => {
    const r = await request<{ webhooks?: Raw[]; items?: Raw[] }>("/admin/payments/webhooks").catch(() => ({ webhooks: [] }));
    return r.webhooks ?? r.items ?? [];
  });
  registerSlice("admin:incidents", async (): Promise<Raw[]> => {
    const r = await request<{ incidents?: Raw[]; items?: Raw[] }>("/incidents").catch(() => ({ incidents: [] }));
    return r.incidents ?? r.items ?? [];
  });
  registerSlice("admin:releases", async (): Promise<Raw[]> => {
    const r = await request<{ releases?: Raw[]; items?: Raw[] }>("/admin/module-releases").catch(() => ({ releases: [] }));
    return r.releases ?? r.items ?? [];
  });
}

export type { DB };
